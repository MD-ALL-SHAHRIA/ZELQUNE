import { UpdateCategoryDto, UpdateProductDto } from './admin.dto';

/** PATCH bodies must pass through only what the client sent: defaults here overwrite data. */
describe('admin update DTOs', () => {
  it('a product PATCH keeps only the fields sent', () => {
    expect(UpdateProductDto.schema.parse({ leadTimeDays: 5, leadTimeMinDays: 3 })).toEqual({
      leadTimeDays: 5,
      leadTimeMinDays: 3,
    });
  });

  it('a category PATCH keeps only the fields sent', () => {
    expect(UpdateCategoryDto.schema.parse({ nameEn: 'Lamps' })).toEqual({ nameEn: 'Lamps' });
  });
});
