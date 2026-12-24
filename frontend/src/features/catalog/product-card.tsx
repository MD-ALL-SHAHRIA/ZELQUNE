import Image from 'next/image';
import Link from 'next/link';
import { type Locale } from '@/i18n/config';
import { type Dictionary } from '@/i18n/dictionaries/en';
import { fill, formatNumber, formatTaka } from '@/i18n/format';
import { type ProductDetail, type ProductSummary } from '@/shared/api/types';
import { cn } from '@/shared/lib/cn';
import { href } from '@/shared/lib/site';
import { finishColor } from './finishes';
import { productImages } from './product-images';
import { productName } from './product-copy';
import { PriceTag, priceCopy } from '@/features/offers/price-tag';
import { CopyText } from '@/shared/ui/copy-text';
import { SaleBadge, saleBadgeText } from './sale-badge';

const DEFAULT_SIZES = '(min-width: 1024px) 31vw, 48vw';

/**
 * Product tile in the RH / Ferm Living manner: a large image on a soft neutral field (the second
 * photo fades in on hover), the sale-mode badge, name, price and the finish swatches. A size
 * container: in a narrow column (two-up on phones) the price sits under the name.
 */
export function ProductCard({
  product,
  lang,
  dict,
  finishes = [],
  hoverMedia = null,
  priority = false,
  sizes = DEFAULT_SIZES,
  headingLevel = 'h3',
}: {
  product: ProductSummary & { singleFromPaisa?: number };
  lang: Locale;
  dict: Dictionary;
  /** Finish option values (e.g. WALNUT, NATURAL); swatches are shown when known. */
  finishes?: string[];
  /** The second catalog photo, faded in on hover (listings pass it; rails may not). */
  hoverMedia?: ProductDetail['media'][number] | null;
  priority?: boolean;
  sizes?: string;
  /** h2 where the cards sit directly under the page h1 (listings), else h3. */
  headingLevel?: 'h2' | 'h3';
}) {
  const Title = headingLevel;
  const name = productName(product, lang, dict);
  const [first, second] = productImages(
    [product.primaryMedia, hoverMedia].filter((m) => m != null),
    name,
    lang,
    product.slug,
  );
  return (
    <Link
      href={href(lang, `/products/${product.slug}`)}
      className="group @container block focus-visible:outline-offset-4"
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-sand shadow-[0_0_0_0_transparent] transition-[transform,box-shadow] duration-700 ease-out-soft group-hover:-translate-y-1.5 group-hover:shadow-[0_36px_60px_-34px_rgba(227,168,87,0.6)] motion-reduce:transform-none">
        {first ? (
          <Image
            src={first.src}
            alt={first.alt}
            fill
            preload={priority}
            sizes={sizes}
            // Catalog photos are composed 4:5 for this frame, so they fill it edge to edge.
            className={cn(
              'object-cover transition duration-[1.2s] ease-out-soft group-hover:scale-[1.045]',
              second && 'group-hover:opacity-0',
            )}
          />
        ) : null}
        {second ? (
          <Image
            src={second.src}
            alt=""
            fill
            sizes={sizes}
            className="object-cover opacity-0 transition-opacity duration-700 ease-out-soft group-hover:opacity-100"
          />
        ) : null}
        {/* Two-up on phones the badge would cover the piece: it sits under the price instead. */}
        <div className="absolute left-3 top-3 right-3 hidden @[15rem]:block">
          <SaleBadge
            dict={dict}
            lang={lang}
            saleMode={product.saleMode}
            leadTimeDays={product.leadTimeDays}
            leadTimeMinDays={product.leadTimeMinDays}
            marked={false}
          />
        </div>
      </div>
      <div className="mt-3 space-y-2 @[15rem]:mt-5 @[15rem]:space-y-2.5">
        <div className="flex flex-col gap-1 @[15rem]:flex-row @[15rem]:items-baseline @[15rem]:justify-between @[15rem]:gap-4">
          <Title className="font-display text-[1.15rem] font-medium @[15rem]:text-[1.45rem] leading-tight underline-offset-[5px] decoration-1 group-hover:underline [:lang(bn)_&]:text-base @[15rem]:[:lang(bn)_&]:text-lg [:lang(bn)_&]:font-normal">
            {name}
          </Title>
          {product.fromPrice ? (
            <div className="shrink-0">
              {/* Several finishes can be priced differently: the card shows the lowest. */}
              <PriceTag
                price={product.fromPrice}
                lang={lang}
                copy={priceCopy(dict)}
                from={finishes.length > 1}
              />
            </div>
          ) : null}
        </div>
        <p className="text-xs text-stone @[15rem]:hidden">
          <CopyText>
            {saleBadgeText(
              dict,
              lang,
              product.saleMode,
              product.leadTimeDays,
              product.leadTimeMinDays,
            )}
          </CopyText>
        </p>
        {product.singleFromPaisa ? (
          <p className="text-xs text-stone">
            {fill(dict.listing.singleFrom, { price: formatTaka(product.singleFromPaisa, lang) })}
          </p>
        ) : null}
        {finishes.length ? (
          <div className="flex items-center gap-2.5 text-xs text-stone">
            <span className="flex -space-x-0.5" aria-hidden>
              {finishes.map((f) => (
                <span
                  key={f}
                  title={dict.product.variants[f] ?? f}
                  className="size-3.5 rounded-full border border-paper ring-1 ring-ink/15"
                  style={{ background: finishColor(f) }}
                />
              ))}
            </span>
            <span>
              {finishes.length > 1
                ? fill(dict.listing.finishes, { n: formatNumber(finishes.length, lang) })
                : (dict.product.variants[finishes[0] ?? ''] ?? finishes[0])}
            </span>
          </div>
        ) : null}
      </div>
    </Link>
  );
}
