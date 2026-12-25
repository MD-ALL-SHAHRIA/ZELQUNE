import { isShopServerRead } from './shop-server';

type Req = Parameters<typeof isShopServerRead>[0];
const req = (over: { method?: string; url?: string; from?: string; headers?: object } = {}) =>
  ({
    method: over.method ?? 'GET',
    originalUrl: over.url ?? '/v1/catalog/products?limit=50',
    headers: over.headers ?? {},
    socket: { remoteAddress: over.from ?? '::ffff:172.18.0.7' },
  }) as unknown as Req;

describe('isShopServerRead', () => {
  it('is true for public shop data read over the private network', () => {
    for (const url of [
      '/v1/catalog/products/mallow-lamp',
      '/v1/content/home',
      '/v1/shipping/districts',
    ])
      expect(isShopServerRead(req({ url }), true)).toBe(true);
  });

  it.each([
    ['a visitor through the proxy', { headers: { 'x-forwarded-for': '203.0.113.9' } }],
    ['a visitor sending an empty address', { headers: { 'x-forwarded-for': '' } }],
    ['a public address', { from: '203.0.113.9' }],
    ['a change', { method: 'POST' }],
    ['a signed-in request', { headers: { authorization: 'Bearer x' } }],
    ['sign-in', { url: '/v1/admin/auth/me' }],
    ['a look-alike path', { url: '/v1/catalogue' }],
  ])('is false for %s', (_name, over) => {
    expect(isShopServerRead(req(over), true)).toBe(false);
  });

  it('exempts nothing without a trusted proxy', () => {
    expect(isShopServerRead(req(), false)).toBe(false);
  });
});
