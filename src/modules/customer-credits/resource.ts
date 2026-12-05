import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  AdjustCustomerCreditParamsSchema,
  ApplyCustomerCreditParamsSchema,
  CustomerCreditBalanceParamsSchema,
  CustomerCreditBalanceSchema,
  CustomerCreditTransactionSchema,
  IssueCustomerCreditParamsSchema,
  ListCustomerCreditTransactionsParamsSchema,
  type AdjustCustomerCreditParams,
  type ApplyCustomerCreditParams,
  type CustomerCreditBalance,
  type CustomerCreditBalanceParams,
  type CustomerCreditTransaction,
  type IssueCustomerCreditParams,
  type ListCustomerCreditTransactionsParams,
} from "./schemas";

/**
 * Currency credit of one customer (`customers.credits`): a balance per currency, moved by issue, apply and adjust.
 * This is not the per-feature entitlement credit of `customers.entitlements.creditLedger`; see `docs/customer-credits.md`.
 * No `account_id` anywhere: the customer id identifies the account.
 */
export class CustomerCreditsResource extends Resource {
  /** One balance per currency the customer holds credit in. */
  balance(customerId: string, params: CustomerCreditBalanceParams = {}, options: RequestOptions = {}): Promise<CustomerCreditBalance[]> {
    const id = this.id(customerId, "customerId");
    const query = this.input(CustomerCreditBalanceParamsSchema, params, "customers.credits.balance params");
    return this.http.data(
      { method: "GET", path: `/v1/customers/${id}/credits/balance`, query, ...options },
      CustomerCreditBalanceSchema.array(),
    );
  }

  /** Newest first. Filter by `currency` or by transaction `type`. */
  transactions(
    customerId: string,
    params: ListCustomerCreditTransactionsParams = {},
    options: RequestOptions = {},
  ): Promise<Page<CustomerCreditTransaction>> {
    const id = this.id(customerId, "customerId");
    const query = this.input(ListCustomerCreditTransactionsParamsSchema, params, "customers.credits.transactions params");
    return this.http.page(
      { method: "GET", path: `/v1/customers/${id}/credits/transactions`, query, ...options },
      CustomerCreditTransactionSchema,
    );
  }

  /** Grants credit, for example on a proration. `amount` must be positive. */
  issue(customerId: string, params: IssueCustomerCreditParams, options: MutationOptions = {}): Promise<CustomerCreditTransaction> {
    const id = this.id(customerId, "customerId");
    const body = this.input(IssueCustomerCreditParamsSchema, params, "customers.credits.issue params");
    return this.http.data(
      { method: "POST", path: `/v1/customers/${id}/credits/issue`, body, ...options },
      CustomerCreditTransactionSchema,
    );
  }

  /** Applies available credit to a draft invoice of the customer, up to `max_amount` when given. */
  apply(customerId: string, params: ApplyCustomerCreditParams, options: MutationOptions = {}): Promise<CustomerCreditTransaction> {
    const id = this.id(customerId, "customerId");
    const body = this.input(ApplyCustomerCreditParamsSchema, params, "customers.credits.apply params");
    return this.http.data(
      { method: "POST", path: `/v1/customers/${id}/credits/apply`, body, ...options },
      CustomerCreditTransactionSchema,
    );
  }

  /** Manual correction of a currency balance, up or down. Refused when it would overdraw the balance. */
  adjust(customerId: string, params: AdjustCustomerCreditParams, options: MutationOptions = {}): Promise<CustomerCreditTransaction> {
    const id = this.id(customerId, "customerId");
    const body = this.input(AdjustCustomerCreditParamsSchema, params, "customers.credits.adjust params");
    return this.http.data(
      { method: "POST", path: `/v1/customers/${id}/credits/adjust`, body, ...options },
      CustomerCreditTransactionSchema,
    );
  }
}
