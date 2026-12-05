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
- The response is the payment context: the payment, plus the payment methods, provider configs and providers used by
  its charge attempts.
