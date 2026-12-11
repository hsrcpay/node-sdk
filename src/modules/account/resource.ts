import { z } from "zod";
import { Resource } from "../../core/resource";
import type { MutationOptions, RequestOptions } from "../../core/schemas";
import {
  AccountActivityEventSchema,
  AccountActivityPageSchema,
  AccountSchema,
  AccountSettingsSchema,
  ListAccountActivityParamsSchema,
  ListSettingsAuditParamsSchema,
  SettingsAuditEntrySchema,
  UpdateAccountParamsSchema,
  UpdateAccountSettingsParamsSchema,
  type Account,
  type AccountActivityEvent,
  type AccountActivityPage,
  type AccountSettings,
  type ListAccountActivityParams,
  type ListSettingsAuditParams,
  type SettingsAuditEntry,
  type UpdateAccountParams,
  type UpdateAccountSettingsParams,
} from "./schemas";

export class AccountResource extends Resource {
  readonly settings = new AccountSettingsResource(this.http);
  readonly activity = new AccountActivityResource(this.http);

  retrieve(accountId: string, options: RequestOptions = {}): Promise<Account> {
    return this.http.data({ method: "GET", path: `/v1/accounts/${this.id(accountId, "accountId")}`, ...options }, AccountSchema);
  }

  /** PUT, but every field is optional: omitted fields keep their value. */
  update(accountId: string, params: UpdateAccountParams, options: MutationOptions = {}): Promise<Account> {
    const id = this.id(accountId, "accountId");
    const body = this.input(UpdateAccountParamsSchema, params, "account.update params");
    return this.http.data({ method: "PUT", path: `/v1/accounts/${id}`, body, ...options }, AccountSchema);
  }

  /**
   * Deletes a sandbox account (an id that carries `test_`). A live account answers 403
   * ("Live accounts cannot be deleted"), an unknown id answers 404.
   */
  delete(accountId: string, options: RequestOptions = {}): Promise<void> {
    return this.http.data({ method: "DELETE", path: `/v1/accounts/${this.id(accountId, "accountId")}`, ...options });
  }
}

export class AccountSettingsResource extends Resource {
  /** Every setting with its effective value, default and constraints for the active mode (live or sandbox). */
  retrieve(accountId: string, options: RequestOptions = {}): Promise<AccountSettings> {
    return this.http.data(
      { method: "GET", path: `/v1/accounts/${this.id(accountId, "accountId")}/settings`, ...options },
      AccountSettingsSchema,
    );
  }

  /** All-or-nothing. A secret key cannot change `sensitive` settings (rejected before the request). */
  update(accountId: string, params: UpdateAccountSettingsParams, options: MutationOptions = {}): Promise<AccountSettings> {
    const id = this.id(accountId, "accountId");
    const body = this.input(UpdateAccountSettingsParamsSchema, params, "account.settings.update params");
    return this.http.data({ method: "PATCH", path: `/v1/accounts/${id}/settings`, body, ...options }, AccountSettingsSchema);
  }

  /** Newest first. Returns a plain list, not a page. */
  audit(accountId: string, params: ListSettingsAuditParams = {}, options: RequestOptions = {}): Promise<SettingsAuditEntry[]> {
    const id = this.id(accountId, "accountId");
    const query = this.input(ListSettingsAuditParamsSchema, params, "account.settings.audit params");
    return this.http.data({ method: "GET", path: `/v1/accounts/${id}/settings/audit`, query, ...options }, z.array(SettingsAuditEntrySchema));
  }
}

export class AccountActivityResource extends Resource {
  /** Newest first. Pass `next_cursor` as `starting_after` to read the next page. */
  list(accountId: string, params: ListAccountActivityParams = {}, options: RequestOptions = {}): Promise<AccountActivityPage> {
    const id = this.id(accountId, "accountId");
    const { actor_type, ...rest } = this.input(ListAccountActivityParamsSchema, params, "account.activity.list params");
    const query = { ...rest, actor_type: actor_type?.join(",") };
    return this.http.data({ method: "GET", path: `/v1/accounts/${id}/activity`, query, ...options }, AccountActivityPageSchema);
  }

  retrieve(accountId: string, eventId: string, options: RequestOptions = {}): Promise<AccountActivityEvent> {
    const id = this.id(accountId, "accountId");
    const event = this.id(eventId, "eventId");
    return this.http.data({ method: "GET", path: `/v1/accounts/${id}/activity/${event}`, ...options }, AccountActivityEventSchema);
  }
}
