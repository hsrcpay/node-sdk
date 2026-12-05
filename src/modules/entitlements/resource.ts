import { Resource } from "../../core/resource";
import type { HttpClient } from "../../core/http";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  AdjustCreditLedgerParamsSchema,
  CreateEntitlementGrantParamsSchema,
  CreditAdjustmentSchema,
  CreditLedgerEntrySchema,
  CustomerEntitlementScopeParamsSchema,
  EntitlementCheckParamsSchema,
  EntitlementCheckResultSchema,
  EntitlementGrantSchema,
  ListCreditLedgerParamsSchema,
  ListEntitlementGrantsParamsSchema,
  ResolvedEntitlementSchema,
  type AdjustCreditLedgerParams,
  type CreateEntitlementGrantParams,
  type CreditAdjustment,
  type CreditLedgerEntry,
  type CustomerEntitlementScopeParams,
  type EntitlementCheckParams,
  type EntitlementCheckResult,
  type EntitlementGrant,
  type ListCreditLedgerParams,
  type ListEntitlementGrantsParams,
  type ResolvedEntitlement,
} from "./schemas";

/** Answers whether a customer may use a feature now. `POST /v1/entitlements/check`. */
export class EntitlementsResource extends Resource {
  /** `account_id` is sent as a query parameter; omit it with an API key. */
  check(params: EntitlementCheckParams, options: MutationOptions = {}): Promise<EntitlementCheckResult> {
    const { account_id, ...body } = this.input(EntitlementCheckParamsSchema, params, "entitlements.check params");
    return this.http.data(
      { method: "POST", path: "/v1/entitlements/check", query: { account_id }, body, ...options },
      EntitlementCheckResultSchema,
    );
  }
}

/**
 * Grants of one customer. The customer id identifies the account, but `account_id` may still be passed explicitly.
 * Reached as `customers.entitlements.grants`.
 */
export class EntitlementGrantsResource extends Resource {
  /** Newest first. Revoked grants stay listed with `expires_at` set. */
  list(customerId: string, params: ListEntitlementGrantsParams = {}, options: RequestOptions = {}): Promise<Page<EntitlementGrant>> {
    const id = this.id(customerId, "customerId");
    const query = this.input(ListEntitlementGrantsParamsSchema, params, "customers.entitlements.grants.list params");
    return this.http.page({ method: "GET", path: `/v1/customers/${id}/entitlement-grants`, query, ...options }, EntitlementGrantSchema);
  }

  /** `mode: "replace"` overrides the subscription entitlements of the feature. Credit grants also write a GRANT ledger entry. */
  create(customerId: string, params: CreateEntitlementGrantParams, options: MutationOptions = {}): Promise<EntitlementGrant> {
    const id = this.id(customerId, "customerId");
    const { account_id, ...body } = this.input(CreateEntitlementGrantParamsSchema, params, "customers.entitlements.grants.create params");
    return this.http.data(
      { method: "POST", path: `/v1/customers/${id}/entitlement-grants`, query: { account_id }, body, ...options },
      EntitlementGrantSchema,
    );
  }

  /** Ends the grant now. Revoking a revoked grant is a no-op. */
  revoke(customerId: string, grantId: string, params: CustomerEntitlementScopeParams = {}, options: MutationOptions = {}): Promise<EntitlementGrant> {
    const path = `/v1/customers/${this.id(customerId, "customerId")}/entitlement-grants/${this.id(grantId, "grantId")}`;
    const query = this.input(CustomerEntitlementScopeParamsSchema, params, "customers.entitlements.grants.revoke params");
    return this.http.data({ method: "DELETE", path, query, ...options }, EntitlementGrantSchema);
  }
}

/**
 * Append-only ledger of the credit features of one customer. This is the entitlement credit balance, per feature
 * (see `docs/entitlements.md`). It is not the currency credit balance of `customers.credits`.
 */
export class CreditLedgerResource extends Resource {
  /** Newest first. Filter by the credit feature `feature` (lookup key). */
  list(customerId: string, params: ListCreditLedgerParams = {}, options: RequestOptions = {}): Promise<Page<CreditLedgerEntry>> {
    const id = this.id(customerId, "customerId");
    const query = this.input(ListCreditLedgerParamsSchema, params, "customers.entitlements.creditLedger.list params");
    return this.http.page({ method: "GET", path: `/v1/customers/${id}/credit-ledger`, query, ...options }, CreditLedgerEntrySchema);
  }

  /**
   * Manual correction of a credit feature balance. A negative `amount` draws on spendable lots and is refused when they
   * hold less. Repeating `idempotency_key` with the same amount returns the first result with `replayed: true`.
   */
  adjust(customerId: string, params: AdjustCreditLedgerParams, options: MutationOptions = {}): Promise<CreditAdjustment> {
    const id = this.id(customerId, "customerId");
    const { account_id, ...body } = this.input(AdjustCreditLedgerParamsSchema, params, "customers.entitlements.creditLedger.adjust params");
    return this.http.data(
      { method: "POST", path: `/v1/customers/${id}/credit-ledger/adjustments`, query: { account_id }, body, ...options },
      CreditAdjustmentSchema,
    );
  }
}

/**
 * Entitlements of one customer (`customers.entitlements`): the resolved view, grants and the credit ledger.
 * `account_id` is optional everywhere.
 */
export class CustomerEntitlementsResource extends Resource {
  readonly grants: EntitlementGrantsResource;
  readonly creditLedger: CreditLedgerResource;

  constructor(http: HttpClient) {
    super(http);
    this.grants = new EntitlementGrantsResource(http);
    this.creditLedger = new CreditLedgerResource(http);
  }

  /** Effective entitlements from active subscriptions, product features, grants. Usage is not included. */
  active(customerId: string, params: CustomerEntitlementScopeParams = {}, options: RequestOptions = {}): Promise<ResolvedEntitlement[]> {
    const id = this.id(customerId, "customerId");
    const query = this.input(CustomerEntitlementScopeParamsSchema, params, "customers.entitlements.active params");
    return this.http.data({ method: "GET", path: `/v1/customers/${id}/active-entitlements`, query, ...options }, ResolvedEntitlementSchema.array());
  }
}
