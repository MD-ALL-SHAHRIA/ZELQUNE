import { type Schemas } from '@/lib/api';

export type CostRates = Schemas['CostRatesDto'];
export type CostParts = Schemas['CostPartsDto'];
export type CostItem = Schemas['ProductCostListDto_Output']['items'][number];

export interface CostLine {
  label: string;
  paisa: number;
}

/**
 * Live preview of the unit cost while typing. The same sum as `unitCost` in the backend
 * (libs/contracts/src/costs), which is what gets saved.
 */
export function unitCostLines(parts: Required<CostParts>, rates: CostRates | null): CostLine[] {
  const filament = Math.round((parts.filamentGrams * (rates?.filamentPerKgPaisa ?? 0)) / 1000);
  const printing = Math.round((parts.printMinutes * (rates?.printHourPaisa ?? 0)) / 60);
  return [
    { label: 'Filament', paisa: filament },
    { label: 'Printing', paisa: printing },
    {
      label: 'Failed prints',
      paisa: Math.round(((filament + printing) * (rates?.failedPrintPercent ?? 0)) / 100),
    },
    { label: 'Light parts', paisa: parts.electricalPaisa },
    { label: 'Other materials', paisa: parts.materialsPaisa },
    { label: 'Packing', paisa: parts.packagingPaisa },
    { label: 'Labour', paisa: parts.labourPaisa },
    { label: 'Other', paisa: parts.otherPaisa },
  ];
}

export const sumLines = (lines: CostLine[]) => lines.reduce((s, l) => s + l.paisa, 0);

/** What is left from the price of one piece, and its share of the price in percent. */
export function profitPerPiece(pricePaisa: number | null, costPaisa: number | null) {
  if (!pricePaisa || costPaisa === null) return null;
  const paisa = pricePaisa - costPaisa;
  return { paisa, percent: Math.round((paisa / pricePaisa) * 100) };
}

/** Text of a number field to a whole number; empty or invalid = 0. */
export const whole = (text: string) => {
  const n = Math.round(Number(text));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
export const takaToPaisa = (text: string) => {
  const n = Math.round(Number(text) * 100);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
export const paisaToText = (paisa: number | undefined) => (paisa ? String(paisa / 100) : '');
