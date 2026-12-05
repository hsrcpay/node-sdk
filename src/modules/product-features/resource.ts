import { Resource } from "../../core/resource";
import type { MutationOptions, RequestOptions } from "../../core/schemas";
import {
  ListProductFeaturesParamsSchema,
  ProductFeatureSchema,
  RemoveProductFeatureParamsSchema,
  SetProductFeatureParamsSchema,
  type ListProductFeaturesParams,
  type ProductFeature,
  type RemoveProductFeatureParams,
  type SetProductFeatureParams,
} from "./schemas";

/**
 * Features of one product (`/v1/products/:id/features`). The product id identifies the account, so `account_id`
 * is optional and only needed to name another account explicitly.
 */
export class ProductFeaturesResource extends Resource {
  /** Product-level values and per-price overrides, in one list. */
  list(productId: string, params: ListProductFeaturesParams = {}, options: RequestOptions = {}): Promise<ProductFeature[]> {
    const id = this.id(productId, "productId");
    const query = this.input(ListProductFeaturesParamsSchema, params, "products.features.list params");
    return this.http.data({ method: "GET", path: `/v1/products/${id}/features`, query, ...options }, ProductFeatureSchema.array());
  }

  /** Attaches the feature to the product, or updates its value. Pass `price_id` to set an override for one price. */
  set(productId: string, featureId: string, params: SetProductFeatureParams, options: MutationOptions = {}): Promise<ProductFeature> {
    const path = `/v1/products/${this.id(productId, "productId")}/features/${this.id(featureId, "featureId")}`;
    const { account_id, ...body } = this.input(SetProductFeatureParamsSchema, params, "products.features.set params");
    return this.http.data({ method: "PUT", path, query: { account_id }, body, ...options }, ProductFeatureSchema);
  }

  /** Detaches the feature from the product, or from one price when `price_id` is given. */
  remove(productId: string, featureId: string, params: RemoveProductFeatureParams = {}, options: RequestOptions = {}): Promise<void> {
    const path = `/v1/products/${this.id(productId, "productId")}/features/${this.id(featureId, "featureId")}`;
    const query = this.input(RemoveProductFeatureParamsSchema, params, "products.features.remove params");
    return this.http.data({ method: "DELETE", path, query, ...options });
  }
}
