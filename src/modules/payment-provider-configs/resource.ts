import { z } from "zod";
import { Resource } from "../../core/resource";
import type { HttpClient } from "../../core/http";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreatePaymentProviderConfigParamsSchema,
  DeleteAcknowledgementSchema,
  ListPaymentProviderConfigsParamsSchema,
  PaymentProviderConfigFeeInputSchema,
  PaymentProviderConfigFeeSchema,
  PaymentProviderConfigRoutingRuleParamsSchema,
  PaymentProviderConfigRoutingRuleSchema,
  PaymentProviderConfigSchema,
  UpdatePaymentProviderConfigFeeParamsSchema,
  UpdatePaymentProviderConfigParamsSchema,
  type CreatePaymentProviderConfigParams,
  type DeleteAcknowledgement,
  type ListPaymentProviderConfigsParams,
  type PaymentProviderConfig,
  type PaymentProviderConfigFee,
  type PaymentProviderConfigFeeInput,
  type PaymentProviderConfigRoutingRule,
  type PaymentProviderConfigRoutingRuleParams,
  type UpdatePaymentProviderConfigFeeParams,
  type UpdatePaymentProviderConfigParams,
} from "./schemas";

/** Fee rows of one config. The config id identifies the account, so no `account_id` here. */
export class PaymentProviderConfigFeesResource extends Resource {
  list(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfigFee[]> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/fees`;
    return this.http.data({ method: "GET", path, ...options }, z.array(PaymentProviderConfigFeeSchema));
  }

  create(configId: string, params: PaymentProviderConfigFeeInput, options: MutationOptions = {}): Promise<PaymentProviderConfigFee> {
    const id = this.id(configId, "configId");
    const body = this.input(PaymentProviderConfigFeeInputSchema, params, "paymentProviderConfigs.fees.create params");
    return this.http.data(
      { method: "POST", path: `/v1/payment-provider-configs/${id}/fees`, body, ...options },
      PaymentProviderConfigFeeSchema,
    );
  }

  update(
    configId: string,
    feeId: string,
    params: UpdatePaymentProviderConfigFeeParams,
    options: MutationOptions = {},
  ): Promise<PaymentProviderConfigFee> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/fees/${this.id(feeId, "feeId")}`;
    const body = this.input(UpdatePaymentProviderConfigFeeParamsSchema, params, "paymentProviderConfigs.fees.update params");
    return this.http.data({ method: "PATCH", path, body, ...options }, PaymentProviderConfigFeeSchema);
  }

  delete(configId: string, feeId: string, options: RequestOptions = {}): Promise<DeleteAcknowledgement> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/fees/${this.id(feeId, "feeId")}`;
    return this.http.data({ method: "DELETE", path, ...options }, DeleteAcknowledgementSchema);
  }
}

/** Routing rules of one config, evaluated in order. */
export class PaymentProviderConfigRulesResource extends Resource {
  list(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfigRoutingRule[]> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/rules`;
    return this.http.data({ method: "GET", path, ...options }, z.array(PaymentProviderConfigRoutingRuleSchema));
  }

  create(
    configId: string,
    params: PaymentProviderConfigRoutingRuleParams,
    options: MutationOptions = {},
  ): Promise<PaymentProviderConfigRoutingRule> {
    const id = this.id(configId, "configId");
    const body = this.input(PaymentProviderConfigRoutingRuleParamsSchema, params, "paymentProviderConfigs.rules.create params");
    return this.http.data(
      { method: "POST", path: `/v1/payment-provider-configs/${id}/rules`, body, ...options },
      PaymentProviderConfigRoutingRuleSchema,
    );
  }

  /** Replaces the conditions of the rule. */
  update(
    configId: string,
    ruleId: string,
    params: PaymentProviderConfigRoutingRuleParams,
    options: MutationOptions = {},
  ): Promise<PaymentProviderConfigRoutingRule> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/rules/${this.id(ruleId, "ruleId")}`;
    const body = this.input(PaymentProviderConfigRoutingRuleParamsSchema, params, "paymentProviderConfigs.rules.update params");
    return this.http.data({ method: "PATCH", path, body, ...options }, PaymentProviderConfigRoutingRuleSchema);
  }

  delete(configId: string, ruleId: string, options: RequestOptions = {}): Promise<DeleteAcknowledgement> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}/rules/${this.id(ruleId, "ruleId")}`;
    return this.http.data({ method: "DELETE", path, ...options }, DeleteAcknowledgementSchema);
  }
}

/** Merchant integrations with a payment provider. Fee rows and routing rules are `fees` and `rules`. */
export class PaymentProviderConfigsResource extends Resource {
  readonly fees: PaymentProviderConfigFeesResource;
  readonly rules: PaymentProviderConfigRulesResource;

  constructor(http: HttpClient) {
    super(http);
    this.fees = new PaymentProviderConfigFeesResource(http);
    this.rules = new PaymentProviderConfigRulesResource(http);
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

  /** The config id identifies the account; there is no `account_id` parameter. */
  retrieve(configId: string, options: RequestOptions = {}): Promise<PaymentProviderConfig> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    return this.http.data({ method: "GET", path, ...options }, PaymentProviderConfigSchema);
  }

  update(configId: string, params: UpdatePaymentProviderConfigParams, options: MutationOptions = {}): Promise<PaymentProviderConfig> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    const body = this.input(UpdatePaymentProviderConfigParamsSchema, params, "paymentProviderConfigs.update params");
    return this.http.data({ method: "PUT", path, body, ...options }, PaymentProviderConfigSchema);
  }

  /** Resolves `true` on success. */
  delete(configId: string, options: RequestOptions = {}): Promise<boolean> {
    const path = `/v1/payment-provider-configs/${this.id(configId, "configId")}`;
    return this.http.data({ method: "DELETE", path, ...options }, z.boolean());
  }
}
