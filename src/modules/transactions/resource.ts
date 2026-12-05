import { Resource } from "../../core/resource";
import type { RequestOptions } from "../../core/schemas";
import { TransactionSchema, type Transaction } from "./schemas";

export class TransactionsResource extends Resource {
  /** Looks up by payment id, not by transaction id: a transaction is the payment context of one payment. */
  retrieve(paymentId: string, options: RequestOptions = {}): Promise<Transaction> {
    const path = `/v1/transactions/${this.id(paymentId, "paymentId")}`;
    return this.http.data({ method: "GET", path, ...options }, TransactionSchema);
  }
}
