import 'server-only';
import { getProduct, listProducts } from '@/shared/api/server';
import { type Category, type ProductDetail, type ProductSummary } from '@/shared/api/types';
import { type PriceSegment } from '@/shared/lib/visitor';
import { finishOption, FULL_SET, soldByPiece } from './finishes';

/** A product as cards show it: a set carries its own price, and its cheapest single pot apart. */
export interface CardProduct extends ProductSummary {
  /** Lowest price of one pot, for sets that are also sold one pot at a time. */
  singleFromPaisa?: number;
}

export interface ListingProduct extends CardProduct {
  /** Finish option values of the product's variants, in catalog order (e.g. WALNUT, NATURAL). */
  finishes: string[];
  /** The product's second photo, faded in on hover on the card (null when it has only one). */
  hoverMedia: ProductDetail['media'][number] | null;
}

/**
 * The photo shows the whole set, so the price beside it is the set's, never that of one pot (the
 * catalog's lowest).
 */
function withSetPrice(product: ProductSummary, detail: ProductDetail | null): CardProduct {
  const variants = detail?.variants ?? [];
  const set = variants.find((v) => v.options.piece === FULL_SET);
  if (!soldByPiece(variants) || !set?.price) return product;
  const singles = variants.flatMap((v) => (v !== set && v.price ? [v.price.amountPaisa] : []));
  return {
    ...product,
    fromPrice: set.price,
    ...(singles.length ? { singleFromPaisa: Math.min(...singles) } : {}),
  };
}

const details = (products: ProductSummary[], segment: PriceSegment) =>
  Promise.all(products.map((p) => getProduct(p.slug, segment).catch(() => null)));

/** Set prices for places that show products without finishes (home row, search). */
export async function withSetPrices(
  products: ProductSummary[],
  segment: PriceSegment,
): Promise<CardProduct[]> {
  const found = await details(products, segment);
  return products.map((p, i) => withSetPrice(p, found[i] ?? null));
}

/**
 * Adds each product's finishes (for the card swatches) and its second photo (for the hover
 * swap). Product details are fetch-cached with the same ISR window as the list, so this costs
 * nothing after the first render.
 */
export async function withFinishes(
  products: ProductSummary[],
  segment: PriceSegment,
): Promise<ListingProduct[]> {
  const found = await details(products, segment);
  return products.map((p, i) => {
    const variants = found[i]?.variants ?? [];
    const media = [...(found[i]?.media ?? [])].sort((a, b) => a.position - b.position);
    return {
      ...withSetPrice(p, found[i] ?? null),
      // Only named finishes: a variant without options would otherwise show its SKU.
      finishes: soldByPiece(variants)
        ? []
        : [...new Set(variants.flatMap((v) => finishOption(v) ?? []))],
      hoverMedia: media.find((m) => m.id !== p.primaryMedia?.id) ?? null,
    };
  });
}

/** Products for a listing page (all products, or one category), with finishes. */
export async function listingProducts(segment: PriceSegment, category?: string) {
  return withFinishes(await listProducts(segment, category), segment);
}

/** "You may also like": same category first, then the rest of the catalog. */
export async function relatedProducts(
  segment: PriceSegment,
  slug: string,
  category: string | undefined,
  limit = 4,
): Promise<ListingProduct[]> {
  const [same, all] = await Promise.all([
    category ? listProducts(segment, category) : Promise.resolve([]),
    listProducts(segment),
  ]);
  const seen = new Set<string>([slug]);
  const picked: ProductSummary[] = [];
  for (const p of [...same, ...all]) {
    if (picked.length >= limit) break;
    if (seen.has(p.slug)) continue;
    seen.add(p.slug);
    picked.push(p);
  }
  return withFinishes(picked, segment);
}

/** Category order for the sub-navigation: catalog position, then the brand's preferred order. */
const PREFERRED = ['wall-panels', 'shelves', 'lighting'];

export function orderCategories(categories: Category[]): Category[] {
  const rank = (slug: string) => {
    const i = PREFERRED.indexOf(slug);
    return i === -1 ? PREFERRED.length : i;
  };
  return categories
    .filter((c) => !c.parentId)
    .sort((a, b) => a.position - b.position || rank(a.slug) - rank(b.slug));
}
