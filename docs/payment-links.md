# Payment links

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

| Method | Request |
|---|---|
| `paymentLinks.create(params)` | `POST /v1/payment-links` (`account_id` in the query) |
| `paymentLinks.list(params?)` | `GET /v1/payment-links` |
| `paymentLinks.retrieve(id)` | `GET /v1/payment-links/:id` |
| `paymentLinks.update(id, params)` | `PATCH /v1/payment-links/:id` |
| `paymentLinks.archive(id)` | `POST /v1/payment-links/:id/archive` |
| `paymentLinks.open(id, params?)` | `POST /v1/payment-links/:id/open` |
| `paymentLinks.stats(id)` | `GET /v1/payment-links/:id/stats` |

```ts
const link = await hsrcpay.paymentLinks.create({
  name: "Pro monthly",
  currency: "USD",
  amount_mode: "FIXED",
  fixed_amount: "2900",
});

const checkout = await hsrcpay.paymentLinks.open(link.id);
// Send the payer to checkout.redirect_url
```

- Amounts are integers in minor units (`"2900"` is 29.00), sent as strings of digits. The SDK refuses numbers. Replies
  carry numbers.
- `amount_mode`: `FIXED` needs `fixed_amount`. `CUSTOMER_INPUT` needs `customer_input_min` or `customer_input_max` and
  rejects `fixed_amount`. `LINE_ITEMS` takes no amount fields. In `update`, `null` removes `customer_input_min` or
  `customer_input_max`; one of them has to stay.
- `after_completion_type`: `REDIRECT` needs `after_completion_url`; `MESSAGE` needs `after_completion_message`.
- `update` needs at least one field. `status` accepts `ACTIVE`, `INACTIVE` or `ARCHIVED`. `EXPIRED` is set by the platform.
- `open` creates a checkout session and returns `redirect_url`. It needs an `ACTIVE`, unexpired link in `FIXED` or
  `CUSTOMER_INPUT` mode; otherwise the API answers 422.
- `archive` stops new checkouts. The link stays readable.
