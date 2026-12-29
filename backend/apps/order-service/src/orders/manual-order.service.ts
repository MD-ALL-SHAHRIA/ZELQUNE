import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppError, currentActor, OutboxService, recordAudit } from '@zelqune/common';
import {
  findArea,
  MANUAL_ORDER_MEDIUM,
  type ManualOrderPlaced,
  type ManualOrderQuote,
  manualOrderQuoteRequestSchema,
  type ManualOrderQuoteRequest,
  type ManualOrderRequest,
  manualOrderRequestSchema,
  type SaleMode,
  type ShippingQuote,
} from '@zelqune/contracts';
import { type PricedLine, priceCart } from '../carts/cart-pricing';
import { CheckoutService, type OrderSpec } from '../checkout/checkout.service';
import { CHECKOUT_PARTICIPANTS, type CheckoutParticipants } from '../checkout/participants';
import { type OrderEnv } from '../config/order-env';
import { computeTotals, type Totals } from '../domain/pricing';
import { PrismaService } from '../prisma/prisma.service';

const SOURCE = 'order-service';

interface Priced {
  lines: PricedLine[];
  saleMode: SaleMode;
  shipping: ShippingQuote;
  totals: Totals;
}

/**
 * Orders staff take over WhatsApp, Facebook, the phone or in person. Prices come from the
 * catalog and the order runs through the checkout saga, so stock, payment, tracking, customers
 * and reports treat it like any storefront order.
 */
@Injectable()
export class ManualOrderService {
  constructor(
    private readonly checkout: CheckoutService,
    @Inject(CHECKOUT_PARTICIPANTS) private readonly participants: CheckoutParticipants,
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    @Inject(APP_CONFIG) private readonly config: Pick<OrderEnv, 'B2B_MAX_DISCOUNT_PERCENT'>,
  ) {}

  async quote(raw: ManualOrderQuoteRequest): Promise<ManualOrderQuote> {
    const { lines, shipping, totals } = await this.price(raw);
    return {
      items: lines.map((l) => ({
        variantId: l.variantId,
        unitPricePaisa: l.unitPricePaisa,
        lineTotalPaisa: l.unitPricePaisa * l.qty,
      })),
      subtotalPaisa: totals.subtotalPaisa,
      discountPaisa: totals.discountPaisa,
      shippingFeePaisa: totals.shippingFeePaisa,
      standardShippingFeePaisa: shipping.feePaisa,
      totalPaisa: totals.totalPaisa,
    };
  }

  async create(raw: ManualOrderRequest): Promise<ManualOrderPlaced> {
    const input = manualOrderRequestSchema.parse(raw);
    const actor = currentActor();
    const { lines, saleMode, shipping, totals: priced } = await this.price(input);
    const payment = this.payment(input, priced.totalPaisa);
    const totals: Totals = {
      ...priced,
      advanceRequiredPaisa: payment.kind === 'ADVANCE' ? payment.amountPaisa : 0,
    };

    const placed = await this.checkout.runSaga({
      source: { kind: 'manual', actorId: actor.id },
      channel: 'B2C',
      saleMode,
      customer: input.customer,
      address: input.address,
      lines: lines.map((l) => ({
        variantId: l.variantId,
        productId: l.snapshot.productId,
        productSlug: l.snapshot.productSlug,
        sku: l.snapshot.sku,
        nameBn: l.snapshot.nameBn,
        nameEn: l.snapshot.nameEn,
        options: l.snapshot.options,
        saleMode: l.snapshot.saleMode,
        unitPricePaisa: l.unitPricePaisa,
        qty: l.qty,
      })),
      totals,
      shipping: { zone: shipping.zone, chargeableWeightGrams: shipping.chargeableWeightGrams },
      payment,
      experimentKey: null,
      utm: { source: input.source, medium: MANUAL_ORDER_MEDIUM },
    });

    await this.prisma.$transaction((tx) =>
      recordAudit(this.outbox, tx, SOURCE, {
        action: 'order.createManual',
        entityType: 'order',
        entityId: placed.orderId,
        summary: `${placed.code} added by hand (${input.source}, ${totals.totalPaisa} paisa)`,
        changes: {
          source: input.source,
          paymentMethod: input.paymentMethod,
          discountPaisa: totals.discountPaisa,
          shippingFeePaisa: totals.shippingFeePaisa,
          standardShippingFeePaisa: shipping.feePaisa,
        },
      }),
    );
    return { orderId: placed.orderId, orderCode: placed.code, payment: placed.payment };
  }

