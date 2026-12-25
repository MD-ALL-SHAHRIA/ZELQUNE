import { type OutboxService } from '@zelqune/common';
import { type CostRates, costPartsSchema } from '@zelqune/contracts';
import { Prisma } from '../generated/prisma/client';
import { type PrismaService } from '../prisma/prisma.service';
import { type StorageProvider } from '../storage/storage.provider';
import { CostService } from './cost.service';

const variantId = '1c7e1b4f-8a3b-4d46-8b6f-3a2e1d2c3b4f';
const rates: CostRates = {
  filamentPerKgPaisa: 150_000,
  printHourPaisa: 1_000,
  failedPrintPercent: 0,
};

function setup(state: { rates?: CostRates | null; variants?: Record<string, unknown>[] } = {}) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    costRates: {
      findUnique: jest.fn().mockResolvedValue(state.rates ?? null),
      upsert: jest.fn().mockResolvedValue({}),
    },
    productVariant: {
      findUnique: jest.fn().mockResolvedValue({ sku: 'MALLOW-SAND' }),
      findMany: jest.fn().mockResolvedValue(state.variants ?? []),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    ...tx,
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const outbox = { add: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxService;
  return { service: new CostService(prisma, outbox, {} as StorageProvider), tx, outbox };
}

describe('CostService', () => {
  it('saves the parts together with the total that profit and loss reads', async () => {
    const { service, tx } = setup({ rates });
    const parts = { filamentGrams: 400, printMinutes: 600, electricalPaisa: 20_000 };
    await expect(service.setVariantCost({ variantId, parts })).resolves.toEqual({
      costPaisa: 90_000,
    });
    expect(tx.productVariant.update).toHaveBeenCalledWith({
      where: { id: variantId },
      data: { costPaisa: 90_000, costParts: costPartsSchema.parse(parts) },
    });
  });

  it('clears the cost when every value is zero (not entered, rather than free)', async () => {
    const { service, tx } = setup({ rates });
    await expect(service.setVariantCost({ variantId, parts: {} })).resolves.toEqual({
      costPaisa: null,
    });
    expect(tx.productVariant.update).toHaveBeenCalledWith({
      where: { id: variantId },
      data: { costPaisa: null, costParts: Prisma.DbNull },
    });
  });

  it('asks for the filament price before a cost can depend on it', async () => {
    const { service, tx } = setup();
    await expect(
      service.setVariantCost({ variantId, parts: { filamentGrams: 10 } }),
    ).rejects.toMatchObject({ code: 'COST_RATES_MISSING' });
    expect(tx.productVariant.update).not.toHaveBeenCalled();
    await expect(
      service.setVariantCost({ variantId, parts: { materialsPaisa: 5_000 } }),
    ).resolves.toEqual({ costPaisa: 5_000 });
  });

  it('new rates recalculate only the costs that change', async () => {
    const parts = (grams: number) => costPartsSchema.parse({ filamentGrams: grams });
    const { service, tx, outbox } = setup({
      variants: [
        { id: 'a', costPaisa: 10_000, costParts: parts(100) },
        { id: 'b', costPaisa: 15_000, costParts: parts(100) },
        { id: 'c', costPaisa: 7_000, costParts: 'unreadable' },
      ],
    });
    await expect(service.setRates(rates)).resolves.toEqual({ updated: 1 });
    expect(tx.productVariant.update).toHaveBeenCalledTimes(1);
    expect(tx.productVariant.update).toHaveBeenCalledWith({
      where: { id: 'a' },
      data: { costPaisa: 15_000 },
    });
    expect(outbox.add).toHaveBeenCalledTimes(1);
  });
});
