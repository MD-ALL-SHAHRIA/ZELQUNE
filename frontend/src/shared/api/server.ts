import 'server-only';
import { createApiClient } from '@zelqune/api-client';
import { env } from '@/config/env';
import {
  type ActiveSale,
  ApiError,
  type Category,
  type District,
  ok,
  type ProductDetail,
} from '@/shared/api/types';
import { isExperimentKey, type PriceSegment } from '@/shared/lib/visitor';

/**
 * Catalog pages are ISR: data is refetched at most every minute, so a sale or a price change
 * from the dashboard shows within a minute (checkout always prices live).
 */
export const REVALIDATE_SECONDS = 60;

/** Server-side API base: the internal URL (API_URL) when set, else the public one. */
export const SERVER_API_URL = process.env.API_URL || env.NEXT_PUBLIC_API_URL;

const api = createApiClient(SERVER_API_URL, {
  fetch: (request) => fetch(request, { next: { revalidate: REVALIDATE_SECONDS } }),
});

const priceQuery = (segment: PriceSegment) => (isExperimentKey(segment) ? { p: segment } : {});

export async function getProduct(slug: string, segment: PriceSegment) {
  try {
    return ok(
      await api.GET('/v1/catalog/products/{slug}', {
        params: { path: { slug }, query: priceQuery(segment) },
      }),
    ) satisfies ProductDetail;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function listProducts(segment: PriceSegment, category?: string) {
  const page = ok(
    await api.GET('/v1/catalog/products', {
      params: { query: { ...priceQuery(segment), ...(category ? { category } : {}), limit: 50 } },
    }),
  );
  return page.items;
}

/** Sections with something to buy: an empty one stays off the menu until its first product. */
export async function listCategories(): Promise<Category[]> {
  const categories = ok(await api.GET('/v1/catalog/categories')).items;
  const filled = await Promise.all(
    categories.map((c) =>
      listProducts('base', c.slug).then(
        (products) => products.length > 0,
        () => true,
      ),
    ),
  );
  return categories.filter((_, i) => filled[i]);
}

export async function listDistricts(): Promise<District[]> {
  return ok(await api.GET('/v1/shipping/districts')).items;
}

/** The flash or seasonal sale running now, or null (also when the backend is unreachable). */
export async function getActiveSale(): Promise<ActiveSale | null> {
  try {
    return ok(await api.GET('/v1/catalog/sale')).sale;
  } catch {
    return null;
  }
}
