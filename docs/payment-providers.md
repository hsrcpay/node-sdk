# Payment providers

Needs a **secret key**. The read-only provider catalog: what each provider needs to connect and which methods it
supports. Connect a provider with [payment provider configs](payment-provider-configs.md).

| Method | Request |
|---|---|
| `paymentProviders.list(params?)` | `GET /v1/payment-providers` |
| `paymentProviders.retrieve(identifier, params?)` | `GET /v1/payment-providers/:id` |

```ts
const { data } = await hsrcpay.paymentProviders.list({ method_kind: "card", country: "TR" });
const stripe = await hsrcpay.paymentProviders.retrieve("stripe", { sandbox_mode: false });
```

- `list` is paginated (`page`, `limit`) and ordered by name. It filters by `query` (identifier, name, family and
  method keys), `method_kind` (`PaymentProviderMethodKind`), `method_key` (for example `card:visa`) and `country`.
- A provider is addressed by its `identifier` (for example `stripe`), not by an id.
- **Mode.** `account_id` (a test account is sandbox) or `sandbox_mode` picks the catalog of one environment. Send one
  of them, not both: the SDK refuses both together, like the API. With neither, providers of every environment are
  returned. `sandbox_mode: false` means production only and is sent as `sandbox_mode=false`.
- The method data lives on the provider: `method_kinds`, `method_keys` and `capabilities`. Amounts inside
  `capabilities` are decimal strings.
- `credentials_fields` and `options_fields` describe what a config needs (`key`, `label`, `secret`, `required`).
  `suggested_allowed_capabilities` is a good start for a config's `allowed_capabilities`.
