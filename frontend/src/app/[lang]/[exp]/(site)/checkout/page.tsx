import type { Metadata } from 'next';
import { CheckoutForm } from '@/features/checkout/checkout-form';
import { productPhotos } from '@/features/cart/line-photo';
import { listDistricts, listProducts } from '@/shared/api/server';
import { resolvePage, type PageParams } from '@/shared/lib/page-params';
import { alternates } from '@/shared/lib/site';
import { Container, Heading } from '@/shared/ui/typography';

export const revalidate = 300;

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { lang, dict } = await resolvePage(params);
  return {
    title: `${dict.checkout.heading} · ${dict.brand.name}`,
    description: dict.brand.seoDescription,
    alternates: alternates(lang, '/checkout'),
    robots: { index: false },
  };
}

export default async function CheckoutPage({ params }: { params: PageParams }) {
  const { lang, segment, dict } = await resolvePage(params);
  const [districts, products] = await Promise.all([
    listDistricts(),
    listProducts(segment).catch(() => []),
  ]);
  return (
    <Container className="py-8 sm:py-16" data-checkout="">
      <Heading as="h1" level="h1" className="mb-8 sm:mb-12">
        {dict.checkout.heading}
      </Heading>
      <CheckoutForm
        lang={lang}
        districts={districts}
        copy={{
          photos: productPhotos(products),
          checkout: dict.checkout,
          ui: dict.ui,
          cart: dict.cart,
          products: dict.products,
          product: dict.product,
          offers: dict.offers,
        }}
      />
    </Container>
  );
}
