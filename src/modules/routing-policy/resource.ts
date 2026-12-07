import type { HttpClient } from "../../core/http";
import { Resource } from "../../core/resource";
import type { MutationOptions, Page, RequestOptions } from "../../core/schemas";
import {
  DisableRoutingPolicyParamsSchema,
  DisabledRoutingPolicySchema,
  ListRoutingPolicyVersionsParamsSchema,
  RetrieveRoutingPolicyParamsSchema,
  RetrieveRoutingPolicyVersionParamsSchema,
  RoutingPolicySchema,
  RoutingPolicyVersionSchema,
  RoutingSimulationSchema,
  SaveRoutingPolicyParamsSchema,
  SavedRoutingPolicySchema,
  SimulateRoutingPolicyParamsSchema,
  type DisableRoutingPolicyParams,
  type DisabledRoutingPolicy,
  type ListRoutingPolicyVersionsParams,
  type RetrieveRoutingPolicyParams,
  type RetrieveRoutingPolicyVersionParams,
  type RoutingPolicy,
  type RoutingPolicyVersion,
  type RoutingSimulation,
  type SaveRoutingPolicyParams,
  type SavedRoutingPolicy,
  type SimulateRoutingPolicyParams,
} from "./schemas";

const PATH = "/v1/routing-policy";

/** Version history of the routing policy, newest first. */
export class RoutingPolicyVersionsResource extends Resource {
  list(params: ListRoutingPolicyVersionsParams = {}, options: RequestOptions = {}): Promise<Page<RoutingPolicyVersion>> {
    const query = this.input(ListRoutingPolicyVersionsParamsSchema, params, "routingPolicy.versions.list params");
    return this.http.page({ method: "GET", path: `${PATH}/versions`, query, ...options }, RoutingPolicyVersionSchema);
  }

  /** One version with its rules, active or archived. */
  retrieve(
    versionId: string,
    params: RetrieveRoutingPolicyVersionParams = {},
    options: RequestOptions = {},
  ): Promise<RoutingPolicy> {
    const path = `${PATH}/versions/${this.id(versionId, "versionId")}`;
    const query = this.input(RetrieveRoutingPolicyVersionParamsSchema, params, "routingPolicy.versions.retrieve params");
    return this.http.data({ method: "GET", path, query, ...options }, RoutingPolicySchema);
  }
}

/**
 * The account routing policy: ordered rules that pick and order provider configs for a payment. Without an active
 * policy the account runs on autopilot (cost order). Needs a secret key. `account_id` goes in the query and defaults
 * to the account of the API key.
 */
export class RoutingPolicyResource extends Resource {
  readonly versions: RoutingPolicyVersionsResource;

  constructor(http: HttpClient) {
    super(http);
    this.versions = new RoutingPolicyVersionsResource(http);
  }

  /** The active policy, or `null` when the account runs on autopilot. */
  retrieve(params: RetrieveRoutingPolicyParams = {}, options: RequestOptions = {}): Promise<RoutingPolicy | null> {
    const query = this.input(RetrieveRoutingPolicyParamsSchema, params, "routingPolicy.retrieve params");
    return this.http.data({ method: "GET", path: PATH, query, ...options }, RoutingPolicySchema.nullable());
  }

  /**
   * Writes the full rule list as a new version and activates it; the previous version is archived. Rule errors
   * answer 422 with `details.errors`; warnings are saved and returned.
   *
   * Every call writes a new version, so this `PUT` is sent once by default (`maxRetries: 0`), unlike other `PUT`
   * calls. Pass `maxRetries` in `options` to retry anyway.
   */
  save(params: SaveRoutingPolicyParams, options: MutationOptions = {}): Promise<SavedRoutingPolicy> {
    const { account_id, ...body } = this.input(SaveRoutingPolicyParamsSchema, params, "routingPolicy.save params");
    return this.http.data(
      { method: "PUT", path: PATH, query: { account_id }, body, ...options, maxRetries: options.maxRetries ?? 0 },
      SavedRoutingPolicySchema,
    );
  }

  /** Archives the active policy: payments go back to autopilot. */
  disable(params: DisableRoutingPolicyParams = {}, options: RequestOptions = {}): Promise<DisabledRoutingPolicy> {
    const query = this.input(DisableRoutingPolicyParamsSchema, params, "routingPolicy.disable params");
    return this.http.data({ method: "DELETE", path: PATH, query, ...options }, DisabledRoutingPolicySchema);
  }

  /**
   * Runs the real resolver on a sample payment with the candidate `rules`, or the active policy when `rules` is
   * left out. Writes nothing.
   */
  simulate(params: SimulateRoutingPolicyParams, options: RequestOptions = {}): Promise<RoutingSimulation> {
    const { account_id, ...body } = this.input(SimulateRoutingPolicyParamsSchema, params, "routingPolicy.simulate params");
    return this.http.data(
      { method: "POST", path: `${PATH}/simulate`, query: { account_id }, body, ...options },
      RoutingSimulationSchema,
    );
  }
}
