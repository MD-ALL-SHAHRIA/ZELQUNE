import { describe, expect, it } from 'vitest';
import { profitPerPiece, sumLines, takaToPaisa, unitCostLines, whole } from './unit-cost';

const parts = {
  filamentGrams: 420,
  printMinutes: 690,
  electricalPaisa: 25_000,
  materialsPaisa: 0,
  packagingPaisa: 6_000,
  labourPaisa: 10_000,
  otherPaisa: 0,
};

describe('unit cost preview', () => {
  // The same example as backend/libs/contracts/src/costs/costs.contracts.spec.ts.
  it('gives the total the backend saves', () => {
    const rates = { filamentPerKgPaisa: 150_000, printHourPaisa: 1_000, failedPrintPercent: 10 };
    expect(sumLines(unitCostLines(parts, rates))).toBe(122_950);
  });
  it('counts only typed amounts before the shared prices exist', () => {
    expect(sumLines(unitCostLines(parts, null))).toBe(41_000);
  });
  it('shows profit, a loss, and nothing when price or cost is missing', () => {
    expect(profitPerPiece(249_900, 90_000)).toEqual({ paisa: 159_900, percent: 64 });
    expect(profitPerPiece(50_000, 60_000)).toEqual({ paisa: -10_000, percent: -20 });
    expect(profitPerPiece(249_900, null)).toBeNull();
    expect(profitPerPiece(null, 90_000)).toBeNull();
  });
  it('reads number fields safely', () => {
    expect(whole('')).toBe(0);
    expect(whole('-5')).toBe(0);
    expect(takaToPaisa('12.5')).toBe(1_250);
    expect(takaToPaisa('abc')).toBe(0);
  });
});
