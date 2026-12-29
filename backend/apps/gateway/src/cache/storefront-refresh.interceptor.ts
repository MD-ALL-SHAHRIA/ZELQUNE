import {
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  Logger,
  type NestInterceptor,
  type OnModuleDestroy,
} from '@nestjs/common';
import { APP_CONFIG } from '@zelqune/common';
import { type Request } from 'express';
import { type Redis } from 'ioredis';
import { type Observable, tap } from 'rxjs';
import { type GatewayEnv } from '../config/gateway-env';
import { REDIS } from '../redis/redis.module';
import { PUBLIC_CACHE_PREFIX } from './public-cache.interceptor';

/** Dashboard writes that change what customers see. */
const SHOP_WRITES =
  /^\/v1\/admin\/(products|variants|media|categories|promotions|content|settings\/(payments|checkout|shipping))(\/|\?|$)/;
/** One save in the dashboard is often several requests: refresh once, after the last. */
const SETTLE_MS = 300;

type Config = Pick<GatewayEnv, 'STOREFRONT_INTERNAL_URL' | 'REVALIDATE_SECRET'>;

/**
 * After a dashboard write that customers can see, clears the shared public cache and asks the
 * storefront to drop its cached pages, so the change is there on the next visit. Runs after the
 * answer and never fails the save: without it the pages still renew within their 60 s window.
 */
@Injectable()
export class StorefrontRefreshInterceptor implements NestInterceptor, OnModuleDestroy {
  private readonly logger = new Logger(StorefrontRefreshInterceptor.name);
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(APP_CONFIG) private readonly config: Config,
  ) {}

  onModuleDestroy(): void {
    clearTimeout(this.timer);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request>();
    if (req.method === 'GET' || !SHOP_WRITES.test(req.originalUrl)) return next.handle();
    return next.handle().pipe(tap({ complete: () => this.schedule() }));
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.refresh(), SETTLE_MS);
  }

  private async refresh(): Promise<void> {
    try {
      // Data first: pages rebuilt from the old data would be stale again.
      for await (const keys of this.redis.scanStream({ match: `${PUBLIC_CACHE_PREFIX}*` })) {
        if ((keys as string[]).length) await this.redis.del(...(keys as string[]));
      }
      const { STOREFRONT_INTERNAL_URL: url, REVALIDATE_SECRET: secret } = this.config;
      if (!url || !secret) return;
      const res = await fetch(new URL('/internal/refresh', url), {
        method: 'POST',
        headers: { authorization: `Bearer ${secret}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`storefront answered ${res.status}`);
    } catch (err) {
      this.logger.warn({ err }, 'Storefront not refreshed; its pages renew within a minute');
    }
  }
}
