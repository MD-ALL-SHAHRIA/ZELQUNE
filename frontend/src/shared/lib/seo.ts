import type { Dictionary } from '@/i18n/dictionaries/en';
import { fill } from '@/i18n/format';

type SeoCategory = keyof Dictionary['seo']['categories'];

/** Search title and description of a collection; null for one added later without its own copy. */
export function categorySeo(dict: Dictionary, slug: string | undefined) {
  return slug && slug in dict.seo.categories ? dict.seo.categories[slug as SeoCategory] : null;
}

/**
 * A product's search title: the owner's own (dashboard) when they wrote one, otherwise its name
 * with what it is. "<name> | Zelqune" is the dashboard's filler, not a written title.
 */
export function productTitle(
  dict: Dictionary,
  name: string,
  category: string | undefined,
  ownTitle: string | null | undefined,
): string {
  const brand = dict.brand.name;
  if (ownTitle && !ownTitle.endsWith(` | ${brand}`)) return ownTitle;
  const kind = categorySeo(dict, category)?.kind;
  return `${kind ? fill(dict.seo.product, { name, kind }) : name} · ${brand}`;
}
