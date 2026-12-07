import { Resource } from "../../core/resource";
import type { Query } from "../../core/http";
import type { Page, RequestOptions } from "../../core/schemas";
import {
  ListPaymentProvidersParamsSchema,
  PaymentProviderSchema,
  RetrievePaymentProviderParamsSchema,
  type ListPaymentProvidersParams,
  type PaymentProvider,
  type RetrievePaymentProviderParams,
} from "./schemas";

/**
 * `sandbox_mode=false` means production only, so it is sent as a string: the HTTP client drops a boolean `false`.
 */
const catalogQuery = <T extends { sandbox_mode?: boolean | undefined }>({ sandbox_mode, ...rest }: T): Query => ({
  ...(rest as Query),
  sandbox_mode: sandbox_mode === undefined ? undefined : String(sandbox_mode),
});

/**
 * The read-only provider catalog. Each entry lists the credentials and options a connection needs and the methods
 * the provider supports. Connect a provider with `paymentProviderConfigs.create`.
 */
export class PaymentProvidersResource extends Resource {
  /** One page of the catalog, ordered by name. */
  list(params: ListPaymentProvidersParams = {}, options: RequestOptions = {}): Promise<Page<PaymentProvider>> {
    const query = catalogQuery(this.input(ListPaymentProvidersParamsSchema, params, "paymentProviders.list params"));
    return this.http.page({ method: "GET", path: "/v1/payment-providers", query, ...options }, PaymentProviderSchema);
  }

  /** One provider by its identifier, for example `stripe`. */
  retrieve(
    identifier: string,
    params: RetrievePaymentProviderParams = {},
    options: RequestOptions = {},
  ): Promise<PaymentProvider> {
    const path = `/v1/payment-providers/${this.id(identifier, "identifier")}`;
    const query = catalogQuery(this.input(RetrievePaymentProviderParamsSchema, params, "paymentProviders.retrieve params"));
    return this.http.data({ method: "GET", path, query, ...options }, PaymentProviderSchema);
  }
}
