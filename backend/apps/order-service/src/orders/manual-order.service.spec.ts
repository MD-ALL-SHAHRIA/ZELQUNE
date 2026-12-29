import { requestContext } from '@zelqune/common';
import { type ManualOrderRequest, type SaleMode } from '@zelqune/contracts';
import { type CheckoutService, type OrderSpec } from '../checkout/checkout.service';
import { type CheckoutParticipants } from '../checkout/participants';
import { type PrismaService } from '../prisma/prisma.service';
import { ManualOrderService } from './manual-order.service';

const LAMP = '0b6f0a3e-7f2a-4c35-9a5e-2f1d0c1b2a3e';
const POT = '1c6f0a3e-7f2a-4c35-9a5e-2f1d0c1b2a3e';
const GONE = '2d6f0a3e-7f2a-4c35-9a5e-2f1d0c1b2a3e';
const STAFF = '9d1f6c2e-3b4a-4c5d-8e7f-6a5b4c3d2e1f';

const variant = (variantId: string, amountPaisa: number, saleMode: SaleMode) => ({
  variantId,
  productId: variantId,
  productSlug: 'p',
  sku: 'SKU',
  nameBn: 'ক',
  nameEn: 'A',
  options: {},
  saleMode,
  leadTimeDays: null,
  packageWeightGrams: null,
  packageLengthMm: null,
  packageWidthMm: null,
  packageHeightMm: null,
  price: { amountPaisa, compareAtPaisa: null, currency: 'BDT', experimentKey: null, sale: null },
});

function setup(potMode: SaleMode = 'MADE_TO_ORDER') {
  const specs: OrderSpec[] = [];
  const checkout = {
    runSaga: jest.fn((spec: OrderSpec) => {
      specs.push(spec);
      return Promise.resolve({ orderId: LAMP, code: 'ZQ-7K3M9P', payment: { id: POT } });
    }),
  } as unknown as CheckoutService;
  const participants = {
    snapshot: jest.fn().mockResolvedValue({
      [LAMP]: variant(LAMP, 249900, 'MADE_TO_ORDER'),
      [POT]: variant(POT, 80000, potMode),
    }),
    quoteShipping: jest
      .fn()
      .mockResolvedValue({ zone: 'DHAKA', chargeableWeightGrams: 1000, feePaisa: 7000 }),
  } as unknown as CheckoutParticipants;
  const outbox = { add: jest.fn().mockResolvedValue(undefined) };
  const prisma = { $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn({}) };
  const service = new ManualOrderService(
    checkout,
    participants,
    prisma as unknown as PrismaService,
    outbox,
    { B2B_MAX_DISCOUNT_PERCENT: 20 },
  );
  return { service, specs, outbox };
}

const order = (over: Partial<ManualOrderRequest> = {}): ManualOrderRequest => ({
  items: [{ variantId: LAMP, qty: 1 }],
  customer: { name: 'Rahim', phone: '01712345678' },
  address: { district: 'dhaka', area: 'mirpur', line: 'House 1, Road 2' },
  source: 'whatsapp',
  paymentMethod: 'COD',
  ...over,
});
const as = <T>(role: 'OWNER' | 'STAFF', fn: () => Promise<T>): Promise<T> =>
  requestContext.run({ requestId: 'r', actor: { id: STAFF, role } }, fn);

describe('ManualOrderService', () => {
  it('places a cash order at catalog prices, marked with who took it and where', async () => {
    const { service, specs, outbox } = setup();
    const placed = await as('STAFF', () =>
      service.create(
        order({
          items: [
            { variantId: LAMP, qty: 2 },
            { variantId: POT, qty: 1 },
          ],
        }),
      ),
    );
    expect(placed.orderCode).toBe('ZQ-7K3M9P');
    expect(specs[0]).toMatchObject({
      source: { kind: 'manual', actorId: STAFF },
      channel: 'B2C',
      utm: { source: 'whatsapp', medium: 'manual' },
      customer: { phone: '+8801712345678' },
      totals: { subtotalPaisa: 579800, shippingFeePaisa: 7000, totalPaisa: 586800 },
      payment: { method: 'COD', kind: 'COD', amountPaisa: 586800, trxId: null },
    });
    expect(specs[0].totals.advanceRequiredPaisa).toBe(0);
    expect(outbox.add).toHaveBeenCalledTimes(1);
  });

  it('part paid by bKash is an advance, the whole total is a full payment', async () => {
    const { service, specs } = setup();
    const bkash = { paymentMethod: 'BKASH_MANUAL', trxId: '8N7A6B5C4D' } as const;
    await as('STAFF', () => service.create(order({ ...bkash, paidPaisa: 50000 })));
    await as('STAFF', () => service.create(order({ ...bkash, paidPaisa: 256900 })));
    expect(specs[0]).toMatchObject({
      payment: { kind: 'ADVANCE', amountPaisa: 50000 },
      totals: { advanceRequiredPaisa: 50000 },
    });
    expect(specs[1]).toMatchObject({
      payment: { kind: 'FULL', amountPaisa: 256900 },
      totals: { advanceRequiredPaisa: 0 },
    });
    await expect(
      as('STAFF', () => service.create(order({ ...bkash, paidPaisa: 256901 }))),
    ).rejects.toMatchObject({ code: 'PAID_EXCEEDS_TOTAL' });
    await expect(as('STAFF', () => service.create(order({ ...bkash })))).rejects.toThrow(
      /amount the customer sent/,
    );
  });

  it('quotes an agreed discount and delivery fee next to the standard fee', async () => {
    const { service } = setup();
    const quote = await as('STAFF', () =>
      service.quote(order({ discountPaisa: 9900, shippingFeePaisa: 0 })),
    );
    expect(quote).toMatchObject({
      subtotalPaisa: 249900,
      discountPaisa: 9900,
      shippingFeePaisa: 0,
      standardShippingFeePaisa: 7000,
      totalPaisa: 240000,
    });
  });

  it('a discount above the limit needs the owner', async () => {
    const { service } = setup();
    const deep = order({ discountPaisa: 100000 });
    await expect(as('STAFF', () => service.quote(deep))).rejects.toMatchObject({
      code: 'DISCOUNT_TOO_DEEP',
    });
    await expect(as('OWNER', () => service.quote(deep))).resolves.toMatchObject({
      discountPaisa: 100000,
    });
    await expect(
      as('OWNER', () => service.quote(order({ discountPaisa: 250000 }))),
    ).rejects.toMatchObject({ code: 'DISCOUNT_TOO_DEEP' });
  });

  it('refuses unknown areas, products not on sale, and mixed sale modes', async () => {
    const { service, specs } = setup('IN_STOCK');
    const bad: [Partial<ManualOrderRequest>, string][] = [
      [{ address: { district: 'dhaka', area: 'nowhere', line: 'House 1' } }, 'UNKNOWN_AREA'],
      [{ items: [{ variantId: GONE, qty: 1 }] }, 'VARIANT_NOT_AVAILABLE'],
      [
        {
          items: [
            { variantId: LAMP, qty: 1 },
            { variantId: POT, qty: 1 },
          ],
        },
        'MIXED_SALE_MODES',
      ],
    ];
    for (const [over, code] of bad) {
      await expect(as('OWNER', () => service.create(order(over)))).rejects.toMatchObject({ code });
    }
    expect(specs).toHaveLength(0);
  });
});
