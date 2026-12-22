import { type ProductDetail } from '@/shared/api/types';

const AVAILABILITY: Record<ProductDetail['saleMode'], string> = {
  IN_STOCK: 'https://schema.org/InStock',
  PRE_ORDER: 'https://schema.org/PreOrder',
  MADE_TO_ORDER: 'https://schema.org/MadeToOrder',
};

/** schema.org Product; a pre-order is never marked InStock. */
export function productJsonLd(
  product: ProductDetail,
  name: string,
  description: string,
  url: string,
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    description,
    brand: { '@type': 'Brand', name: 'Zelqune' },
    ...(product.media.length ? { image: product.media.map((m) => m.url) } : {}),
    offers: product.variants
      .filter((v) => v.price)
      .map((v) => ({
        '@type': 'Offer',
        sku: v.sku,
        url,
        priceCurrency: 'BDT',
        price: ((v.price?.amountPaisa ?? 0) / 100).toFixed(2),
        availability: AVAILABILITY[product.saleMode],
      })),
  };
}

/** schema.org BreadcrumbList: Google shows it instead of the bare address. */
export function breadcrumbJsonLd(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** JSON for a <script> tag: `<` escaped so content can never close the tag. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** schema.org Organization + WebSite for every page; contact details only once they are real. */
export function siteJsonLd(url: string, name: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'OnlineStore',
        '@id': `${url}/#org`,
        name,
        alternateName: ['ZELQUNE', new URL(url).host],
        url,
        logo: `${url}/icon-512.png`,
        description,
        areaServed: 'BD',
      },
      {
        '@type': 'WebSite',
        '@id': `${url}/#site`,
        name,
        alternateName: ['ZELQUNE', new URL(url).host],
        url,
        description,
        publisher: { '@id': `${url}/#org` },
        inLanguage: ['en', 'bn'],
      },
    ],
  };
}
