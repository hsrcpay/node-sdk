import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreateFeatureParamsSchema,
  FeatureScopeParamsSchema,
  FeatureSchema,
  ListFeaturesParamsSchema,
  UpdateFeatureParamsSchema,
  type CreateFeatureParams,
  type Feature,
  type FeatureScopeParams,
  type ListFeaturesParams,
  type UpdateFeatureParams,
} from "./schemas";

/** Account features, the units that entitlements, product features and grants refer to. Archived features produce no entitlements. */
export class FeaturesResource extends Resource {
  /** `account_id` is sent as a query parameter; omit it with an API key. */
  create(params: CreateFeatureParams, options: MutationOptions = {}): Promise<Feature> {
    const { account_id, ...body } = this.input(CreateFeatureParamsSchema, params, "features.create params");
    return this.http.data({ method: "POST", path: "/v1/features", query: { account_id }, body, ...options }, FeatureSchema);
  }

  /** Archived features are listed only with `status: "archived"`. */
  list(params: ListFeaturesParams = {}, options: RequestOptions = {}): Promise<Page<Feature>> {
    const query = this.input(ListFeaturesParamsSchema, params, "features.list params");
    return this.http.page({ method: "GET", path: "/v1/features", query, ...options }, FeatureSchema);
  }

  retrieve(featureId: string, params: FeatureScopeParams = {}, options: RequestOptions = {}): Promise<Feature> {
    const id = this.id(featureId, "featureId");
    const query = this.input(FeatureScopeParamsSchema, params, "features.retrieve params");
    return this.http.data({ method: "GET", path: `/v1/features/${id}`, query, ...options }, FeatureSchema);
  }

  update(featureId: string, params: UpdateFeatureParams, options: MutationOptions = {}): Promise<Feature> {
    const id = this.id(featureId, "featureId");
    const { account_id, ...body } = this.input(UpdateFeatureParamsSchema, params, "features.update params");
    return this.http.data({ method: "PATCH", path: `/v1/features/${id}`, query: { account_id }, body, ...options }, FeatureSchema);
  }

  /** Retires the feature. Features are never deleted; archiving an archived feature succeeds. */
  archive(featureId: string, params: FeatureScopeParams = {}, options: MutationOptions = {}): Promise<Feature> {
    const id = this.id(featureId, "featureId");
    const query = this.input(FeatureScopeParamsSchema, params, "features.archive params");
    return this.http.data({ method: "POST", path: `/v1/features/${id}/archive`, query, ...options }, FeatureSchema);
  }
}