  private async price(raw: ManualOrderQuoteRequest): Promise<Priced> {
    const input = manualOrderQuoteRequestSchema.parse(raw);
    const { district, area, delivery } = input.address;
    if (!findArea(district, area)) {
      throw new AppError('UNKNOWN_AREA', 'Choose an area from the list', 422);
    }
    const snapshot = await this.participants.snapshot(
      input.items.map((i) => i.variantId),
      null,
    );
    const cart = priceCart(input.items, snapshot);
    if (!cart.allAvailable) {
      throw new AppError(
        'VARIANT_NOT_AVAILABLE',
        'A product is not on sale right now. Publish it with a price first',
        422,
        { variantIds: cart.items.filter((i) => !i.available).map((i) => i.variantId) },
      );
    }
    if (!cart.saleMode) {
      throw new AppError(
        'MIXED_SALE_MODES',
        'Made-to-order and in-stock products need separate orders',
        422,
      );
    }
    this.assertDiscount(input.discountPaisa, cart.subtotalPaisa);
    const shipping = await this.participants.quoteShipping({
      district,
      area,
      delivery,
      lines: cart.lines.map((l) => ({
        qty: l.qty,
        packageWeightGrams: l.snapshot.packageWeightGrams,
        packageLengthMm: l.snapshot.packageLengthMm,
        packageWidthMm: l.snapshot.packageWidthMm,
        packageHeightMm: l.snapshot.packageHeightMm,
      })),
    });
    const totals = computeTotals({
      lines: cart.lines,
      discountPaisa: input.discountPaisa,
      shippingFeePaisa: input.shippingFeePaisa ?? shipping.feePaisa,
      saleMode: cart.saleMode,
      // Staff enter what was really paid; the shop's advance policy does not apply.
      advance: { mode: 'fixed', fixedPaisa: 0 },
    });
    return { lines: cart.lines, saleMode: cart.saleMode, shipping, totals };
  }

  /** Same limit as bulk quotes: beyond it only the owner may decide. */
  private assertDiscount(discountPaisa: number, subtotalPaisa: number): void {
    if (discountPaisa > subtotalPaisa) {
      throw new AppError('DISCOUNT_TOO_DEEP', 'The discount is more than the products cost', 422);
    }
    const max = this.config.B2B_MAX_DISCOUNT_PERCENT;
    if (discountPaisa * 100 > subtotalPaisa * max && currentActor().role !== 'OWNER') {
      throw new AppError('DISCOUNT_TOO_DEEP', `Discount above ${max}% needs the owner`, 422);
    }
  }

  private payment(
    input: ReturnType<typeof manualOrderRequestSchema.parse>,
    totalPaisa: number,
  ): OrderSpec['payment'] {
    if (totalPaisa === 0) {
      throw new AppError('ORDER_TOTAL_ZERO', 'The order total cannot be ৳0', 422);
    }
    if (input.paymentMethod === 'COD') {
      return { method: 'COD', kind: 'COD', amountPaisa: totalPaisa, trxId: null, payerPhone: null };
    }
    const amountPaisa = input.paidPaisa ?? 0;
    if (amountPaisa > totalPaisa) {
      throw new AppError('PAID_EXCEEDS_TOTAL', 'The amount paid is more than the total', 422);
    }
    return {
      method: input.paymentMethod,
      kind: amountPaisa === totalPaisa ? 'FULL' : 'ADVANCE',
      amountPaisa,
      trxId: input.trxId,
      payerPhone: input.customer.phone,
    };
  }
}
