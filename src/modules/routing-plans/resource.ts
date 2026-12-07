import { Resource } from "../../core/resource";
import type { Page, RequestOptions } from "../../core/schemas";
import {
  ListRoutingPlansParamsSchema,
  RetrieveRoutingPlanParamsSchema,
  RoutingPlanSchema,
  type ListRoutingPlansParams,
  type RetrieveRoutingPlanParams,
  type RoutingPlan,
} from "./schemas";

/** Routing decisions of payments. `include_charges` and `include_payment` add the charges and the payment to each plan. */
export class RoutingPlansResource extends Resource {
  /** `account_id` is a query parameter; omit it with an API key. */
  list(params: ListRoutingPlansParams = {}, options: RequestOptions = {}): Promise<Page<RoutingPlan>> {
    const query = this.input(ListRoutingPlansParamsSchema, params, "routingPlans.list params");
    return this.http.page({ method: "GET", path: "/v1/routing-plans", query, ...options }, RoutingPlanSchema);
  }

  retrieve(routingPlanId: string, params: RetrieveRoutingPlanParams = {}, options: RequestOptions = {}): Promise<RoutingPlan> {
    const query = this.input(RetrieveRoutingPlanParamsSchema, params, "routingPlans.retrieve params");
    const path = `/v1/routing-plans/${this.id(routingPlanId, "routingPlanId")}`;
    return this.http.data({ method: "GET", path, query, ...options }, RoutingPlanSchema);
  }
}
