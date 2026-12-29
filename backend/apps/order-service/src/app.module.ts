import { Module } from '@nestjs/common';
import { ServiceClientsModule, ServiceCoreModule } from '@zelqune/common';
import { CartService } from './carts/cart.service';
import { CART_SERVICE, CheckoutService } from './checkout/checkout.service';
import { CHECKOUT_PARTICIPANTS, RpcCheckoutParticipants } from './checkout/participants';
import { PrismaSagaStore, SAGA_STORE } from './checkout/saga.store';
import { orderEnvSchema } from './config/order-env';
import { OrderEventHandlers } from './orders/order.handlers';
import { OrderRpcController } from './orders/order.rpc.controller';
import { ManualOrderService } from './orders/manual-order.service';
import { OrderService } from './orders/order.service';
import { CouponService } from './marketing/coupon.service';
import { PrismaService } from './prisma/prisma.service';
import { ReportRpcController } from './reports/report.rpc.controller';
import { ReportService } from './reports/report.service';
import {
  CheckoutSettingsRpcController,
  CheckoutSettingsService,
} from './settings/checkout-settings';
import { MineRpcController } from './orders/mine.rpc.controller';
import { PrivacyRpcController } from './privacy/privacy.rpc.controller';
import { PrivacyService } from './privacy/privacy.service';
import { QuoteRpcController } from './quotes/quote.rpc.controller';
import { QuoteService } from './quotes/quote.service';

@Module({
  imports: [
    ServiceCoreModule.forRoot({
      name: 'order-service',
      prisma: PrismaService,
      envSchema: orderEnvSchema,
    }),
    ServiceClientsModule,
  ],
  controllers: [
    OrderRpcController,
    QuoteRpcController,
    PrivacyRpcController,
    MineRpcController,
    ReportRpcController,
    CheckoutSettingsRpcController,
  ],
  providers: [
    CartService,
    { provide: CART_SERVICE, useExisting: CartService },
    { provide: CHECKOUT_PARTICIPANTS, useClass: RpcCheckoutParticipants },
    { provide: SAGA_STORE, useClass: PrismaSagaStore },
    CheckoutService,
    OrderService,
    ManualOrderService,
    OrderEventHandlers,
    QuoteService,
    PrivacyService,
    ReportService,
    CouponService,
    CheckoutSettingsService,
  ],
})
export class AppModule {}
