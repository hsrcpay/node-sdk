import { assertServerEnvironment, createHttpClient, type BaseClientOptions } from "./core/config";
import { KeyKind } from "./core/key";
import { AccountResource } from "./modules/account";
import { BillingSettingsResource } from "./modules/billing-settings";
import { ChargesResource } from "./modules/charges";
import { CheckoutSessionsResource } from "./modules/checkout-sessions";
import { CustomersResource } from "./modules/customers";
import { DisputesResource } from "./modules/disputes";
import { EntitlementsResource } from "./modules/entitlements";
import { FeaturesResource } from "./modules/features";
import { InvoicesResource } from "./modules/invoices";
import { MeterEventsResource, MetersResource } from "./modules/meters";
import { PaymentLinksResource } from "./modules/payment-links";
import { PaymentMethodsResource } from "./modules/payment-methods";
import { PaymentProviderConfigsResource } from "./modules/payment-provider-configs";
import { PaymentProvidersResource } from "./modules/payment-providers";
import { PaymentsResource } from "./modules/payments";
import { PricesResource } from "./modules/prices";
import { ProductsResource } from "./modules/products";
import { RefundsResource } from "./modules/refunds";
import { ReportsResource } from "./modules/reports";
import { RoutingPlansResource } from "./modules/routing-plans";
import { RoutingPolicyResource } from "./modules/routing-policy";
import { SearchResource } from "./modules/search";
import { SubscriptionsResource } from "./modules/subscriptions";
import { TransactionsResource } from "./modules/transactions";
import { WebhooksResource } from "./modules/webhooks";

export type HsrcpayClientOptions = BaseClientOptions & {
  /** Secret API key (`sk_live_...` or `sk_test_...`). Test keys use the sandbox. Server-side only. */
  apiKey: string;
  /** The client holds a secret key and refuses to start in a browser unless you opt in. */
  dangerouslyAllowBrowser?: boolean;
};

/** Server-side client for a secret key: the full account API. For browsers use `HsrcpayPublicClient`. */
export class HsrcpayClient {
  // Payments
  readonly payments: PaymentsResource;
  readonly charges: ChargesResource;
  readonly refunds: RefundsResource;
  readonly disputes: DisputesResource;
  readonly transactions: TransactionsResource;
  readonly routingPlans: RoutingPlansResource;
  readonly routingPolicy: RoutingPolicyResource;
  readonly paymentMethods: PaymentMethodsResource;
  readonly paymentProviders: PaymentProvidersResource;
  readonly paymentProviderConfigs: PaymentProviderConfigsResource;
  // Customers and catalog
  readonly customers: CustomersResource;
  readonly products: ProductsResource;
  readonly prices: PricesResource;
  readonly checkoutSessions: CheckoutSessionsResource;
  readonly paymentLinks: PaymentLinksResource;
  // Billing
  readonly subscriptions: SubscriptionsResource;
  readonly invoices: InvoicesResource;
  readonly billingSettings: BillingSettingsResource;
  readonly features: FeaturesResource;
  readonly entitlements: EntitlementsResource;
  readonly meters: MetersResource;
  readonly meterEvents: MeterEventsResource;
  // Account
  readonly account: AccountResource;
  readonly webhooks: WebhooksResource;
  readonly reports: ReportsResource;
  readonly search: SearchResource;

  constructor(options: HsrcpayClientOptions) {
    assertServerEnvironment(options.dangerouslyAllowBrowser);
    const http = createHttpClient(options.apiKey, KeyKind.SECRET, options, "HsrcpayClient");
    this.payments = new PaymentsResource(http);
    this.charges = new ChargesResource(http);
    this.refunds = new RefundsResource(http);
    this.disputes = new DisputesResource(http);
    this.transactions = new TransactionsResource(http);
    this.routingPlans = new RoutingPlansResource(http);
    this.routingPolicy = new RoutingPolicyResource(http);
    this.paymentMethods = new PaymentMethodsResource(http);
    this.paymentProviders = new PaymentProvidersResource(http);
    this.paymentProviderConfigs = new PaymentProviderConfigsResource(http);
    this.customers = new CustomersResource(http);
    this.products = new ProductsResource(http);
    this.prices = new PricesResource(http);
    this.checkoutSessions = new CheckoutSessionsResource(http);
    this.paymentLinks = new PaymentLinksResource(http);
    this.subscriptions = new SubscriptionsResource(http);
    this.invoices = new InvoicesResource(http);
    this.billingSettings = new BillingSettingsResource(http);
    this.features = new FeaturesResource(http);
    this.entitlements = new EntitlementsResource(http);
    this.meters = new MetersResource(http);
    this.meterEvents = new MeterEventsResource(http);
    this.account = new AccountResource(http);
    this.webhooks = new WebhooksResource(http);
    this.reports = new ReportsResource(http);
    this.search = new SearchResource(http);
  }
}
