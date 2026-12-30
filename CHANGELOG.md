# Changelog

## [4.1.0](https://github.com/hsrcpay/node-sdk/compare/v4.0.0...v4.1.0) (2026-12-30)


### Features

* unknown outcomes, longer payment timeouts and the current API ([#26](https://github.com/hsrcpay/node-sdk/issues/26)) ([525a2aa](https://github.com/hsrcpay/node-sdk/commit/525a2aa7a982db03921a221dcdc696339bb4c34e))

## [4.0.0](https://github.com/hsrcpay/node-sdk/compare/v3.0.0...v4.0.0) (2026-12-28)


### ⚠ BREAKING CHANGES

* the actor type of a connector is CONNECTOR ([#23](https://github.com/hsrcpay/node-sdk/issues/23))

### Features

* the actor type of a connector is CONNECTOR ([#23](https://github.com/hsrcpay/node-sdk/issues/23)) ([825ac1f](https://github.com/hsrcpay/node-sdk/commit/825ac1fbf087773ffaf64444223c71627e12ce5a))

## [3.0.0](https://github.com/hsrcpay/node-sdk/compare/v2.2.0...v3.0.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* (1) amounts on checkoutSessions.updateAmount, customer credits, pending invoice items and invoice lines are integers in minor units, not text; (2) payment link amounts are strings of digits, such as "2900"; (3) include_stats and include_archived are booleans; (4) guest and has_active_subscription take only "true" or "false"; (5) a query flag set to false is sent as false, leave it out to send nothing; (6) address, city, state and zip are gone from customers.update, use customers.addresses; (7) billing_cycle_anchor, period_start and period_end are ISO 8601 text with Z or a UTC offset; (8) preferences.card needs authentication on payments.confirm; (9) text patterns such as colour and card month are checked before a request is sent; (10) account.update returns the account without the requirement fields.

### Features

* follow the current API, with account requirements and card lookup ([#20](https://github.com/hsrcpay/node-sdk/issues/20)) ([59d18c5](https://github.com/hsrcpay/node-sdk/commit/59d18c5377ef8e84286a655dfff47c2ed747138c))
* regenerate from the HSRCPay API 2026-12-19 ([#17](https://github.com/hsrcpay/node-sdk/issues/17)) ([c03c261](https://github.com/hsrcpay/node-sdk/commit/c03c26143147da4411119c04afebe6ed52f45a46))

## [2.2.0](https://github.com/hsrcpay/node-sdk/compare/v2.1.0...v2.2.0) (2026-12-22)


### Features

* customer wallets, partial refunds and refunds to a wallet ([#16](https://github.com/hsrcpay/node-sdk/issues/16)) ([f0dbc6b](https://github.com/hsrcpay/node-sdk/commit/f0dbc6b0f35742e6cdcafea3c593772b3fd60f1c))

## [2.1.0](https://github.com/hsrcpay/node-sdk/compare/v2.0.0...v2.1.0) (2026-12-21)


### ⚠ BREAKING CHANGES

* PaymentMethod and the transaction payment method drop is_guest, save_preference and second_fingerprint; they carry usage (single_use or saved), and PaymentMethod also saved_from_id and consumed_at. Payment method status gains CONSUMED.

### Features

* account branding and checkout configuration, regenerated with sdkgen 0.1.1 ([9abf534](https://github.com/hsrcpay/node-sdk/commit/9abf534eda17cf9ecea8c11ddc71fabddaecae79))
* payments.prepare, payments.preparations.retrieve and payments.continue, client_confirm next action and the provider catalog browser field (regenerated with sdkgen 0.1.1) ([95fd9b1](https://github.com/hsrcpay/node-sdk/commit/95fd9b13ac13db8c5b7452f6dc8459cd6c90033f))
* public client payments.prepare for card entry origins, preparation risk entry and entry_origin, payment method usage (regenerated with sdkgen 0.1.1) ([3d4f054](https://github.com/hsrcpay/node-sdk/commit/3d4f054070585633d3d5ade5135190c8155b4c8f))

## [2.0.0](https://github.com/hsrcpay/node-sdk/compare/v2.0.1-rc.1...v2.0.0) (2026-12-19)


### ⚠ BREAKING CHANGES

* generate the SDK with sdkgen for HSRCPay API 2026-12-19 ([#10](https://github.com/hsrcpay/node-sdk/issues/10))

### Features

* generate the SDK with sdkgen for HSRCPay API 2026-12-19 ([#10](https://github.com/hsrcpay/node-sdk/issues/10)) ([b46aeb5](https://github.com/hsrcpay/node-sdk/commit/b46aeb572a73e155408d9f1e7c705c8752c5867c))

## [2.0.1-rc.1](https://github.com/hsrcpay/node-sdk/compare/v2.0.0-rc.1...v2.0.1-rc.1) (2026-12-11)


### Bug Fixes

* sync payments, credit ledger, products, account and webhooks with the API ([#8](https://github.com/hsrcpay/node-sdk/issues/8)) ([6f31837](https://github.com/hsrcpay/node-sdk/commit/6f318370d2c2f844b45391bbe0d2c77d79335bc7))

## [2.0.0-rc.1](https://github.com/hsrcpay/node-sdk/compare/v1.1.0-rc.1...v2.0.0-rc.1) (2026-12-07)


### ⚠ BREAKING CHANGES

* payments.create drops auto_capture and secure_mode and payments.confirm drops routing_strategy; use preferences. Charge, Transaction, PaymentMethod, PaymentProvider and PaymentProviderConfig schemas follow the current API. paymentProviders.list is paginated and paymentProviders.methods is removed. paymentProviderConfigs.fees becomes feeRules and rules is removed. customers.update no longer takes address, city, state or zip. Only payments.confirm is retried with an idempotency key.

### Features

* sync the SDK with the current API ([5817adb](https://github.com/hsrcpay/node-sdk/commit/5817adb50fccf01b3c9c0767e72602772fab1675))

## [1.1.0-rc.1](https://github.com/hsrcpay/node-sdk/compare/v1.0.0-rc.1...v1.1.0-rc.1) (2026-12-05)


### Features

* sync with the current API and add the missing resources ([9a76e91](https://github.com/hsrcpay/node-sdk/commit/9a76e91247c2539cbc534377c3db64cbf28806c2))

## 1.0.0-rc.1 (2026-11-15)


### ci

* publish prereleases under the rc dist-tag ([be004a8](https://github.com/hsrcpay/node-sdk/commit/be004a832b90c7c91ce70694653190933288af26))


### Features

* add customers, products, prices and checkout sessions, a publishable-key client and an error classifier ([450087e](https://github.com/hsrcpay/node-sdk/commit/450087e8ef33435f238a1d8347fa6a3d07e1afa0))
* add disputes, subscriptions and invoices resources with docs and contract tests ([6f85aef](https://github.com/hsrcpay/node-sdk/commit/6f85aefe9d8dc5947dee9ebad4f225d3fdb84fb6))
* add payments and refunds client with retries, typed errors and unit tests; release only on version tags ([5d66c08](https://github.com/hsrcpay/node-sdk/commit/5d66c08284e1cc1a62629dd458c95a9836badc1e))
* zod-validated payments, charges and refunds client with contract tests ([7b3e02a](https://github.com/hsrcpay/node-sdk/commit/7b3e02a023a1a75a72aeacbec39ca0fec5445c47))


### Documentation

* document the new resources, publishable keys, account_id rules and error classification ([1dec64a](https://github.com/hsrcpay/node-sdk/commit/1dec64a4f4a88e40a0aaa768d48d11f3f39c5f09))
* lean README, docs folder and community health files ([83cdd52](https://github.com/hsrcpay/node-sdk/commit/83cdd52c35f2996b260fffc1062db574b143a624))

## Changelog

All notable changes to `@hsrcpay/sdk` are documented here. This file is generated by
[release-please](https://github.com/googleapis/release-please) from conventional commits; do not edit it by hand.
Versions follow [Semantic Versioning](https://semver.org/).
