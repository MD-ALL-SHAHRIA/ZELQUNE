import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  type CostRates,
  type ProductCostList,
  RPC_PATTERNS,
  type RpcRequest,
  type SetVariantCostInput,
} from '@zelqune/contracts';
import { CostService } from './cost.service';

const C = RPC_PATTERNS.catalog.admin;

@Controller()
export class CostRpcController {
  constructor(private readonly costs: CostService) {}

  @MessagePattern(C.listProductCosts)
  list(): Promise<ProductCostList> {
    return this.costs.list();
  }

  @MessagePattern(C.setCostRates)
  setRates(@Payload() req: RpcRequest<CostRates>) {
    return this.costs.setRates(req.data);
  }

  @MessagePattern(C.setVariantCost)
  setVariant(@Payload() req: RpcRequest<SetVariantCostInput>) {
    return this.costs.setVariantCost(req.data);
  }
}
