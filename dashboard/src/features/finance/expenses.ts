import { type Schemas } from '@/lib/api';

export type ExpenseCategory = Schemas['ExpenseDto_Output']['category'];

/** `example` is the hint in the "What was it for" field. */
const CATEGORIES: Record<
  ExpenseCategory,
  { label: string; example: string; group: 'printing' | 'business' }
> = {
  FILAMENT: { label: 'Filament', example: '5 rolls of white PLA, 1 kg', group: 'printing' },
  LIGHT_PARTS: {
    label: 'Light parts (bulbs, holders, wires)',
    example: '20 bulb holders with wire',
    group: 'printing',
  },
  PRINTERS: { label: '3D printers', example: 'Bambu Lab A1', group: 'printing' },
  PRINTER_PARTS: {
    label: 'Printer parts and repair',
    example: 'Nozzles and a build plate',
    group: 'printing',
  },
  DESIGN_FILES: {
    label: '3D design files and software',
    example: 'Commercial licence for a model',
    group: 'printing',
  },
  MATERIALS: {
    label: 'Other materials (wood, hardware, glue)',
    example: 'Walnut veneer sheets',
    group: 'business',
  },
  PACKAGING: { label: 'Packaging', example: '50 boxes and bubble wrap', group: 'business' },
  DELIVERY: { label: 'Courier and delivery', example: 'Courier bill, week 1', group: 'business' },
  MARKETING: { label: 'Marketing and ads', example: 'Facebook ads', group: 'business' },
  SALARIES: { label: 'Salaries and labour', example: 'Assembly helper', group: 'business' },
  RENT: { label: 'Rent', example: 'Workshop rent', group: 'business' },
  UTILITIES: {
    label: 'Electricity and internet',
    example: 'Electricity bill',
    group: 'business',
  },
  TOOLS: { label: 'Tools and other machines', example: 'Heat gun', group: 'business' },
  FEES: { label: 'Fees (bKash, bank, licences)', example: 'bKash cash-out', group: 'business' },
  OTHER: { label: 'Other', example: 'Anything else', group: 'business' },
};

export const EXPENSE_CATEGORIES = Object.keys(CATEGORIES) as ExpenseCategory[];
export const EXPENSE_LABEL = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c, CATEGORIES[c].label]),
) as Record<ExpenseCategory, string>;
export const expenseExample = (c: ExpenseCategory) => CATEGORIES[c].example;

export const EXPENSE_GROUPS = [
  {
    label: '3D printing',
    items: EXPENSE_CATEGORIES.filter((c) => CATEGORIES[c].group === 'printing'),
  },
  {
    label: 'Business',
    items: EXPENSE_CATEGORIES.filter((c) => CATEGORIES[c].group === 'business'),
  },
];

/**
 * Bought in bulk, then counted piece by piece in Product costs. The server leaves these out of
 * the profit calculation (STOCK_EXPENSE_CATEGORIES in libs/contracts).
 */
export const isStockPurchase = (c: ExpenseCategory) => c === 'FILAMENT' || c === 'LIGHT_PARTS';
