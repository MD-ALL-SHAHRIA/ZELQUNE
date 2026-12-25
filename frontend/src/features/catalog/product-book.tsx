import { BookOpen } from 'lucide-react';
import Image from 'next/image';

/** Cover widths at 480 px high. The books are `public/books/{slug}.pdf`; they carry no prices. */
export const BOOK_COVERS: Record<string, number> = {
  'mallow-lamp': 480,
  'velora-lamp': 719,
  'velora-mini-lamp': 352,
  'arbora-lamp': 281,
  'ember-lamp': 360,
  'fairy-tree-planter': 366,
  'drape-tulip-planter-duo': 338,
  'spiral-tide-planter-pair': 480,
  'crescent-planter-set': 240,
  'desk-organizer': 681,
  'ghost-pen-cup': 390,
};

/** The piece's own little book (a PDF): nothing but the cover loads until it is opened. */
export function ProductBook({
  slug,
  title,
  note,
  open,
}: {
  slug: string;
  title: string;
  note: string;
  open: string;
}) {
  const width = BOOK_COVERS[slug];
  if (!width) return null;
  return (
    <a
      href={`/books/${slug}.pdf`}
      target="_blank"
      rel="noopener"
      className="group mb-8 flex items-center gap-5 border border-line p-4 transition-colors hover:border-walnut sm:gap-7 sm:p-5"
    >
      <span className="flex w-28 shrink-0 justify-center sm:w-36">
        <Image
          src={`/images/books/${slug}.webp`}
          alt=""
          width={width}
          height={480}
          sizes="144px"
          className="h-auto max-h-36 w-auto max-w-full shadow-lg transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transform-none"
        />
      </span>
      <span className="min-w-0 space-y-1.5">
        <span className="block text-balance font-display text-xl font-medium sm:text-2xl">
          {title}
        </span>
        <span className="block text-pretty text-sm text-stone">{note}</span>
        <span className="flex items-center gap-2 pt-1.5 text-sm font-medium underline underline-offset-4">
          <BookOpen aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
          {open}
        </span>
      </span>
    </a>
  );
}
