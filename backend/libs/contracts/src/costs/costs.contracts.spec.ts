import { costPartsSchema, costRatesSchema, unitCost } from './costs.contracts';

const rates = { filamentPerKgPaisa: 150_000, printHourPaisa: 1_000, failedPrintPercent: 10 };

describe('unitCost', () => {
  it('adds filament, printing, failed prints and the typed amounts', () => {
    const parts = costPartsSchema.parse({
      filamentGrams: 420,
      printMinutes: 690,
      electricalPaisa: 25_000,
      packagingPaisa: 6_000,
      labourPaisa: 10_000,
    });
    expect(unitCost(parts, rates)).toEqual({
      filamentPaisa: 63_000,
      printingPaisa: 11_500,
      failedPrintsPaisa: 7_450,
      electricalPaisa: 25_000,
      materialsPaisa: 0,
      packagingPaisa: 6_000,
      labourPaisa: 10_000,
      otherPaisa: 0,
      totalPaisa: 122_950,
    });
  });

  it('always gives whole paisa', () => {
    const cost = unitCost(costPartsSchema.parse({ filamentGrams: 333, printMinutes: 7 }), {
      filamentPerKgPaisa: 149_999,
      printHourPaisa: 1_033,
      failedPrintPercent: 7,
    });
    for (const v of Object.values(cost)) expect(Number.isInteger(v)).toBe(true);
  });

  it('the largest allowed values still fit the integer column', () => {
    const most = 100_000_000;
    const total = unitCost(
      costPartsSchema.parse({
        filamentGrams: 20_000,
        printMinutes: 30_000,
        electricalPaisa: most,
        materialsPaisa: most,
        packagingPaisa: most,
        labourPaisa: most,
        otherPaisa: most,
      }),
      costRatesSchema.parse({
        filamentPerKgPaisa: 10_000_000,
        printHourPaisa: 1_000_000,
        failedPrintPercent: 100,
      }),
    ).totalPaisa;
    expect(total).toBeLessThanOrEqual(2_147_483_647);
  });

  it('refuses negative amounts', () => {
    expect(costPartsSchema.safeParse({ labourPaisa: -1 }).success).toBe(false);
  });
});
