import type { HttpClient } from "../../core/http";
import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreateInvoiceParamsSchema,
  InvoiceLineItemParamsSchema,
  InvoiceLineItemSchema,
  InvoiceSchema,
  ListInvoicesParamsSchema,
  UpdateInvoiceLineItemParamsSchema,
  UpdateInvoiceParamsSchema,
  type CreateInvoiceParams,
  type Invoice,
  type InvoiceLineItem,
  type InvoiceLineItemParams,
  type ListInvoicesParams,
  type UpdateInvoiceLineItemParams,
  type UpdateInvoiceParams,
} from "./schemas";

/**
 * Line items of a draft invoice. A refused line change answers a bare `{ code }` (read `error.errorCode`): 409
 * `invoice_not_draft` when the invoice is no longer a draft, 409 `system_line_not_removable` when removing a
 * platform-generated line, 400 `system_line_type_not_allowed` when adding a platform-generated line type.
 */
export class InvoiceLinesResource extends Resource {
  /** Adds a `custom`, `discount` or `tax` line; other types answer 400 `system_line_type_not_allowed`. */
  add(invoiceId: string, params: InvoiceLineItemParams, options: MutationOptions = {}): Promise<InvoiceLineItem> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/lines`;
    const body = this.input(InvoiceLineItemParamsSchema, params, "invoices.lines.add params");
    return this.http.data({ method: "POST", path, body, ...options }, InvoiceLineItemSchema);
  }

  /**
   * Changes a draft line. Send every field the line should keep: the API resets the fields left out (see
   * `UpdateInvoiceLineItemParams`).
   */
  update(
    invoiceId: string,
    lineId: string,
    params: UpdateInvoiceLineItemParams,
    options: MutationOptions = {},
  ): Promise<InvoiceLineItem> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/lines/${this.id(lineId, "lineId")}`;
    const line = this.input(UpdateInvoiceLineItemParamsSchema, params, "invoices.lines.update params");
    return this.http.data({ method: "PATCH", path, body: { line }, ...options }, InvoiceLineItemSchema);
  }

  /** Removes a draft line. A platform-generated line answers 409 `system_line_not_removable`. */
  remove(invoiceId: string, lineId: string, options: RequestOptions = {}): Promise<void> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/lines/${this.id(lineId, "lineId")}`;
    return this.http.data({ method: "DELETE", path, ...options });
  }
}

export class InvoicesResource extends Resource {
  readonly lines: InvoiceLinesResource;

  constructor(http: HttpClient) {
    super(http);
    this.lines = new InvoiceLinesResource(http);
  }

  /**
   * Creates a draft invoice. `account_id` is sent as a query parameter; omit it with an API key. A platform-generated
   * line type in `lines` is refused with 400 and `errorCode` `system_line_type_not_allowed`.
   */
  create(params: CreateInvoiceParams, options: MutationOptions = {}): Promise<Invoice> {
    const { account_id, ...body } = this.input(CreateInvoiceParamsSchema, params, "invoices.create params");
    return this.http.data({ method: "POST", path: "/v1/invoices", query: { account_id }, body, ...options }, InvoiceSchema);
  }

  list(params: ListInvoicesParams = {}, options: RequestOptions = {}): Promise<Page<Invoice>> {
    const query = this.input(ListInvoicesParamsSchema, params, "invoices.list params");
    return this.http.page({ method: "GET", path: "/v1/invoices", query, ...options }, InvoiceSchema);
  }

  /** The invoice id identifies the account; there is no `account_id` parameter. */
  retrieve(invoiceId: string, options: RequestOptions = {}): Promise<Invoice> {
    return this.http.data({ method: "GET", path: `/v1/invoices/${this.id(invoiceId, "invoiceId")}`, ...options }, InvoiceSchema);
  }

  /** Updates a draft invoice (description, collection behavior, metadata). */
  update(invoiceId: string, params: UpdateInvoiceParams, options: MutationOptions = {}): Promise<Invoice> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}`;
    const invoice = this.input(UpdateInvoiceParamsSchema, params, "invoices.update params");
    return this.http.data({ method: "PATCH", path, body: { invoice }, ...options }, InvoiceSchema);
  }

  /**
   * Deletes a draft invoice: the API voids it and keeps it in the history, and gives back a customer credit applied to
   * it. Answers 204. Any other status answers 400.
   */
  delete(invoiceId: string, options: RequestOptions = {}): Promise<void> {
    return this.http.data({ method: "DELETE", path: `/v1/invoices/${this.id(invoiceId, "invoiceId")}`, ...options });
  }

  /** Moves a draft to `open`. */
  finalize(invoiceId: string, options: MutationOptions = {}): Promise<Invoice> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/finalize`;
    return this.http.data({ method: "POST", path, ...options }, InvoiceSchema);
  }

  /** Marks an `open` or `uncollectible` invoice as `paid`, for a payment collected outside the platform. */
  markPaid(invoiceId: string, options: MutationOptions = {}): Promise<Invoice> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/mark-paid`;
    return this.http.data({ method: "POST", path, ...options }, InvoiceSchema);
  }

  /** Writes off an `open` invoice as `uncollectible`. It can still be paid or voided afterwards. */
  markUncollectible(invoiceId: string, options: MutationOptions = {}): Promise<Invoice> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/mark-uncollectible`;
    return this.http.data({ method: "POST", path, ...options }, InvoiceSchema);
  }

  /** Voids a `draft`, `open` or `uncollectible` invoice. */
  void(invoiceId: string, options: MutationOptions = {}): Promise<Invoice> {
    const path = `/v1/invoices/${this.id(invoiceId, "invoiceId")}/void`;
    return this.http.data({ method: "POST", path, ...options }, InvoiceSchema);
  }
}
