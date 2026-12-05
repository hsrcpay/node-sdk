import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  CreateMeterParamsSchema,
  IngestMeterEventsParamsSchema,
  ListMetersParamsSchema,
  MeterEventIngestItemSchema,
  MeterEventSummariesParamsSchema,
  MeterEventSummarySchema,
  MeterScopeParamsSchema,
  MeterSchema,
  UpdateMeterParamsSchema,
  type CreateMeterParams,
  type IngestMeterEventsParams,
  type ListMetersParams,
  type Meter,
  type MeterEventIngestItem,
  type MeterEventSummariesParams,
  type MeterEventSummary,
  type MeterScopeParams,
  type UpdateMeterParams,
} from "./schemas";

/** Meters turn raw events into usage per customer. Meters are deactivated, never deleted. */
export class MetersResource extends Resource {
  /** `account_id` is sent as a query parameter; omit it with an API key. */
  create(params: CreateMeterParams, options: MutationOptions = {}): Promise<Meter> {
    const { account_id, ...body } = this.input(CreateMeterParamsSchema, params, "meters.create params");
    return this.http.data({ method: "POST", path: "/v1/billing/meters", query: { account_id }, body, ...options }, MeterSchema);
  }

  list(params: ListMetersParams = {}, options: RequestOptions = {}): Promise<Page<Meter>> {
    const query = this.input(ListMetersParamsSchema, params, "meters.list params");
    return this.http.page({ method: "GET", path: "/v1/billing/meters", query, ...options }, MeterSchema);
  }

  retrieve(meterId: string, params: MeterScopeParams = {}, options: RequestOptions = {}): Promise<Meter> {
    const id = this.id(meterId, "meterId");
    const query = this.input(MeterScopeParamsSchema, params, "meters.retrieve params");
    return this.http.data({ method: "GET", path: `/v1/billing/meters/${id}`, query, ...options }, MeterSchema);
  }

  update(meterId: string, params: UpdateMeterParams, options: MutationOptions = {}): Promise<Meter> {
    const id = this.id(meterId, "meterId");
    const { account_id, ...body } = this.input(UpdateMeterParamsSchema, params, "meters.update params");
    return this.http.data({ method: "PATCH", path: `/v1/billing/meters/${id}`, query: { account_id }, body, ...options }, MeterSchema);
  }

  /** Stops the meter from accepting new events. Its rows stay. */
  deactivate(meterId: string, params: MeterScopeParams = {}, options: MutationOptions = {}): Promise<Meter> {
    const id = this.id(meterId, "meterId");
    const query = this.input(MeterScopeParamsSchema, params, "meters.deactivate params");
    return this.http.data({ method: "POST", path: `/v1/billing/meters/${id}/deactivate`, query, ...options }, MeterSchema);
  }

  /** Lets the meter accept events again. */
  reactivate(meterId: string, params: MeterScopeParams = {}, options: MutationOptions = {}): Promise<Meter> {
    const id = this.id(meterId, "meterId");
    const query = this.input(MeterScopeParamsSchema, params, "meters.reactivate params");
    return this.http.data({ method: "POST", path: `/v1/billing/meters/${id}/reactivate`, query, ...options }, MeterSchema);
  }

  /**
   * Usage of one customer on the meter per UTC hour or UTC day, from processed buckets. Windows without data are
   * omitted. A range that yields more than 1000 windows is refused by the API.
   */
  eventSummaries(meterId: string, params: MeterEventSummariesParams, options: RequestOptions = {}): Promise<MeterEventSummary[]> {
    const id = this.id(meterId, "meterId");
    const query = this.input(MeterEventSummariesParamsSchema, params, "meters.eventSummaries params");
    return this.http.data(
      { method: "GET", path: `/v1/billing/meters/${id}/event-summaries`, query, ...options },
      MeterEventSummarySchema.array(),
    );
  }
}

/**
 * Ingests usage events (`POST /v1/billing/meter-events`). A batch answers per event: `accepted`, `duplicate` or
 * `invalid`. A single event that is invalid fails with an API error instead (400 `{ code, message }`).
 */
export class MeterEventsResource extends Resource {
  ingest(params: IngestMeterEventsParams, options: MutationOptions = {}): Promise<MeterEventIngestItem[]> {
    const { account_id, ...body } = this.input(IngestMeterEventsParamsSchema, params, "meterEvents.ingest params");
    return this.http.data(
      { method: "POST", path: "/v1/billing/meter-events", query: { account_id }, body, ...options },
      MeterEventIngestItemSchema.array(),
    );
  }
}
