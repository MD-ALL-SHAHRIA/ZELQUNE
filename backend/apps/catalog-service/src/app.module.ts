import { Module } from '@nestjs/common';
import { ServiceCoreModule } from '@zelqune/common';
import { CatalogAdminRpcController } from './admin/catalog-admin.rpc.controller';
import { CatalogAdminQueries } from './admin/catalog-admin.queries';
import { CatalogAdminService } from './admin/catalog-admin.service';
import { CatalogRepository } from './catalog/catalog.repository';
import { CatalogRpcController } from './catalog/catalog.rpc.controller';
import { PublicCatalogService } from './catalog/public-catalog.service';
import { catalogEnvSchema } from './config/catalog-env';
import { ContentRpcController } from './content/content.rpc.controller';
import { ContentService } from './content/content.service';
import { CostRpcController } from './costs/cost.rpc.controller';
import { CostService } from './costs/cost.service';
import { PrismaService } from './prisma/prisma.service';
import { PromotionRpcController } from './promotions/promotion.rpc.controller';
import { PromotionService } from './promotions/promotion.service';
import { StorageModule } from './storage/storage.module';

@Module({
  imports: [
    ServiceCoreModule.forRoot({
      name: 'catalog-service',
      prisma: PrismaService,
      envSchema: catalogEnvSchema,
    }),
    StorageModule,
  ],
  controllers: [
    CatalogRpcController,
    CatalogAdminRpcController,
    ContentRpcController,
    PromotionRpcController,
    CostRpcController,
  ],
  providers: [
    CatalogRepository,
    PublicCatalogService,
    CatalogAdminService,
    CatalogAdminQueries,
    ContentService,
    PromotionService,
    CostService,
  ],
})
export class AppModule {}
