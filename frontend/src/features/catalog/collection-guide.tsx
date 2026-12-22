import { type Locale } from '@/i18n/config';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { fill, formatTaka } from '@/i18n/format';
import { categorySeo } from '@/shared/lib/seo';
import { Eyebrow, Heading } from '@/shared/ui/typography';

/**
 * Under a collection's products: what buyers ask before ordering (price, fit, delivery time), in
 * the words they also type into Google. Prices come from the catalog, so they are never stale;
 * the price question is left out while there is no range to quote.
 */
export function CollectionGuide({
  slug,
  prices,
  lang,
  dict,
}: {
  slug: string;
  /** Lowest price of each product, in paisa. */
  prices: number[];
  lang: Locale;
  dict: Dictionary;
}) {
  const items: { q: string; a: string }[] | undefined =
    dict.guides.categories[slug as keyof Dictionary['guides']['categories']];
  const title = categorySeo(dict, slug)?.title;
  if (!items || !title) return null;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const hasRange = prices.length > 1 && min < max;
  const range = hasRange ? { from: formatTaka(min, lang), to: formatTaka(max, lang) } : null;
  return (
    <section
      aria-labelledby="guide-heading"
      className="mt-20 grid gap-8 border-t border-line pt-12 md:mt-28 md:pt-16 lg:grid-cols-12 lg:gap-12"
    >
      <div className="space-y-4 lg:col-span-4">
        <Eyebrow>{dict.guides.eyebrow}</Eyebrow>
        <Heading id="guide-heading" level="h3" as="h2">
          {title}
        </Heading>
      </div>
      <dl className="lg:col-span-8">
        {items
          .filter((item) => range || !item.a.includes('{from}'))
          .map((item) => (
            <div key={item.q} className="border-b border-line py-6 first:pt-0 last:border-b-0">
              <dt className="text-base font-medium text-ink">{item.q}</dt>
              <dd className="mt-2 max-w-2xl leading-relaxed text-stone">
                {range ? fill(item.a, range) : item.a}
              </dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
