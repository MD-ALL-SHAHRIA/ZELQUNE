import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOOK_COVERS } from './product-book';
import { PRODUCT_CARE } from './product-care';

const file = (path: string) => existsSync(join(process.cwd(), 'public', path));

describe('product books and care', () => {
  it.each(Object.keys(BOOK_COVERS))('%s has its book, its cover and its care advice', (slug) => {
    expect(file(`books/${slug}.pdf`)).toBe(true);
    expect(file(`images/books/${slug}.webp`)).toBe(true);
    expect(PRODUCT_CARE[slug]?.en.length).toBeGreaterThan(2);
  });

  it('says the same things in both languages', () => {
    for (const { en, bn } of Object.values(PRODUCT_CARE)) expect(bn).toHaveLength(en.length);
  });
});
