# Customer credits

Needs a **secret key**. Customer credit is a currency balance per customer. It is not the per-feature credit of
[entitlements](entitlements.md#credit-ledger-and-customer-credit-balance).

| Method | Request |
|---|---|
| `customers.credits.balance(customerId, params?)` | `GET /v1/customers/:id/credits/balance` |
| `customers.credits.transactions(customerId, params?)` | `GET /v1/customers/:id/credits/transactions` |
| `customers.credits.issue(customerId, params)` | `POST /v1/customers/:id/credits/issue` |
| `customers.credits.apply(customerId, params)` | `POST /v1/customers/:id/credits/apply` |
| `customers.credits.adjust(customerId, params)` | `POST /v1/customers/:id/credits/adjust` |

```ts
await hsrcpay.customers.credits.issue("cus_1", {
  currency: "USD",
  amount: 500,
  reason: "PRORATION_CANCELLATION",
  metadata: { subscription: "sub_1" },
});

const [usd] = await hsrcpay.customers.credits.balance("cus_1", { currency: "USD" });
```

- There is no `account_id`: the customer id identifies the account.
- Amounts are integers in minor units of the currency (for example cents), sent as a number or an integer string. Balances
  and transactions come back as integer strings.
- `issue` grants credit and needs a positive `amount`. `reason` is `PRORATION_DOWNGRADE`, `PRORATION_CANCELLATION`,
  `MANUAL` or `INVOICE_APPLY`. `subscription_change_id` links the credit to a subscription change.
- `apply` takes available credit to a draft invoice (`invoice_id`). `max_amount`, when given, must be positive and caps
  the amount applied.
- `adjust` corrects a balance up or down. `amount` is non-zero and must not overdraw the balance. `reason` defaults to
  `MANUAL`.
- `balance` returns one entry per currency; pass `currency` to filter. `transactions` is paginated and filters by `currency` and by `type` (`ISSUE`, `APPLY`, `ADJUST`).
