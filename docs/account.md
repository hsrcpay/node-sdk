# Account, settings, activity and billing settings

Needs a **secret key**. See [where `account_id` is needed](account-id.md). The account id is a path parameter here.

## Account

| Method | Request |
|---|---|
| `account.retrieve(id)` | `GET /v1/accounts/:id` |
| `account.update(id, params)` | `PUT /v1/accounts/:id` |
| `account.delete(id)` | `DELETE /v1/accounts/:id` |

- `delete` removes a **sandbox** account (an id that carries `test_`) and resolves to `undefined`. A live account answers
  403 (`Live accounts cannot be deleted`) and an unknown id 404.
- `update` takes `name`, `country` (`US` or `TR`), `timezone` (an IANA name from the list in
  `UpdateAccountParamsTimezone`) and `metadata`. The account's currency is not changeable here; replies carry
  `platform_billing_currency`. Omitted fields keep their value. Metadata keys you send overwrite the stored ones.
- `retrieve` also returns `requirements_status` (`clear`, `attention_required` or `restricted`), `requirements` and
  `partner_suspension` (null when a partner did not suspend the account). `update` answers without these three fields.

## Requirements

Information HSRCPay asks the account for, such as company documents.

| Method | Request |
|---|---|
| `account.requirements.list(id)` | `GET /v1/accounts/:id/requirements` |
| `account.requirements.retrieve(id, requirementId)` | `GET /v1/accounts/:id/requirements/:requirement_id` |
| `account.requirements.submit(id, requirementId)` | `POST /v1/accounts/:id/requirements/:requirement_id/submit` |

- `asks` lists what is needed. `effects` lists what stops (`stop`), from when (`from`) and whether it already applies
  (`in_force`).
- `retrieve` also returns the uploaded `documents`. The SDK has no method to upload a document.
- `submit` sends the requirement to review. `can_submit` on `list` and `retrieve` tells whether it can be submitted.

## Settings

| Method | Request |
|---|---|
| `account.settings.retrieve(id)` | `GET /v1/accounts/:id/settings` |
| `account.settings.update(id, params)` | `PATCH /v1/accounts/:id/settings` |
| `account.settings.audit(id, params?)` | `GET /v1/accounts/:id/settings/audit` |

```ts
const settings = await hsrcpay.account.settings.update("acc_1", {
  changes: { "currencies.default": "USD" },
  expected: { "currencies.default": "2026-12-01T10:00:00.000Z" },
});
```

- `changes` maps a setting key to its new value. `null` resets the key to its default. The request is all-or-nothing.
- `expected` holds the `updated_at` you last read for each key. The API also takes `null` for a key that is not
  overridden, but the SDK types currently accept strings only. A mismatch answers 409 `setting_conflict`.
- **Sensitive settings are read-only for a secret key.** A secret key never holds the permission to change them, and
  the API refuses any `changes` entry for these keys:
  - `routing.decline_class_overrides`
  - `routing.three_ds_verified_non_secure_fallback`
  - `payments.auto_reverse_duplicate_success`
  - `card_data.cache_ttl`

  Change them in the dashboard. `settings.retrieve` shows each setting's `sensitive` flag.
- `audit` returns the newest entries first as a plain list. Use `limit` (1 to 100) and `starting_after` (the `id` of the last entry).

## Activity

| Method | Request |
|---|---|
| `account.activity.list(id, params?)` | `GET /v1/accounts/:id/activity` |
| `account.activity.retrieve(id, eventId)` | `GET /v1/accounts/:id/activity/:event_id` |

```ts
let cursor: string | null | undefined;
do {
  const page = await hsrcpay.account.activity.list("acc_1", { starting_after: cursor ?? undefined, limit: 100 });
  for (const event of page.entries) console.log(event.occurred_at, event.action);
  cursor = page.next_cursor;
} while (cursor);
```

- The feed is newest first and cursor-paginated: continue with `next_cursor` as `starting_after`. `null` means the end.
- Filters: `action`, `resource_type`, `resource_id`, `from` and `to` (ISO 8601 with an offset), `actor_type` (any of several) and
  `actor_id`. `limit` is 1 to 100, default 50.
- Operator actions taken by the platform are not listed.

## Billing settings

| Method | Request |
|---|---|
| `billingSettings.retrieve(params?)` | `GET /v1/billing/settings` (`account_id` in the query) |
| `billingSettings.update(params)` | `PATCH /v1/billing/settings` (`account_id` in the query) |

- Collection, dunning, trial, renewal, proration, invoice numbering and customer email settings. Each section and field is
  optional in `update`. Omitted sections keep their current setting, but inside a section you send, the API currently
  resets the fields you leave out to their defaults: send each changed section in full.
- `invoice.number_prefix` is 1 to 12 characters: an uppercase letter or digit, then uppercase letters, digits or `-`.
- `dunning.retry_schedule_days` holds at most 8 days, each from 1 to 60. The API checks both; the SDK checks only the
  length of `retry_schedule_days`.
