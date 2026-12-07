import { z } from "zod";
import { Resource } from "../../core/resource";
import type { HttpClient } from "../../core/http";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreatePaymentProviderConfigFeeRuleParamsSchema,
  CreatePaymentProviderConfigParamsSchema,
  GetPaymentProviderConfigRoutingParamsSchema,
  ListPaymentProviderConfigsParamsSchema,
  PaymentProviderConfigFeeRuleOptionsSchema,
  PaymentProviderConfigFeeRuleViewSchema,
  PaymentProviderConfigRoutingSchema,
  PaymentProviderConfigSchema,
  UpdatePaymentProviderConfigFeeRuleParamsSchema,
  UpdatePaymentProviderConfigParamsSchema,
  type CreatePaymentProviderConfigFeeRuleParams,
  type CreatePaymentProviderConfigParams,
  type GetPaymentProviderConfigRoutingParams,
  type ListPaymentProviderConfigsParams,
  type PaymentProviderConfig,
  type PaymentProviderConfigFeeRuleOptions,
  type PaymentProviderConfigFeeRuleView,
  type PaymentProviderConfigRouting,
  type UpdatePaymentProviderConfigFeeRuleParams,
  type UpdatePaymentProviderConfigParams,
} from "./schemas";

/**
 * Fee rules of one config. The config id identifies the account, so no `account_id` here.
 * Writes are live mode only: sandbox keys get 403.
 */
export class PaymentProviderConfigFeeRulesResource extends Resource {
  private path(configId: string, ruleId?: string): string {
    const base = `/v1/payment-provider-configs/${this.id(configId, "configId")}/fee-rules`;
    return ruleId === undefined ? base : `${base}/${this.id(ruleId, "ruleId")}`;
  }

  /** Every rule of the config, not paginated: any method first, then by installments, card origin and currency. */
  list(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfigFeeRuleView[]> {
    return this.http.data({ method: "GET", path: this.path(configId), ...options }, z.array(PaymentProviderConfigFeeRuleViewSchema));
  }

  create(
    configId: string,
    params: CreatePaymentProviderConfigFeeRuleParams,
    options: MutationOptions = {},
  ): Promise<PaymentProviderConfigFeeRuleView> {
    const path = this.path(configId);
    const body = this.input(CreatePaymentProviderConfigFeeRuleParamsSchema, params, "paymentProviderConfigs.feeRules.create params");
    return this.http.data({ method: "POST", path, body, ...options }, PaymentProviderConfigFeeRuleViewSchema);
  }

  /** PUT, but every field is optional: fields left out keep their value. */
  update(
    configId: string,
    ruleId: string,
    params: UpdatePaymentProviderConfigFeeRuleParams,
    options: MutationOptions = {},
  ): Promise<PaymentProviderConfigFeeRuleView> {
    const path = this.path(configId, ruleId);
    const body = this.input(UpdatePaymentProviderConfigFeeRuleParamsSchema, params, "paymentProviderConfigs.feeRules.update params");
    return this.http.data({ method: "PUT", path, body, ...options }, PaymentProviderConfigFeeRuleViewSchema);
  }

  /** Resolves `true` on success. */
  delete(configId: string, ruleId: string, options: RequestOptions = {}): Promise<boolean> {
    return this.http.data({ method: "DELETE", path: this.path(configId, ruleId), ...options }, z.boolean());
  }

  /** What a rule of this config can match: the allowed methods, card origins, currencies and the percent range. */
  options(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfigFeeRuleOptions> {
    return this.http.data(
      { method: "GET", path: `${this.path(configId)}/options`, ...options },
      PaymentProviderConfigFeeRuleOptionsSchema,
    );
  }
}

/**
 * The account's connections to payment providers. Fee rules are `feeRules`.
 * Writes are live mode only: sandbox keys (`sk_test_`) can read configs, but create, update and delete answer 403.
 */
export class PaymentProviderConfigsResource extends Resource {
  readonly feeRules: PaymentProviderConfigFeeRulesResource;

  constructor(http: HttpClient) {
    super(http);
    this.feeRules = new PaymentProviderConfigFeeRulesResource(http);
  }

  /** `account_id` is a query parameter; omit it with an API key. */
  list(params: ListPaymentProviderConfigsParams = {}, options: RequestOptions = {}): Promise<Page<PaymentProviderConfig>> {
    const query = this.input(ListPaymentProviderConfigsParamsSchema, params, "paymentProviderConfigs.list params");
    return this.http.page({ method: "GET", path: "/v1/payment-provider-configs", query, ...options }, PaymentProviderConfigSchema);
  }

  /** `account_id` is required here and goes in the query, not the body. */
  create(params: CreatePaymentProviderConfigParams, options: MutationOptions = {}): Promise<PaymentProviderConfig> {
    const { account_id, ...body } = this.input(CreatePaymentProviderConfigParamsSchema, params, "paymentProviderConfigs.create params");
    return this.http.data(
      { method: "POST", path: "/v1/payment-provider-configs", query: { account_id }, body, ...options },
      PaymentProviderConfigSchema,
    );
  }

  /** With its `fee_rules`. The config id identifies the account; there is no `account_id` parameter. */
  retrieve(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfig> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    return this.http.data({ method: "GET", path, ...options }, PaymentProviderConfigSchema);
  }

  /** PUT, but every field is optional: fields left out keep their value. */
  update(configId: string, params: UpdatePaymentProviderConfigParams, options: MutationOptions = {}): Promise<PaymentProviderConfig> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    const body = this.input(UpdatePaymentProviderConfigParamsSchema, params, "paymentProviderConfigs.update params");
    return this.http.data({ method: "PUT", path, body, ...options }, PaymentProviderConfigSchema);
  }

  /** Soft delete; charges keep pointing to the config. Resolves `true` on success. */
  delete(configId: string, options: RequestOptions = {}): Promise<boolean> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    return this.http.data({ method: "DELETE", path, ...options }, z.boolean());
  }

  /** The rules of the active routing policy that list the config. `account_id` is a query parameter. */
  routing(
    configId: string,
    params: GetPaymentProviderConfigRoutingParams = {},
    options: RequestOptions = {},
  ): Promise<PaymentProviderConfigRouting> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/routing`;
    const query = this.input(GetPaymentProviderConfigRoutingParamsSchema, params, "paymentProviderConfigs.routing params");
    return this.http.data({ method: "GET", path, query, ...options }, PaymentProviderConfigRoutingSchema);
  }
}
