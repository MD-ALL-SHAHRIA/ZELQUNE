import { createProductInputSchema, updateProductInputSchema } from './catalog.contracts';

const productId = '0b6a1d3e-2f9b-4c1a-9f5e-7d2c8a4b6e10';

describe('product inputs', () => {
  it('an update changes only the fields it sends (no defaults fill the rest)', () => {
    const { changes } = updateProductInputSchema.parse({
      productId,
      changes: { leadTimeDays: 5, leadTimeMinDays: 3 },
    });
    // Before the fix, categoryIds: [] and null descriptions/SEO were added here and wiped them.
    expect(changes).toEqual({ leadTimeDays: 5, leadTimeMinDays: 3 });
  });

  it('an update can still clear a field on purpose', () => {
    const { changes } = updateProductInputSchema.parse({
      productId,
      changes: { descriptionEn: null, categoryIds: [] },
    });
    expect(changes).toEqual({ descriptionEn: null, categoryIds: [] });
  });

  it('create keeps its defaults', () => {
    const input = createProductInputSchema.parse({
      slug: 'ember-lamp',
      nameBn: 'এম্বার ল্যাম্প',
      nameEn: 'Ember Lamp',
      saleMode: 'MADE_TO_ORDER',
    });
    expect(input).toMatchObject({
      descriptionEn: null,
      leadTimeDays: null,
      leadTimeMinDays: null,
      seoTitleEn: null,
      categoryIds: [],
    });
  });
});
