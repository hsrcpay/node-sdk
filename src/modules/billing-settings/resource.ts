import { Resource } from "../../core/resource";
import type { MutationOptions, RequestOptions } from "../../core/schemas";
import {
  BillingSettingsSchema,
  RetrieveBillingSettingsParamsSchema,
  UpdateBillingSettingsParamsSchema,
  type BillingSettings,
  type RetrieveBillingSettingsParams,
  type UpdateBillingSettingsParams,
} from "./schemas";

export class BillingSettingsResource extends Resource {
  /** `account_id` is a query parameter; omit it with an API key. */
  retrieve(params: RetrieveBillingSettingsParams = {}, options: RequestOptions = {}): Promise<BillingSettings> {
    const query = this.input(RetrieveBillingSettingsParamsSchema, params, "billingSettings.retrieve params");
    return this.http.data({ method: "GET", path: "/v1/billing/settings", query, ...options }, BillingSettingsSchema);
  }

  /**
   * Partial update; returns the full settings after the change. Omitted sections are kept, but the API resets the
   * fields left out of a sent section to their defaults, so send each changed section in full.
   */
  update(params: UpdateBillingSettingsParams, options: MutationOptions = {}): Promise<BillingSettings> {
    const { account_id, ...body } = this.input(UpdateBillingSettingsParamsSchema, params, "billingSettings.update params");
    return this.http.data(
      { method: "PATCH", path: "/v1/billing/settings", query: { account_id }, body, ...options },
      BillingSettingsSchema,
    );
  }
}
