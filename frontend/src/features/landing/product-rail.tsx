import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { ProductCard } from '@/features/catalog/product-card';
import { type Locale } from '@/i18n/config';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { type ProductSummary } from '@/shared/api/types';
import { cn } from '@/shared/lib/cn';
import { href } from '@/shared/lib/site';
import { Container, Eyebrow, Heading } from '@/shared/ui/typography';
import { SplitText } from '@/shared/ui/split-text';

/** Pieces shown on desktop (two rows of four); phones swipe through all of them. */
const ON_DESKTOP = 8;

/**
 * The collection with its prices. Phones: a scroll-snap row bleeding off the right edge. Desktop:
 * two calm rows and a link to the rest, so the page moves on without a long detour.
 */
export function ProductRail({
  products,
  lang,
  dict,
}: {
  products: ProductSummary[];
  lang: Locale;
  dict: Dictionary;
}) {
  if (!products.length) return null;
  return (
    <section className="py-14 sm:py-32" aria-labelledby="rail-heading">
      <Container className="reveal mb-12 flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-5">
          <Eyebrow>{dict.layout.columns.shop}</Eyebrow>
          <Heading id="rail-heading">
            <SplitText text={dict.shop.title} />
          </Heading>
        </div>
        <Link
          href={href(lang, '/shop')}
          className="group hidden items-center gap-3 border-b border-ink/40 pb-1.5 text-[0.8rem] font-medium uppercase tracking-[0.16em] transition-colors hover:border-ink lg:inline-flex [:lang(bn)_&]:text-[0.95rem] [:lang(bn)_&]:tracking-normal"
        >
          {dict.nav2.allProducts}
          <ArrowRight
            aria-hidden
            strokeWidth={1.25}
            className="size-4 transition-transform duration-500 ease-out-soft group-hover:translate-x-1"
          />
        </Link>
      </Container>
      <ul className="reveal scrollbar-none flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-pl-5 px-5 pb-2 md:scroll-pl-10 md:gap-6 md:px-10 lg:mx-auto lg:grid lg:max-w-[1440px] lg:grid-cols-4 lg:gap-x-6 lg:gap-y-14 lg:overflow-visible">
        {products.map((p, i) => (
          <li
            key={p.id}
            className={cn(
              'w-[74vw] max-w-[360px] shrink-0 snap-start sm:w-[42vw] lg:w-auto lg:max-w-none',
              i >= ON_DESKTOP && 'lg:hidden',
            )}
          >
            <ProductCard product={p} lang={lang} dict={dict} />
          </li>
        ))}
        <li className="w-[74vw] max-w-[360px] shrink-0 snap-start sm:w-[42vw] lg:hidden">
          <Link
            href={href(lang, '/shop')}
            className="group flex aspect-[4/5] flex-col items-center justify-center gap-6 border border-line bg-cream text-center transition-colors duration-500 ease-out-soft hover:bg-cream"
          >
            <span
              aria-hidden
              className="flex h-28 w-20 items-center justify-center rounded-t-full border border-walnut/40 transition-colors duration-500 group-hover:border-walnut"
            >
              <ArrowRight
                strokeWidth={1}
                className="size-6 transition-transform duration-500 ease-out-soft group-hover:translate-x-1"
              />
            </span>
            <span className="font-display text-3xl font-medium">{dict.nav2.allProducts}</span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
