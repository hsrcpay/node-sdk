# @hsrcpay/sdk

[![npm](https://img.shields.io/npm/v/@hsrcpay/sdk)](https://www.npmjs.com/package/@hsrcpay/sdk)
[![CI](https://github.com/hsrcpay/node-sdk/actions/workflows/ci.yaml/badge.svg)](https://github.com/hsrcpay/node-sdk/actions/workflows/ci.yaml)
[![License](https://img.shields.io/badge/license-HSRCPAY%20API%20Client-blue)](./LICENSE)

The official Node.js and TypeScript SDK for [HSRCPay](https://hsrcpay.com): payments, customers, products and prices,
hosted checkout, payment links, subscriptions, invoices, entitlements and usage metering, webhooks and account settings,
with fully typed requests and responses.

This release targets HSRCPay API version `2026-12-19`, sent on every request as the `Hsrcpay-Version` header. The
package follows semver; the API version is pinned per release.

## Install

```sh
bun add @hsrcpay/sdk
```

Requires Node.js 20+ or Bun. Works with ESM and CommonJS.

## Quick start

```ts
import { HsrcpayClient } from "@hsrcpay/sdk";

const hsrcpay = new HsrcpayClient({ apiKey: process.env.HSRCPAY_API_KEY! });

const payment = await hsrcpay.payments.create({ amount: 2500, currency: "TRY" });

const { payment: confirmed } = await hsrcpay.payments.confirm(
  payment.id,
  { payment_method: { type: "card", data: { name, pan, month, year, cvv } } },
  { idempotencyKey: "order-1042" },
);

await hsrcpay.payments.refund(confirmed.id, { reason: "CUSTOMER_REQUEST" });
```

Amounts are integers in minor units (`2500` is 25.00). Keys starting with `sk_test_` use the sandbox.

## Resources

`HsrcpayClient` (secret key, server-side):

| Resource | Methods |
|---|---|
| `payments` | `create`, `retrieve`, `list`, `confirm`, `capture`, `cancel`, `refund`, `accept`, `methods`, `timeline`, `lookupCard` |
| `charges`, `refunds` | `retrieve`, `list` |
| `transactions` | `retrieve` |
| `routingPlans` | `list`, `retrieve` |
| `routingPolicy` (+ `draft`, `versions`, `testCases`) | `retrieve`, `disable`, `validate`, `simulate`, `replay`; `draft.save`, `discard`, `diff`, `publish`; `versions.list`, `retrieve`, `diff`, `restore`; `testCases.list`, `create`, `update`, `delete`, `run` |
| `disputes` | `list`, `retrieve`, `update`, `accept`, `createTest`, `closeTest` |
| `paymentMethods` | `list`, `retrieve`, `create`, `delete`, `attach`, `detach` |
| `paymentProviders` | `list`, `retrieve` |
| `paymentProviderConfigs` (+ `feeRules`) | `list`, `create`, `retrieve`, `update`, `delete`, `routing`; `feeRules.list`, `create`, `update`, `delete`, `options` |
| `customers` (+ `addresses`, `pendingInvoiceItems`, `credits`, `entitlements`) | `create`, `retrieve`, `list`, `update`, `delete`; `addresses.create`, `update`, `markPrimary`, `delete`; `pendingInvoiceItems.list`, `add`, `invoice`, `void`; `credits.balance`, `transactions`, `issue`, `apply`, `adjust`; `entitlements.active`, `grants.list`, `create`, `revoke`, `creditLedger.list`, `adjust` |
| `wallets` (+ `transactions`, `grants`, `holds`, `autoTopUp`) | `create`, `retrieve`, `list`, `update`, `freeze`, `unfreeze`, `archive`, `credit`, `debit`, `redeem`, `transferCredits`, `statement`; `transactions.list`, `reverse`; `grants.list`; `holds.create`, `retrieve`, `list`, `capture`, `release`; `autoTopUp.retrieve`, `update`, `delete` |
| `walletGiftCodes` | `create`, `list`, `disable` |
| `products` (+ `prices`, `features`) | `create`, `retrieve`, `list`, `update`, `updateStatus`, `delete`, `usage`; `prices.list`, `create`, `retrieve`, `update`, `updateStatus`, `delete`; `features.list`, `set`, `remove` |
| `prices` | `list`, `retrieve` |
| `checkoutSessions` | `create`, `retrieve`, `list`, `update`, `expire`, `search` |
| `paymentLinks` | `create`, `retrieve`, `list`, `update`, `archive`, `open`, `stats` |
| `subscriptions` (+ `changes`) | `create`, `retrieve`, `list`, `update`, `cancel`, `resume`, `extendTrial`, `retryPayment`, `sendReminder`, `stats`; `changes.list`, `preview`, `schedule`, `cancel` |
| `invoices` (+ `lines`) | `create`, `retrieve`, `list`, `update`, `delete`, `finalize`, `markPaid`, `markUncollectible`, `void`, `pay`, `summary`; `lines.add`, `update`, `remove` |
| `billingSettings` | `retrieve`, `update` |
| `features` | `create`, `list`, `retrieve`, `update`, `archive` |
| `entitlements` | `check` |
| `meters`, `meterEvents` | `create`, `list`, `retrieve`, `update`, `deactivate`, `reactivate`, `eventSummaries`; `meterEvents.ingest` |
| `account` (+ `settings`, `activity`, `requirements`) | `retrieve`, `update`, `delete`; `settings.retrieve`, `update`, `audit`; `activity.list`, `retrieve`; `requirements.list`, `retrieve`, `submit` |
| `webhooks` (+ `deliveries`) | `list`, `create`, `retrieve`, `update`, `delete`, `secret`; `deliveries.list`, `retrieve`, `retryFailed` |
| `reports` | `paymentsSummary`, `export`, `today` |
| `search` | `query` |

Incoming webhooks: `verifyWebhookSignature` and `constructWebhookEvent` check the `Hsrcpay-Signature` (or
`X-Hsrcpay-Signature`) header, see [Webhooks](docs/webhooks.md).

`HsrcpayPublicClient` (publishable key, browsers): `checkoutSessions.retrieveByToken`, `updateAmount`, `useWallet`, `prepare` and
`payments.retrieve`, `prepare` (registered card entry origins only), `confirm`, `continue`, `methods`, `timeline`, see
[Publishable keys and browsers](docs/public-client.md).

## Documentation

- [Getting started](docs/getting-started.md)
- [Configuration](docs/configuration.md)
- Payments: [Payments](docs/payments.md), [Transactions](docs/transactions.md), [Routing plans](docs/routing-plans.md), [Routing policy](docs/routing-policy.md), [Disputes](docs/disputes.md), [Payment methods](docs/payment-methods.md), [Payment providers](docs/payment-providers.md), [Payment provider configs](docs/payment-provider-configs.md)
- Commerce: [Customers](docs/customers.md), [Customer credits](docs/customer-credits.md), [Wallets](docs/wallets.md), [Products and prices](docs/catalog.md), [Hosted checkout](docs/checkout.md), [Payment links](docs/payment-links.md)
- Billing: [Subscriptions](docs/subscriptions.md), [Invoices](docs/invoices.md), [Entitlements](docs/entitlements.md), [Meters](docs/meters.md)
- Account: [Account, settings and billing settings](docs/account.md), [Webhooks](docs/webhooks.md), [Reports](docs/reports.md), [Search](docs/search.md)
- [Publishable keys and browsers](docs/public-client.md)
- [Where `account_id` is needed](docs/account-id.md)
- [Errors](docs/errors.md)
- [Retries and idempotency](docs/retries-and-idempotency.md)
- [Validation and types](docs/validation.md)
- [Releasing (maintainers)](docs/releasing.md)

API reference: [hsrcpay.com/docs](https://hsrcpay.com/docs).

## Support

Bugs and feature requests: [GitHub issues](https://github.com/hsrcpay/node-sdk/issues). Security issues: see
[SECURITY.md](SECURITY.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[HSRCPAY API Client License v1.0](./LICENSE).
