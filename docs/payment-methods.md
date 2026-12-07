# Payment methods

Needs a **secret key**. See [where `account_id` is needed](account-id.md).

| Method | Request |
|---|---|
| `paymentMethods.list(params?)` | `GET /v1/payment-methods` |
| `paymentMethods.retrieve(id)` | `GET /v1/payment-methods/:id` |
| `paymentMethods.create(params)` | `POST /v1/payment-methods` |
| `paymentMethods.attach(id, params)` | `POST /v1/payment-methods/:id/attach` |
| `paymentMethods.detach(id)` | `POST /v1/payment-methods/:id/detach` |
| `paymentMethods.delete(id)` | `DELETE /v1/payment-methods/:id` |

```ts
const wallet = await hsrcpay.paymentMethods.create({ kind: "wallet", brand: "cash_app_pay", cashtag: "$ada", customer_id: "cus_1" });
const crypto = await hsrcpay.paymentMethods.create({ kind: "crypto", asset: "usdc", network: "solana", refund_address: "7dHb..." });

await hsrcpay.paymentMethods.attach("pm_1", { customer_id: "cus_1" });
const { data } = await hsrcpay.paymentMethods.list({ customer_id: "cus_1", limit: 10 });
for (const method of data) console.log(method.method_key, method.display_suffix); // "card:visa" "1111"
```

## The payment method

- `kind` is `card`, `wallet`, `bank_debit`, `bank_transfer` or `crypto`. `method_key` names the exact method:
  `card:visa`, `wallet:cash_app_pay`, `crypto:usdc@solana`, `bank_debit:sepa`, `bank_transfer:eft`.
- `display_brand` and `display_suffix` are ready to show (for a card: `visa` and the last 4 digits).
- `details` holds the fields of the kind:
  - card: `brand` (lowercase network, `null` until a provider-hosted card page reports it), `acceptance_networks`,
    `funding`, `issuer`, `iin`, `exp_month`, `exp_year`, `holder_name_masked`;
  - wallet: `brand`, `masked_handle`;
  - bank_debit: `scheme` (`sepa`, `ach`), `bank_name`, `account_holder_masked`, `mandate_reference`;
  - bank_transfer: `rail` (`eft`, `fast`, `swift`), `bank_name`, `account_holder_masked`;
  - crypto: `asset`, `network`, `payer_address`, `refund_address`.
- Responses hold tokenized data only: never a card number, CVV or vault reference.

## Notes

- `create` makes a wallet (`brand`: `cash_app_pay`, `papara`, `paypal`; optional `handle` up to 254 characters,
  `cashtag` up to 21) or a crypto method (`asset` and `network`, 1 to 32 characters; optional `payer_address` and
  `refund_address`, up to 128). Handles are stored masked only. A method created with a `customer_id` is saved for
  that customer. Card methods are not created here: they are saved by confirming a payment with `save: true`.
- `create` is the only call here that takes `account_id` in the **body**. Omit it with an API key.
- `list` takes `account_id` (query, defaults to the account of the key), `customer_id`, `page` and `limit`.
- `attach` needs an active, non-guest method and a non-guest customer of the same account.
- `detach` removes the method from its current customer. `delete` detaches it and resolves with no data.
