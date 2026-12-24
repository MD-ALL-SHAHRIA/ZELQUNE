/** Finish colours for swatches (walnut and natural veneer); unknown finishes get the sand tone. */
export const FINISH_SWATCH: Record<string, string> = { WALNUT: '#5A3E2B', NATURAL: '#C9A67A' };

export const finishColor = (finish: string) => FINISH_SWATCH[finish] ?? '#E6E8D8';

/** Option value of the whole set, for planters that are also sold one pot at a time. */
export const FULL_SET = 'FULL_SET';

/** Whether these variants are a set and its single pots (not finishes of one piece). */
export const soldByPiece = (variants: { options: Record<string, unknown> }[]) =>
  variants.length > 1 && variants.some((v) => v.options.piece === FULL_SET);

/** The variant's named finish option, if it has one. */
export function finishOption(v: { options: Record<string, unknown> }): string | undefined {
  return Object.values(v.options).find((x): x is string => typeof x === 'string');
}

/** The option value that names a variant (its finish), falling back to the SKU. */
export function variantValue(v: { options: Record<string, unknown>; sku: string }): string {
  return finishOption(v) ?? v.sku;
}
