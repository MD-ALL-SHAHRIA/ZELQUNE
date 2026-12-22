import { describe, expect, it } from 'vitest';
import { en } from '@/i18n/dictionaries/en';
import { breadcrumbJsonLd } from './json-ld';
import { categorySeo, productTitle } from './seo';

describe('search titles', () => {
  it('says what a product is when the dashboard only has the filler title', () => {
    expect(productTitle(en, 'Ember Lamp', 'lighting', 'Ember Lamp | Zelqune')).toBe(
      'Ember Lamp · Table lamp price in Bangladesh · Zelqune',
    );
  });

  it('keeps a title the owner wrote', () => {
    expect(productTitle(en, 'Ember Lamp', 'lighting', 'My title')).toBe('My title');
  });

  it('falls back to the name for a collection without search copy', () => {
    expect(categorySeo(en, 'toys')).toBeNull();
    expect(productTitle(en, 'Robot', 'toys', null)).toBe('Robot · Zelqune');
  });

  it('numbers breadcrumbs from 1', () => {
    expect(breadcrumbJsonLd([{ name: 'Shop', url: 'https://x/en/shop' }]).itemListElement).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Shop', item: 'https://x/en/shop' },
    ]);
  });
});
