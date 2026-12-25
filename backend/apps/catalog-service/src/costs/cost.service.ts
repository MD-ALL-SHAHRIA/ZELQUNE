import { Inject, Injectable } from '@nestjs/common';
import { AppError, OutboxService, recordAudit } from '@zelqune/common';
import {
  type CostParts,
  costPartsSchema,
  type CostRates,
  costRatesSchema,
  type ProductCostList,
  RETAIL_PRICE_LIST,
  setVariantCostInputSchema,
  type SetVariantCostInput,
  unitCost,
} from '@zelqune/contracts';
import { toOptions } from '../catalog/catalog.mappers';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STORAGE_PROVIDER, type StorageProvider } from '../storage/storage.provider';

const SOURCE = 'catalog-service';
const RATES_ID = 1;

/** Stored parts, or null when only one total was typed (or the document is not readable). */
const readParts = (value: unknown): CostParts | null => {
  const parsed = costPartsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};
const usesRates = (p: CostParts) => p.filamentGrams > 0 || p.printMinutes > 0;
const isEmpty = (p: CostParts) => Object.values(p).every((v) => v === 0);

/**
 * What each piece costs to make (owner only). `costPaisa` on the variant stays the one figure
 * profit and loss reads; the parts and the shared rates explain it and recalculate it.
 */
@Injectable()
export class CostService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async list(): Promise<ProductCostList> {
    const now = new Date();
    const [rates, rows] = await Promise.all([
      this.prisma.costRates.findUnique({ where: { id: RATES_ID } }),
      this.prisma.productVariant.findMany({
        where: { isActive: true, product: { status: { not: 'ARCHIVED' } } },
        orderBy: [{ product: { nameEn: 'asc' } }, { position: 'asc' }, { sku: 'asc' }],
        include: {
          product: {
            select: {
              nameEn: true,
              status: true,
              media: {
                where: { status: 'READY' },
                orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
                take: 1,
                select: { storageKey: true },
              },
            },
          },
          prices: {
            where: {
              priceListId: RETAIL_PRICE_LIST,
              startsAt: { lte: now },
              OR: [{ endsAt: null }, { endsAt: { gt: now } }],
            },
            orderBy: { startsAt: 'desc' },
            take: 1,
          },
        },
      }),
    ]);
    return {
      rates: rates ? costRatesSchema.parse(rates) : null,
      items: rows.map((v) => ({
        variantId: v.id,
        productId: v.productId,
        nameEn: v.product.nameEn,
        sku: v.sku,
        options: toOptions(v.options),
        status: v.product.status,
        imageUrl: v.product.media[0] ? this.storage.publicUrl(v.product.media[0].storageKey) : null,
        pricePaisa: v.prices[0]?.amountPaisa ?? null,
        costPaisa: v.costPaisa,
        parts: readParts(v.costParts),
      })),
    };
  }

  /** Saves the shared rates and recalculates every piece whose cost was entered in parts. */
  async setRates(raw: CostRates): Promise<{ updated: number }> {
    const rates = costRatesSchema.parse(raw);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      await tx.costRates.upsert({
        where: { id: RATES_ID },
        create: { id: RATES_ID, ...rates },
        update: rates,
      });
      const rows = await tx.productVariant.findMany({
        where: { costParts: { not: Prisma.DbNull } },
        select: { id: true, costPaisa: true, costParts: true },
      });
      let updated = 0;
      for (const row of rows) {
        const parts = readParts(row.costParts);
        if (!parts) continue;
        const costPaisa = unitCost(parts, rates).totalPaisa;
        if (costPaisa === row.costPaisa) continue;
        await tx.productVariant.update({ where: { id: row.id }, data: { costPaisa } });
        updated += 1;
      }
      await recordAudit(this.outbox, tx, SOURCE, {
        action: 'cost.rates',
        entityType: 'cost_rates',
        entityId: String(RATES_ID),
        summary: `Shared cost prices saved, ${updated} unit costs recalculated`,
        changes: { ...rates },
      });
      return { updated };
    });
  }

  /** Saves what one piece is made of; everything at zero clears the cost ("not entered"). */
  async setVariantCost(raw: SetVariantCostInput): Promise<{ costPaisa: number | null }> {
    const { variantId, parts } = setVariantCostInputSchema.parse(raw);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { sku: true },
      });
      if (!variant) throw new AppError('VARIANT_NOT_FOUND', 'Variant not found', 404);
      const rates = await tx.costRates.findUnique({ where: { id: RATES_ID } });
      if (!rates && usesRates(parts)) {
        throw new AppError(
          'COST_RATES_MISSING',
          'Save the filament price and printing cost first',
          422,
        );
      }
      const costPaisa = isEmpty(parts)
        ? null
        : unitCost(
            parts,
            rates ?? { filamentPerKgPaisa: 0, printHourPaisa: 0, failedPrintPercent: 0 },
          ).totalPaisa;
      await tx.productVariant.update({
        where: { id: variantId },
        data: { costPaisa, costParts: costPaisa === null ? Prisma.DbNull : parts },
      });
      await recordAudit(this.outbox, tx, SOURCE, {
        action: 'variant.cost',
        entityType: 'variant',
        entityId: variantId,
        summary: `${variant.sku} unit cost ${costPaisa === null ? 'cleared' : 'saved'}`,
        changes: { ...parts, costPaisa },
      });
      return { costPaisa };
    });
  }

  /** Rates and parts are saved one at a time, so a cost never mixes old and new rates. */
  private async lock(tx: Prisma.TransactionClient): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('catalog.cost_rates'))`;
  }
}
