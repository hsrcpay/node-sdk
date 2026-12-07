# Transactions

Needs a **secret key**.

| Method | Request |
|---|---|
| `transactions.retrieve(paymentId)` | `GET /v1/transactions/:id` |

```ts
const tx = await hsrcpay.transactions.retrieve("pay_1");
console.log(tx.payment.status, tx.payment_providers.map((p) => p.identifier));
```

- The id is a **payment id**, not a transaction id. There is no transaction object of its own.
- The response is the payment context: the full payment (same shape as `payments.retrieve`), plus the payment
  methods, provider configs and providers used by its charge attempts.
- These are trimmed views: a payment method has `kind`, `method_key`, display fields and `details`; a provider config
  has `name`, `provider_identifier` and `status` (never credentials); a provider has `identifier` and `name`.
