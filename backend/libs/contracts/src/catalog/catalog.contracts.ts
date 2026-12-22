import { z } from 'zod';

export const SALE_MODES = ['IN_STOCK', 'MADE_TO_ORDER', 'PRE_ORDER'] as const;
export const saleModeSchema = z.enum(SALE_MODES);
export type SaleMode = z.infer<typeof saleModeSchema>;

export const PRODUCT_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export const productStatusSchema = z.enum(PRODUCT_STATUSES);
export type ProductStatus = z.infer<typeof productStatusSchema>;

export const EXPERIMENT_KEYS = ['a', 'b'] as const;
export const experimentKeySchema = z.enum(EXPERIMENT_KEYS);
export type ExperimentKey = z.infer<typeof experimentKeySchema>;

/** Money is always integer paisa (৳3,490 = 349000). */
export const paisaSchema = z.number().int().nonnegative().meta({ example: 349000 });

const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase letters, digits and single dashes');

// ---------- Public read models ----------

export const resolvedPriceSchema = z.object({
  amountPaisa: paisaSchema,
  compareAtPaisa: paisaSchema.nullable(),
  currency: z.literal('BDT'),
  /** Set when the price came from a price experiment (?p=a|b). */
  experimentKey: experimentKeySchema.nullable(),
  /** Set while a sale (promotion) lowers this price; amountPaisa is then the sale price. */
  sale: z
    .object({
      promotionId: z.uuid(),
      nameEn: z.string(),
      nameBn: z.string(),
      endsAt: z.string(),
      flash: z.boolean(),
      /** The price before the sale. */
      regularPaisa: paisaSchema,
    })
    .nullable()
    .optional(),
});
export type ResolvedPrice = z.infer<typeof resolvedPriceSchema>;

export const categorySchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  slug: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  position: z.number().int(),
});
export type CategoryView = z.infer<typeof categorySchema>;

export const mediaSchema = z.object({
  id: z.uuid(),
  url: z.string(),
  mimeType: z.string(),
  altBn: z.string().nullable(),
  altEn: z.string().nullable(),
  position: z.number().int(),
  variantId: z.uuid().nullable(),
});
export type MediaView = z.infer<typeof mediaSchema>;

export const dimensionsSchema = z.object({
  widthMm: z.number().int().positive().nullable(),
  heightMm: z.number().int().positive().nullable(),
  depthMm: z.number().int().positive().nullable(),
});

export const variantSchema = z.object({
  id: z.uuid(),
  sku: z.string(),
  options: z.record(z.string(), z.string()).meta({ example: { finish: 'WALNUT' } }),
  weightGrams: z.number().int().positive().nullable(),
  dimensions: dimensionsSchema,
  position: z.number().int(),
  price: resolvedPriceSchema.nullable(),
});
export type VariantView = z.infer<typeof variantSchema>;

export const productSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  saleMode: saleModeSchema,
  leadTimeDays: z.number().int().nonnegative().nullable(),
  /** Shortest making time when it is a range ("3–5 days"); null = `leadTimeDays` alone. */
  leadTimeMinDays: z.number().int().nonnegative().nullable(),
  /** Lowest resolved price across active variants. */
  fromPrice: resolvedPriceSchema.nullable(),
  primaryMedia: mediaSchema.nullable(),
});
export type ProductSummary = z.infer<typeof productSummarySchema>;

export const productDetailSchema = productSummarySchema.extend({
  descriptionBn: z.string().nullable(),
  descriptionEn: z.string().nullable(),
  seo: z.object({
    titleBn: z.string().nullable(),
    titleEn: z.string().nullable(),
    descriptionBn: z.string().nullable(),
    descriptionEn: z.string().nullable(),
  }),
  categories: z.array(categorySchema.pick({ id: true, slug: true, nameBn: true, nameEn: true })),
  variants: z.array(variantSchema),
  media: z.array(mediaSchema),
});
export type ProductDetail = z.infer<typeof productDetailSchema>;

export const productListQuerySchema = z.object({
  category: slugSchema.optional(),
  saleMode: saleModeSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** Price experiment bucket; unknown values are ignored. */
  p: z.string().max(8).optional(),
});
export type ProductListQuery = z.output<typeof productListQuerySchema>;

export const productDetailQuerySchema = productListQuerySchema.pick({ p: true });

export const productListResponseSchema = z.object({
  items: z.array(productSummarySchema),
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
});
export type ProductListResponse = z.infer<typeof productListResponseSchema>;

export const categoryListResponseSchema = z.object({ items: z.array(categorySchema) });

// ---------- Admin write inputs (TCP use-cases now; gateway routes in step 1.3) ----------

const textBn = z.string().trim().min(1).max(200);
const longText = z.string().trim().max(10_000);

