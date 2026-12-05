# Payment provider configs

Needs a **secret key**. A config is a merchant's integration with one payment provider: credentials, capabilities,
fee rows and routing rules.

| Method | Request |
|---|---|
| `paymentProviderConfigs.list(params?)` | `GET /v1/payment-provider-configs` |
| `paymentProviderConfigs.create(params)` | `POST /v1/payment-provider-configs?account_id=` |
| `paymentProviderConfigs.retrieve(id)` | `GET /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.update(id, params)` | `PUT /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.delete(id)` | `DELETE /v1/payment-provider-configs/:id` |
| `paymentProviderConfigs.fees.list(id)` | `GET /v1/payment-provider-configs/:id/fees` |
| `paymentProviderConfigs.fees.create(id, params)` | `POST /v1/payment-provider-configs/:id/fees` |
| `paymentProviderConfigs.fees.update(id, feeId, params)` | `PATCH /v1/payment-provider-configs/:id/fees/:fee_id` |
| `paymentProviderConfigs.fees.delete(id, feeId)` | `DELETE /v1/payment-provider-configs/:id/fees/:fee_id` |
| `paymentProviderConfigs.rules.list(id)` | `GET /v1/payment-provider-configs/:id/rules` |
| `paymentProviderConfigs.rules.create(id, params)` | `POST /v1/payment-provider-configs/:id/rules` |
| `paymentProviderConfigs.rules.update(id, ruleId, params)` | `PATCH /v1/payment-provider-configs/:id/rules/:rule_id` |
| `paymentProviderConfigs.rules.delete(id, ruleId)` | `DELETE /v1/payment-provider-configs/:id/rules/:rule_id` |

```ts
const config = await hsrcpay.paymentProviderConfigs.create({
  account_id: "acc_1",
  provider_identifier: "test_psp",
  credentials: { merchant_id: "m-123", api_secret: "..." },
  merchant_capabilities: { allowed_currencies: "*", allowed_payment_methods: ["CREDIT_CARD"] },
});
await hsrcpay.paymentProviderConfigs.fees.create(config.id, { installment_count: 3, volume_fee: 2.9 });
```

- **Credentials come back masked.** A secret field is returned as `{ secret: true, set, hint }`. On update, send only the
  fields that change. A masked value sent back, or an empty secret, is refused with 422.
- `create` needs `account_id` in the query, even with an API key. `delete` resolves with `true`.
- **Sandbox keys (`sk_test_`) cannot create configs or write fee rows**: those calls answer 403 because configs are
  seeded in sandbox mode.
- Fee rows: `installment_count` is `null` (standard) or an integer of at least 2. There is one global row (no
  `payment_provider_method_id`) per installment bucket. A method id must belong to the config's provider.
- Routing rules are evaluated in order. `conditions` take `currencies`, `payment_method_types`, `min_amount_minor` and
  `max_amount_minor`; an empty condition matches every payment. Unknown condition keys are rejected on the client.
- Fee and rule deletes resolve with `{ deleted: true }`.
