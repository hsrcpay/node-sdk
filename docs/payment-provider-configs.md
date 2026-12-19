# Payment provider configs

Needs a **secret key**. A config is the account's connection to one provider of the
[catalog](payment-providers.md): credentials, options, the allowed capabilities and fee rules.

| Method | Request |
|---|---|
| `paymentProviderConfigs.list(params?)` | `GET /v1/payment-provider-configs` |
| `paymentProviderConfigs.create(params)` | `POST /v1/payment-provider-configs?account_id=` |
| `paymentProviderConfigs.retrieve(id)` | `GET /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.update(id, params)` | `PUT /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.delete(id)` | `DELETE /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.routing(id, params?)` | `GET /v1/payment-provider-configs/:id/routing` |
| `paymentProviderConfigs.feeRules.list(id)` | `GET /v1/payment-provider-configs/:id/fee-rules` |
| `paymentProviderConfigs.feeRules.create(id, params)` | `POST /v1/payment-provider-configs/:id/fee-rules` |
| `paymentProviderConfigs.feeRules.update(id, ruleId, params)` | `PUT /v1/payment-provider-configs/:id/fee-rules/:rule_id` |
| `paymentProviderConfigs.feeRules.delete(id, ruleId)` | `DELETE /v1/payment-provider-configs/:id/fee-rules/:rule_id` |
| `paymentProviderConfigs.feeRules.options(id)` | `GET /v1/payment-provider-configs/:id/fee-rules/options` |

```ts
const provider = await hsrcpay.paymentProviders.retrieve("stripe");
const config = await hsrcpay.paymentProviderConfigs.create({
  account_id: "acc_1",
  provider_identifier: provider.identifier,
  credentials: { api_key: "..." },
  allowed_capabilities: provider.suggested_allowed_capabilities as Record<string, unknown>[],
});
await hsrcpay.paymentProviderConfigs.feeRules.create(config.id, {
  method_key: "card:visa",
  percent_bps: 290,
  fixed_minor: 25,
  fixed_currency: "TRY",
});
```

- **Credentials come back masked.** A secret field is returned as `{ secret: true, set, hint }`. On update, send only the
  fields that change: inside `credentials` and `options`, keys left out keep their value. A masked value sent back, or
  an empty secret, is refused with 422.
- `allowed_capabilities` is required on create. It is an explicit subset of the provider `capabilities`; there is no
  wildcard. Credentials, options and capabilities are validated together against the provider definition.
- `status` is `active` or `disabled`; routing skips a disabled config. `definition_issues` lists what the current
  provider definition no longer accepts (empty when the config is valid).
- `create` needs `account_id` in the query, even with an API key. `delete` is a soft delete and resolves with `true`.
- **Sandbox keys (`sk_test_`) can only read.** Create, update, delete and every fee rule write answer 403: sandbox
  configs are provisioned by the platform.
- `routing` lists where the active routing policy uses the config: each reference has `rule_id` and `rule_name` (both
  `null` for the default route), `step_id`, the 1-based `step_position` and `target_kind` (`config`, `split` or
  `cheapest`). `policy` is `null` when the account has no policy.

## Fee rules

- A fee rule charges `percent_bps` (basis points, 0 to 10000) plus `fixed_minor` (minor units of `fixed_currency`,
  a non-negative integer or the same as a decimal string). It comes back as a decimal string.
- The match fields are `method_key`, `installments` (2 or more; `null` is a single payment), `card_origin`
  (`domestic` or `international`, card methods only) and `currency`. A match field left out or `null` matches
  anything. The match is unique per config: a clash is 409, a value the config does not allow is 422.
- `update` changes only the fields you send; `null` on a match field sets it to "any".
- `options` returns what a rule can match: the allowed methods with their installment counts, the card origins, the
  currencies and the `percent_bps` range.
- `list` returns every rule (not paginated) with labels (`method_label`, `method_kind`, `installments_label`,
  `percent`). The rules in `retrieve`'s `fee_rules` have no labels. `delete` resolves with `true`.