export const createCategoryInputSchema = z.object({
  slug: slugSchema,
  nameBn: textBn,
  nameEn: textBn,
  parentId: z.uuid().nullable().default(null),
  position: z.number().int().default(0),
});
export type CreateCategoryInput = z.input<typeof createCategoryInputSchema>;

/**
 * Product fields without defaults. Updates use these as they are (partial): a field that is not
 * sent stays as it is. Defaults belong only to create; inside `.partial()` they would fill every
 * missing field and wipe it (categories, descriptions, SEO) on each partial save.
 */
export const productChangesSchema = z.object({
  slug: slugSchema,
  nameBn: textBn,
  nameEn: textBn,
  descriptionBn: longText.nullable(),
  descriptionEn: longText.nullable(),
  saleMode: saleModeSchema,
  leadTimeDays: z.number().int().nonnegative().max(365).nullable(),
  /** Shortest making time when it is a range; must not be above `leadTimeDays`. */
  leadTimeMinDays: z.number().int().nonnegative().max(365).nullable(),
  seoTitleBn: z.string().max(70).nullable(),
  seoTitleEn: z.string().max(70).nullable(),
  seoDescriptionBn: z.string().max(160).nullable(),
  seoDescriptionEn: z.string().max(160).nullable(),
  categoryIds: z.array(z.uuid()),
});

export const createProductInputSchema = productChangesSchema.extend({
  descriptionBn: productChangesSchema.shape.descriptionBn.default(null),
  descriptionEn: productChangesSchema.shape.descriptionEn.default(null),
  leadTimeDays: productChangesSchema.shape.leadTimeDays.default(null),
  leadTimeMinDays: productChangesSchema.shape.leadTimeMinDays.default(null),
  seoTitleBn: productChangesSchema.shape.seoTitleBn.default(null),
  seoTitleEn: productChangesSchema.shape.seoTitleEn.default(null),
  seoDescriptionBn: productChangesSchema.shape.seoDescriptionBn.default(null),
  seoDescriptionEn: productChangesSchema.shape.seoDescriptionEn.default(null),
  categoryIds: productChangesSchema.shape.categoryIds.default([]),
});
export type CreateProductInput = z.input<typeof createProductInputSchema>;

export const updateProductInputSchema = z.object({
  productId: z.uuid(),
  changes: productChangesSchema.partial().refine((c) => Object.keys(c).length > 0, 'No changes'),
});
export type UpdateProductInput = z.input<typeof updateProductInputSchema>;

export const productIdInputSchema = z.object({ productId: z.uuid() });

export const upsertVariantInputSchema = z.object({
  productId: z.uuid(),
  sku: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Z0-9-]+$/),
  options: z.record(z.string(), z.string()).default({}),
  weightGrams: z.number().int().positive().nullable().default(null),
  widthMm: z.number().int().positive().nullable().default(null),
  heightMm: z.number().int().positive().nullable().default(null),
  depthMm: z.number().int().positive().nullable().default(null),
  position: z.number().int().default(0),
  isActive: z.boolean().default(true),
  /** Shipping: packaged size/weight (separate from the product's own dimensions). */
  packageLengthMm: z.number().int().positive().nullable().default(null),
  packageWidthMm: z.number().int().positive().nullable().default(null),
  packageHeightMm: z.number().int().positive().nullable().default(null),
  packageWeightGrams: z.number().int().positive().nullable().default(null),
  /** Unit cost (materials + labour) for profit and loss; left unchanged when omitted. */
  costPaisa: paisaSchema.nullable().optional(),
});
export type UpsertVariantInput = z.input<typeof upsertVariantInputSchema>;

/** Only RETAIL exists in M1; the field is here so M2 price lists need no contract change. */
export const PRICE_LISTS = ['RETAIL'] as const;
export const priceListIdSchema = z.enum(PRICE_LISTS);
export const RETAIL_PRICE_LIST = 'RETAIL';

export const setBasePriceInputSchema = z
  .object({
    variantId: z.uuid(),
    priceListId: priceListIdSchema.default('RETAIL'),
    amountPaisa: paisaSchema,
    compareAtPaisa: paisaSchema.nullable().default(null),
  })
  .refine((v) => v.compareAtPaisa === null || v.compareAtPaisa > v.amountPaisa, {
    message: 'compareAtPaisa must be greater than amountPaisa',
    path: ['compareAtPaisa'],
  });
export type SetBasePriceInput = z.input<typeof setBasePriceInputSchema>;

export const setExperimentPriceInputSchema = z.object({
  variantId: z.uuid(),
  key: experimentKeySchema,
  amountPaisa: paisaSchema,
  active: z.boolean().default(true),
});
export type SetExperimentPriceInput = z.input<typeof setExperimentPriceInputSchema>;

export const MEDIA_MIME_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'image/avif'] as const;
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

