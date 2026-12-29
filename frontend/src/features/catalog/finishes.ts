/** Finish colours for swatches (veneers, and the matte filaments of single pieces); unknown finishes get the sand tone. */
export const FINISH_SWATCH: Record<string, string> = {
  WALNUT: '#5A3E2B',
  NATURAL: '#C9A67A',
  ONE_DESERT_TAN: '#D8C3A0',
  ONE_TERRACOTTA: '#C4603F',
  ONE_COCOA: '#6B4A3C',
  ONE_MAROON: '#8E2338',
};

export const finishColor = (finish: string) => FINISH_SWATCH[finish] ?? '#E6E8D8';

/** Option values of a whole set, for things that are also sold one at a time. */
const SETS: readonly unknown[] = ['FULL_SET', 'SET_OF_10'];

export const isSet = (v: { options: Record<string, unknown> }) => SETS.includes(v.options.piece);

/** Whether these variants are a set and its single pieces (not finishes of one piece). */
export const soldByPiece = (variants: { options: Record<string, unknown> }[]) =>
  variants.length > 1 && variants.some(isSet);

/** The variant's named finish option, if it has one. */
export function finishOption(v: { options: Record<string, unknown> }): string | undefined {
  return Object.values(v.options).find((x): x is string => typeof x === 'string');
}

/** The option value that names a variant (its finish), falling back to the SKU. */
export function variantValue(v: { options: Record<string, unknown>; sku: string }): string {
  return finishOption(v) ?? v.sku;
}
