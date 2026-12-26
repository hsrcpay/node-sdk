# Validation and types

The SDK defines every request and response with [Zod](https://zod.dev), generated from the HSRCPay API contract
(version `2026-12-19`). The same schemas validate your input before a request is sent and produce the TypeScript
types, so the two cannot drift.

## Request validation

Parameters are parsed on the client. A violation throws `HsrcpayValidationError` and nothing is sent:

```ts
try {
  await hsrcpay.payments.create({ amount: 5 });
} catch (error) {
  // HsrcpayValidationError: Invalid payments.create params: amount: Too small: expected number to be >=10
}
```

Objects are strict: an unknown key is rejected, which catches typos. The SDK checks what the contract states: types,
required fields, enums, numeric or length limits and text patterns (a card's expiry and CVV, colors, feature keys, dates
of reports). The card number itself is checked by the API. Metadata takes at most 100 keys. The API stays the source of
truth for business rules and answers 400 for the rest. An error names the field and the rule, never the value.

## Response validation

Off by default, so a new field or enum value on the API never breaks a running integration. Turn it on in tests or
staging to detect drift:

```ts
new HsrcpayClient({ apiKey, validateResponses: true });
```

A mismatch throws `HsrcpayResponseError` with the Zod `issues`. Response objects allow unknown extra fields.

## Types and schemas

Types are inferred from the schemas and exported by name, as are the schemas themselves:

```ts
import { PaymentSchema, type Payment, type CreatePaymentParams } from "@hsrcpay/sdk";

const parsed = PaymentSchema.parse(webhookPayload);
```

`Zod` is a regular dependency of the package.
