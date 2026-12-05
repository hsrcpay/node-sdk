# Routing plans

Needs a **secret key**. A routing plan is the provider routing decision taken for one payment.

| Method | Request |
|---|---|
| `routingPlans.list(params?)` | `GET /v1/routing-plans` |
| `routingPlans.retrieve(id, params?)` | `GET /v1/routing-plans/:id` |

```ts
const { data } = await hsrcpay.routingPlans.list({ include_charges: true, limit: 20 });
const plan = await hsrcpay.routingPlans.retrieve("rp_1", { include_payment: true });
```

- `list` is paginated and takes `account_id` (query, defaults to the account of the key).
- `include_attempts`, `include_charges` and `include_payment` add, per plan, the attempts, the charges and the payment.
  They are off by default.
- `routing_origin` says who picked the provider: `MERCHANT_DIRECT`, `AUTOPILOT` or `ROUTING_COPILOT`.
