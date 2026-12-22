import { productImages } from '@/features/catalog/product-images';
import { getProduct } from '@/shared/api/server';
import { photoAsJpeg } from '@/shared/lib/photo-jpeg';

/** Shown for a product that is gone or has no photo, so an email never has a broken picture. */
const FALLBACK = '/images/own/ember-night.webp';

/**
 * `/email/products/<slug>.jpg`: a product's first photo for order emails. JPEG, because some email
 * apps cannot show the WebP the shop stores.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const slug = /^([a-z0-9-]{1,120})\.jpg$/.exec((await params).file)?.[1];
  if (!slug) return new Response(null, { status: 404 });
  const product = await getProduct(slug, 'base').catch(() => null);
  const src = product && productImages(product.media, product.nameEn, 'en', slug)[0]?.src;
  const jpeg = (src && (await photoAsJpeg(src, 640))) || (await photoAsJpeg(FALLBACK, 640));
  if (!jpeg) return new Response(null, { status: 503 });
  return new Response(jpeg.bytes, { headers: { 'content-type': jpeg.type } });
}