export const requestMediaUploadInputSchema = z.object({
  productId: z.uuid(),
  variantId: z.uuid().nullable().default(null),
  mimeType: z.enum(MEDIA_MIME_TYPES),
  bytes: z.number().int().positive().max(MAX_MEDIA_BYTES),
  altBn: z.string().max(200).nullable().default(null),
  altEn: z.string().max(200).nullable().default(null),
  position: z.number().int().default(0),
});
export type RequestMediaUploadInput = z.input<typeof requestMediaUploadInputSchema>;

export interface MediaUploadTicket {
  mediaId: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

export const confirmMediaUploadInputSchema = z.object({ mediaId: z.uuid() });

export interface ResolvePriceRpcRequest {
  variantIds: string[];
  p?: string;
}
export type ResolvePriceRpcResponse = Record<string, ResolvedPrice | null>;

/** Everything order-service needs to price and snapshot a cart line (one RPC per cart). */
export const checkoutSnapshotRequestSchema = z.object({
  variantIds: z.array(z.uuid()).min(1).max(100),
  p: z.string().max(8).optional(),
});
export type CheckoutSnapshotRequest = z.input<typeof checkoutSnapshotRequestSchema>;

export interface VariantCheckoutSnapshot {
  variantId: string;
  productId: string;
  productSlug: string;
  sku: string;
  nameBn: string;
  nameEn: string;
  options: Record<string, string>;
  saleMode: SaleMode;
  leadTimeDays: number | null;
  packageWeightGrams: number | null;
  packageLengthMm: number | null;
  packageWidthMm: number | null;
  packageHeightMm: number | null;
  price: ResolvedPrice | null;
}
/** variantId -> snapshot; missing = not sellable (unknown, inactive, unpublished). */
export type CheckoutSnapshotResponse = Record<string, VariantCheckoutSnapshot>;

// ---------- Admin read models and extra inputs (step 1.3) ----------

export const adminVariantSchema = z.object({
  id: z.uuid(),
  sku: z.string(),
  options: z.record(z.string(), z.string()),
  isActive: z.boolean(),
  position: z.number().int(),
  weightGrams: z.number().int().nullable(),
  widthMm: z.number().int().nullable(),
  heightMm: z.number().int().nullable(),
  depthMm: z.number().int().nullable(),
  packageLengthMm: z.number().int().nullable(),
  packageWidthMm: z.number().int().nullable(),
  packageHeightMm: z.number().int().nullable(),
  packageWeightGrams: z.number().int().nullable(),
  costPaisa: paisaSchema.nullable(),
  /** Current RETAIL base price. */
  basePrice: z
    .object({ amountPaisa: paisaSchema, compareAtPaisa: paisaSchema.nullable() })
    .nullable(),
  experiments: z.array(
    z.object({ key: experimentKeySchema, amountPaisa: paisaSchema, active: z.boolean() }),
  ),
});

export const adminMediaSchema = mediaSchema.extend({
  status: z.enum(['PENDING', 'READY']),
  bytes: z.number().int(),
});

export const adminProductSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  nameBn: z.string(),
  nameEn: z.string(),
  descriptionBn: z.string().nullable(),
  descriptionEn: z.string().nullable(),
  saleMode: saleModeSchema,
  leadTimeDays: z.number().int().nullable(),
  leadTimeMinDays: z.number().int().nullable(),
  status: productStatusSchema,
  seoTitleBn: z.string().nullable(),
  seoTitleEn: z.string().nullable(),
  seoDescriptionBn: z.string().nullable(),
  seoDescriptionEn: z.string().nullable(),
  categoryIds: z.array(z.uuid()),
  publishedAt: z.string().nullable(),
  updatedAt: z.string(),
  variants: z.array(adminVariantSchema),
  media: z.array(adminMediaSchema),
});
export type AdminProduct = z.infer<typeof adminProductSchema>;

export const adminProductListQuerySchema = z.object({
  status: productStatusSchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type AdminProductListQuery = z.output<typeof adminProductListQuerySchema>;

export const adminProductListSchema = z.object({
  items: z.array(
    adminProductSchema
      .omit({ variants: true, media: true })
      .extend({ variantCount: z.number().int() }),
  ),
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
});
export type AdminProductList = z.infer<typeof adminProductListSchema>;

export const adminCategorySchema = categorySchema.extend({ isActive: z.boolean() });

/** Category fields without defaults (see productChangesSchema): updates send only what changes. */
export const categoryChangesSchema = z.object({
  slug: slugSchema,
  nameBn: textBn,
  nameEn: textBn,
  parentId: z.uuid().nullable(),
  position: z.number().int(),
  isActive: z.boolean(),
});

export const updateCategoryInputSchema = z.object({
  categoryId: z.uuid(),
  changes: categoryChangesSchema.partial().refine((c) => Object.keys(c).length > 0, 'No changes'),
});
export type UpdateCategoryInput = z.input<typeof updateCategoryInputSchema>;

export const mediaIdInputSchema = z.object({ mediaId: z.uuid() });
