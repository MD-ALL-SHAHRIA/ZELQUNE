import Image from 'next/image';
import { cn } from '@/shared/lib/cn';

/** Product slug -> its first catalog photo, for the cart and checkout lines. */
export type ProductPhotos = Record<string, string>;

export function productPhotos(
  products: { slug: string; primaryMedia: { url: string } | null }[],
): ProductPhotos {
  return Object.fromEntries(
    products.flatMap((p) => (p.primaryMedia ? [[p.slug, p.primaryMedia.url]] : [])),
  );
}

/** The ordered piece in the brand's arch; a plain sand arch when it has no photo. */
export function LinePhoto({
  photos,
  slug,
  sizes,
  className,
}: {
  photos: ProductPhotos;
  slug: string | null | undefined;
  sizes: string;
  className?: string;
}) {
  const src = slug ? photos[slug] : undefined;
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-t-full bg-sand', className)}>
      {src ? <Image src={src} alt="" fill sizes={sizes} className="object-cover" /> : null}
    </div>
  );
}
