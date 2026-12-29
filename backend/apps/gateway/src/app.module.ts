import { APP_INTERCEPTOR } from '@nestjs/core';
import { Module } from '@nestjs/common';
import {
  AppConfigModule,
  createLoggerModule,
  HealthModule,
  IdempotencyModule,
  RedisIdempotencyStore,
  ZOD_PROVIDERS,
  ServiceRegistry,
  ServiceClientsModule,
} from '@zelqune/common';
import { type Redis } from 'ioredis';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { StorefrontRefreshInterceptor } from './cache/storefront-refresh.interceptor';
import { CatalogModule } from './catalog/catalog.module';
import { ContentModule } from './content/content.module';
import { ShopModule } from './shop/shop.module';
import { gatewayEnvSchema } from './config/gateway-env';
import { gatewayProbes } from './health/gateway-probes';
import { REDIS, RedisModule } from './redis/redis.module';
import { ThrottlingModule } from './throttling/throttling.module';

@Module({
  imports: [
    AppConfigModule.forRoot(gatewayEnvSchema),
    createLoggerModule('gateway'),
    RedisModule,
    ServiceClientsModule,
    // Throttling first so floods are rejected before token verification.
    ThrottlingModule,
    AuthModule,
    CatalogModule,
    ContentModule,
    ShopModule,
    AdminModule,
    IdempotencyModule.forRoot({
      inject: [REDIS],
      store: (redis: Redis) => new RedisIdempotencyStore(redis),
    }),
    HealthModule.forRoot({
      inject: [REDIS, ServiceRegistry],
      probes: gatewayProbes,
    }),
  ],
  providers: [
    ...ZOD_PROVIDERS,
    { provide: APP_INTERCEPTOR, useClass: StorefrontRefreshInterceptor },
  ],
})
export class AppModule {}
