import { describe, expect, it } from 'vitest';
import { homeLink } from './home-url';

const page = new URL('https://zelqune.com/en/products/ember-lamp');
const android = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/140.0 Mobile Safari/537.36';

describe('homeLink', () => {
  it('gives iPhones the USDZ file at its real size', () => {
    expect(homeLink('ember-lamp', 'Ember Lamp', page, 'iPhone', true)).toMatch(
      /^https:\/\/zelqune\.com\/ar\/ember-lamp\.usdz\?v=\d+#allowsContentScaling=0$/,
    );
  });

  it('hands Android to Scene Viewer, with this page to come back to', () => {
    const link = homeLink('ember-lamp', 'Drape & Tulip', page, android, false)!;
    const ask = new URLSearchParams(link.slice(link.indexOf('?') + 1, link.indexOf('#')));
    expect(ask.get('file')).toMatch(/^https:\/\/zelqune\.com\/ar\/ember-lamp\.glb/);
    expect(ask.get('resizable')).toBe('false');
    expect(ask.get('title')).toBe('Drape & Tulip');
    expect(link).toContain(`S.browser_fallback_url=${encodeURIComponent(page.toString())};`);
  });

  it('stays away on computers and in browsers inside other apps', () => {
    expect(homeLink('a', 'A', page, 'Mozilla/5.0 (Macintosh) Chrome/140', false)).toBeNull();
    expect(homeLink('a', 'A', page, `${android} [FBAN/EMA;FBAV/400]`, false)).toBeNull();
  });
});
