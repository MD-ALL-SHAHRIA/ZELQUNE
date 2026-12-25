import { type Request } from 'express';

const PRIVATE = /^(::ffff:)?(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/;
const SHOP_READS = /^\/v1\/(catalog|content|shipping\/districts)(\/|\?|$)/;

/**
 * A page of the shop being rendered on our own server: it reads public shop data straight over the
 * private network. All those reads share one address, so the per-visitor limit would stop the
 * whole shop when it is busy.
 *
 * Everyone else reaches the gateway through the reverse proxy, which always sets
 * X-Forwarded-For (a visitor can add to it, never remove it), and the gateway publishes no port.
 * Without a trusted proxy (development) nothing is exempt.
 */
export function isShopServerRead(
  req: Pick<Request, 'method' | 'originalUrl' | 'headers' | 'socket'>,
  behindProxy: boolean,
): boolean {
  return (
    behindProxy &&
    req.method === 'GET' &&
    req.headers['x-forwarded-for'] === undefined &&
    req.headers.authorization === undefined &&
    PRIVATE.test(req.socket.remoteAddress ?? '') &&
    SHOP_READS.test(req.originalUrl)
  );
}
