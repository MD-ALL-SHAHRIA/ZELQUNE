import { type CallHandler, type ExecutionContext } from '@nestjs/common';
import { type Redis } from 'ioredis';
import { Readable } from 'node:stream';
import { lastValueFrom, of, throwError } from 'rxjs';
import { StorefrontRefreshInterceptor } from './storefront-refresh.interceptor';

const SECRET = 'a-secret-of-at-least-32-characters!!';

function setup() {
  const redis = {
    scanStream: jest.fn(() => Readable.from([['cache:public:/v1/catalog/products'], []])),
    del: jest.fn().mockResolvedValue(1),
  };
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(null, { status: 204 }));
  const interceptor = new StorefrontRefreshInterceptor(redis as unknown as Redis, {
    STOREFRONT_INTERNAL_URL: 'http://frontend:3100',
    REVALIDATE_SECRET: SECRET,
  });
  const send = (method: string, originalUrl: string, handler: CallHandler['handle']) =>
    lastValueFrom(
      interceptor.intercept(
        {
          getType: () => 'http',
          switchToHttp: () => ({ getRequest: () => ({ method, originalUrl }) }),
        } as unknown as ExecutionContext,
        { handle: handler },
      ),
    );
  return { redis, fetchMock, send };
}

describe('StorefrontRefreshInterceptor', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
  const ok = () => of({ ok: true });

  it('clears the shared cache, then refreshes the shop once for a burst of saves', async () => {
    const { redis, fetchMock, send } = setup();
    await send('PATCH', '/v1/admin/products/1', ok);
    await send('PUT', '/v1/admin/variants/2/price', ok);
    expect(fetchMock).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(400);
    expect(redis.del).toHaveBeenCalledWith('cache:public:/v1/catalog/products');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect((url as URL).href).toBe('http://frontend:3100/internal/refresh');
    expect(init?.headers).toEqual({ authorization: `Bearer ${SECRET}` });
  });

  it('ignores reads, private data and failed saves', async () => {
    const { fetchMock, send } = setup();
    await send('GET', '/v1/admin/products', ok);
    await send('POST', '/v1/admin/orders', ok);
    await send('PUT', '/v1/admin/product-costs/1', ok);
    await send('PUT', '/v1/admin/settings/notifications', ok);
    await expect(
      send('PATCH', '/v1/admin/products/1', () => throwError(() => new Error('no'))),
    ).rejects.toThrow('no');
    await jest.advanceTimersByTimeAsync(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a storefront that is down never fails the save', async () => {
    const { fetchMock, send } = setup();
    fetchMock.mockRejectedValue(new Error('down'));
    await expect(send('PUT', '/v1/admin/content/home', ok)).resolves.toEqual({ ok: true });
    await jest.advanceTimersByTimeAsync(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
