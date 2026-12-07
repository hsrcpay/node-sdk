import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  AttachPaymentMethodParamsSchema,
  CreatePaymentMethodParamsSchema,
  ListPaymentMethodsParamsSchema,
  PaymentMethodSchema,
  type AttachPaymentMethodParams,
  type CreatePaymentMethodParams,
  type ListPaymentMethodsParams,
  type PaymentMethod,
} from "./schemas";

/** Saved payment methods. The method id identifies the account, so `retrieve`, `delete`, `attach` and `detach` take no `account_id`. */
export class PaymentMethodsResource extends Resource {
  /**
   * Creates a wallet (`kind: "wallet"`) or crypto (`kind: "crypto"`) method. Unlike the other calls, `account_id` goes
   * in the body; omit it with an API key. Card methods are saved by confirming a payment with `save: true`.
   */
  create(params: CreatePaymentMethodParams, options: MutationOptions = {}): Promise<PaymentMethod> {
    const body = this.input(CreatePaymentMethodParamsSchema, params, "paymentMethods.create params");
    return this.http.data({ method: "POST", path: "/v1/payment-methods", body, ...options }, PaymentMethodSchema);
  }

  /** `account_id` is a query parameter; omit it with an API key. */
  list(params: ListPaymentMethodsParams = {}, options: RequestOptions = {}): Promise<Page<PaymentMethod>> {
    const query = this.input(ListPaymentMethodsParamsSchema, params, "paymentMethods.list params");
    return this.http.page({ method: "GET", path: "/v1/payment-methods", query, ...options }, PaymentMethodSchema);
  }

  retrieve(paymentMethodId: string, options: RequestOptions = {}): Promise<PaymentMethod> {
    const path = `/v1/payment-methods/${this.id(paymentMethodId, "paymentMethodId")}`;
    return this.http.data({ method: "GET", path, ...options }, PaymentMethodSchema);
  }

  /** Detaches the method from its customer and removes it. Resolves with no data. */
  delete(paymentMethodId: string, options: RequestOptions = {}): Promise<void> {
    const path = `/v1/payment-methods/${this.id(paymentMethodId, "paymentMethodId")}`;
    return this.http.data({ method: "DELETE", path, ...options });
  }

  attach(paymentMethodId: string, params: AttachPaymentMethodParams, options: MutationOptions = {}): Promise<PaymentMethod> {
    const id = this.id(paymentMethodId, "paymentMethodId");
    const body = this.input(AttachPaymentMethodParamsSchema, params, "paymentMethods.attach params");
    return this.http.data({ method: "POST", path: `/v1/payment-methods/${id}/attach`, body, ...options }, PaymentMethodSchema);
  }

  /** Takes the method off its current customer. */
  detach(paymentMethodId: string, options: MutationOptions = {}): Promise<PaymentMethod> {
    const path = `/v1/payment-methods/${this.id(paymentMethodId, "paymentMethodId")}/detach`;
    return this.http.data({ method: "POST", path, body: {}, ...options }, PaymentMethodSchema);
  }
}
