import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { createZodDto, ServiceRegistry, ZodResponse } from '@zelqune/common';
import {
  costPartsSchema,
  costRatesSchema,
  paisaSchema,
  type ProductCostList,
  productCostListSchema,
  RPC_PATTERNS,
} from '@zelqune/contracts';
import { z } from 'zod';
import { Roles } from '../auth/guards';
import { IdParamDto } from './admin.dto';

const C = RPC_PATTERNS.catalog.admin;

class ProductCostListDto extends createZodDto(productCostListSchema) {}
class CostRatesDto extends createZodDto(costRatesSchema) {}
class CostPartsDto extends createZodDto(costPartsSchema) {}
class RatesSavedDto extends createZodDto(z.object({ updated: z.number().int() })) {}
class UnitCostDto extends createZodDto(z.object({ costPaisa: paisaSchema.nullable() })) {}

/** What each piece costs to make. OWNER only: never shown to staff or customers. */
@ApiTags('admin: product costs')
@ApiBearerAuth()
@Roles('OWNER')
@Controller('admin/product-costs')
export class AdminCostsController {
  constructor(private readonly services: ServiceRegistry) {}

  @Get()
  @ApiOperation({ summary: 'Price, unit cost and its parts for every finish, plus shared rates.' })
  @ZodResponse({ type: ProductCostListDto })
  list() {
    return this.services.get('catalog').send<ProductCostList>(C.listProductCosts, {});
  }

  @Put('rates')
  @ApiOperation({ summary: 'Save the shared rates and recalculate costs entered in parts.' })
  @ZodResponse({ type: RatesSavedDto })
  setRates(@Body() body: CostRatesDto) {
    return this.services.get('catalog').send<{ updated: number }>(C.setCostRates, body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Save what one finish is made of (all zero clears its cost).' })
  @ZodResponse({ type: UnitCostDto })
  setCost(@Param() { id }: IdParamDto, @Body() body: CostPartsDto) {
    return this.services
      .get('catalog')
      .send<{ costPaisa: number | null }>(C.setVariantCost, { variantId: id, parts: body });
  }
}
