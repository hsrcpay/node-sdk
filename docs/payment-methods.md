# Payment methods

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

| Method | Request |
|---|---|
| `paymentMethods.list(params?)` | `GET /v1/payment-methods` |
| `paymentMethods.retrieve(id)` | `GET /v1/payment-methods/:id` |
| `paymentMethods.attach(id, params)` | `POST /v1/payment-methods/:id/attach` |
| `paymentMethods.detach(id)` | `POST /v1/payment-methods/:id/detach` |
| `paymentMethods.delete(id)` | `DELETE /v1/payment-methods/:id` |

```ts
await hsrcpay.paymentMethods.attach("pm_1", { customer_id: "cus_1" });
const { data } = await hsrcpay.paymentMethods.list({ customer_id: "cus_1", limit: 10 });
```

- Responses hold tokenized metadata only: no PAN or CVV.
- `list` takes `account_id` (query, defaults to the account of the key), `customer_id`, `page` and `limit`.
- `attach` needs an active, non-guest method and a non-guest customer of the same account.
- `detach` removes the method from its current customer. `delete` detaches it and resolves with no data.
