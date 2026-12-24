import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const consent = vi.hoisted(() => ({ marketing: false }));
vi.mock('@/config/env', () => ({ env: { NEXT_PUBLIC_META_PIXEL_ID: '123' } }));
vi.mock('@/features/consent/consent-store', () => ({ readConsent: () => consent }));
const { pixel } = await import('./analytics');

describe('Meta Pixel', () => {
  beforeEach(() => vi.stubGlobal('window', {}));
  afterEach(() => vi.unstubAllGlobals());

  it('does nothing without marketing consent', () => {
    consent.marketing = false;
    pixel('PageView');
    expect(window.fbq).toBeUndefined();
  });

  it('keeps events that come before the script, after a single init', () => {
    consent.marketing = true;
    pixel('PageView');
    pixel('AddToCart', { value: 2499, currency: 'BDT' });
    expect(window.fbq?.queue).toEqual([
      ['set', 'autoConfig', false, '123'],
      ['init', '123'],
      ['track', 'PageView', undefined],
      ['track', 'AddToCart', { value: 2499, currency: 'BDT' }],
    ]);
  });
});
