import { z } from "zod";
import { Resource } from "../../core/resource";
import type { HttpClient } from "../../core/http";
import type { RequestOptions } from "../../core/schemas";
import {
  ListPaymentProviderMethodsParamsSchema,
  ListPaymentProvidersParamsSchema,
  PaymentProviderMethodSchema,
  PaymentProviderSchema,
  RetrievePaymentProviderMethodParamsSchema,
  type ListPaymentProviderMethodsParams,
  type ListPaymentProvidersParams,
  type PaymentProvider,
  type PaymentProviderMethod,
  type RetrievePaymentProviderMethodParams,
} from "./schemas";

/** Method templates of the provider catalog (`/v1/payment-provider-methods`). Not nested under a provider path. */
export class PaymentProviderMethodsResource extends Resource {
  /** Not paginated: the whole filtered list comes back in one response. */
  list(params: ListPaymentProviderMethodsParams = {}, options: RequestOptions = {}): Promise<PaymentProviderMethod[]> {
    const query = this.input(ListPaymentProviderMethodsParamsSchema, params, "paymentProviders.methods.list params");
    return this.http.data(
      { method: "GET", path: "/v1/payment-provider-methods", query, ...options },
      z.array(PaymentProviderMethodSchema),
    );
  }

  retrieve(
    methodId: string,
    params: RetrievePaymentProviderMethodParams = {},
    options: RequestOptions = {},
  ): Promise<PaymentProviderMethod> {
    const query = this.input(RetrievePaymentProviderMethodParamsSchema, params, "paymentProviders.methods.retrieve params");
    const path = `/v1/payment-provider-methods/${this.id(methodId, "methodId")}`;
    return this.http.data({ method: "GET", path, query, ...options }, PaymentProviderMethodSchema);
  }
}

/**
 * Payment provider catalog. Create and update are reserved to the system actor and are not exposed.
 * Method templates are available as `paymentProviders.methods`.
 */
export class PaymentProvidersResource extends Resource {
  readonly methods: PaymentProviderMethodsResource;

  constructor(http: HttpClient) {
    super(http);
    this.methods = new PaymentProviderMethodsResource(http);
  }

  /** Not paginated: the whole catalog comes back in one response. */
  list(params: ListPaymentProvidersParams = {}, options: RequestOptions = {}): Promise<PaymentProvider[]> {
    const query = this.input(ListPaymentProvidersParamsSchema, params, "paymentProviders.list params");
    return this.http.data({ method: "GET", path: "/v1/payment-providers", query, ...options }, z.array(PaymentProviderSchema));
  }

  retrieve(providerId: string, options: RequestOptions = {}): Promise<PaymentProvider> {
    const path = `/v1/payment-providers/${this.id(providerId, "providerId")}`;
    return this.http.data({ method: "GET", path, ...options }, PaymentProviderSchema);
  }
}
