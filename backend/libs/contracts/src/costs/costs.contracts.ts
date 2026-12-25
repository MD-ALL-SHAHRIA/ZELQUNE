import { z } from 'zod';
import { paisaSchema, productStatusSchema } from '../catalog/catalog.contracts';

/**
 * What one piece costs to make (owner only). Never part of a public catalog response.
 * Rates are shared by every product, so a new filament price is entered once.
 */
export const costRatesSchema = z.object({
  /** Price of 1 kg of filament. */
  filamentPerKgPaisa: paisaSchema.max(10_000_000),
  /** Electricity and printer wear for one hour of printing. */
  printHourPaisa: paisaSchema.max(1_000_000),
  /** Extra on filament and printing for prints that fail, in percent. */
  failedPrintPercent: z.number().int().min(0).max(100),
});
export type CostRates = z.infer<typeof costRatesSchema>;

/** The limits keep the largest possible total inside a 32-bit integer column. */
const amount = paisaSchema.max(100_000_000).default(0);
export const costPartsSchema = z.object({
  filamentGrams: z.number().int().min(0).max(20_000).default(0),
  printMinutes: z.number().int().min(0).max(30_000).default(0),
  /** Bulb, holder, cable, switch. */
  electricalPaisa: amount,
  /** Anything else in the piece: wood, felt, glue, screws. */
  materialsPaisa: amount,
  packagingPaisa: amount,
  labourPaisa: amount,
  otherPaisa: amount,
});
export type CostParts = z.infer<typeof costPartsSchema>;

export const costBreakdownSchema = z.object({
  filamentPaisa: paisaSchema,
  printingPaisa: paisaSchema,
  failedPrintsPaisa: paisaSchema,
  electricalPaisa: paisaSchema,
  materialsPaisa: paisaSchema,
  packagingPaisa: paisaSchema,
  labourPaisa: paisaSchema,
  otherPaisa: paisaSchema,
  totalPaisa: paisaSchema,
});
export type CostBreakdown = z.infer<typeof costBreakdownSchema>;

/** The dashboard previews with the same sum (dashboard/src/features/finance/unit-cost.ts). */
export function unitCost(parts: CostParts, rates: CostRates): CostBreakdown {
  const filamentPaisa = Math.round((parts.filamentGrams * rates.filamentPerKgPaisa) / 1000);
  const printingPaisa = Math.round((parts.printMinutes * rates.printHourPaisa) / 60);
  const failedPrintsPaisa = Math.round(
    ((filamentPaisa + printingPaisa) * rates.failedPrintPercent) / 100,
  );
  const { electricalPaisa, materialsPaisa, packagingPaisa, labourPaisa, otherPaisa } = parts;
  return {
    filamentPaisa,
    printingPaisa,
    failedPrintsPaisa,
    electricalPaisa,
    materialsPaisa,
    packagingPaisa,
    labourPaisa,
    otherPaisa,
    totalPaisa:
      filamentPaisa +
      printingPaisa +
      failedPrintsPaisa +
      electricalPaisa +
      materialsPaisa +
      packagingPaisa +
      labourPaisa +
      otherPaisa,
  };
}

export const productCostItemSchema = z.object({
  variantId: z.uuid(),
  productId: z.uuid(),
  nameEn: z.string(),
  sku: z.string(),
  options: z.record(z.string(), z.string()),
  status: productStatusSchema,
  imageUrl: z.string().nullable(),
  /** Everyday price, before flash sales and coupons. */
  pricePaisa: paisaSchema.nullable(),
  /** Null = not entered yet. */
  costPaisa: paisaSchema.nullable(),
  /** Null when no cost is entered, or only one total was typed. */
  parts: costPartsSchema.nullable(),
});
export const productCostListSchema = z.object({
  /** Null until the owner enters them. */
  rates: costRatesSchema.nullable(),
  items: z.array(productCostItemSchema),
});
export type ProductCostItem = z.infer<typeof productCostItemSchema>;
export type ProductCostList = z.infer<typeof productCostListSchema>;

export const setVariantCostInputSchema = z.object({
  variantId: z.uuid(),
  parts: costPartsSchema,
});
export type SetVariantCostInput = z.input<typeof setVariantCostInputSchema>;
