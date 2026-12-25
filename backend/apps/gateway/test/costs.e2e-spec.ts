import { RPC_PATTERNS } from '@zelqune/contracts';
import request from 'supertest';
import { createGatewayHarness, type GatewayHarness } from './helpers';

const ADMIN_ID = '9d1f6c2e-3b4a-4c5d-8e7f-6a5b4c3d2e1f';
const VARIANT = '3e9a3d6b-0c5d-4f68-9d8b-5c4a3f4e5d6b';
const PRODUCT = '0b6f0a3e-7f2a-4c35-9a5e-2f1d0c1b2a3e';
const C = RPC_PATTERNS.catalog.admin;

const product = {
  id: PRODUCT,
  slug: 'mallow-lamp',
  nameBn: 'ম্যালো',
  nameEn: 'Mallow Lamp',
  descriptionBn: null,
  descriptionEn: null,
  saleMode: 'MADE_TO_ORDER',
  leadTimeDays: 5,
  leadTimeMinDays: 3,
  status: 'ACTIVE',
  seoTitleBn: null,
  seoTitleEn: null,
  seoDescriptionBn: null,
  seoDescriptionEn: null,
  categoryIds: [],
  publishedAt: null,
  updatedAt: '2026-12-25T00:00:00.000Z',
  media: [],
  variants: [
    {
      id: VARIANT,
      sku: 'MALLOW-SAND',
      options: {},
      isActive: true,
      position: 0,
      weightGrams: null,
      widthMm: null,
      heightMm: null,
      depthMm: null,
      packageLengthMm: null,
      packageWidthMm: null,
      packageHeightMm: null,
      packageWeightGrams: null,
      costPaisa: 90_000,
      basePrice: { amountPaisa: 249_900, compareAtPaisa: null },
      experiments: [],
    },
  ],
};

describe('product costs are the owner’s only (e2e, services mocked)', () => {
  let h: GatewayHarness;
  const token: Record<'OWNER' | 'STAFF' | 'CUSTOMER', string> = {
    OWNER: '',
    STAFF: '',
    CUSTOMER: '',
  };

  beforeAll(async () => {
    h = await createGatewayHarness();
    for (const role of ['OWNER', 'STAFF', 'CUSTOMER'] as const)
      token[role] = await h.signAccessToken({ sub: ADMIN_ID, role });
  });
  afterAll(async () => {
    await h.app.close();
  });
  beforeEach(() => {
    for (const c of Object.values(h.clients)) c.send.mockReset();
  });

  const call = (method: 'get' | 'put', path: string, role?: keyof typeof token) => {
    const req = request(h.app.getHttpServer())[method](path);
    return role ? req.set('Authorization', `Bearer ${token[role]}`) : req;
  };

  it('answers nobody else, on every route', async () => {
    const routes = [
      ['get', '/v1/admin/product-costs'],
      ['put', '/v1/admin/product-costs/rates'],
      ['put', `/v1/admin/product-costs/${VARIANT}`],
    ] as const;
    for (const [method, path] of routes) {
      await call(method, path).expect(401);
      await call(method, path, 'STAFF').expect(403);
      await call(method, path, 'CUSTOMER').expect(403);
    }
    expect(h.clients.catalog.send).not.toHaveBeenCalled();
  });

  it('the owner saves the parts of a cost', async () => {
    h.clients.catalog.send.mockResolvedValue({ costPaisa: 90_000 });
    await call('put', `/v1/admin/product-costs/${VARIANT}`, 'OWNER')
      .send({ filamentGrams: 400, printMinutes: 600 })
      .expect(200, { costPaisa: 90_000 });
    expect(h.clients.catalog.send).toHaveBeenCalledWith(
      C.setVariantCost,
      expect.objectContaining({
        variantId: VARIANT,
        parts: expect.objectContaining({ filamentGrams: 400, labourPaisa: 0 }) as unknown,
      }),
    );
  });

  it('"rates" is its own route, not a product id', async () => {
    h.clients.catalog.send.mockResolvedValue({ updated: 2 });
    const rates = { filamentPerKgPaisa: 150_000, printHourPaisa: 1_000, failedPrintPercent: 5 };
    await call('put', '/v1/admin/product-costs/rates', 'OWNER')
      .send(rates)
      .expect(200, { updated: 2 });
    expect(h.clients.catalog.send).toHaveBeenCalledWith(C.setCostRates, rates);
  });

  it('staff open the product without its cost; the owner sees it', async () => {
    h.clients.catalog.send.mockResolvedValue(product);
    const costFor = async (role: 'OWNER' | 'STAFF') =>
      (
        (await call('get', `/v1/admin/products/${PRODUCT}`, role).expect(200)).body as {
          variants: { costPaisa: number | null }[];
        }
      ).variants[0].costPaisa;
    expect(await costFor('OWNER')).toBe(90_000);
    expect(await costFor('STAFF')).toBeNull();
  });

  it('a cost sent with other finish details is ignored', async () => {
    h.clients.catalog.send.mockResolvedValue({ id: VARIANT });
    await call('put', `/v1/admin/products/${PRODUCT}/variants/MALLOW-SAND`, 'STAFF')
      .send({ options: {}, costPaisa: 1 })
      .expect(200);
    const [, sent] = h.clients.catalog.send.mock.calls[0] as [string, Record<string, unknown>];
    expect(sent).not.toHaveProperty('costPaisa');
  });
});
