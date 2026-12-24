import type { Metadata } from 'next';
import { CollectionsRow } from '@/features/landing/collections-row';
import { Craft } from '@/features/landing/craft';
import { DayNight } from '@/features/landing/day-night';
import { FaqPreview } from '@/features/landing/faq-preview';
import { FeaturedProduct } from '@/features/landing/featured-product';
import { GiantLine } from '@/features/landing/giant-line';
import { GlideStrip } from '@/features/landing/glide-strip';
import { Hero } from '@/features/landing/hero';
import { ProductRail } from '@/features/landing/product-rail';
import { Services } from '@/features/landing/services';
import { ShopTheRoom } from '@/features/landing/shop-the-room';
import { Statement } from '@/features/landing/statement';
import { TrustBand } from '@/features/trust/trust-band';
import { TrustStrip } from '@/features/trust/trust-strip';
import { withSetPrices } from '@/features/catalog/listing-data';
import { getProduct, listCategories, listProducts } from '@/shared/api/server';
import { getHomeContent, withContent } from '@/shared/api/content';
import { ClientsStrip } from '@/features/showcase/clients-strip';
import { resolvePage, type PageParams } from '@/shared/lib/page-params';
import { alternates } from '@/shared/lib/site';

export const revalidate = 60;

/** Leads the featured spread (else the first product). Not the hero's lamp, nor another section's. */
const FEATURED_SLUG = 'mallow-lamp';

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { lang, dict } = await resolvePage(params);
  return {
    title: dict.seo.home,
    description: dict.brand.seoDescription,
    alternates: alternates(lang),
  };
}

/**
 * Home: shop first, story after. Hero → trust strip → every piece with its price (rail) →
 * collections → featured piece → shop the room → day/night → the making → clients → statement
 * → services → buy with confidence → FAQ. Materials lives on the story page.
 */
export default async function Home({ params }: { params: PageParams }) {
  const { lang, segment, dict: base } = await resolvePage(params);
  const [products, categories, content] = await Promise.all([
    listProducts(segment).then((list) => withSetPrices(list, segment)),
    listCategories(),
    getHomeContent(),
  ]);
  // The owner's words from the dashboard over the built-in copy (empty fields keep the copy).
  const dict = withContent(base, content, lang);
  // Collections: the owner's choice and order when set, else the catalog's; each with its
  // number of pieces (empty ones are left out).
  const chosen = content?.collections.length
    ? content.collections.flatMap((c) => {
        const category = categories.find((x) => x.slug === c.categorySlug);
        return category ? [{ category, imageUrl: c.imageUrl }] : [];
      })
    : categories.map((category) => ({ category, imageUrl: null }));
  const collections = (
    await Promise.all(
      chosen.map(async (c) => {
        const pieces = await listProducts(segment, c.category.slug);
        // A real piece from the collection is its cover when the owner has not chosen a photo.
        const cover = pieces.find((p) => p.primaryMedia)?.primaryMedia?.url ?? null;
        return { ...c, count: pieces.length, cover };
      }),
    )
  ).filter((c) => c.count > 0);
  const featured = products.find((p) => p.slug === FEATURED_SLUG) ?? products[0];
  // Its full record gives the spread a real detail photo and the owner's description.
  const featuredDetail = featured
    ? await getProduct(featured.slug, segment).catch(() => null)
    : null;
  return (
    <>
      <Hero
        lang={lang}
        dict={dict}
        products={products}
        featuredSlug={featured?.slug}
        content={content}
      />
      <TrustStrip dict={dict} icons={content?.trust.map((t) => t.icon)} />
      {/* Prices within the first two screens on a phone: visitors who came to buy see the range
          before the story. */}
      {products.length > 1 ? <ProductRail products={products} lang={lang} dict={dict} /> : null}
      <CollectionsRow lang={lang} dict={dict} collections={collections} />
      {featured ? (
        <FeaturedProduct product={featured} detail={featuredDetail} lang={lang} dict={dict} />
      ) : null}
      <ShopTheRoom products={products} lang={lang} dict={dict} />
      <DayNight dict={dict} />
      <GlideStrip products={products} lang={lang} dict={dict} />
      <Craft dict={dict} lang={lang} />
      <ClientsStrip clients={content?.clients ?? []} dict={dict} />
      <Statement dict={dict} lang={lang} products={products} />
      <Services lang={lang} dict={dict} />
      <TrustBand dict={dict} />
      <GiantLine dict={dict} />
      <FaqPreview lang={lang} dict={dict} />
    </>
  );
}
