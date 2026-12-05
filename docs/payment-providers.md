# Payment providers and provider methods

Needs a **secret key**. Read-only: creating or updating a provider is reserved to the platform and is not exposed.

| Method | Request |
|---|---|
| `paymentProviders.list(params?)` | `GET /v1/payment-providers` |
| `paymentProviders.retrieve(id)` | `GET /v1/payment-providers/:id` |
| `paymentProviders.methods.list(params?)` | `GET /v1/payment-provider-methods` |
| `paymentProviders.methods.retrieve(id, params?)` | `GET /v1/payment-provider-methods/:id` |

```ts
const providers = await hsrcpay.paymentProviders.list();
const cards = await hsrcpay.paymentProviders.methods.list({ payment_provider_id: "pp_1", category: "CARD" });
```

- Provider lists are not paginated: each call returns the whole catalog.
- `sandbox_mode` selects the sandbox registry slice where it applies.
- `methods.list` filters by `payment_provider_id`, `category` and `type`. Values outside the known enums are rejected on the client.
- A provider method is a template: a merchant config is mounted on one of them (see [payment provider configs](payment-provider-configs.md)).
