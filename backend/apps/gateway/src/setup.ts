import { type INestApplication, RequestMethod } from '@nestjs/common';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import {
  CART_TOKEN_HEADER,
  configureHttpApp,
  finalizeOpenApiDocument,
  IDEMPOTENCY_HEADER,
  REQUEST_ID_HEADER,
} from '@zelqune/common';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { type GatewayEnv } from './config/gateway-env';
import { TURNSTILE_HEADER } from './turnstile/turnstile';

export const API_PREFIX = 'v1';

/** Everything main.ts applies, shared with e2e tests. */
export function setupGateway(
  app: INestApplication,
  config: Pick<GatewayEnv, 'CORS_ORIGINS' | 'TRUST_PROXY'> & Partial<Pick<GatewayEnv, 'API_DOCS'>>,
): void {
  // Correct client IPs (rate limits, session metadata) behind the reverse proxy.
  (app as NestExpressApplication).set('trust proxy', config.TRUST_PROXY);
  // Security headers (nosniff, HSTS, frame/referrer policy, no x-powered-by). CSP is off: the API
  // serves JSON, and Swagger UI at /docs needs inline scripts.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cookieParser());
  configureHttpApp(app);
  app.setGlobalPrefix(API_PREFIX, { exclude: [{ path: 'health', method: RequestMethod.GET }] });
  app.enableCors({
    origin: config.CORS_ORIGINS,
    credentials: true,
    // Browsers ask permission before each kind of request; remember the answer (saves a round trip).
    maxAge: 7200,
    exposedHeaders: [REQUEST_ID_HEADER, 'idempotency-replayed'],
    // The storefront calls the gateway from the browser, so its cart and Turnstile headers
    // must pass the preflight.
    allowedHeaders: [
      'content-type',
      'authorization',
      REQUEST_ID_HEADER,
      IDEMPOTENCY_HEADER,
      CART_TOKEN_HEADER,
      TURNSTILE_HEADER,
    ],
  });

  // UI at /docs, spec at /docs-json. Off in production (it lists every admin route); `pnpm
  // gen:api` builds the spec with a script, not this route.
  if (config.API_DOCS ?? true) {
    SwaggerModule.setup('docs', app, createOpenApiDocument(app), { jsonDocumentUrl: 'docs-json' });
  }
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Zelqune API')
      .setDescription('Public REST API (gateway). Money values are integer paisa.')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build(),
  );
  return finalizeOpenApiDocument(document);
}
