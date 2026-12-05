/* eslint-disable */
/* tslint:disable */
// @ts-nocheck
/*
 * ---------------------------------------------------------------
 * ## THIS FILE WAS GENERATED VIA SWAGGER-TYPESCRIPT-API        ##
 * ##                                                           ##
 * ## AUTHOR: acacode                                           ##
 * ## SOURCE: https://github.com/acacode/swagger-typescript-api ##
 * ---------------------------------------------------------------
 */

/** When a WaitForInstances step settles. */
export type WaitForInstancesMode = "all" | "any";

/**
 * Data types for variables.
 * Matches the operator field types for consistency.
 */
export type VariableType =
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "array"
  | "object"
  | "file"
  | "connection";

/**
 * Type hints for reference values.
 * Used to interpret data from unknown sources (e.g., HTTP responses).
 *
 * Note: Type names are aligned with VariableType for consistency:
 * - `integer` for whole numbers
 * - `number` for floating point
 * - `boolean` for true/false
 * - `json` for pass-through JSON (distinct from `object`/`array` in VariableType)
 *
 * Coercion policy: `string`/`boolean` are total (any value has a
 * representation), and `json`/`file` pass through untouched. `integer`/`number`
 * are partial — `null` stays `null`, but a present value that cannot be parsed
 * as the requested type fails the step rather than silently coercing to `0`.
 * The reference's `default` (see [`ReferenceValue`]) supplies an explicit
 * fallback for such values.
 */
export type ValueType =
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "object"
  | "array"
  | "json"
  | "file";

/** What a dry run does with an effect no mock answers. */
export type Unmocked = "error" | "synthesize" | "real";

/** Trigger type for invocation triggers */
export type TriggerType = "HTTP" | "CRON" | "EMAIL" | "APPLICATION";

export type Tone = "ok" | "waiting" | "failed" | "running" | "muted";

/**
 * Optional secondary text-index annotation for string-typed columns.
 *
 * `Trigram` causes a `gin_trgm_ops` GIN index to be created alongside the
 * table, which speeds up `SIMILARITY_GTE` and `similarity()` scoring.
 */
export type TextIndexKind = "none" | "trigram";

/** What a text is written in. */
export type TextFormat = "markdown" | "plain";

/** Termination type providing context for why an execution terminated */
export type TerminationType =
  | "normal_completion"
  | "user_initiated"
  | "queue_timeout"
  | "execution_timeout"
  | "system_error"
  | "label_refused";

/**
 * Match type for switch cases.
 *
 * The comparison (`GT`, `GTE`, `LT`, `LTE`, `EQ`, `NE`), string, array and
 * emptiness operators of [`ConditionOperator`], plus the Switch-only `BETWEEN`
 * and `RANGE`. The logical operators (`AND`, `OR`, `NOT`), `LENGTH` and the
 * search operators (`MATCH`, `SIMILARITY_GTE`, the distance operators) are not
 * match types: a case compares the switch value with its `match`.
 */
export type SwitchMatchType =
  | "GT"
  | "GTE"
  | "LT"
  | "LTE"
  | "EQ"
  | "NE"
  | "STARTS_WITH"
  | "ENDS_WITH"
  | "CONTAINS"
  | "IN"
  | "NOT_IN"
  | "IS_DEFINED"
  | "IS_EMPTY"
  | "IS_NOT_EMPTY"
  | "BETWEEN"
  | "RANGE";

/** Why a `suspended` execution is not running. */
export type SuspensionReason =
  | "paused"
  | "waiting_signal"
  | "waiting_instances"
  | "sleeping"
  | "shutdown";

export type Structure = "team" | "region" | "team_region" | "client" | "clean";

export type StartType = "request" | "schedule" | "email" | "app" | "workflow";

export type StartSource = "app" | "email" | "schedule" | "request";

/** Sort direction. JSON encoding is UPPERCASE (`"ASC"` / `"DESC"`). */
export type SortDirection = "ASC" | "DESC";

export type SkippedReason = "member" | "invited" | "invalid";

/**
 * Data types for schema fields.
 * Used in input/output schema definitions.
 */
export type SchemaFieldType =
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "array"
  | "object"
  | "file"
  | "connection";

/**
 * A run's display status: the engine's status (`running`, `suspended`, `completed`,
 * `failed`, `cancelled`), with `paused`, `retrying` and `sample` telling apart runs
 * the engine counts as one of those.
 */
export type RunStatus =
  | "running"
  | "paused"
  | "suspended"
  | "failed"
  | "completed"
  | "cancelled"
  | "retrying"
  | "sample";

/** Non-status predicates for status totals. Counts deliberately ignore pagination. */
export type RunRange = "today" | "yesterday" | "7d" | "custom";

/** Rate limit event types */
export type RateLimitEventType = "request" | "rate_limited" | "retry";

export type OperationDisplayKind =
  | "text"
  | "number"
  | "date"
  | "datetime"
  | "relative";

/** What became of a message. */
export type MessageState = "queued" | "started" | "delivered" | "failed";

/** Memory allocation tier for workflow execution */
export type MemoryTier = "S" | "M" | "L" | "XL";

export type MemberRole = "owner" | "admin" | "member" | "viewer";

/** Log level for Log steps */
export type LogLevel = "debug" | "info" | "warn" | "error";

/**
 * What a start does when its run label is held by another run of the same
 * workflow, which it is from that run's start until it ends.
 */
export type LabelConcurrency = "allow" | "queue" | "refuse" | "once";

/** Severity of a validation issue */
export type IssueSeverity = "error" | "warning";

/** Category of validation issue */
export type IssueCategory =
  | "missing_step"
  | "unknown_field_path"
  | "invalid_reference_path"
  | "missing_connection";

export type InstanceCommandEffect =
  | "requested"
  | "applied"
  | "unchanged"
  | "already_terminal";

/** Stable machine-readable reasons for managed submission failures. */
export type InputSubmissionCode =
  | "INPUT_NOT_FOUND"
  | "INPUT_INVALID_REQUEST"
  | "INPUT_INVALID_PAYLOAD"
  | "INPUT_INACTIVE"
  | "INPUT_ALREADY_ANSWERED"
  | "INPUT_OPERATION_CONFLICT"
  | "INPUT_UNAVAILABLE";

export type HelpArea =
  | "orders"
  | "documents"
  | "reconciliation"
  | "approvals"
  | "support"
  | "other";

export type GettingStartedKey =
  | "first_workflow"
  | "decide_next"
  | "ai_tool"
  | "invite";

export type GettingStartedItemState = "open" | "done" | "locked";

export type FieldAccessMode = "read_write" | "read" | "write";

/** Execution status representing the current state of a workflow execution */
export type ExecutionStatus =
  | "queued"
  | "compiling"
  | "running"
  | "suspended"
  | "completed"
  | "failed"
  | "timeout"
  | "cancelled";

/**
 * Where a live execution stands, finer than its `status`: whether it holds
 * execution resources and what resumes it.
 */
export type ExecutionPhase =
  | "running"
  | "waiting_in_process"
  | "suspended"
  | "paused"
  | "waiting_for_label";

/** Error severity for logging and alerting. */
export type ErrorSeverity = "info" | "warning" | "error" | "critical";

/**
 * Error category for retry behavior.
 *
 * Orthogonal to `ErrorSeverity`:
 * - `category`: `transient` (retryable) vs `permanent` (don't retry)
 * - `severity`: `error` for technical, `warning` for expected business outcomes
 */
export type ErrorCategory = "transient" | "permanent";

export type ControlKind =
  | "text"
  | "textarea"
  | "secret_textarea"
  | "password"
  | "number"
  | "toggle"
  | "select"
  | "multi_select"
  | "radio"
  | "date"
  | "datetime"
  | "date_range"
  | "number_range"
  | "tags"
  | "key_value"
  | "lookup"
  | "file";

export type ConnectionStatus =
  | "UNKNOWN"
  | "ACTIVE"
  | "REQUIRES_RECONNECTION"
  | "INVALID_CREDENTIALS"
  | "PENDING_CONFIRMATION";

/**
 * Canonical list of connection categories.
 *
 * Used for grouping connection types in the UI and API responses.
 * When adding a new integration, pick the most specific category that fits.
 */
export type ConnectionCategory =
  | "ecommerce"
  | "file_storage"
  | "llm"
  | "crm"
  | "erp"
  | "database"
  | "email"
  | "messaging"
  | "payment"
  | "cloud"
  | "api";

/**
 * Canonical list of authentication / credential types for connections.
 *
 * Describes **what credentials** are used to authenticate, not how they are
 * transported (e.g. bearer header is a delivery mechanism, not a credential type).
 */
export type ConnectionAuthType =
  | "api_key"
  | "oauth2_authorization_code"
  | "oauth2_client_credentials"
  | "username_password"
  | "ssh_key"
  | "access_key"
  | "connection_string"
  | "custom";

/** Condition expression operators */
export type ConditionOperator =
  | "AND"
  | "OR"
  | "NOT"
  | "GT"
  | "GTE"
  | "LT"
  | "LTE"
  | "EQ"
  | "NE"
  | "STARTS_WITH"
  | "ENDS_WITH"
  | "CONTAINS"
  | "IN"
  | "NOT_IN"
  | "LENGTH"
  | "IS_DEFINED"
  | "IS_EMPTY"
  | "IS_NOT_EMPTY"
  | "SIMILARITY_GTE"
  | "MATCH"
  | "COSINE_DISTANCE_LTE"
  | "L2_DISTANCE_LTE";

/** Strategy for compacting conversation memory. */
export type CompactionStrategy = "summarize" | "slidingWindow";

/** Behavior on per-row validation failure for bulk-create. */
export type BulkValidationMode = "stop" | "skip";

/** Behavior on unique-key conflict for bulk-create. */
export type BulkConflictMode = "error" | "skip" | "upsert";

/** Kind of assignee targeted by a wait-for-signal action. */
export type AssigneeKind = "person" | "team";

export type AiToolStatus = "none" | "waiting" | "connected";

export type AiTool =
  | "claude"
  | "chatgpt"
  | "grok"
  | "mistral"
  | "gemini"
  | "other";

/** Aggregate function. JSON encoding is SCREAMING_SNAKE_CASE. */
export type AggregateFn =
  | "COUNT"
  | "SUM"
  | "AVG"
  | "MIN"
  | "MAX"
  | "FIRST_VALUE"
  | "LAST_VALUE"
  | "PERCENTILE_CONT"
  | "PERCENTILE_DISC"
  | "STDDEV_SAMP"
  | "VAR_SAMP"
  | "EXPR";

/**
 * The engine actually used for a given call. Only one backend exists today
 * (`Components`); kept as an enum so the surfaces and telemetry stay stable
 * if a future backend is added.
 */
export type ActiveEngine = "components" | "executor";

/** Behavior when `WaitForSignalStep.timeoutMs` elapses without a response. */
export type ActionTimeoutBehavior = "fail" | "remind";

export interface AcceptInvitationRequest {
  token: string;
}

export interface AcceptedInvitation {
  role: MemberRole;
  /** The space the invitation said they work in: where they start. */
  spaceId?: string | null;
  tenant: string;
}

/**
 * Assignee configuration on a wait-for-signal action.
 *
 * Accepts both dynamic runtime mappings (`{ kind: "person" | "team", id: MappingValue }`)
 * and static assignee objects (`{ kind: "person", personId, name? }` / `{ kind: "team", teamId, teamName? }`).
 */
export type ActionAssigneeConfig = DynamicAssignee | StaticAssignee;

/**
 * Optional warning banner configuration on a wait-for-signal action.
 *
 * Accepts either a runtime `MappingValue` (shown when it evaluates to non-empty
 * text) or a structured rule object (`{ fact, op, value?, text }`).
 */
export type ActionWarningConfig = MappingValue | ActionWarningRule;

/** Structured warning rule evaluated against action context facts. */
export interface ActionWarningRule {
  fact: string;
  op: string;
  text: string;
  value?: any;
}

/** A page of one agent's capability summaries. */
export interface AgentCapabilitiesPage {
  /**
   * An agent as the catalog's listing and search answer it: what it is, what
   * connections it takes, how many capabilities it has. No capability's schema.
   */
  agent: CatalogAgentSummary;
  capabilities: CapabilitySummary[];
  /** Pass as `cursor` for the next page; `null` on the last. */
  nextCursor?: string | null;
}

/** API-compatible agent info */
export interface AgentInfo {
  capabilities: CapabilityInfo[];
  description: string;
  hasSideEffects: boolean;
  id: string;
  integrationIds: string[];
  name: string;
  supportsConnections: boolean;
}

/** Executes an agent capability */
export interface AgentStep {
  /** Agent name (e.g., "utils", "transform", "http", "mcp") */
  agentId: string;
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Capability name (e.g., "http-request", "group-by", "http-request") */
  capabilityId: string;
  /**
   * Connection ID for agents requiring authentication.
   *
   * A same-tenant literal id, pinned at author time (back-compat). Ignored
   * when `connection_ref` is set — the ref then supplies the id at runtime.
   */
  connectionId?: string | null;
  /**
   * Resolvable connection binding, evaluated against the execution source at
   * runtime to ONE concrete connection id.
   *
   * This is how a step binds to a caller-supplied connection (a `connection`
   * input, `{"valueType": "reference", "value": "data.crm"}`), rotates
   * connections (point the ref at a different value), or selects one
   * dynamically per record (`data.chosenConnectionId`). When set, it takes
   * precedence over the `connection_id` literal; the resolved value is an
   * opaque per-tenant connection id (never a secret — the host resolves
   * credentials by id at outbound-call time).
   */
  connectionRef?: null | MappingValue;
  /**
   * Disable durability for this step when `Some(false)`. Skips checkpoint
   * read/write around the capability call. Ignored when the enclosing
   * workflow is already non-durable. Defaults to the workflow setting.
   * A step whose capability suspends must stay durable (E028).
   */
  durable?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Maps data to agent capability inputs */
  inputMapping?: null | HashMap;
  /**
   * Maximum retry attempts (default: 3). Rate-limited failures (an HTTP 429
   * or a `*_RATE_LIMITED` code) retry within the workflow's
   * `rateLimitBudgetMs` and may exceed this count; `0` disables all
   * retries, rate-limited ones included.
   * @format int32
   * @min 0
   */
  maxRetries?: number | null;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Base delay between retries in milliseconds (default: 1000)
   * @format int64
   * @min 0
   */
  retryDelayMs?: number | null;
  /**
   * Cooperative guest deadline in milliseconds, including preparation,
   * retries and durable suspension. Zero prevents invocation; absence leaves
   * this step without its own deadline. Enclosing deadlines still apply.
   * Cleanup can extend beyond the budget; uncooperative code may require
   * emergency whole-workflow abort. External effects are not rolled back.
   * A step whose capability suspends must set it above zero (E029): it is
   * the step's hard deadline, parked time included.
   * @format int64
   * @min 0
   */
  timeoutMs?: number | null;
}

/**
 * Simplified agent info without capabilities (for list endpoint).
 *
 * Includes `integrationIds` and `supportsConnections` so callers (and MCP
 * agents) can identify which agents need a connection without an extra
 * `get_agent` round-trip per agent.
 */
export interface AgentSummary {
  /**
   * True when a WebAssembly component is loaded for this agent. Set by the
   * server when `ComponentDispatcherService` is configured and knows about
   * the agent. The capability surface itself is unchanged; this flag
   * surfaces which execution backend a test_capability call would auto-pick
   * (`engine=auto`).
   */
  componentBacked: boolean;
  description: string;
  id: string;
  /**
   * Connection types this agent can use (e.g. "shopify_access_token",
   * "openai_api_key"). Pass any of these to `list_connections` as the
   * `integration_id` filter to find usable connections.
   */
  integrationIds: string[];
  name: string;
  supportsConnections: boolean;
}

/** A page of agent summaries. */
export interface AgentsPage {
  agents: CatalogAgentSummary[];
  /** Pass as `cursor` for the next page; `null` on the last. */
  nextCursor?: string | null;
}

export interface AggregateOrderBy {
  column: string;
  /** Sort direction. JSON encoding is UPPERCASE (`"ASC"` / `"DESC"`). */
  direction?: SortDirection;
}

export interface AggregateRequest {
  aggregates: AggregateSpec[];
  condition?: null | Condition;
  groupBy?: string[];
  /** @format int64 */
  limit?: number | null;
  /** @format int64 */
  offset?: number | null;
  orderBy?: AggregateOrderBy[];
}

export interface AggregateResponse {
  columns: string[];
  error?: string | null;
  /** @format int64 */
  groupCount: number;
  rows: any[][];
  success: boolean;
}

export interface AggregateSpec {
  /** Output column name. Must match `[a-zA-Z_][a-zA-Z0-9_]*` and be unique. */
  alias: string;
  /**
   * Source column. Optional for COUNT (COUNT(*)); required otherwise.
   * Must be omitted for EXPR.
   */
  column?: string | null;
  /** Apply DISTINCT. Only valid with `fn = COUNT` and a non-null `column`. */
  distinct?: boolean;
  /**
   * Required for EXPR — an expression tree referencing prior aliases and
   * constants. Rejected for every other function.
   */
  expression?: any;
  /** Aggregate function. One of COUNT, SUM, MIN, MAX, FIRST_VALUE, LAST_VALUE, EXPR. */
  fn: AggregateFn;
  /** Required for FIRST_VALUE / LAST_VALUE; rejected for others. */
  orderBy?: AggregateOrderBy[];
  /**
   * Fraction in `[0.0, 1.0]` for `PERCENTILE_CONT` / `PERCENTILE_DISC`.
   * Required for those functions, rejected otherwise.
   * @format double
   */
  percentile?: number | null;
}

/** Configuration for the AI Agent step. */
export interface AiAgentConfig {
  /**
   * Maximum number of tool-call iterations before stopping (default: 10)
   * @format int32
   * @min 0
   */
  maxIterations?: number | null;
  /**
   * Maximum retry attempts for the LLM call (default: 0 — no retries).
   *
   * Retries are opt-in for AiAgent (unlike Agent steps' default of 3)
   * because every retry re-bills the model call. Applies to every LLM
   * call: the single-shot call and each turn of a tool loop, where a
   * failed turn is retried in place before routing to onError.
   * @format int32
   * @min 0
   */
  maxRetries?: number | null;
  /** Maximum tokens per LLM call, resolved when the step starts. */
  maxTokens?: null | MappingValue;
  /**
   * Conversation memory configuration.
   * Requires a "memory" labeled edge pointing to a memory provider Agent step.
   */
  memory?: null | AiAgentMemory;
  /** LLM model identifier, resolved when the step starts (e.g., "gpt-4o"). */
  model?: null | MappingValue;
  /**
   * Output schema for structured responses (DSL flat-map format).
   *
   * When set, the LLM is instructed to return JSON matching this schema
   * via the provider's structured output feature (e.g., OpenAI `response_format`,
   * Bedrock `outputConfig`).
   *
   * Uses the same `SchemaField` format as workflow `inputSchema`/`outputSchema`.
   *
   * Example:
   * ```json
   * {
   *   "sentiment": { "type": "string", "required": true, "enum": ["positive", "negative", "neutral"] },
   *   "confidence": { "type": "number", "required": true },
   *   "reasoning": { "type": "string", "required": false }
   * }
   * ```
   *
   * The step output `response` will be a parsed JSON object instead of a string.
   */
  outputSchema?: Partial<Record<string, SchemaField>> | null;
  /**
   * Base delay between retries in milliseconds (default: 1000).
   * @format int64
   * @min 0
   */
  retryDelayMs?: number | null;
  /** System prompt / instructions for the LLM */
  systemPrompt: MappingValue;
  /** Temperature for LLM sampling, resolved when the step starts (default: 0.7). */
  temperature?: null | MappingValue;
  /**
   * Maximum duration of a single LLM "brain" turn, per attempt, in
   * milliseconds (default: 180000).
   *
   * A turn is one iteration of the tool loop (or the single-shot
   * completion), NOT a graph step — hence its own field alongside
   * `maxIterations` (which bounds the *number* of turns). Enforced at the
   * outbound-HTTP layer: the emitter injects it into the LLM invoke and the
   * server proxy honors it, so it bounds the model call rather than
   * preempting in-guest compute. Agent tools use their own cooperative
   * per-step `timeoutMs` budget. A capability's documented transport timeout
   * input remains separate from that guest deadline.
   * @format int64
   * @min 0
   */
  turnTimeoutMs?: number | null;
  /** User message / request to process */
  userPrompt: MappingValue;
}

/**
 * Conversation memory configuration for the AI Agent step.
 *
 * Memory allows conversation history to persist across:
 * - Multiple iterations within one execution
 * - Multiple AI Agent steps in the same execution (shared by conversation_id)
 * - Multiple executions (cross-execution memory via an external conversation key)
 *
 * The actual storage is delegated to a memory provider agent connected via
 * a "memory" labeled edge. The provider must implement `load_memory` and
 * `save_memory` capabilities.
 */
export interface AiAgentMemory {
  /**
   * Compaction configuration — controls how old messages are handled
   * when the conversation grows beyond a threshold.
   */
  compaction?: null | CompactionConfig;
  /**
   * Identifier for the conversation thread.
   * Can be a reference (e.g., `data.sessionId`) or an immediate value.
   * All AI Agent steps sharing the same conversation_id share memory.
   */
  conversationId: MappingValue;
}

/**
 * LLM-driven agent that selects and calls tools in a loop.
 *
 * The AI Agent step uses an LLM to autonomously decide which tools to call.
 * Tools are defined as labeled edges in the execution plan, each pointing to
 * a concrete step (Agent, EmbedWorkflow, WaitForSignal). The LLM picks which
 * tool/branch to execute, collects the result, and loops until it produces a
 * final text response or reaches max_iterations.
 *
 * Each tool is shown to the LLM as the edge label (its name), the target
 * step's `name` (its description; else the capability's or child
 * workflow's), and the JSON Schema of its arguments: the target Agent
 * capability's inputs, or the target EmbedWorkflow's child input schema. A
 * `connection` input and what the host fills (`_connection`, `timeout_ms`
 * when the step sets a timeout) are not shown. The LLM's arguments become
 * that input. A WaitForSignal tool takes no arguments.
 *
 * A tool step's `inputMapping` holds fixed arguments: evaluated when the
 * tool is called and merged over the LLM's (objects deeply, the mapped value
 * winning), and an input mapped as a whole is not shown to the LLM (W094
 * names them). A tool's required inputs need no mapping, except a
 * connection, which the LLM cannot give.
 *
 * Without tool edges, it acts as a simple LLM completion step.
 *
 * # Reserved edge labels
 *
 * Some outgoing edge labels carry special meaning to the AI Agent step and
 * are NOT exposed as tools to the LLM:
 *
 * - `next` — the default continuation edge taken after the LLM finishes.
 * - `memory` — points to a memory-provider Agent step. The codegen emits
 *   `load_memory` / `save_memory` calls against that target's `agent_id`,
 *   so the Agent step's own `capability_id` is effectively ignored for
 *   this edge.
 * - `mcp.<toolset>` — points to an Agent step with `agent_id == "mcp"`
 *   carrying an `McpConnection`. The codegen emits two synthetic tools
 *   per such edge — `<toolset>_search` and `<toolset>_invoke` — that the
 *   LLM uses to dynamically discover and call tools on an external MCP
 *   server. Each `<toolset>` suffix must be unique within one AI Agent.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "AiAgent",
 *   "id": "assistant",
 *   "name": "Inventory Assistant",
 *   "connectionId": "conn-openai",
 *   "config": {
 *     "systemPrompt": { "valueType": "immediate", "value": "You are an inventory manager" },
 *     "userPrompt": { "valueType": "reference", "value": "data.userRequest" },
 *     "model": { "valueType": "immediate", "value": "gpt-4o" },
 *     "maxIterations": 10,
 *     "temperature": { "valueType": "immediate", "value": 0.7 }
 *   }
 * }
 * ```
 */
export interface AiAgentStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** AI Agent configuration */
  config?: null | AiAgentConfig;
  /**
   * Connection ID for the LLM provider (e.g., OpenAI, Bedrock).
   *
   * A same-tenant literal id, pinned at author time (back-compat). Ignored
   * when `connection_ref` is set — the ref then supplies the id at runtime.
   */
  connectionId?: string | null;
  /**
   * Resolvable connection binding, evaluated against the execution source at
   * runtime to ONE concrete connection id (see `AgentStep::connection_ref`).
   *
   * Lets an AI step bind to a caller-supplied `connection` input, rotate LLM
   * provider connections, or select one dynamically. When set, it takes
   * precedence over the `connection_id` literal.
   */
  connectionRef?: null | MappingValue;
  /**
   * Disable durability for this step when `Some(false)`. Skips the
   * checkpoints of the tool loop (the latest turn — LLM response plus
   * dispatched tool results — so a crash never re-runs finished turns,
   * and the finished step's result, so a replay runs no turn, memory call
   * or summary again) and the invoke checkpoint on the single-shot path.
   * Ignored when the enclosing workflow is already non-durable.
   */
  durable?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

export interface AiToolState {
  connectedAt?: string | null;
  mcpAddress: string;
  status: AiToolStatus;
  tool?: null | AiTool;
}

export interface AnswerManyItemDto {
  decisionId: string;
  value: any;
}

export interface AnswerManyResultDto {
  alreadyAnswered: DecisionDto[];
  answered: DecisionDto[];
  invalid: BatchInvalidItemDto[];
}

/** API key record (key_hash is never exposed via serde skip) */
export interface ApiKey {
  created_at: string;
  created_by?: string | null;
  expires_at?: string | null;
  /** @format uuid */
  id: string;
  is_revoked: boolean;
  /**
   * Auth0 `sub` of the user who owns the key. The key acts as this user: it inherits their
   * current role from the tenant Valkey at validation time, and only they may read/revoke it.
   * Required — every key has an owner (enforced by the NOT NULL column).
   */
  issuing_user_id: string;
  /**
   * Token identity — the `token:revoked:{jti}` revocation-denylist key. `None` for
   * legacy rows.
   */
  jti?: string | null;
  key_prefix: string;
  last_used_at?: string | null;
  name: string;
  org_id: string;
  /**
   * Optional narrowing of the inherited role (`read_only`). `None` — the value every key
   * created before scopes existed carries — means no narrowing. Never widens: the role gate
   * still runs on top. See [`ApiKeyScope`].
   */
  scope?: string | null;
}

/** How much of the issuing user's role the key may exercise. Omitted or `full` means no narrowing; `read_only` is every read permission; an array of permission wire-names (e.g. ["workflow:read","workflow:execute"]) is an explicit least-privilege set. */
export type ApiKeyScope =
  | "full"
  | "read_only"
  | (
      | "workflow:read"
      | "workflow:create"
      | "workflow:update"
      | "workflow:delete"
      | "workflow:execute"
      | "workflow:folder_rename"
      | "invocation_history:read"
      | "invocation_history:delete"
      | "database:read"
      | "database:create"
      | "database:update"
      | "database:delete"
      | "trigger:read"
      | "trigger:create"
      | "trigger:update"
      | "trigger:delete"
      | "connection:read"
      | "connection:create"
      | "connection:update"
      | "connection:delete"
      | "analytics:read"
      | "user_management:access"
    )[];

/** Generic API response wrapper */
export interface ApiResponseAiToolState {
  data: {
    connectedAt?: string | null;
    mcpAddress: string;
    status: AiToolStatus;
    tool?: null | AiTool;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseAnswerManyResultDto {
  data: {
    alreadyAnswered: DecisionDto[];
    answered: DecisionDto[];
    invalid: BatchInvalidItemDto[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseApplyGroupingResponse {
  data: {
    /** @min 0 */
    moved: number;
    spaces: Space[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseBatchCreateSpacesResponse {
  data: {
    refs: Partial<Record<string, string>>;
    spaces: Space[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseConversationList {
  /** A page of a workflow's conversations, most recently active first. */
  data: {
    conversations: ConversationSummary[];
    /**
     * Ask again with this as `cursor` for the next page. Absent on the
     * last.
     */
    next?: string | null;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseConversationState {
  /** A conversation, as it stands. */
  data: {
    /** @format date-time */
    createdAt: string;
    /** @format uuid */
    id: string;
    /** The run that carries it now. */
    instanceId?: string | null;
    key: string;
    /**
     * The last event's number: read on from it.
     * @format int64
     */
    lastSeq: number;
    /** What the client keeps about it. */
    metadata?: any;
    /**
     * Messages waiting their turn.
     * @format int64
     */
    queued: number;
    /** The kinds of event the reply workflow is started for. */
    replyEvents: string[];
    replyWorkflowId?: string | null;
    title?: string | null;
    /** @format date-time */
    updatedAt: string;
    /** What that run waits to be told. */
    waitingFor?: any;
    workflowId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseCreateOrganisationResponse {
  data: {
    dimensions: Dimension[];
    spaces: Space[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseDecisionDto {
  data: {
    answer: DecisionAnswerDto;
    answered?: null | DecisionAnsweredDto;
    /** @format date-time */
    askedAt: string;
    assignee?: null | DecisionAssigneeDto;
    bulk: boolean;
    deadline?: null | DecisionDeadlineDto;
    factValues: Partial<Record<string, any>>;
    facts: DecisionFactDto[];
    id: string;
    question: string;
    questionKey: string;
    requestId: string;
    runId: string;
    /** The run's label, which with the correlation facts says which record this is about. */
    runLabel?: string | null;
    spaceId: string;
    spacePath: string;
    status: string;
    warning?: string | null;
    why?: string | null;
    workflowId: string;
    workflowName: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseDimension {
  data: {
    id: string;
    key: string;
    name: string;
    noneLabel: string;
    noun: string;
    /** @format int32 */
    position: number;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseGettingStarted {
  data: {
    dismissed: boolean;
    items: GettingStartedItem[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseGroupsResponse {
  data: {
    dimension: Dimension;
    rows: GroupRow[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseInstanceCommandOutcomeDto {
  data: {
    outcome: InstanceCommandEffect;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseInvocationTrigger {
  /** Invocation trigger model */
  data: {
    /**
     * Whether the trigger is currently active
     * @example true
     */
    active: boolean;
    /**
     * Where a request start is sent (HTTP triggers only): an absolute URL on
     * the API's public origin. Derived when the trigger is answered, never
     * stored.
     */
    address?: string | null;
    app?: string | null;
    /** Trigger-specific configuration in JSON format */
    configuration?: object | null;
    /**
     * Timestamp when the trigger was created
     * @example "2025-01-15T10:30:00Z"
     */
    created_at: string;
    /**
     * Unique identifier for the invocation trigger (auto-generated)
     * @example "550e8400-e29b-41d4-a716-446655440000"
     */
    id: string;
    /**
     * Timestamp of the last trigger execution (system-managed)
     * @example "2025-01-15T12:00:00Z"
     */
    last_run?: string | null;
    name?: string | null;
    received_via?: string | null;
    /**
     * Remote tenant identifier for external system triggers
     * @example "remote-tenant-789"
     */
    remote_tenant_id?: string | null;
    sample_payload?: object | null;
    sample_status?: string | null;
    /**
     * Whether only a single instance of this trigger should run at a time
     * @example false
     */
    single_instance: boolean;
    space_id?: string | null;
    start_source?: string | null;
    tags?: string[];
    /**
     * Tenant identifier for multi-tenancy support
     * @example "tenant-123"
     */
    tenant_id?: string | null;
    /** Type of trigger */
    trigger_type: TriggerType;
    /**
     * Timestamp when the trigger was last updated
     * @example "2025-01-15T10:30:00Z"
     */
    updated_at: string;
    /**
     * Reference to the workflow to be invoked (`None` for pending start triggers).
     * @example "workflow-456"
     */
    workflow_id?: string | null;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseIssuedToken {
  /** A token as it is handed over: once, and never again. */
  data: {
    /** @format date-time */
    expiresAt: string;
    /** Present it as `Authorization: Bearer <token>`. */
    token: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseMoveWorkflowResponse {
  /** Response for move workflow operation */
  data: {
    path: string;
    success: boolean;
    workflowId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseOperationRequestPage {
  data: {
    content: OperationRequest[];
    first: boolean;
    last: boolean;
    /** @format int32 */
    number: number;
    /** @min 0 */
    numberOfElements: number;
    /** @format int32 */
    size: number;
    /** @format int64 */
    totalElements: number;
    /** @format int64 */
    totalPages: number;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseOptionGroupingSuggestion {
  data: null | {
    /** @min 0 */
    directCount: number;
    groups: GroupingGroup[];
    kind: string;
    spaceId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseOrganisationSuggestion {
  data: {
    dimensions: SuggestedDimension[];
    note?: string | null;
    structure: Structure;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponsePageWorkflowDto {
  /** Paginated response for workflow listings (matches Spring Boot Page format) */
  data: {
    content: WorkflowDto[];
    first: boolean;
    last: boolean;
    /**
     * Current page number (0-based)
     * @format int32
     */
    number: number;
    /** @format int32 */
    numberOfElements: number;
    /** @format int32 */
    size: number;
    /** @format int64 */
    totalElements: number;
    /** @format int32 */
    totalPages: number;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponsePendingInputPage {
  data: {
    /** @min 0 */
    count: number;
    instanceId: string;
    pendingInputs: PendingInputResponse[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponsePendingStart {
  /** R2/R3 pending start response (`POST/GET /api/runtime/triggers/{id}`, `POST /sample`). */
  data: {
    app?: string | null;
    createdAt: string;
    heading: string;
    id: string;
    name: string;
    payload?: object | null;
    receivedVia?: string | null;
    secondaryAction?: string | null;
    source: string;
    spaceId: string;
    status: string;
    tags?: string[];
    updatedAt: string;
    value: string;
    valueAction?: string | null;
    waitingLine: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseRenameFolderResponse {
  /** Response for rename folder operation */
  data: {
    newPath: string;
    oldPath: string;
    success: boolean;
    /**
     * Number of workflows updated
     * @format int64
     * @min 0
     */
    workflowsUpdated: number;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseReplayInstanceResponse {
  data: {
    instanceId: string;
    status: string;
    /** @format int32 */
    version: number;
    workflowId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseRollupResponse {
  data: {
    children: SpaceRow[];
    self: Rollup;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseRunQueryResultDto {
  /** OpenAPI-typed projection of [`RunQueryResult`]. */
  data: {
    columns: string[];
    hasMore: boolean;
    rows: any[][];
    /**
     * @format int64
     * @min 0
     */
    total?: number | null;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSavedOperationView {
  data: {
    /** Generic presentation choices. No domain-specific types or transformations. */
    configuration: OperationViewConfig;
    id: string;
    /** @format int32 */
    revision: number;
    /** @format date-time */
    updatedAt: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSearchResponse {
  /** Global search response for `GET /api/runtime/search?q=`. */
  data: {
    runs: RunSummary[];
    spaces: Space[];
    workflows: WorkflowSummary[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSent {
  /** The answer to sending a message. */
  data: {
    /** Why it failed. */
    detail?: string | null;
    /** Whether this id had been sent before: nothing was done again. */
    duplicate: boolean;
    /** The run it started or answered. */
    instanceId?: string | null;
    messageId: string;
    /** What became of a message. */
    state: MessageState;
    /** What came of it, where the sender asked to wait for that. */
    turn?: null | TurnSoFar;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSetupState {
  data: {
    areas: HelpArea[];
    company: SetupCompany;
    finished: boolean;
    /** @format int32 */
    page: number;
    somethingElse: string;
    structure?: null | Structure;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSpace {
  data: {
    createdAt: string;
    dimensionId?: string | null;
    icon?: string | null;
    id: string;
    name: string;
    parentId?: string | null;
    path: SpaceRef[];
    slug: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSpaceOverview {
  data: {
    attention: AttentionItem[];
    children: SpaceRow[];
    connections: ConnectionSummary[];
    rollup: Rollup;
    scope: Scope;
    tables: TableSummary[];
    workflows: WorkflowSummary[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSpaceRemoval {
  /**
   * What removing a space moved, or would move with `dryRun`: each item placed
   * in it now lives in `movedTo`, and a tag of it became `tagMovedTo`, or was
   * dropped when that is absent.
   */
  data: {
    /** @format int64 */
    connections: number;
    dryRun: boolean;
    /** @format int64 */
    members: number;
    movedTo: string;
    spaceId: string;
    /** @format int64 */
    tables: number;
    tagMovedTo?: string | null;
    /** @format int64 */
    triggers: number;
    /** @format int64 */
    workflows: number;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSpacesResponse {
  data: {
    dimensions: Dimension[];
    spaces: Space[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseStopped {
  /** What stopping a conversation did. */
  data: {
    /**
     * The messages that were waiting their turn and now never have it.
     * @format int64
     */
    cleared: number;
    /** The run that was asked to stop, if one carried the conversation. */
    instanceId?: string | null;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseSuggestionsResponse {
  data: {
    aiTool?: null | AiTool;
    suggestions: Suggestion[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseTableOverviewData {
  data: {
    readBy: WorkflowSummary[];
    table: TableSummary;
    writtenBy: WorkflowSummary[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseTopicsResponse {
  /** Response payload for `PUT /api/live/clients/{clientId}/topics`. */
  data: {
    cursor: string;
    topics: string[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecConversationEvent {
  data: (ConversationEventKind & {
    /** @format date-time */
    createdAt: string;
    /**
     * Its place in the log, and the stream's event id.
     * @format int64
     */
    seq: number;
    /**
     * The id of the message this event is for: the one that started the
     * run, or the one that answered what it waited for.
     */
    turn?: string | null;
  })[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecInvocationTrigger {
  data: {
    /**
     * Whether the trigger is currently active
     * @example true
     */
    active: boolean;
    /**
     * Where a request start is sent (HTTP triggers only): an absolute URL on
     * the API's public origin. Derived when the trigger is answered, never
     * stored.
     */
    address?: string | null;
    app?: string | null;
    /** Trigger-specific configuration in JSON format */
    configuration?: object | null;
    /**
     * Timestamp when the trigger was created
     * @example "2025-01-15T10:30:00Z"
     */
    created_at: string;
    /**
     * Unique identifier for the invocation trigger (auto-generated)
     * @example "550e8400-e29b-41d4-a716-446655440000"
     */
    id: string;
    /**
     * Timestamp of the last trigger execution (system-managed)
     * @example "2025-01-15T12:00:00Z"
     */
    last_run?: string | null;
    name?: string | null;
    received_via?: string | null;
    /**
     * Remote tenant identifier for external system triggers
     * @example "remote-tenant-789"
     */
    remote_tenant_id?: string | null;
    sample_payload?: object | null;
    sample_status?: string | null;
    /**
     * Whether only a single instance of this trigger should run at a time
     * @example false
     */
    single_instance: boolean;
    space_id?: string | null;
    start_source?: string | null;
    tags?: string[];
    /**
     * Tenant identifier for multi-tenancy support
     * @example "tenant-123"
     */
    tenant_id?: string | null;
    /** Type of trigger */
    trigger_type: TriggerType;
    /**
     * Timestamp when the trigger was last updated
     * @example "2025-01-15T10:30:00Z"
     */
    updated_at: string;
    /**
     * Reference to the workflow to be invoked (`None` for pending start triggers).
     * @example "workflow-456"
     */
    workflow_id?: string | null;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecOperationProcess {
  data: {
    name: string;
    stateSchema: any;
    workflowId: string;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecOperationQueue {
  data: {
    actionKey: string;
    /** @format int64 */
    count: number;
    name: string;
    /** Current version metadata for display. Answer forms always use request schemas. */
    stateSchema: any;
    workflowId: string;
    workflowName: string;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecSavedOperationView {
  data: {
    /** Generic presentation choices. No domain-specific types or transformations. */
    configuration: OperationViewConfig;
    id: string;
    /** @format int32 */
    revision: number;
    /** @format date-time */
    updatedAt: string;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecWorkflowState {
  data: {
    description?: string | null;
    name?: string | null;
    slug?: string | null;
    /**
     * The newest version's state schema: each field's type, label and
     * description, with nested `properties` and array `items`.
     */
    stateSchema: object;
    workflowId: string;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseVecWorkflowVersionInfoDto {
  data: {
    /**
     * Raw compilation status from `workflow_compilations.compilation_status`.
     * `"success"`, `"failed"`, or `"pending"`. Null when the worker has
     * never written a row for this version (brand-new save). Lets the UI
     * distinguish "build failed, retry available" from "compile worker
     * hasn't picked it up yet".
     */
    compilationStatus?: string | null;
    /** Whether this version has been compiled */
    compiled: boolean;
    /** Timestamp when this version was compiled (RFC3339 format, null if not compiled) */
    compiledAt?: string | null;
    createdAt: string;
    /**
     * Error message recorded by the worker when compilation failed. Only
     * populated when `compilationStatus == "failed"`.
     */
    errorMessage?: string | null;
    /** Whether this is the current/active version used for execution */
    isActive: boolean;
    /**
     * Linear memory the compiled workflow allocates when it starts, in
     * bytes: its memory tier must be at least this. Null if the version
     * isn't compiled or was compiled before the floor was recorded.
     * @format int64
     */
    memoryFloorBytes?: number | null;
    /**
     * Size of the generated workflow-logic crate source files in bytes
     * (Cargo.toml + src/lib.rs + wit/world.wit + workflow.wac). Useful for
     * gauging how large the codegen output is for a workflow. Null when
     * the version pre-dates the column being added.
     * @format int32
     */
    packageSize?: number | null;
    /** Whether step-event tracking is enabled for this version */
    trackEvents: boolean;
    updatedAt: string;
    versionId: string;
    /** @format int32 */
    versionNumber: number;
    /**
     * Size of the composed `workflow.wasm` binary in bytes. Populated on
     * successful compile; null if the version isn't compiled.
     * @format int32
     */
    wasmSize?: number | null;
    workflowId: string;
  }[];
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowActionReceipt {
  /** Public acknowledgement deliberately omits the top-level accepted response payload. */
  data: {
    /** @format date-time */
    acceptedAt: string;
    decision?: null | DecisionDto;
    receiptId: string;
    requestId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowDto {
  data: {
    created: string;
    /**
     * The active/current version that will be used when executing this workflow
     * Can be set explicitly via the set-current-version endpoint, otherwise defaults to latest_version
     * @format int32
     */
    currentVersionNumber: number;
    description: string;
    executionGraph: any;
    /** @format int64 */
    executionTime?: number | null;
    /** @format int64 */
    executionTimeout?: number | null;
    finished?: string | null;
    id: string;
    inputSchema: any;
    /**
     * The highest version number that exists for this workflow
     * @format int32
     */
    lastVersionNumber: number;
    /** Optional visual canvas layout sidecar decoupled from `lispSource`. */
    layoutSidecar?: any;
    /** Native DSL 4.0 Lisp workflow source when authored in Lisp. */
    lispSource?: string | null;
    /**
     * Linear memory a run of this version may use, in MiB.
     * @format int32
     * @min 0
     */
    memoryMb?: number;
    name: string;
    /** Visual notes/annotations for the workflow canvas */
    notes?: Note[];
    outputSchema: any;
    /**
     * Folder path for organization (e.g., "/Sales/Shopify/")
     * Defaults to "/" (root folder)
     */
    path?: string;
    /**
     * Stable, per-tenant-unique capability id — the workflow-as-agent exports
     * `runtara:agent-<slug>/capabilities`. Auto-derived from the name at
     * create time, editable via the dedicated slug endpoint, never re-derived
     * on rename. `None` only for rows created before the slug backfill ran.
     */
    slug?: string | null;
    spaceId?: string | null;
    started?: string | null;
    /**
     * Typed state a run of this version exposes (`executionGraph.stateSchema`).
     * A declaration only; `{}` when the version declares none.
     */
    stateSchema?: any;
    /**
     * Whether this version can hold a conversation, i.e. whether it contains a
     * step that waits for a reply. See `graph_supports_chat`. Consumers use it
     * to decide whether to offer chat at all, rather than opening a surface
     * that accepts messages nothing will ever read.
     */
    supportsChat?: boolean;
    tags?: string[];
    /** Whether this version is compiled with step-event tracking instrumentation */
    trackEvents?: boolean;
    updated: string;
    /** Default variable values (can be overridden at execution time) */
    variables?: any;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowFromTriggerResponse {
  /** Response data for `POST /api/runtime/triggers/{id}/workflow`. */
  data: {
    editorUrl: string;
    runId: string;
    workflow: WorkflowSummary;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowInstanceDto {
  data: {
    /**
     * Runtime finish timestamp used by completion-date filters. May also be
     * present for a suspended attempt; absent until the runtime records it.
     */
    completedAt?: string | null;
    created: string;
    /** Currently open human decision request ID, if waiting on a signal/decision. */
    decisionId?: string | null;
    /**
     * Wall-clock duration in milliseconds (`null` while the run is live).
     * @format int64
     */
    durationMs?: number | null;
    /**
     * Instance-level failure reason. Carries the host-side crash reason (e.g. a
     * guest trap such as "guest memory limit exceeded") for runs that died without
     * the SDK reporting a terminal status, so the failure is not silent in the API.
     */
    error?: string | null;
    /** Latest failed step's structured error, batched into list results. */
    errorSummary?: null | OperationErrorSummary;
    /** @format double */
    executionDurationSeconds?: number | null;
    /**
     * Where a live execution stands: `running`, `waiting_in_process` (its
     * resources stay allocated while it waits), `suspended` (resources
     * released, wakes on its own) or `paused` (only a resume relaunches it).
     * Absent (`null`) for an execution that is not live.
     */
    executionPhase?: null | ExecutionPhase;
    /**
     * 1-based number of the step that failed when `status == "failed"`.
     * @format int32
     */
    failedStep?: number | null;
    /**
     * What the run's guest wrote to stdout and stderr, as its runner captured
     * it (the first capture is kept). Only on a single execution's detail;
     * absent when the runner keeps no capture, as for a durable embedded run.
     */
    guestOutput?: string | null;
    /** Whether this execution has pending human input requests (AI Agent waiting for signal) */
    hasPendingInput?: boolean;
    id: string;
    inputs: InstanceInputs;
    /** @format double */
    maxMemoryMb?: number | null;
    outputs?: any;
    /**
     * The execution whose `control:start` step started this one; absent for
     * executions started any other way.
     */
    parentInstanceId?: string | null;
    /** @format double */
    processingOverheadSeconds?: number | null;
    /** @format double */
    queueDurationSeconds?: number | null;
    /** UTC timestamp of the most recent manual retry-from-step, if any. */
    retriedAt?: string | null;
    /**
     * 1-based step number requested on the most recent manual retry-from-step, if any.
     * @format int32
     */
    retriedFromStep?: number | null;
    /** Optional immutable label supplied when the execution starts. */
    runLabel?: string | null;
    /** Space ID containing the workflow, if assigned. */
    spaceId?: string | null;
    /** Space path below top-level dimension (`""` when directly inside the top space). */
    spacePath?: string | null;
    /** UTC timestamp when execution actually started running (falls back to creation time when queued). */
    startedAt?: string | null;
    /** Trigger / initiator kind (`manual`, `schedule`, `webhook`, `child_run`, `sample`, `unknown`). */
    startedBy?: string | null;
    /** UTC timestamp when the run was initiated. */
    startedByAt?: string | null;
    /** The person who asked for the run (their subject), when one did. */
    startedByUser?: string | null;
    /**
     * The run's published state, as its SetState steps wrote it (declared by
     * the workflow's `stateSchema`). Query lists return only explicitly selected fields.
     */
    state?: any;
    /** When the published state last changed (RFC 3339). */
    stateUpdatedAt?: string | null;
    /** Current execution status */
    status: RunStatus;
    /** Human-readable status subtitle (failure error, wait reason, pause note, etc.). */
    statusText?: string | null;
    steps?: WorkflowStepDto[];
    /**
     * Why a `suspended` execution is not running; absent otherwise. Only a
     * `paused` run needs a resume: the others wake on their own (a signal,
     * the runs they wait on, a timer, or recovery).
     */
    suspensionReason?: null | SuspensionReason;
    tags?: string[];
    /** Reason for termination (set for all terminal states including successful completion) */
    terminationType?: null | TerminationType;
    updated: string;
    /** @format int32 */
    usedVersion: number;
    /**
     * Workflow version number (alias for `usedVersion` on `RunDetail`).
     * @format int32
     */
    version?: number | null;
    /**
     * What the execution waits for, while it waits for its run label: the
     * label, the run holding it, and how many runs wait ahead of it.
     */
    waitingFor?: object | null;
    workflowId: string;
    /** Workflow name (populated when listing all executions) */
    workflowName?: string | null;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowOverviewData {
  data: {
    attention: AttentionItem[];
    connections: ConnectionSummary[];
    handsWorkTo?: null | WorkflowSummary;
    reads: TableSummary[];
    startedFrom: WorkflowSummary[];
    steps: WorkflowStepSummary[];
    /** @format int32 */
    version: number;
    workflow: WorkflowSummary;
    writes: TableSummary[];
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkflowRuntimeActionPage {
  data: {
    actions: WorkflowRuntimeAction[];
    page: WorkflowRuntimeActionPageInfo;
    workflowId: string;
  };
  message: string;
  success: boolean;
}

/** Generic API response wrapper */
export interface ApiResponseWorkspace {
  data: {
    description: string;
    host: string;
    me: WorkspaceMe;
    name: string;
    tenantId: string;
    timeZone: string;
    topSpaceId: string;
  };
  message: string;
  success: boolean;
}

export interface ApplyGroupingGroupRequest {
  name: string;
  tableIds?: string[];
}

export interface ApplyGroupingRequest {
  groups?: ApplyGroupingGroupRequest[];
}

export interface ApplyGroupingResponse {
  /** @min 0 */
  moved: number;
  spaces: Space[];
}

/** Something sent with a message or a reply: where to fetch it, not it. */
export interface Attachment {
  contentType?: string | null;
  name: string;
  url: string;
}

export type AttentionItem =
  | {
      at: string;
      kind: "failure";
      runId: string;
      spacePath: string;
      text: string;
      workflowId: string;
      workflowName: string;
    }
  | {
      at: string;
      decisionId: string;
      kind: "decision";
      question: string;
      runId?: string;
      spacePath: string;
      workflowId?: string;
      workflowName?: string;
    };

export interface BatchCreateSpaceItem {
  dimensionId: string;
  name: string;
  parentId?: string | null;
  parentRef?: string | null;
  ref: string;
}

export interface BatchCreateSpacesRequest {
  spaces: BatchCreateSpaceItem[];
}

export interface BatchCreateSpacesResponse {
  refs: Partial<Record<string, string>>;
  spaces: Space[];
}

export interface BatchInvalidItemDto {
  code: string;
  decisionId: string;
  reason?: string | null;
}

/**
 * Bulk create request supporting two input shapes.
 *
 * **Object form** — each record as a JSON object:
 * ```jsonc
 * { "instances": [ { "sku": "A", "qty": 1 }, ... ] }
 * ```
 *
 * **Columnar form** — column names once, rows as arrays of values. Optional
 * `constants` are merged into every row (row values win on overlap). Use for
 * large, uniform payloads (snapshots, CSV-style writes) to avoid repeating
 * column keys.
 * ```jsonc
 * {
 *   "columns": ["sku", "qty"],
 *   "rows":    [["A", 1], ["B", 2]],
 *   "constants":          { "snapshot_date": "2026-04-18" },
 *   "nullifyEmptyStrings": true
 * }
 * ```
 *
 * Exactly one of (`instances`) or (`columns` + `rows`) must be provided.
 */
export interface BulkCreateRequest {
  /** Columnar form — column names (length N). Must be paired with `rows`. */
  columns?: string[] | null;
  /** Columns used to detect conflicts. Required when `onConflict` is `skip` or `upsert`. */
  conflictColumns?: string[];
  /**
   * Columnar form — fields merged into every row. Row cell values take
   * precedence over constants when both provide the same column.
   */
  constants?: Partial<Record<string, any>>;
  /** Object form — array of JSON objects, one per record. */
  instances?: any[] | null;
  /**
   * Columnar form — when true, empty strings in non-string columns are
   * converted to `null` before validation. Useful when ingesting from
   * sources (CSV, SFTP) where missing values come through as "".
   */
  nullifyEmptyStrings?: boolean;
  /** How to handle unique-key conflicts (default `error`). */
  onConflict?: BulkConflictMode;
  /** How to handle per-row validation failures (default `stop`). */
  onError?: BulkValidationMode;
  /** Columnar form — each row is an array of values aligned to `columns`. */
  rows?: any[][] | null;
}

export interface BulkCreateResponse {
  /** @format int64 */
  createdCount: number;
  errors?: BulkRowError[];
  message: string;
  /** @format int64 */
  skippedCount?: number;
  success: boolean;
}

export interface BulkDeleteRequest {
  instanceIds: string[];
}

export interface BulkDeleteResponse {
  /** @min 0 */
  deletedCount: number;
  message: string;
  success: boolean;
}

export interface BulkRowError {
  /** @min 0 */
  index: number;
  reason: string;
}

export interface BulkUpdateByIdEntry {
  id: string;
  properties: any;
}

/**
 * Bulk update request. The `mode` field selects between two semantics:
 * - `byCondition` — apply the same `properties` to every row matching `condition`.
 * - `byIds` — apply per-row `properties` to each listed `id`.
 */
export type BulkUpdateRequest =
  | {
      /**
       * Object-model filter condition, `{op, arguments?}`: logical AND/OR/NOT,
       * comparisons, IN/NOT_IN, CONTAINS and null checks over field names.
       */
      condition: Condition;
      mode: "byCondition";
      properties: any;
    }
  | {
      mode: "byIds";
      updates: BulkUpdateByIdEntry[];
    };

export interface BulkUpdateResponse {
  message: string;
  success: boolean;
  /** @format int64 */
  updatedCount: number;
}

/**
 * API-compatible capability field info.
 * Used for agent inputs and workflow input/output schemas.
 */
export interface CapabilityField {
  default?: any;
  description?: string | null;
  displayName?: string | null;
  enum?: string[] | null;
  example?: any;
  format?: string | null;
  items?: null | FieldTypeInfo;
  name: string;
  required: boolean;
  /**
   * JSON Schema for complex object types (e.g., ConditionExpression)
   * Provides detailed structure hints for strongly-typed objects.
   */
  schema?: any;
  type: string;
}

/** API-compatible capability info */
export interface CapabilityInfo {
  description?: string | null;
  displayName?: string | null;
  hasSideEffects: boolean;
  id: string;
  inputType: string;
  inputs: CapabilityField[];
  isIdempotent: boolean;
  /**
   * Known errors this capability can return.
   * Used for tooling hints and documentation.
   */
  knownErrors?: KnownErrorInfo[];
  name: string;
  /**
   * API-compatible field type info.
   * Describes the type of a field, including nested structures.
   */
  output: FieldTypeInfo;
  rateLimited: boolean;
  /**
   * May answer with a typed suspension instead of a result. Omitted when
   * false, so existing catalogs stay byte-identical.
   */
  suspends?: boolean;
  /**
   * Semantic tags for capability classification and filtering.
   * Well-known tags: "memory:read", "memory:write".
   */
  tags?: string[];
  /** Host-enforced execution mode; never a workflow-controlled permission. */
  trusted?: boolean;
  /**
   * For a workflow-agent: the published workflow version it runs and
   * whether that version may park. A caller runs one that may park as a
   * child run of its own, not composed into its own Store.
   */
  workflowRun?: null | WorkflowRunTarget;
}

/** One capability of one agent. */
export interface CapabilityRef {
  agentId: string;
  capabilityId: string;
}

/** Body of `POST /api/runtime/capabilities/schemas`: at most 100. */
export interface CapabilitySchemasRequest {
  capabilities: CapabilityRef[];
}

/**
 * The capabilities asked for, each with its full schema, under its agent:
 * each agent as `GET /api/runtime/agents/{name}` answers it, with only the
 * capabilities asked for, which is what the in-browser validator's
 * `addAgentCapabilities` takes. Those not found are listed apart.
 */
export interface CapabilitySchemasResponse {
  agents: AgentInfo[];
  notFound: CapabilityRef[];
}

/** One agent's matches in a capability search. */
export interface CapabilitySearchGroup {
  /**
   * An agent as the catalog's listing and search answer it: what it is, what
   * connections it takes, how many capabilities it has. No capability's schema.
   */
  agent: CatalogAgentSummary;
  /** Its best matching capabilities, at most `per_agent`. */
  capabilities: CapabilitySummary[];
  /**
   * More of this agent's matches: pass as `cursor`, with the same `q`, to
   * `GET /api/runtime/agents/{name}/capabilities`. `null` when there are
   * no more.
   */
  nextCursor?: string | null;
}

/** A page of a capability search, grouped by agent, best match first. */
export interface CapabilitySearchResponse {
  groups: CapabilitySearchGroup[];
  /** Pass as `cursor` for the next page of groups; `null` on the last. */
  nextCursor?: string | null;
}

/**
 * A capability as the catalog's listing and search answer it, without its
 * input and output schemas (`GET /api/runtime/agents/{name}/capabilities/{capability_id}`
 * and `POST /api/runtime/capabilities/schemas` answer those).
 */
export interface CapabilitySummary {
  description?: string | null;
  displayName?: string | null;
  hasSideEffects: boolean;
  /** The id an Agent step's `capabilityId` takes (e.g. `http-request`). */
  id: string;
  name: string;
  tags?: string[];
}

/**
 * An agent as the catalog's listing and search answer it: what it is, what
 * connections it takes, how many capabilities it has. No capability's schema.
 */
export interface CatalogAgentSummary {
  /** @min 0 */
  capabilityCount: number;
  description: string;
  hasSideEffects: boolean;
  id: string;
  /** Connection types this agent can use (see [`AgentSummary`]). */
  integrationIds: string[];
  name: string;
  /**
   * A workflow the tenant published as an agent, rather than one the
   * server loaded.
   */
  published: boolean;
  supportsConnections: boolean;
}

/** One row of a checkpoint page. */
export interface CheckpointMetadataDto {
  operation: string;
  /**
   * @format int64
   * @min 0
   */
  resultSize: number;
  resultType: string;
  /**
   * Position in the full ordered list, not within this page: with
   * `size=20`, `page=2` starts at `seq` 40.
   *
   * Derived from the offset that was asked for rather than from the row
   * itself, so it identifies a row only within one request. Checkpoints
   * written or removed between two requests shift the list under the
   * offset, and a row can then repeat or be missed across pages — a
   * property of offset pagination, not of this field.
   * @format int64
   * @min 0
   */
  seq: number;
  stepId?: string | null;
}

/**
 * Child workflow version specification: `"latest"`, `"current"`, or a
 * version number. The keywords are case-insensitive and a numeric string
 * (`"3"`) is the version number, so every spelling resolves the same way.
 */
export type ChildVersion = string | number;

export interface CloneWorkflowRequest {
  name: string;
}

/** Column definition for dynamic schema */
export type ColumnDefinition = ColumnType & {
  /** Default value (SQL expression, e.g., "0", "NOW()", "'active'") */
  default?: string | null;
  /** Column name (must be valid PostgreSQL identifier) */
  name: string;
  /** Whether the column allows NULL values (default: true) */
  nullable?: boolean;
  /**
   * Optional secondary text index. Only valid for `string` / `enum`
   * columns; rejected at validation otherwise.
   */
  textIndex?: TextIndexKind;
  /** Whether the column has a UNIQUE constraint (default: false) */
  unique?: boolean;
};

/**
 * An explicit column rename applied before the column diff, so the change
 * emits `RENAME COLUMN` (preserving data) instead of drop + add.
 */
export interface ColumnRename {
  /** Current column name. */
  from: string;
  /** New column name (must be present in the new `columns` list). */
  to: string;
}

/** Column type definition with validation and SQL mapping */
export type ColumnType =
  | {
      type: "string";
    }
  | {
      type: "integer";
    }
  | {
      /**
       * Total number of digits (default: 19)
       * @format int32
       * @min 0
       */
      precision?: number;
      /**
       * Number of digits after decimal point (default: 4)
       * @format int32
       * @min 0
       */
      scale?: number;
      type: "decimal";
    }
  | {
      type: "boolean";
    }
  | {
      type: "timestamp";
    }
  | {
      type: "json";
    }
  | {
      type: "enum";
      /** List of allowed string values */
      values: string[];
    }
  | {
      /** Postgres text-search configuration. Defaults to `"english"`. */
      language?: string;
      /**
       * Name of the text column to derive the tsvector from. Must be a
       * `String` or `Enum` column declared in the same schema.
       */
      sourceColumn: string;
      type: "tsvector";
    }
  | {
      /**
       * Number of dimensions. Range: 1..=16000.
       * @format int32
       * @min 0
       */
      dimension: number;
      /** Optional approximate-nearest-neighbor index. None ⇒ no index. */
      indexMethod?: null | VectorIndexMethod;
      type: "vector";
    };

/** Controls how conversation memory is compacted when it grows too large. */
export interface CompactionConfig {
  /**
   * Maximum number of messages before compaction triggers.
   * Default: 50
   * @format int32
   * @min 0
   */
  maxMessages?: number | null;
  /**
   * Strategy for compacting old messages.
   * Default: SlidingWindow
   */
  strategy?: null | CompactionStrategy;
}

/**
 * Response body for the compilation-progress endpoint. Mirrors the Redis
 * hash plus terminal state from `workflow_compilations`.
 */
export interface CompilationProgressResponse {
  /** Error message when status is `failed`. */
  errorMessage?: string | null;
  /** Image ID after successful registration. */
  imageId?: string | null;
  /** Free-text message ("Compiling agent-foo", "Linking workflow components", …). */
  message?: string | null;
  /** Stage name when status is `queued` or `in_progress`, else `null`. */
  stage?: string | null;
  /**
   * 1-based stage index when in progress.
   * @format int32
   * @min 0
   */
  stageIndex?: number | null;
  /**
   * Epoch millis when this compilation entered the queue.
   * @format int64
   */
  startedAt?: number | null;
  /** One of `queued`, `in_progress`, `success`, `failed`, `unknown`. */
  status: string;
  /**
   * Total number of stages (constant for now).
   * @format int32
   * @min 0
   */
  totalStages?: number | null;
  /**
   * Epoch millis of the last stage update.
   * @format int64
   */
  updatedAt?: number | null;
}

export interface CompileWorkflowResponse {
  binaryChecksum: string;
  /** @min 0 */
  binarySize: number;
  message: string;
  success: boolean;
  timestamp: string;
  translatedPath: string;
  version: string;
  workflowId: string;
}

/** Inner value for CompositeValue - either an object or array of MappingValues. */
export type CompositeInner =
  | Partial<Record<string, MappingValue>>
  | MappingValue[];

/**
 * A composite value that builds structured objects or arrays from nested MappingValues.
 *
 * Two forms are supported:
 * - Object: `{ "valueType": "composite", "value": { "field": {...} } }`
 * - Array: `{ "valueType": "composite", "value": [{...}, {...}] }`
 *
 * Example object composite:
 * ```json
 * {
 *   "valueType": "composite",
 *   "value": {
 *     "name": {"valueType": "immediate", "value": "John"},
 *     "userId": {"valueType": "reference", "value": "data.user.id"}
 *   }
 * }
 * ```
 *
 * Example array composite:
 * ```json
 * {
 *   "valueType": "composite",
 *   "value": [
 *     {"valueType": "reference", "value": "data.firstItem"},
 *     {"valueType": "immediate", "value": "static-value"}
 *   ]
 * }
 * ```
 */
export interface CompositeValue {
  /** Either an object (HashMap) or array (Vec) of nested MappingValues. */
  value: CompositeInner;
}

/**
 * Object-model filter condition, `{op, arguments?}`: logical AND/OR/NOT,
 * comparisons, IN/NOT_IN, CONTAINS and null checks over field names.
 */
export interface Condition {
  arguments?: any[] | null;
  op: string;
}

/**
 * An argument to a condition operation.
 * Can be a nested expression or a mapping value (reference or immediate).
 *
 * Uses untagged serialization to avoid duplicate "type" fields when nesting
 * expressions (since both ConditionExpression and MappingValue use internally-tagged enums).
 * The deserializer distinguishes variants by structure:
 * - Expression: has `op` (the `"operation"` tag is optional), or carries the
 *   `"value"` tag
 * - Value: any other object, read as a mapping value (its `type` is a hint)
 */
export type ConditionArgument = ConditionExpression | MappingValue;

/**
 * A condition expression for conditional branching.
 * Can be either an operation (with operator and arguments) or a simple value check.
 *
 * The `type` tag is optional: an object with `op` is an operation, and any
 * other object is a value. A value condition may therefore use `type` for a
 * reference's type hint instead of the tag, which a tagged value can't carry
 * (both are the `type` key). A value with a hint is written without the tag:
 *
 * ```json
 * {"condition": {"valueType": "reference", "value": "data.count", "type": "integer"}}
 * ```
 */
export type ConditionExpression =
  | (ConditionOperation & {
      type: "operation";
    })
  | (MappingValue & {
      type: "value";
    });

/** An operation in a condition expression */
export interface ConditionOperation {
  /**
   * The arguments to the operator (1+ depending on operator).
   * Each argument can be a nested expression or a value (reference/immediate).
   */
  arguments: ConditionArgument[];
  /** The operator (AND, OR, GT, EQ, STARTS_WITH, etc.) */
  op: ConditionOperator;
}

/**
 * Evaluates a condition and branches execution.
 *
 * Runtime stores the evaluated boolean as `steps.<id>.outputs.result` for
 * inspection and later mappings. Branch routing still uses executionPlan edges
 * labeled `"true"` and `"false"`; do not route Conditional branches with
 * edge-level conditions.
 */
export interface ConditionalStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** The condition expression to evaluate */
  condition: ConditionExpression;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/** DTO for returning auth type metadata to the frontend */
export interface ConnectionAuthTypeDto {
  /** Short description of this authentication type */
  description: string;
  /** Human-readable display name */
  displayName: string;
  /** Auth type identifier (snake_case) */
  id: string;
}

/** DTO for returning category metadata to the frontend */
export interface ConnectionCategoryDto {
  /** Short description of what this category covers */
  description: string;
  /** Human-readable display name */
  displayName: string;
  /** Category identifier (snake_case) */
  id: string;
}

/** A non-secret description of one tenant-owned connection. */
export interface ConnectionDescriptor {
  connectionId: string;
  connectionSubtype?: string | null;
  integrationId: string;
  /**
   * Explicitly safe, integration-owned metadata. It must never contain
   * connection parameters, credentials, tokens, or resolved auth headers.
   */
  metadata?: any;
  /** Connection-local resource names advertised by the owning extractor. */
  resources?: ConnectionResourceDefinition[];
  status: ConnectionStatus;
}

/**
 * Connection DTO - Used for GET/LIST responses
 * SECURITY: Does NOT include connection_parameters field
 */
export interface ConnectionDto {
  connectionSubtype?: string | null;
  createdAt: string;
  /** Agent/operator ids this connection is the tenant default for. */
  defaultFor?: string[];
  /** Safe edit projection. Present only on the single-connection endpoint. */
  editProjection?: null | ConnectionEditProjection;
  /**
   * OAuth grant health. Present only for interactive-OAuth types on the
   * single-connection endpoint. Booleans + timestamps only — never secrets.
   */
  grantState?: null | ConnectionGrantState;
  id: string;
  integrationId?: string | null;
  /** Legacy alias for the object_storage default; does not persist webhook attachments. */
  isDefaultFileStorage: boolean;
  rateLimitConfig?: null | RateLimitConfigDto;
  /** Rate limit statistics for the requested time period (only included when requested) */
  rateLimitStats?: null | PeriodStatsDto;
  /** Dynamic resources advertised by the connection-specific extractor. */
  resources?: ConnectionResourceDefinition[];
  /** Home space id for organizing connections in the console. */
  spaceId?: string | null;
  status: ConnectionStatus;
  /** Space tag ids assigned to this connection. */
  tags?: string[];
  tenantId: string;
  title: string;
  updatedAt: string;
  /** Workflows using this connection (populated on `GET /connections/{id}`). */
  usedBy?: object[] | null;
  validUntil?: string | null;
}

/** Safe editable view of connection parameters. */
export interface ConnectionEditProjection {
  /** Configuration state for secret fields, without their values. */
  secretState: Partial<Record<string, ConnectionSecretState>>;
  /** Current values for fields with `read_write` or `read` access. */
  values: any;
  /** Optimistic concurrency token. This is the connection's `updatedAt` value. */
  version: string;
}

/**
 * Standard error payload returned by connection endpoints.
 *
 * Runtime handlers return arbitrary `serde_json::Value` errors; this struct
 * exists to give OpenAPI consumers a documented shape.
 */
export interface ConnectionErrorResponse {
  code?: string;
  error: string;
  message?: string | null;
  success: boolean;
}

/**
 * Connection-owned persistence and authorization behavior for one field.
 *
 * This intentionally stays outside the shared form model: it governs secret
 * storage and provider authorization lifecycle, not presentation/validation.
 */
export interface ConnectionFieldBehavior {
  /** An existing value may be removed through an explicit patch operation. */
  clearable: boolean;
  /** Changing or clearing this field invalidates captured authorization. */
  requiresReauthorization: boolean;
}

/**
 * Non-sensitive OAuth authorization state for a connection. Derived from the
 * stored parameters without exposing token values.
 */
export interface ConnectionGrantState {
  /** RFC3339 timestamp of the last successful authorization, if known. */
  authorizedAt?: string | null;
  /** An access token is currently stored. */
  hasAccessToken: boolean;
  /** A refresh token is stored (the grant can renew itself). */
  hasRefreshToken: boolean;
  /** RFC3339 expiry of the current access token, if known. */
  tokenExpiresAt?: string | null;
}

/** What to seal a request's secrets under, before it is saved. */
export interface ConnectionOfferResponse {
  /**
   * The connection the secrets are sealed for. For a new connection, the
   * id to save it with (`connectionId`).
   */
  connectionId: string;
  /**
   * Each secret the request marks as entered, with the name to give it
   * in the object that is sealed. They are the same, except that an MCP
   * connection's extra header `extra_headers.<name>` has a name made for
   * it.
   */
  fields?: Partial<Record<string, string>>;
  /**
   * When the offer stops being taken, in seconds since the Unix epoch.
   * @format int64
   * @min 0
   */
  notAfter?: number | null;
  /**
   * seal's offer, to pass to the sealer as it is: `public_key`, `kid`,
   * `keyset`, `item`, `field` and `policy`. Null if the request marks no
   * secret as entered, and then it is saved with no `sealedSecrets`.
   */
  offer?: object | null;
  success: boolean;
}

export interface ConnectionOverviewData {
  connection: ConnectionSummary;
  usedBy: WorkflowSummary[];
}

/** Explicit descriptor-aware connection parameter operations. */
export interface ConnectionParameterPatch {
  /** Fields to remove explicitly. Blank strings never imply clearing. */
  clear?: string[];
  /** New values for ordinary `read_write` fields. */
  set?: Partial<Record<string, any>>;
  /**
   * Replacement values for `write` fields. Secrecy is independent from
   * access, so values remain typed JSON rather than a secret-only string map.
   */
  write?: Partial<Record<string, any>>;
}

/** One resource catalog exposed by a connection-specific extractor. */
export interface ConnectionResourceDefinition {
  description: string;
  /** Connection-local name, for example `models` or `sqs.queues`. */
  name: string;
}

/** One normalized option returned by a connection-backed extractor. */
export interface ConnectionResourceItem {
  description?: string | null;
  label: string;
  metadata?: any;
  value: any;
}

/** A normalized, optionally paginated resource-discovery result. */
export interface ConnectionResourcePage {
  expiresAt?: string | null;
  fetchedAt: string;
  items: ConnectionResourceItem[];
  nextCursor?: string | null;
  stale?: boolean;
}

/** Generic request for connection-backed resources. */
export interface ConnectionResourceRequest {
  cursor?: string | null;
  /**
   * @format int32
   * @min 0
   */
  limit?: number | null;
  resourceName: string;
  /**
   * Optional free-text narrowing. The connection extractor translates it
   * to the provider's native search/prefix behavior.
   */
  search?: string | null;
}

/** Response for single connection operations */
export interface ConnectionResponse {
  /**
   * Connection DTO - Used for GET/LIST responses
   * SECURITY: Does NOT include connection_parameters field
   */
  connection: ConnectionDto;
  success: boolean;
}

/** Non-sensitive state for one secret connection field. */
export interface ConnectionSecretState {
  clearable: boolean;
  configured: boolean;
}

export interface ConnectionSummary {
  app: string;
  credentials: string;
  health: StatusLabel;
  id: string;
  needsAttention: boolean;
  owner?: null | OwnerRef;
  shares: string[];
  spaceId: string;
  spacePath: string;
  status: string;
  tags: string[];
  title: string;
  /** @format int64 */
  usedBy: number;
  validUntil?: string | null;
}

/** A connection type with its parameter schema */
export interface ConnectionTypeDto {
  /** Category for grouping (e.g., "ecommerce", "file_storage", "llm") */
  category?: string | null;
  /** Default rate limit configuration for this connection type (if applicable) */
  defaultRateLimitConfig?: null | RateLimitConfigDto;
  /** Description of this connection type */
  description?: string | null;
  /** Display name for UI */
  displayName: string;
  /** Connection-domain behavior keyed by canonical form field name. */
  fieldBehaviors: Partial<Record<string, ConnectionFieldBehavior>>;
  /** Canonical schema-driven form generated from the connection descriptor. */
  formDefinition: FormDefinition;
  /**
   * Icon for a connection type an agent declared: an https URL (a CDN)
   * to load as an image. Absent for built-in types.
   */
  iconUrl?: string | null;
  /** Unique identifier for this connection type */
  integrationId: string;
  /**
   * OAuth apps the platform registered for this type that the calling
   * tenant may connect with, in place of its own client credentials.
   */
  managedApps?: OAuthAppSummary[];
  /** OAuth2 configuration (only for auth_type = oauth2_authorization_code) */
  oauthConfig?: null | OAuthConfigDto;
  /**
   * The fields a caller sends sealed: each is saved as `{"$entered": true}`
   * with its value in `sealedSecrets`, and refused readable. Not every
   * field the form marks secret is one: a certificate or a client's id is
   * kept off the screen and still sent as it is. Besides these, each value
   * of an MCP connection's `extra_headers` is sent sealed.
   */
  sealedFields: string[];
  /**
   * The `sealedFields` whose values a caller can trim before sealing them:
   * keys and tokens a provider issued, which never begin or end with
   * whitespace. A pasted one often ends in a newline or a space, and the
   * server cannot trim what it cannot read, so only a caller that reads
   * this list trims them; one that does not seals them as entered. The
   * others, like a password, are sealed as typed. A readable field is
   * trimmed by the server.
   */
  trimmedFields?: string[];
}

/** Response for getting a single connection type */
export interface ConnectionTypeResponse {
  /** A connection type with its parameter schema */
  connectionType: ConnectionTypeDto;
  success: boolean;
}

/**
 * Something a conversation has for its user: one entry of its log.
 *
 * Every event has the same envelope. `kind` says which it is and `body`
 * what it carries; the two are one type, [`ConversationEventKind`].
 */
export type ConversationEvent = ConversationEventKind & {
  /** @format date-time */
  createdAt: string;
  /**
   * Its place in the log, and the stream's event id.
   * @format int64
   */
  seq: number;
  /**
   * The id of the message this event is for: the one that started the
   * run, or the one that answered what it waited for.
   */
  turn?: string | null;
};

/** What an event says: its `kind`, and the `body` that kind carries. */
export type ConversationEventKind =
  | {
      /** Someone said this to the workflow. */
      body: Message;
      kind: "message";
    }
  | {
      /** A run began to carry the conversation. */
      body: RunStarted;
      kind: "run_started";
    }
  | {
      /** What a workflow told its user. */
      body: Reply;
      kind: "reply";
    }
  | {
      /** The run waits to be told something. */
      body: WaitingForInput;
      kind: "waiting_for_input";
    }
  | {
      /** A message answered what the run waited for. */
      body: MessageDelivered;
      kind: "message_delivered";
    }
  | {
      /** No run would take a message. */
      body: MessageFailed;
      kind: "message_failed";
    }
  | {
      /** The run that carried the conversation ended. */
      body: RunEnded;
      kind: "run_ended";
    }
  | {
      /** The reply workflow could not be started for an event, and never can be. */
      body: ReplyRouteFailed;
      kind: "reply_route_failed";
    }
  | {
      /** A piece of a reply as it is written; not kept, with `seq` 0. */
      body: ReplyDelta;
      kind: "reply_delta";
    }
  | {
      /**
       * What a run is doing: a model call, a tool call, a step. Its own
       * `type` says which.
       */
      body: any;
      kind: "activity";
    };

/** A page of a workflow's conversations, most recently active first. */
export interface ConversationList {
  conversations: ConversationSummary[];
  /**
   * Ask again with this as `cursor` for the next page. Absent on the
   * last.
   */
  next?: string | null;
}

/** A conversation, as it stands. */
export interface ConversationState {
  /** @format date-time */
  createdAt: string;
  /** @format uuid */
  id: string;
  /** The run that carries it now. */
  instanceId?: string | null;
  key: string;
  /**
   * The last event's number: read on from it.
   * @format int64
   */
  lastSeq: number;
  /** What the client keeps about it. */
  metadata?: any;
  /**
   * Messages waiting their turn.
   * @format int64
   */
  queued: number;
  /** The kinds of event the reply workflow is started for. */
  replyEvents: string[];
  replyWorkflowId?: string | null;
  title?: string | null;
  /** @format date-time */
  updatedAt: string;
  /** What that run waits to be told. */
  waitingFor?: any;
  workflowId: string;
}

/** One of a workflow's conversations, as a list shows it. */
export interface ConversationSummary {
  /** Whether a run carries it now. */
  active: boolean;
  /** @format date-time */
  createdAt: string;
  /** @format uuid */
  id: string;
  key: string;
  /** The last thing said in it, by either side, shortened. */
  lastSaid?: null | LastSaid;
  metadata?: any;
  title?: string | null;
  /**
   * When it was last active.
   * @format date-time
   */
  updatedAt: string;
  /** Whether that run waits to be told something. */
  waiting: boolean;
}

/** CPU information for the runtime system */
export interface CpuInfo {
  /** CPU architecture (e.g., "x86_64", "aarch64") */
  architecture: string;
  /**
   * Number of logical CPU cores (including hyperthreading)
   * @min 0
   */
  logicalCores: number;
  /**
   * Number of physical CPU cores
   * @min 0
   */
  physicalCores: number;
}

export interface CreateApiKeyRequest {
  /** Optional expiration time */
  expires_at?: string | null;
  /** Human-readable name for the key */
  name: string;
  /**
   * How much of the issuing user's role this key may exercise. Omitted (or `full`) means no
   * narrowing — today's behavior. An unrecognized value is rejected rather than ignored, so
   * a client asking for a scope this build doesn't know never silently gets a full key.
   */
  scope?: null | ApiKeyScope;
}

export type CreateApiKeyResponse = ApiKey & {
  /** The plaintext API key — shown only once, store it securely */
  key: string;
};

/** Create connection request */
export interface CreateConnectionRequest {
  /**
   * The id the connection will have: the one an offer gave
   * (`POST /connections/offer`). Required when the request enters a
   * secret, since the secrets were sealed for that connection.
   */
  connectionId?: string | null;
  connectionParameters?: any;
  connectionSubtype?: string | null;
  defaultFor?: string[] | null;
  /** Connection type identifier that maps to a connection schema (e.g., shopify_access_token, bearer, mcp) */
  integrationId?: string | null;
  isDefaultFileStorage?: boolean | null;
  rateLimitConfig?: null | RateLimitConfigDto;
  /**
   * The secrets this request enters, sealed under the offer made for it:
   * one envelope holding a JSON object of field name to value. A secret is
   * never sent readable: its field in `connectionParameters` holds
   * `{"$entered": true}` and its value is in here.
   */
  sealedSecrets?: object | null;
  /** Optional home space id for organizing connections in the console. */
  spaceId?: string | null;
  /** Optional space tag ids in secondary dimensions. */
  tags?: string[] | null;
  title: string;
  validUntil?: string | null;
}

/** Response for create operation */
export interface CreateConnectionResponse {
  connectionId: string;
  message: string;
  success: boolean;
}

export interface CreateDimensionRequest {
  key: string;
  name: string;
  noneLabel: string;
  noun: string;
}

export interface CreateInstanceRequest {
  properties: any;
  /** Schema ID (UUID) - use this OR schemaName */
  schemaId?: string | null;
  /** Schema name - use this OR schemaId (more convenient) */
  schemaName?: string | null;
}

export interface CreateInstanceResponse {
  instanceId: string;
  message: string;
  success: boolean;
}

/** Request payload for creating a new invocation trigger */
export interface CreateInvocationTriggerRequest {
  /**
   * Whether the trigger should be active upon creation
   * @example true
   */
  active?: boolean;
  /** Trigger-specific configuration in JSON format */
  configuration?: object | null;
  /**
   * What people call the start (shown on the runs it starts)
   * @example "Orders from the shop"
   */
  name?: string | null;
  /**
   * Remote tenant identifier for external system triggers
   * @example "remote-tenant-789"
   */
  remote_tenant_id?: string | null;
  /**
   * Whether only a single instance of this trigger should run at a time
   * @example false
   */
  single_instance?: boolean;
  /** Type of trigger */
  trigger_type: TriggerType;
  /**
   * Reference to the workflow to be invoked
   * @example "workflow-456"
   */
  workflow_id: string;
}

export interface CreateOrganisationDimension {
  key: string;
  name: string;
  noneLabel: string;
  noun: string;
  values?: string[];
}

export interface CreateOrganisationRequest {
  dimensions?: CreateOrganisationDimension[];
  structure: Structure;
}

export interface CreateOrganisationResponse {
  dimensions: Dimension[];
  spaces: Space[];
}

export interface CreateSchemaRequest {
  columns: ColumnDefinition[];
  description?: string | null;
  indexes?: IndexDefinition[] | null;
  name: string;
  spaceId?: string | null;
  tableName: string;
  tags?: string[] | null;
}

export interface CreateSchemaResponse {
  message: string;
  schemaId: string;
  success: boolean;
}

export interface CreateSpaceRequest {
  dimensionId?: string | null;
  icon?: string | null;
  name: string;
  parentId: string;
}

/** Request body for `POST /api/runtime/triggers/{id}/workflow`. */
export interface CreateWorkflowFromTriggerRequest {
  name?: string | null;
  open?: boolean;
}

export interface CreateWorkflowRequest {
  description?: string;
  /** Canvas layout sidecar for `lispSource`. */
  layoutSidecar?: any;
  /**
   * Lisp source for the first version, validated as an update's is. Without it the first
   * version is empty.
   */
  lispSource?: string | null;
  /**
   * Linear memory a run may use, in MiB (default 256).
   * @format int32
   * @min 0
   */
  memoryMb?: number | null;
  /** Deprecated: a memory preset (S 8, M 64, L 128, XL 256 MiB). Use `memoryMb`. */
  memoryTier?: null | MemoryTier;
  name: string;
  /**
   * Folder to create the workflow in. Must start and end with '/'
   * (e.g. "/Sales/Q3/"); defaults to the root folder when absent.
   */
  path?: string | null;
  /**
   * Capability id override (lowercase kebab, ≤64 chars). Auto-derived from
   * the name when absent; a supplied slug that is taken or reserved is a 409.
   */
  slug?: string | null;
  spaceId?: string | null;
  tags?: string[] | null;
  /** Enable step-event tracking for this workflow version (default: true) */
  trackEvents?: boolean | null;
}

/** Request body for CSV export */
export interface CsvExportRequest {
  /** Columns to include in export (default: all schema columns) */
  columns?: string[] | null;
  /** Filter condition (reuses existing Condition type) */
  condition?: null | Condition;
  /** Include system columns (id, created_at, updated_at). Default: true */
  includeSystemColumns?: boolean;
  /** Sort fields */
  sortBy?: string[] | null;
  /** Sort order for each field ("asc" or "desc") */
  sortOrder?: string[] | null;
}

/** JSON request body for CSV import (base64-encoded CSV with mapping) */
export interface CsvImportJsonRequest {
  /** Column mapping: CSV header → schema column name */
  columnMapping: Partial<Record<string, string>>;
  /** Conflict columns for upsert mode */
  conflictColumns?: string[] | null;
  /** Base64-encoded CSV data */
  data: string;
  /** Import mode: "create" or "upsert" */
  mode?: string;
  /** Error handling: "abort" (reject all on any error) or "skip" (import valid rows, skip invalid) */
  onError?: string;
}

/** Successful import response */
export interface CsvImportResponse {
  /** @format int64 */
  affectedRows: number;
  message: string;
  mode: string;
  /**
   * Number of rows skipped due to validation errors (only present in "skip" mode)
   * @format int64
   */
  skippedRows?: number | null;
  success: boolean;
  /** Validation errors for skipped rows (only present in "skip" mode) */
  validationErrors?: CsvValidationError[] | null;
}

/** Validation failure response (HTTP 400) */
export interface CsvImportValidationErrorResponse {
  error: string;
  success: boolean;
  validationErrors: CsvValidationError[];
}

/** JSON request body for import preview (base64-encoded CSV) */
export interface CsvPreviewJsonRequest {
  /** Base64-encoded CSV data */
  data: string;
}

/** Per-row validation error */
export interface CsvValidationError {
  column: string;
  error: string;
  /**
   * 1-indexed row number (excluding header)
   * @min 0
   */
  row: number;
}

export type DecisionAnswerDto =
  | {
      default: any;
      field: string;
      kind: "choice";
      options: DecisionAnswerOptionDto[];
    }
  | {
      kind: "form";
      schema: Partial<Record<string, any>>;
    };

export interface DecisionAnswerOptionDto {
  effect?: string | null;
  label: string;
  value: any;
}

export interface DecisionAnsweredDto {
  /** @format date-time */
  at: string;
  by: string;
  label: string;
  note?: string | null;
  value: any;
}

export type DecisionAssigneeDto =
  | {
      kind: "person";
      name: string;
      personId: string;
    }
  | {
      kind: "team";
      teamId: string;
      teamName: string;
    };

export interface DecisionDeadlineDto {
  /** @format date-time */
  at: string;
  onTimeout: string;
}

export interface DecisionDto {
  answer: DecisionAnswerDto;
  answered?: null | DecisionAnsweredDto;
  /** @format date-time */
  askedAt: string;
  assignee?: null | DecisionAssigneeDto;
  bulk: boolean;
  deadline?: null | DecisionDeadlineDto;
  factValues: Partial<Record<string, any>>;
  facts: DecisionFactDto[];
  id: string;
  question: string;
  questionKey: string;
  requestId: string;
  runId: string;
  /** The run's label, which with the correlation facts says which record this is about. */
  runLabel?: string | null;
  spaceId: string;
  spacePath: string;
  status: string;
  warning?: string | null;
  why?: string | null;
  workflowId: string;
  workflowName: string;
}

export interface DecisionFactDto {
  label: string;
  value: string;
}

export interface DecisionFactSchemaDto {
  key: string;
  label: string;
  type: string;
}

export interface DecisionQuestionDto {
  answers: DecisionAnswerOptionDto[];
  canEdit: boolean;
  facts: DecisionFactSchemaDto[];
  key: string;
  /** @format date-time */
  oldestAt: string;
  /** @format int64 */
  open: number;
  question: string;
  spacePath: string;
  workflowId: string;
  workflowName: string;
}

export interface DecisionQuestionsResponseDto {
  items: DecisionQuestionDto[];
}

export interface DecisionsResponseDto {
  counts: InboxCountsDto;
  items: DecisionDto[];
}

/**
 * Delay step - pause workflow execution for a specified duration.
 *
 * This is a **durable** delay: the run parks with its wake time stored, so
 * it holds no runner while it waits and a crash or restart resumes it at the
 * same deadline rather than restarting the delay. It therefore requires a
 * durable workflow and step (E145).
 *
 * Example:
 * ```json
 * {
 *   "stepType": "Delay",
 *   "id": "wait-for-cooldown",
 *   "name": "Wait 5 seconds",
 *   "durationMs": { "valueType": "immediate", "value": 5000 }
 * }
 * ```
 *
 * Duration can also be dynamic:
 * ```json
 * {
 *   "stepType": "Delay",
 *   "id": "dynamic-wait",
 *   "durationMs": { "valueType": "reference", "value": "data.waitTimeMs" }
 * }
 * ```
 */
export interface DelayStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /**
   * A Delay parks the run (a durable sleep) instead of holding a runner,
   * so it requires durability: `Some(false)` here, or a non-durable
   * workflow or enclosing body, is rejected at save (E145).
   */
  durable?: boolean | null;
  /**
   * Duration to delay in milliseconds.
   * Can be an immediate value or a reference to data/variables.
   */
  durationMs: MappingValue;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/** Response for delete operation */
export interface DeleteConnectionResponse {
  message: string;
  success: boolean;
}

export interface Dimension {
  id: string;
  key: string;
  name: string;
  noneLabel: string;
  noun: string;
  /** @format int32 */
  position: number;
}

/** Disk space information for the data directory */
export interface DiskInfo {
  /**
   * Available disk space in bytes
   * @format int64
   * @min 0
   */
  availableBytes: number;
  /**
   * Total disk space in bytes
   * @format int64
   * @min 0
   */
  totalBytes: number;
}

/** Which workflow a dry run is of: a stored version, or source given inline. */
export interface DryRunPrepareRequest {
  /** Source given inline, instead of a stored workflow. */
  source?: string | null;
  /**
   * Its version (default: the latest).
   * @format int32
   */
  version?: number | null;
  /** A stored workflow. */
  workflowId?: string | null;
}

/** A dry run of a workflow. */
export interface DryRunRequest {
  /**
   * What `wf/now` returns (epoch ms; default: now).
   * @format int64
   * @min 0
   */
  clock?: number | null;
  /** The run's `data`. */
  data?: any;
  /**
   * Effect key → mock: a JSON value, `{"fn": "(fn [input] ...)"}`, or
   * `{"error": {"code", "message", "retryable"?}}`.
   */
  mocks?: object;
  /**
   * The seed of `wf/rand` and friends (default 0).
   * @format int64
   * @min 0
   */
  seed?: number | null;
  /**
   * Workflow source given inline. The API fills it from the stored
   * version when `workflowId` is given.
   */
  source?: string | null;
  /** The run's initial `:state`. */
  state?: Partial<Record<string, any>>;
  /**
   * Timeout in seconds (clamped as the REPL's is).
   * @format int64
   * @min 0
   */
  timeoutSecs?: number | null;
  /** Effects no mock answers. */
  unmocked?: Unmocked;
  /** The run's `:variables`. */
  variables?: Partial<Record<string, any>>;
  /**
   * Its version (default: the latest).
   * @format int32
   */
  version?: number | null;
  /** A stored workflow (or give `source`). */
  workflowId?: string | null;
}

/** How a dry run ended. */
export interface DryRunResponse {
  /**
   * The clock the run used (what `wf/now` returned).
   * @format int64
   * @min 0
   */
  clock: number;
  /** @format double */
  compileMs: number;
  error?: any;
  /** @format double */
  execMs: number;
  output?: any;
  /**
   * The seed it used.
   * @format int64
   * @min 0
   */
  seed: number;
  /** `completed` or `failed`. */
  status: string;
  trace: DryRunTraceEntry[];
  warnings?: string[];
}

/** One effect as the dry run answered it. */
export interface DryRunTraceEntry {
  input: any;
  inputCheck?: string[];
  /**
   * @format int64
   * @min 0
   */
  iteration?: number | null;
  key: string;
  kind: string;
  /** @min 0 */
  line?: number | null;
  /** `value`, `fn`, `error`, `synthesized` or `real`. */
  mocked: string;
  output?: any;
  outputCheck?: string[];
}

/** Dynamic assignee resolved from a mapping expression at runtime. */
export interface DynamicAssignee {
  /**
   * A mapping value specifies how to obtain data for a field.
   *
   * Uses explicit `valueType` discriminator:
   * - `reference`: Value is a path to data (e.g., "data.name", "steps.step1.outputs.result")
   * - `immediate`: Value is a literal (string, number, boolean, object, array)
   * - `composite`: Value is a structured object or array with nested MappingValues
   * - `template`: Value is a minijinja template rendered against the execution
   *   context (`data`, `variables`, `steps`, ...) into a string
   *
   * Example reference: `{ "valueType": "reference", "value": "data.user.name" }`
   * Example immediate: `{ "valueType": "immediate", "value": "Hello World" }`
   * Example composite: `{ "valueType": "composite", "value": { "name": {...}, "id": {...} } }`
   * Example template: `{ "valueType": "template", "value": "Order {{ data.orderId }}" }`
   */
  id: MappingValue;
  /** Kind of assignee targeted by a wait-for-signal action. */
  kind: AssigneeKind;
}

/** Executes a nested child workflow */
export interface EmbedWorkflowStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Version of child workflow ("latest" or specific version number) */
  childVersion: ChildVersion;
  /** ID of the child workflow to execute */
  childWorkflowId: string;
  /**
   * Disable durability for this step when `Some(false)`. Skips checkpoint
   * on the child workflow's final result at this call site. The child
   * workflow's internal steps still run according to the enclosing
   * workflow setting (step-level flag does not leak into the child).
   */
  durable?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Maps parent data to child workflow inputs */
  inputMapping?: null | HashMap;
  /**
   * Maximum retry attempts (default: 3)
   * @format int32
   * @min 0
   */
  maxRetries?: number | null;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Base delay between retries in milliseconds (default: 1000)
   * @format int64
   * @min 0
   */
  retryDelayMs?: number | null;
  /**
   * Cooperative guest deadline for the inline child, in milliseconds,
   * including retries and durable suspension. Zero prevents child execution;
   * absence leaves only enclosing deadlines. Cleanup can extend beyond the
   * budget, and uncooperative code may require whole-workflow abort.
   * @format int64
   * @min 0
   */
  timeoutMs?: number | null;
}

/** Named option with optional effect description for an enum/boolean schema field. */
export interface EnumOption {
  /** Optional description / side-effect hint shown beneath the label. */
  description?: string | null;
  /** Human-readable display label shown on decision/form option cards. */
  label: string;
  /** Raw enum/boolean value matching an entry in `SchemaField.enum_values` (or boolean). */
  value: any;
}

/** Standard error response used across all endpoints */
export interface ErrorResponse {
  code: string;
  error: string;
  message?: string | null;
  success: boolean;
}

/**
 * Emit a structured error and terminate the workflow.
 *
 * The Error step allows workflows to explicitly emit categorized errors
 * with structured metadata. This is the primary mechanism for business
 * logic errors that should be distinguishable from technical errors.
 *
 * `message` is a verbatim string — no interpolation is performed. Put
 * dynamic values in `context`, which is a regular input mapping:
 *
 * Example:
 * ```json
 * {
 *   "stepType": "Error",
 *   "id": "credit_limit_error",
 *   "category": "permanent",
 *   "code": "CREDIT_LIMIT_EXCEEDED",
 *   "message": "Order total exceeds credit limit",
 *   "context": {
 *     "total": { "valueType": "reference", "value": "data.total" },
 *     "limit": { "valueType": "reference", "value": "data.limit" }
 *   }
 * }
 * ```
 */
export interface ErrorStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /**
   * Error category determines retry behavior:
   * - "transient": Retry is likely to succeed (network, timeout, rate limit)
   * - "permanent": Don't retry (validation, not found, authorization, business rules)
   *
   * Use `code` and `severity` to distinguish technical vs business errors.
   */
  category?: ErrorCategory;
  /** Machine-readable error code (e.g., "CREDIT_LIMIT_EXCEEDED", "INVALID_ACCOUNT") */
  code: string;
  /**
   * Additional context data to include with the error.
   * Keys are field names, values specify how to obtain the data.
   */
  context?: null | HashMap;
  /** Unique step identifier */
  id: string;
  /**
   * Human-readable error message (static string).
   * For dynamic data, use the `context` field with mappings.
   */
  message: string;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Error severity for logging/alerting:
   * - "info": Informational (expected errors)
   * - "warning": Warning (degraded but functional)
   * - "error": Error (operation failed) - default
   * - "critical": Critical (system-level failure)
   */
  severity?: null | ErrorSeverity;
}

/**
 * Request payload for `POST /api/runtime/expressions/evaluate`: one pure
 * expression, compiled and run on the engine with no effects.
 */
export interface EvaluateExpressionRequest {
  /** Names bound from outside, which the expression reads as locals. */
  bindings?: Partial<Record<string, any>>;
  /** What `data` reads. */
  data?: any;
  /**
   * A form's values: the expression is a schema field's `:visible-when`
   * or `:required-when`, and a free name is one of the form's fields
   * (`form` is the whole form). `data`, `variables`, `run` and
   * `bindings` are not read.
   */
  form?: any;
  /** What `run` reads. */
  run?: any;
  /** A pure Runtara Lisp expression. */
  source: string;
  /** What `variables` reads. */
  variables?: any;
}

/** Response payload for `POST /api/runtime/expressions/evaluate`. */
export interface EvaluateExpressionResponse {
  /** The parser's diagnostic, when the source is not an expression. */
  diagnostic?: object | null;
  /** Why there is no value. */
  error?: string | null;
  /** @format double */
  evalMs: number;
  /** `limit` when the expression ran past what it may use. */
  reason?: string | null;
  success: boolean;
  value?: any;
}

export interface ExecuteWorkflowRequest {
  /**
   * When true, enables debug mode: execution pauses at steps with breakpoints.
   * Use the resume endpoint to continue execution to the next breakpoint.
   */
  debug?: boolean | null;
  inputs: any;
  /** Immutable optional execution reference, validated at start. */
  runLabel?: string | null;
}

export interface ExecuteWorkflowResponse {
  instanceId: string;
  status: string;
}

/** The execution graph containing all steps and control flow */
export interface ExecutionGraph {
  /**
   * Start each run with its run label's latest state: the state the
   * label's latest run left, copied when the run is admitted, or, for a
   * run waiting for its label (`labelConcurrency: queue`), when it is
   * let in. With `queue`, each run of a label carries its predecessor's
   * state on. Only the workflow's own graph is read (W084).
   */
  carryStateForward?: boolean | null;
  /** Detailed description of what the workflow does */
  description?: string | null;
  /**
   * Durability of this graph's steps. `None` inherits: the workflow's own
   * graph defaults to durable, and a nested graph (Split/While body, onWait)
   * takes its parent's setting. An explicit value wins for this graph and
   * everything nested in it, so a body can opt out with `false` inside a
   * durable workflow (or opt in under a non-durable one). An embedded
   * workflow follows its own definition, not the embedding run's.
   * `parse_workflow` copies `Workflow.durable` here when this is `None`.
   */
  durable?: boolean | null;
  /**
   * UI edge positions for the visual workflow editor.
   * This is opaque data managed by the UI - the runtime does not interpret this field.
   * Typically contains an array of edge objects connecting nodes.
   * Not used in compilation or execution.
   */
  edges?: any;
  /**
   * ID of the entry point step (step with no incoming edges)
   *
   * A workflow that has not been authored yet carries no entry point, so an
   * explicit `null` deserializes to an empty string. That lets a stepless
   * graph parse and reach validation, which reports the real problem,
   * instead of failing here with a type error. The field stays required so
   * the published JSON Schema is unchanged.
   */
  entryPoint: string;
  /** Ordered list of step transitions defining control flow */
  executionPlan?: ExecutionPlanEdge[];
  /**
   * Maximum wall-clock time (in seconds) an execution of this workflow may
   * run before the server stops it. Written by the workflow editor
   * (validated 1-3600 in the UI) and enforced server-side when scheduling
   * the execution — the compiler does not interpret this field. Only the
   * workflow's own graph is read; a nested graph's value is ignored (W084).
   * @format int32
   * @min 0
   */
  executionTimeoutSeconds?: number | null;
  /**
   * Schema defining expected input data structure for this workflow.
   * Keys are field names, values define the field type and constraints.
   */
  inputSchema?: Partial<Record<string, SchemaField>>;
  /**
   * Keep each run label's latest run past the retention that deletes
   * finished runs: the label's current record, with its history up to it,
   * stays until a newer run of the label takes its place. Only the
   * workflow's own graph is read (W084).
   */
  keepLatestPerLabel?: boolean | null;
  /**
   * What happens when a run of this workflow starts with a run label that
   * another of its runs holds. A run holds its label from its start until
   * it ends, suspended time included. `None` is [`LabelConcurrency::Allow`].
   * Only the workflow's own graph is read; a nested graph's value is
   * ignored (W084). Read by the engine from the approved definition when
   * it starts a run.
   */
  labelConcurrency?: null | LabelConcurrency;
  /**
   * Refuse a start of this workflow that carries no run label. Only the
   * workflow's own graph is read (W084).
   */
  labelRequired?: boolean | null;
  /** Human-readable name for the workflow */
  name?: string | null;
  /**
   * UI node positions for the visual workflow editor.
   * This is opaque data managed by the UI - the runtime does not interpret this field.
   * Typically contains an array of node objects with position coordinates.
   * Not used in compilation or execution.
   */
  nodes?: any;
  /** Visual annotations for UI (not used in compilation) */
  notes?: Note[] | null;
  /**
   * Schema defining output data structure for this workflow.
   * Keys are field names, values define the field type and constraints.
   */
  outputSchema?: Partial<Record<string, SchemaField>>;
  /**
   * Maximum cumulative time (in milliseconds) that rate-limited retries may
   * durable-sleep before giving up.  Applies to every step of this
   * workflow, including those in Split/While bodies and onWait; set it on
   * the workflow's own graph, as a nested graph's value is ignored (W084).
   * An embedded workflow uses its own setting.
   * Default: 60 000 (1 minute).  Set higher for workflows that make many
   * calls through a slow rate limit (e.g. 3 600 000 for 1 hour).
   * @format int64
   * @min 0
   */
  rateLimitBudgetMs?: number;
  /**
   * Schema declaring the typed state a run of this workflow exposes.
   * Keys are state field names, values define the field type, label and
   * display format. State starts empty and is written by `SetState`
   * steps, so `required`, `default` and `visibleWhen` have no effect here.
   * Only the root graph's declaration is used.
   */
  stateSchema?: Partial<Record<string, SchemaField>>;
  /** Map of step IDs to step definitions */
  steps: Partial<Record<string, Step>>;
  /**
   * Variables available as `variables.<name>` during execution. Keys are
   * variable names, values contain type and value.
   *
   * On the workflow's own graph these are defaults that a run's input
   * `variables` can override. A nested graph (Split/While body, onWait)
   * sees its parent's variables; its own declarations are added to them,
   * replacing any with the same name, and the step's `config.variables`
   * win over both.
   *
   * The runtime also binds `_`-prefixed variables of its own, such as
   * `_instance_id` and, in a Split body, `_index` and `_item`
   * ([`crate::PUBLIC_RUNTIME_VARIABLES`] lists the ones to read). Those
   * names are reserved: declaring or overriding one is rejected (E137).
   */
  variables?: Partial<Record<string, Variable>>;
}

/**
 * An edge in the execution plan defining control flow between steps.
 *
 * # Edge Selection Semantics
 *
 * When multiple edges originate from the same step with the same label:
 *
 * 1. **Conditional edges** (with `condition`): Evaluated in priority order (highest first).
 *    The first condition that evaluates to true wins.
 *
 * 2. **Default edge** (without `condition`): At most one is allowed per (from_step, label) pair.
 *    Only taken if no conditional edge matches.
 *
 * 3. **Parallel edges** (without conditions OR labels): Multiple unlabeled, condition-less
 *    edges can exist - they execute in parallel (e.g., fan-out patterns).
 *
 * 4. **Conditional step exception**: Outgoing edges from a Conditional step must use
 *    `true`/`false` labels. The step's own `condition` chooses the branch; edge-level
 *    `condition` and `priority` fields are not evaluated for Conditional branches.
 *
 * # Validation Rules
 *
 * - Multiple conditional edges from the same step with the same label must have unique priorities
 * - At most one default (condition-less) edge per (from_step, label) pair
 * - Conditional step outgoing edges must be unconditioned `true`/`false` branches
 * - If no condition matches and no default exists, the workflow fails (for onError) or continues normally
 */
export interface ExecutionPlanEdge {
  /**
   * Optional condition expression for conditional transitions.
   *
   * Uses the same format as `Conditional` step conditions, supporting
   * operators like EQ, AND, OR, STARTS_WITH, CONTAINS, etc.
   * Do not set this on outgoing edges from a `Conditional` step; use the
   * `Conditional.condition` field plus `true`/`false` edge labels instead.
   *
   * Available context for conditions:
   * - `data.*` - Input data
   * - `steps.<stepId>.outputs.*` - Previous step outputs
   * - `variables.*` - Workflow variables
   * - `steps.__error.*` - Error details (for `onError` edges): code, message, category, severity, attributes
   *   (alias: `steps.error.*`). The bare `__error.*` root also resolves for
   *   back-compat, but `steps.__error.*` is canonical and typo-checked.
   *
   * Example for onError routing:
   * ```json
   * {
   *   "condition": {
   *     "type": "operation",
   *     "op": "EQ",
   *     "arguments": [
   *       { "valueType": "reference", "value": "steps.__error.category" },
   *       { "valueType": "immediate", "value": "transient" }
   *     ]
   *   }
   * }
   * ```
   */
  condition?: null | ConditionExpression;
  /** Source step ID */
  fromStep: string;
  /**
   * Edge label for control flow:
   * - `"true"`/`"false"` for Conditional step branches
   * - `"onError"` for error handling transition (step failed after retries)
   * - `None` or empty for normal sequential flow (an empty label is read
   *   as no label)
   */
  label?: string | null;
  /**
   * Priority for conditional edge selection (higher = checked first, default = 0).
   *
   * When multiple edges with conditions exist for the same (from_step, label) pair:
   * - Edges are evaluated in descending priority order
   * - The first condition that evaluates to true wins
   * - Priorities must be unique among conditional edges from the same step/label
   * - Edges without conditions (default fallback) are always checked last
   * @format int32
   */
  priority?: number | null;
  /** Target step ID */
  toStep: string;
}

export interface ExecutionSummary {
  /**
   * Exact 8-key UI `RunStatus` breakdown (`running`, `paused`, `suspended`,
   * `failed`, `completed`, `cancelled`, `retrying`, `sample`).
   */
  byDisplayStatus: Partial<Record<string, number>>;
  /**
   * Counts by displayed status. Filter aliases (compiling/timeout) are not
   * counted twice: their rows display as queued/failed in execution lists.
   */
  counts: Partial<Record<string, number>>;
  /** @format int64 */
  total: number;
}

/** Non-status predicates for status totals. Counts deliberately ignore pagination. */
export interface ExecutionSummaryRequest {
  /** @format date-time */
  completedFrom?: string | null;
  /** @format date-time */
  completedTo?: string | null;
  /** @format date-time */
  createdFrom?: string | null;
  /** @format date-time */
  createdTo?: string | null;
  cut?: string | null;
  parentInstanceId?: string | null;
  range?: null | RunRange;
  runLabel?: string | null;
  search?: string | null;
  spaceId?: string | null;
  workflowId?: string | null;
}

export interface ExecutionSummaryResponse {
  data: ExecutionSummary;
  success: boolean;
}

/**
 * API-compatible field type info.
 * Describes the type of a field, including nested structures.
 */
export interface FieldTypeInfo {
  description?: string | null;
  displayName?: string | null;
  /**
   * Sidecar meta.json carries this; legacy registry populates it server-side
   * from `OutputTypeMeta`. Either way, the round-trip via serde is symmetric.
   */
  fields?: OutputField[] | null;
  format?: string | null;
  /** For array types, describes the item type */
  items?: null | FieldTypeInfo;
  /** Whether this field can be null */
  nullable?: boolean;
  type: string;
}

/**
 * Base64-encoded file data structure.
 * Used for file inputs/outputs in workflows and operators.
 */
export interface FileData {
  /** Base64-encoded file content */
  content: string;
  /** Original filename (optional) */
  filename?: string | null;
  /** MIME type, e.g., "text/csv", "application/pdf" (optional) */
  mimeType?: string | null;
}

/** Configuration for a Filter step */
export interface FilterConfig {
  /**
   * Condition expression evaluated for each item.
   * Within the condition, `item.*` references resolve to the current element.
   */
  condition: ConditionExpression;
  /**
   * Array to filter (MappingValue resolving to array).
   * If null or non-array, treated as empty array. (A Split is stricter: it
   * fails on `null` unless `allowNull` is set.)
   */
  value: MappingValue;
}

export interface FilterInstancesResponse {
  instances: Instance[];
  /** @format int64 */
  limit: number;
  /** @format int64 */
  offset: number;
  success: boolean;
  /** @format int64 */
  totalCount: number;
}

export interface FilterRequest {
  condition?: null | Condition;
  /** @format int64 */
  limit?: number;
  /** @format int64 */
  offset?: number;
  /** Optional ORDER BY entries. When set, supersedes `sortBy` / `sortOrder`. */
  orderBy?: OrderByEntry[] | null;
  /**
   * Optional column projection. When set, only these schema columns are
   * selected (system `id`/`createdAt`/`updatedAt` are always included;
   * generated columns are always excluded). Omit to select every column.
   * Lets callers skip large unused columns (e.g. base64 file uploads).
   */
  projection?: string[] | null;
  /**
   * Optional computed score column. Adds `<expression> AS <alias>` to
   * the SELECT and surfaces under `instance.computed[alias]`.
   */
  scoreExpression?: null | ScoreExpression;
  /** Fields to sort by (e.g., ["createdAt", "name"]). Supports system fields (id, createdAt, updatedAt) and schema-defined columns. */
  sortBy?: string[] | null;
  /** Sort order for each field (e.g., ["desc", "asc"]). Defaults to "asc" for unspecified fields. */
  sortOrder?: string[] | null;
}

/**
 * Error category for structured errors.
 * Filter step - filters an array using a condition expression
 *
 * The condition is evaluated for each item in the array, with `item.*`
 * references resolving to the current element being evaluated.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "Filter",
 *   "id": "filter-active",
 *   "config": {
 *     "value": { "valueType": "reference", "value": "steps.get-users.outputs.items" },
 *     "condition": {
 *       "type": "operation",
 *       "op": "EQ",
 *       "arguments": [
 *         { "valueType": "reference", "value": "item.status" },
 *         { "valueType": "immediate", "value": "active" }
 *       ]
 *     }
 *   }
 * }
 * ```
 */
export interface FilterStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Filter configuration: array to filter and condition */
  config: FilterConfig;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/**
 * Exit point step - defines workflow outputs.
 *
 * The Finish step's `inputMapping` IS the workflow's (or, when nested in a
 * Split subgraph, the iteration's) output: each map key becomes a field on
 * the resulting object, and the values reference workflow data via the
 * standard mapping system (`data.*`, `steps.<id>.outputs.*`, `variables.*`).
 *
 * There is no `outputMapping` field — Finish only takes `inputMapping`.
 *
 * A mapping whose only key is `outputs` returns that value itself, not an
 * object holding it, so `{"outputs": <array>}` returns the array. This is the
 * one way to return a value that is not an object. An `outputSchema` that
 * declares just `outputs` therefore describes the mapping, not the caller's
 * fields, and references into the result are not checked against it.
 */
export interface FinishStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Unique step identifier */
  id: string;
  /**
   * Defines the workflow's final output (or a Split iteration's per-item
   * result when nested in a Split subgraph). Each map key becomes a field
   * on the resulting object; values reference workflow data via the
   * standard mapping system (`data.*`, `steps.<id>.outputs.*`,
   * `variables.*`). Finish has no `outputMapping` — `inputMapping` *is*
   * the output.
   */
  inputMapping?: null | HashMap;
  /** Human-readable step name */
  name?: string | null;
}

/** Workflows held directly at one folder path */
export interface FolderWorkflowCount {
  /** Folder path (e.g., "/Sales/") */
  path: string;
  /**
   * Workflows whose `path` is exactly this folder — not including subfolders.
   * Callers wanting a recursive total sum every entry whose path starts with
   * this one.
   * @format int64
   */
  workflowCount: number;
}

/** Response for listing folders */
export interface FoldersResponse {
  /**
   * Per-path workflow counts, so callers do not have to page the whole
   * tenant (or issue a request per folder) just to show how full a folder is
   */
  counts: FolderWorkflowCount[];
  /** List of distinct folder paths */
  folders: string[];
}

export interface FormConditions {
  enabled?: null | ConditionExpression;
  required?: null | ConditionExpression;
  visible?: null | ConditionExpression;
}

export interface FormControl {
  kind: ControlKind;
  /** Sibling fields whose values affect `option_resolver` results. */
  optionDependencies?: string[];
  /**
   * Domain-owned key used to resolve dynamic choices. The shared engine
   * deliberately does not interpret the key or define a query language.
   */
  optionResolver?: string | null;
  options?: FormOption[];
}

export interface FormDefinition {
  allowUnknownFields?: boolean;
  fields?: Partial<Record<string, FormField>>;
  /**
   * @format int32
   * @min 0
   */
  schemaVersion?: number;
  sections?: FormSection[];
}

export type FormField = SchemaField & {
  access?: FieldAccessMode;
  conditions?: FormConditions;
  control?: null | FormControl;
  secret?: boolean;
  section?: string | null;
};

export interface FormOption {
  label: string;
  value: any;
}

export interface FormSection {
  advanced?: boolean;
  conditions?: FormConditions;
  description?: string | null;
  id: string;
  label: string;
  /** @format int32 */
  order?: number;
}

export interface GetInstanceResponse {
  instance: Instance;
  success: boolean;
}

/** Response for single connection rate limit status */
export interface GetRateLimitStatusResponse {
  /** Complete rate limit status for a connection */
  data: RateLimitStatusDto;
  success: boolean;
}

export type GetSchemaResponse = (null | TableSummary) & {
  readBy?: WorkflowSummary[];
  schema: Schema;
  success: boolean;
  writtenBy?: WorkflowSummary[];
};

/**
 * Read the run's state as of this point in the run.
 *
 * The output is the state object, so its fields are
 * `steps.<id>.outputs.<field>` (a field never written is absent). The read
 * is checkpointed: a replay gets back what the first execution read, so a
 * read-modify-write loop takes the same path. A workflow running embedded,
 * as a published workflow-agent or non-durably reads its local state.
 *
 * Example:
 * ```json
 * { "stepType": "GetState", "id": "current" }
 * ```
 */
export interface GetStateStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/** Response for get step events endpoint */
export interface GetStepEventsResponse {
  /** Step events data container */
  data: StepEventsData;
  message: string;
  success: boolean;
}

export interface GettingStarted {
  dismissed: boolean;
  items: GettingStartedItem[];
}

export interface GettingStartedItem {
  detail?: string | null;
  key: GettingStartedKey;
  state: GettingStartedItemState;
  workflowId?: string | null;
}

/** Configuration for a GroupBy step */
export interface GroupByConfig {
  /**
   * Optional list of expected key values.
   * These keys are pre-initialized with count=0 and groups=[]
   * before grouping, ensuring they always exist in output.
   */
  expectedKeys?: string[] | null;
  /**
   * Path, inside each item, of the value to group by (e.g. `"status"`,
   * `"user.role"`). It is not a workflow reference: `"data.category"`
   * reads `item.data.category`, not the workflow's `data.category`.
   *
   * The group name is the value as text: strings as-is, numbers and
   * booleans in their JSON spelling, and other values as their JSON. An
   * item without the key (or with `null` there) goes into the `"_null"`
   * group.
   */
  key: string;
  /**
   * Array to group (MappingValue resolving to array).
   * If null or non-array, treated as empty array. (A Split is stricter: it
   * fails on `null` unless `allowNull` is set.)
   */
  value: MappingValue;
}

/**
 * GroupBy step - groups array items by a key property
 *
 * Groups items in an array based on the value at a specified property path.
 * Returns grouped items as a map, counts per group, and total number of groups.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "GroupBy",
 *   "id": "group-by-status",
 *   "config": {
 *     "value": { "valueType": "reference", "value": "steps.get-orders.outputs.items" },
 *     "key": "status"
 *   }
 * }
 * ```
 */
export interface GroupByStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** GroupBy configuration: array to group and key path */
  config: GroupByConfig;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

export interface GroupRow {
  children: GroupRow[];
  label: string;
  note?: string | null;
  rollup: Rollup;
  value?: null | Space;
}

export interface GroupingGroup {
  /** @min 0 */
  count: number;
  name: string;
  tables: GroupingTableRef[];
}

export interface GroupingSuggestion {
  /** @min 0 */
  directCount: number;
  groups: GroupingGroup[];
  kind: string;
  spaceId: string;
}

export interface GroupingTableRef {
  id: string;
  name: string;
}

export interface GroupsResponse {
  dimension: Dimension;
  rows: GroupRow[];
}

export interface Handoff {
  /** @format int64 */
  countToday: number;
  toSpaceId: string;
  toSpaceName: string;
  workflowId: string;
  workflowName: string;
}

export type HashMap = Partial<
  Record<
    string,
    | (ReferenceValue & {
        valueType: "reference";
      })
    | (ImmediateValue & {
        valueType: "immediate";
      })
    | (CompositeValue & {
        valueType: "composite";
      })
    | (TemplateValue & {
        valueType: "template";
      })
  >
>;

/**
 * An immediate (literal) value.
 *
 * For non-string types (number, boolean, object, array), the type is unambiguous.
 * For strings, this is always treated as a literal string, never as a reference.
 *
 * Example: `{ "valueType": "immediate", "value": "Hello World" }`
 */
export interface ImmediateValue {
  /**
   * The literal value (string, number, boolean, object, or array).
   *
   * In an Agent or AiAgent `inputMapping`, `{valueType: "reference", ...}`
   * envelopes nested inside the value are resolved before the call: that
   * is how a condition held in an immediate (an Object Model query) reads
   * workflow data. Every other mapping passes the value on literally
   * (W090 flags a nested reference there).
   */
  value: any;
}

/** Response from the import preview endpoint */
export interface ImportPreviewResponse {
  csvHeaders: string[];
  sampleRows: string[][];
  schemaColumns: SchemaColumnInfo[];
  success: boolean;
  suggestedMappings: Partial<Record<string, string | null>>;
  /** @min 0 */
  totalRows: number;
  /**
   * Columns that can be used as conflict columns for upsert mode
   * (columns with UNIQUE constraints or belonging to unique indexes)
   */
  uniqueColumns: string[];
}

export interface InboxCountsDto {
  /**
   * Every open decision in the workspace.
   * @format int64
   */
  all?: number;
  /** @format int64 */
  me: number;
  /** @format int64 */
  team: number;
}

/** Index definition for dynamic schema */
export interface IndexDefinition {
  /** Columns included in the index */
  columns: string[];
  /** Index name */
  name: string;
  /** Whether this is a UNIQUE index (default: false) */
  unique?: boolean;
}

export interface InputSubmissionErrorResponse {
  /** Stable machine-readable reasons for managed submission failures. */
  code: InputSubmissionCode;
  data?: any;
  /** Stable machine-readable reasons for managed submission failures. */
  error: InputSubmissionCode;
  message: string;
  success: boolean;
}

export interface Instance {
  /**
   * Computed columns (e.g. `score_expression` output). Absent when
   * no score expression was requested.
   */
  computed?: Partial<Record<string, any>> | null;
  createdAt: string;
  id: string;
  properties: any;
  schemaId?: string | null;
  schemaName?: string | null;
  tenantId: string;
  updatedAt: string;
}

export interface InstanceCommandOutcomeDto {
  outcome: InstanceCommandEffect;
}

export interface InstanceInputs {
  data?: any;
  variables?: any;
}

/**
 * An open invitation. `link` is its accept link, answered only when it is made: only the
 * token's hash is kept.
 */
export interface Invitation {
  email: string;
  /** Whether it was sent by email (only when it is made). */
  emailed?: boolean | null;
  expiresAt: string;
  id: string;
  invitedAt: string;
  invitedBy?: string | null;
  /** Who invited, by the name (or else the email) their member record holds. */
  invitedByName?: string | null;
  link?: string | null;
  role: MemberRole;
  spaceId?: string | null;
}

export interface InviteRequest {
  emails?: string[];
  role?: string;
  spaceId?: string | null;
}

export interface InviteResponse {
  invitations: Invitation[];
  skipped: SkippedInvite[];
}

/** Invocation trigger model */
export interface InvocationTrigger {
  /**
   * Whether the trigger is currently active
   * @example true
   */
  active: boolean;
  /**
   * Where a request start is sent (HTTP triggers only): an absolute URL on
   * the API's public origin. Derived when the trigger is answered, never
   * stored.
   */
  address?: string | null;
  app?: string | null;
  /** Trigger-specific configuration in JSON format */
  configuration?: object | null;
  /**
   * Timestamp when the trigger was created
   * @example "2025-01-15T10:30:00Z"
   */
  created_at: string;
  /**
   * Unique identifier for the invocation trigger (auto-generated)
   * @example "550e8400-e29b-41d4-a716-446655440000"
   */
  id: string;
  /**
   * Timestamp of the last trigger execution (system-managed)
   * @example "2025-01-15T12:00:00Z"
   */
  last_run?: string | null;
  name?: string | null;
  received_via?: string | null;
  /**
   * Remote tenant identifier for external system triggers
   * @example "remote-tenant-789"
   */
  remote_tenant_id?: string | null;
  sample_payload?: object | null;
  sample_status?: string | null;
  /**
   * Whether only a single instance of this trigger should run at a time
   * @example false
   */
  single_instance: boolean;
  space_id?: string | null;
  start_source?: string | null;
  tags?: string[];
  /**
   * Tenant identifier for multi-tenancy support
   * @example "tenant-123"
   */
  tenant_id?: string | null;
  /** Type of trigger */
  trigger_type: TriggerType;
  /**
   * Timestamp when the trigger was last updated
   * @example "2025-01-15T10:30:00Z"
   */
  updated_at: string;
  /**
   * Reference to the workflow to be invoked (`None` for pending start triggers).
   * @example "workflow-456"
   */
  workflow_id?: string | null;
}

/** R2/R3 request to issue a pending start before a workflow exists (`POST /api/runtime/triggers`). */
export interface IssueStartRequest {
  app?: string | null;
  name?: string | null;
  source: string;
  spaceId?: string | null;
  tags?: string[] | null;
}

/** What is asked when a token is made. */
export interface IssueToken {
  /**
   * Who every message sent with it is from. A page that holds it cannot
   * say otherwise.
   */
  sender?: null | Sender;
  /**
   * How long it lasts, in seconds: 3600 unless given, 60 to 86400.
   * @format int64
   * @min 0
   */
  ttlSeconds?: number | null;
}

/** A token as it is handed over: once, and never again. */
export interface IssuedToken {
  /** @format date-time */
  expiresAt: string;
  /** Present it as `Authorization: Bearer <token>`. */
  token: string;
}

/** API-compatible known error info */
export interface KnownErrorInfo {
  /** Context attributes included with this error */
  attributes?: string[];
  /** Machine-readable error code (e.g., "HTTP_TIMEOUT") */
  code: string;
  /** Human-readable description of when this error occurs */
  description: string;
  /** Error kind: "transient" or "permanent" */
  kind: string;
}

export interface LastRunSummary {
  at: string;
  id: string;
  status: string;
}

/** The last thing said in a conversation. */
export interface LastSaid {
  /** @format date-time */
  at: string;
  /** `message` or `reply`. */
  kind: string;
  text?: string | null;
}

export interface LegacyWorkflowInstanceDto {
  completedAt?: string | null;
  created: string;
  error?: string | null;
  errorSummary?: null | OperationErrorSummary;
  /** @format double */
  executionDurationSeconds?: number | null;
  executionPhase?: null | ExecutionPhase;
  guestOutput?: string | null;
  hasPendingInput?: boolean;
  id: string;
  inputs: InstanceInputs;
  /** @format double */
  maxMemoryMb?: number | null;
  outputs?: any;
  parentInstanceId?: string | null;
  /** @format double */
  processingOverheadSeconds?: number | null;
  /** @format double */
  queueDurationSeconds?: number | null;
  runLabel?: string | null;
  state?: any;
  stateUpdatedAt?: string | null;
  /** Legacy execution status (`queued`, `compiling`, `running`, `suspended`, `completed`, `failed`, `timeout`, `cancelled`) */
  status: ExecutionStatus;
  steps?: WorkflowStepDto[];
  suspensionReason?: null | SuspensionReason;
  tags?: string[];
  terminationType?: null | TerminationType;
  updated: string;
  /** @format int32 */
  usedVersion: number;
  waitingFor?: object | null;
  workflowId: string;
  workflowName?: string | null;
}

/**
 * What `GET /api/runtime/agents` answers: the full list without `q`,
 * `limit` and `cursor`, a page with any of them.
 */
export type ListAgentsAnswer = AgentsPage | ListAgentsResponse;

/** Response for listing all agents */
export interface ListAgentsResponse {
  agents: AgentSummary[];
}

/** Response for listing all executions */
export interface ListAllExecutionsResponse {
  data: PageWorkflowInstanceHistoryDto;
  success: boolean;
}

export interface ListCheckpointsQuery {
  /** @format int32 */
  page?: number | null;
  /** @format int32 */
  size?: number | null;
}

export interface ListCheckpointsResponse {
  checkpoints: CheckpointMetadataDto[];
  instanceId: string;
  /** @format int32 */
  page: number;
  /** @format int32 */
  size: number;
  success: boolean;
  /** @min 0 */
  totalCount: number;
  /** @format int32 */
  totalPages: number;
}

/** Response for listing all connection auth types */
export interface ListConnectionAuthTypesResponse {
  authTypes: ConnectionAuthTypeDto[];
  /** @min 0 */
  count: number;
  success: boolean;
}

/** Response for listing all connection categories */
export interface ListConnectionCategoriesResponse {
  categories: ConnectionCategoryDto[];
  /** @min 0 */
  count: number;
  success: boolean;
}

/** Response for listing all connection types */
export interface ListConnectionTypesResponse {
  connectionTypes: ConnectionTypeDto[];
  /** @min 0 */
  count: number;
  success: boolean;
}

/** Response for listing connections */
export interface ListConnectionsResponse {
  connections: ConnectionDto[];
  /** @min 0 */
  count: number;
  success: boolean;
}

export interface ListInstancesResponse {
  instances: Instance[];
  /** @format int64 */
  limit: number;
  /** @format int64 */
  offset: number;
  success: boolean;
  /** @format int64 */
  totalCount: number;
}

/** Response for listing all connections' rate limit status */
export interface ListRateLimitsResponse {
  /** @min 0 */
  count: number;
  data: RateLimitStatusDto[];
  success: boolean;
}

export interface ListSchemasResponse {
  /** @format int64 */
  limit: number;
  /** @format int64 */
  offset: number;
  schemas: Schema[];
  success: boolean;
  /** @format int64 */
  totalCount: number;
}

/** Response for listing all step types */
export interface ListStepTypesResponse {
  step_types: StepTypeInfo[];
}

/** Emit custom log/debug events during workflow execution */
export interface LogStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /**
   * Additional context data to include in the log event.
   * Keys are field names, values specify how to obtain the data.
   */
  context?: null | HashMap;
  /** Unique step identifier */
  id: string;
  /** Log level */
  level?: LogLevel;
  /** Log message */
  message: string;
  /** Human-readable step name */
  name?: string | null;
}

/**
 * A mapping value specifies how to obtain data for a field.
 *
 * Uses explicit `valueType` discriminator:
 * - `reference`: Value is a path to data (e.g., "data.name", "steps.step1.outputs.result")
 * - `immediate`: Value is a literal (string, number, boolean, object, array)
 * - `composite`: Value is a structured object or array with nested MappingValues
 * - `template`: Value is a minijinja template rendered against the execution
 *   context (`data`, `variables`, `steps`, ...) into a string
 *
 * Example reference: `{ "valueType": "reference", "value": "data.user.name" }`
 * Example immediate: `{ "valueType": "immediate", "value": "Hello World" }`
 * Example composite: `{ "valueType": "composite", "value": { "name": {...}, "id": {...} } }`
 * Example template: `{ "valueType": "template", "value": "Order {{ data.orderId }}" }`
 */
export type MappingValue =
  | (ReferenceValue & {
      valueType: "reference";
    })
  | (ImmediateValue & {
      valueType: "immediate";
    })
  | (CompositeValue & {
      valueType: "composite";
    })
  | (TemplateValue & {
      valueType: "template";
    });

export interface Member {
  email: string;
  id: string;
  joinedAt: string;
  name?: string | null;
  role: MemberRole;
  you: boolean;
}

/** Memory information for the runtime system */
export interface MemoryInfo {
  /**
   * Currently available memory in bytes
   * @format int64
   * @min 0
   */
  availableBytes: number;
  /**
   * Memory available for workflows (80% of available, 20% reserved for runtime)
   * @format int64
   * @min 0
   */
  availableForWorkflowsBytes: number;
  /**
   * Total system memory in bytes
   * @format int64
   * @min 0
   */
  totalBytes: number;
}

/** A message into a conversation. */
export interface Message {
  attachments?: Attachment[];
  /** The sender's own id for it. The same id again is the same message. */
  id: string;
  /**
   * The request this message answers: the `requestId` of a
   * `waiting_for_input`. With it, the message answers that request or
   * fails as stale; without it, it answers what the run waits for when
   * its turn comes, or starts the next run.
   */
  inReplyTo?: string | null;
  /** A structured message, for a run that waits for one. Used as it is. */
  payload?: any;
  sender?: null | Sender;
  text?: string | null;
}

/** A message answered what the run waited for. */
export interface MessageDelivered {
  instanceId: string;
  messageId: string;
  requestId: string;
  /** As [`RunStarted::sender`]. */
  sender?: null | Sender;
  /** As [`RunStarted::text`]. */
  text?: string | null;
}

/** No run would take a message. */
export interface MessageFailed {
  messageId: string;
  reason: string;
}

/**
 * A single time bucket of aggregated metrics.
 *
 * This type *is* the wire contract for `GET /api/runtime/metrics/tenant`: the
 * handler serialises these buckets directly, so it carries `ToSchema` and is
 * registered in the OpenAPI components. A separate hand-written DTO used to
 * declare that shape and had drifted badly from it - different field names, a
 * different case convention, and three fields missing - which is why the
 * frontend carried fallbacks for a shape the server never sent.
 */
export interface MetricsBucket {
  /**
   * Average execution duration in seconds.
   * @format double
   */
  avg_duration_seconds?: number | null;
  /**
   * Average peak memory usage in bytes.
   * @format int64
   */
  avg_memory_bytes?: number | null;
  /**
   * Start time of this bucket (UTC).
   * @format date-time
   */
  bucket_time: string;
  /**
   * Number of cancellations.
   * @format int64
   */
  cancelled_count: number;
  /**
   * Number of failures.
   * @format int64
   */
  failure_count: number;
  /**
   * Total number of invocations in this bucket.
   * @format int64
   */
  invocation_count: number;
  /**
   * Maximum execution duration in seconds.
   * @format double
   */
  max_duration_seconds?: number | null;
  /**
   * Maximum peak memory usage in bytes.
   * @format int64
   */
  max_memory_bytes?: number | null;
  /**
   * Minimum execution duration in seconds.
   * @format double
   */
  min_duration_seconds?: number | null;
  /**
   * Number of successful completions.
   * @format int64
   */
  success_count: number;
  /**
   * Success rate as percentage (0-100).
   * @format double
   */
  success_rate_percent?: number | null;
}

export interface MetricsQuery {
  /** @format date-time */
  endTime?: string | null;
  granularity?: string | null;
  /** @format date-time */
  startTime?: string | null;
  /** @format int32 */
  version?: number | null;
}

export interface MetricsResponse {
  data: any;
  message: string;
  success: boolean;
}

/** Request to move a workflow to a different folder */
export interface MoveWorkflowRequest {
  /**
   * Target folder path (e.g., "/Sales/Shopify/")
   * Must start and end with "/"
   */
  path: string;
}

/** Response for move workflow operation */
export interface MoveWorkflowResponse {
  path: string;
  success: boolean;
  workflowId: string;
}

export interface NotImplementedResponse {
  endpoint: string;
  message: string;
  /**
   * @format int32
   * @min 0
   */
  status: number;
  success: boolean;
}

/** Visual note/annotation for workflow canvas */
export interface Note {
  /** Note text content */
  content: string;
  /** Unique identifier (UUID, client-generated or server-generated if missing) */
  id: string;
  /** Additional flexible metadata (color, fontSize, etc.) */
  metadata?: any;
  /** Optional user ID who created the note */
  userId?: string | null;
  /**
   * X coordinate for visual positioning
   * @format double
   */
  x: number;
  /**
   * Y coordinate for visual positioning
   * @format double
   */
  y: number;
}

/** Sizing and placement metadata for a note, managed by the workflow editor UI. */
export interface NoteMetadata {
  /**
   * Step the note is attached to. When set, the note's `position` is an
   * offset from that step's laid-out position, so the note follows the step
   * as the editor re-lays out the graph. Unset means `position` is absolute.
   */
  anchorStepId?: string | null;
  /**
   * Note height in pixels.
   * @format double
   */
  height?: number | null;
  /**
   * Note width in pixels.
   * @format double
   */
  width?: number | null;
}

/** A platform app as a tenant's connection form shows it. No secrets. */
export interface OAuthAppSummary {
  displayName: string;
  id: string;
  integrationId: string;
  requiredScopes: string;
  scopes: string;
}

export interface OAuthAuthorizeResponse {
  authorizationUrl: string;
  /**
   * The redirect URI the provider will send the user to: the one to
   * register with the provider for this connection.
   */
  redirectUri: string;
  success: boolean;
}

/** OAuth2 configuration for a connection type (authorization code flow) */
export interface OAuthConfigDto {
  /** Provider's authorization endpoint */
  authUrl: string;
  /** Space-separated default scopes */
  defaultScopes: string;
  /** Provider's token endpoint */
  tokenUrl: string;
}

export interface OAuthLinkResponse {
  /** The link to hand the person who is to authorize at the provider. */
  authorizationUrl: string;
  /** After this the link no longer works. */
  expiresAt: string;
  redirectUri: string;
  success: boolean;
}

/**
 * Which pending authorization a confirmation or rejection is for: the `id`
 * `GET .../oauth/pending` showed.
 */
export interface OAuthPendingDecision {
  pendingId: string;
}

export interface OAuthPendingResponse {
  /** The authorization waiting for confirmation, if any. */
  pending?: null | PendingConfirmation;
  success: boolean;
}

/** What is asked when a conversation is opened. */
export interface OpenConversation {
  /**
   * What the client keeps about it: an object of its own, up to 4 KB.
   * Left out, it is kept; given, it replaces what was there. It is handed
   * to each run and to the reply workflow, as `conversation.metadata`.
   */
  metadata?: any;
  /**
   * The kinds of event the reply workflow is started for: `reply` and
   * `waiting_for_input` unless set. `run_ended` and `message_failed`
   * may be added, for a client that says when something went wrong.
   * Left out, kept.
   */
  replyEvents?: string[] | null;
  /**
   * The workflow to start with each reply and each "waiting for input".
   * Left out, the route is kept as it is; `null` removes it.
   */
  replyWorkflowId?: string | null;
  /** What a person calls it. Left out, it is kept; `null` removes it. */
  title?: string | null;
}

export interface OperationDisplayFormat {
  /**
   * @format int32
   * @min 0
   */
  decimals?: number | null;
  kind?: null | OperationDisplayKind;
  prefix?: string | null;
  suffix?: string | null;
}

export interface OperationErrorSummary {
  category?: string | null;
  code?: string | null;
  message: string;
  retryable?: boolean | null;
  severity?: string | null;
}

export interface OperationProcess {
  name: string;
  stateSchema: any;
  workflowId: string;
}

export interface OperationQueue {
  actionKey: string;
  /** @format int64 */
  count: number;
  name: string;
  /** Current version metadata for display. Answer forms always use request schemas. */
  stateSchema: any;
  workflowId: string;
  workflowName: string;
}

export interface OperationRequest {
  actionKey: string;
  context: any;
  /** @format date-time */
  deadline?: string | null;
  inputSchema?: any;
  instanceId: string;
  label: string;
  message?: string | null;
  requestId: string;
  /** @format date-time */
  requestedAt: string;
  runLabel?: string | null;
  state?: any;
  /** @format int32 */
  usedVersion: number;
  workflowId: string;
}

export interface OperationRequestPage {
  content: OperationRequest[];
  first: boolean;
  last: boolean;
  /** @format int32 */
  number: number;
  /** @min 0 */
  numberOfElements: number;
  /** @format int32 */
  size: number;
  /** @format int64 */
  totalElements: number;
  /** @format int64 */
  totalPages: number;
}

export interface OperationViewAnswers {
  bulk?: boolean;
  inline?: string | null;
}

/** Generic presentation choices. No domain-specific types or transformations. */
export interface OperationViewConfig {
  answers?: OperationViewAnswers;
  columns?: string[];
  formats?: Partial<Record<string, OperationDisplayFormat>>;
  labels?: Partial<Record<string, string>>;
  name: string;
  roles?: OperationViewRoles;
  sort?: null | StateSortDto;
  where?: OperationViewFilter;
  workflow: string;
}

export interface OperationViewFilter {
  openRequest?: string | null;
  state?: StateFilterDto[];
  status?: string | null;
}

export interface OperationViewRoles {
  due?: string | null;
  key?: string | null;
  stage?: string | null;
}

export interface OperationsQueuesQuery {
  for?: string | null;
}

export interface OrderByEntry {
  /** Sort direction. JSON encoding is UPPERCASE (`"ASC"` / `"DESC"`). */
  direction?: SortDirection;
  expression: OrderByTarget;
}

export type OrderByTarget =
  | {
      kind: "column";
      name: string;
    }
  | {
      kind: "alias";
      name: string;
    };

export interface OrganisationSuggestion {
  dimensions: SuggestedDimension[];
  note?: string | null;
  structure: Structure;
}

/**
 * API-compatible output field info.
 * Describes an output field with type information.
 */
export interface OutputField {
  description?: string | null;
  displayName?: string | null;
  example?: any;
  /** For nested object types, the fields of the nested object */
  fields?: OutputField[] | null;
  format?: string | null;
  /** For array types, describes the item type */
  items?: null | FieldTypeInfo;
  name: string;
  /** Whether this field can be null */
  nullable?: boolean;
  type: string;
}

export type OwnerRef =
  | {
      id: string;
      kind: "person";
      name: string;
    }
  | {
      id: string;
      kind: "team";
      name: string;
    };

/** Paginated response for workflow listings (matches Spring Boot Page format) */
export interface PageWorkflowDto {
  content: WorkflowDto[];
  first: boolean;
  last: boolean;
  /**
   * Current page number (0-based)
   * @format int32
   */
  number: number;
  /** @format int32 */
  numberOfElements: number;
  /** @format int32 */
  size: number;
  /** @format int64 */
  totalElements: number;
  /** @format int32 */
  totalPages: number;
}

export interface PageWorkflowInstanceHistoryDto {
  content: LegacyWorkflowInstanceDto[];
  first: boolean;
  last: boolean;
  /** @format int32 */
  number: number;
  /** @format int32 */
  numberOfElements: number;
  /** @format int32 */
  size: number;
  /** @format int64 */
  totalElements: number;
  /** @format int32 */
  totalPages: number;
}

/** What a pending connection shows whoever is to confirm it. No secrets. */
export interface PendingConfirmation {
  /** The provider account connected, when the provider says which. */
  account?: any;
  /** When the provider sent the user back. */
  authorizedAt?: string | null;
  /**
   * Names this authorization: confirming or rejecting it names it, so a
   * later flow that replaced it is never confirmed unseen.
   */
  id: string;
  /** After this, the connection can no longer be confirmed. */
  pendingUntil: string;
  /** Who started the flow (`channel:id`). */
  startedBy: string;
}

export interface PendingInputPage {
  /** @min 0 */
  count: number;
  instanceId: string;
  pendingInputs: PendingInputResponse[];
}

export interface PendingInputResponse {
  /** The queue a wait step's `action.key` names, when it gives one. */
  actionKey?: string | null;
  aiAgentStepId?: string | null;
  /**
   * @format int64
   * @min 0
   */
  callNumber?: number | null;
  /**
   * What the wait step's `action.context` says for whoever answers it,
   * such as the tool a builder proposes.
   */
  context?: any;
  /**
   * @format int64
   * @min 0
   */
  iteration?: number | null;
  message: string;
  requestId: string;
  /** @format date-time */
  requestedAt: string;
  responseSchema?: any;
  /** Diagnostic wait address; submissions use `request_id`. */
  signalId: string;
  toolName?: string | null;
}

/** R2/R3 pending start response (`POST/GET /api/runtime/triggers/{id}`, `POST /sample`). */
export interface PendingStart {
  app?: string | null;
  createdAt: string;
  heading: string;
  id: string;
  name: string;
  payload?: object | null;
  receivedVia?: string | null;
  secondaryAction?: string | null;
  source: string;
  spaceId: string;
  status: string;
  tags?: string[];
  updatedAt: string;
  value: string;
  valueAction?: string | null;
  waitingLine: string;
}

export interface People {
  invitations: Invitation[];
  members: Member[];
}

/** Aggregated rate limit stats for a time period */
export interface PeriodStatsDto {
  /** The interval used for aggregation */
  interval: string;
  /**
   * Number of rate-limited events
   * @format int64
   */
  rateLimitedCount: number;
  /**
   * Percentage of requests that were rate-limited
   * @format double
   */
  rateLimitedPercent: number;
  /**
   * Number of retry events
   * @format int64
   */
  retryCount: number;
  /**
   * Total requests in the period
   * @format int64
   */
  totalRequests: number;
}

/** Static person assignee on a wait-for-signal action. */
export interface PersonAssignee {
  name?: string | null;
  personId: string;
}

/** Plain JSON error body for `/api/runtime/people*` routes. */
export interface PlainErrorResponse {
  code: string;
  error: string;
  message: string;
}

/** Position coordinates for UI elements. */
export interface Position {
  /** @format double */
  x: number;
  /** @format double */
  y: number;
}

/**
 * Body of `POST /api/runtime/executions/query`: the listing filters of
 * `GET /api/runtime/executions`, plus filters on published state. Returns
 * executions, optionally projecting selected state fields.
 */
export interface QueryExecutionsRequest {
  /** @format date-time */
  completedFrom?: string | null;
  /** @format date-time */
  completedTo?: string | null;
  /** @format date-time */
  createdFrom?: string | null;
  /** @format date-time */
  createdTo?: string | null;
  /**
   * Page number (0-based, default 0).
   * @format int32
   */
  page?: number | null;
  parentInstanceId?: string | null;
  runLabel?: string | null;
  search?: string | null;
  /**
   * Page size (default 20, max 100).
   * @format int32
   */
  size?: number | null;
  sortBy?: string | null;
  sortOrder?: string | null;
  /** All must hold; a run without the field does not match. At most 16. */
  state?: StateFilterDto[];
  /** Explicit top-level state projection (maximum 32); omitted returns no state. */
  stateFields?: string[];
  /** Optional typed state ordering, with missing values last. */
  stateSort?: null | StateSortDto;
  /** Comma-separated statuses, as for the GET listing. */
  status?: string | null;
  workflowId?: string | null;
}

export interface QueryOperationRequests {
  actionKey?: string | null;
  filters?: Partial<Record<string, any>>;
  for?: string | null;
  query?: null | QueryExecutionsRequest;
  question?: string | null;
  sort?: string | null;
  status?: string | null;
  workflowId?: string | null;
}

/** Rate limit configuration stored in PostgreSQL */
export interface RateLimitConfigDto {
  /**
   * Maximum token capacity (burst size)
   * @format int32
   * @min 0
   */
  burstSize: number;
  /**
   * Maximum retry attempts
   * @format int32
   * @min 0
   */
  maxRetries: number;
  /**
   * Maximum cumulative wait time in milliseconds
   * @format int64
   * @min 0
   */
  maxWaitMs: number;
  /**
   * Requests allowed per second (refill rate)
   * @format int32
   * @min 0
   */
  requestsPerSecond: number;
  /** Whether to automatically retry when rate limited */
  retryOnLimit: boolean;
}

/** A single rate limit event in the timeline */
export interface RateLimitEventDto {
  /** Connection ID */
  connectionId: string;
  /**
   * When the event occurred
   * @format date-time
   */
  createdAt: string;
  /** Type of event */
  eventType: string;
  /**
   * Event ID
   * @format int64
   */
  id: number;
  /** Additional event metadata */
  metadata?: any;
}

/** Response for rate limit history endpoint */
export interface RateLimitHistoryResponse {
  data: RateLimitEventDto[];
  /** @format int64 */
  limit: number;
  /** @format int64 */
  offset: number;
  success: boolean;
  /** @format int64 */
  totalCount: number;
}

/** Computed rate limit metrics */
export interface RateLimitMetricsDto {
  /**
   * Current capacity as percentage (tokens / burst_size * 100)
   * @format double
   */
  capacityPercent?: number | null;
  /** Whether the connection is currently rate limited (tokens < 1) */
  isRateLimited: boolean;
  /**
   * Milliseconds until next token is available (if rate limited)
   * @format int64
   * @min 0
   */
  retryAfterMs?: number | null;
  /**
   * Current utilization as percentage (100 - capacity_percent)
   * @format double
   */
  utilizationPercent?: number | null;
}

/** Real-time rate limit state from Redis */
export interface RateLimitStateDto {
  /** Whether Redis state is available */
  available: boolean;
  /**
   * Number of calls made in the current window (since last refill)
   * @format int32
   * @min 0
   */
  callsInWindow?: number | null;
  /**
   * Current token count in the bucket
   * @format double
   */
  currentTokens?: number | null;
  /**
   * Last refill timestamp in milliseconds
   * @format int64
   */
  lastRefillMs?: number | null;
  /**
   * Learned rate limit from API response headers
   * @format int32
   * @min 0
   */
  learnedLimit?: number | null;
  /**
   * Total lifetime calls made through this connection
   * @format int64
   * @min 0
   */
  totalCalls?: number | null;
  /**
   * Timestamp when the current window started (milliseconds)
   * @format int64
   */
  windowStartMs?: number | null;
}

/** Complete rate limit status for a connection */
export interface RateLimitStatusDto {
  /** Rate limit configuration (from PostgreSQL) */
  config?: null | RateLimitConfigDto;
  /** Connection ID */
  connectionId: string;
  /** Connection title */
  connectionTitle: string;
  /** Integration ID (connection type) */
  integrationId?: string | null;
  /** Computed metrics */
  metrics: RateLimitMetricsDto;
  /** Aggregated stats for the requested time period */
  periodStats?: null | PeriodStatsDto;
  /** Real-time state (from Redis) */
  state: RateLimitStateDto;
}

/** A single time bucket in the timeline */
export interface RateLimitTimelineBucket {
  /**
   * Start of the time bucket
   * @format date-time
   */
  bucket: string;
  /**
   * Number of rate_limited events in this bucket
   * @format int64
   */
  rateLimitedCount: number;
  /**
   * Number of request events in this bucket
   * @format int64
   */
  requestCount: number;
  /**
   * Number of retry events in this bucket
   * @format int64
   */
  retryCount: number;
}

/** Response data for the timeline endpoint */
export interface RateLimitTimelineData {
  buckets: RateLimitTimelineBucket[];
  connectionId: string;
  /** @format date-time */
  endTime: string;
  granularity: string;
  /** @format date-time */
  startTime: string;
}

/** Response for the timeline endpoint */
export interface RateLimitTimelineResponse {
  /** @min 0 */
  bucketCount: number;
  /** Response data for the timeline endpoint */
  data: RateLimitTimelineData;
  success: boolean;
}

/**
 * A reference to data at a specific path.
 *
 * Paths use dot notation: "data.user.name", "steps.step1.outputs.items", "variables.counter"
 *
 * Available root contexts:
 * - `data` - Current iteration data (in Split) or workflow input data
 * - `variables` - Workflow variables (user-defined + built-in)
 * - `steps.<stepId>.outputs` - Outputs from a previous step
 * - `workflow.inputs` - Original workflow inputs
 *
 * Built-in variables (available in all steps, including subgraphs):
 * - `variables._workflow_id` - The workflow's id (the same for every execution)
 * - `variables._instance_id` - Execution instance UUID (unique per execution)
 * - `variables._tenant_id` - Tenant identifier
 *
 * Example: `{ "valueType": "reference", "value": "data.user.name" }`
 * With type hint: `{ "valueType": "reference", "value": "steps.http.outputs.body.count", "type": "integer" }`
 */
export interface ReferenceValue {
  /**
   * Default value to use when the reference path is null/absent, when its
   * shape does not match, or when a `type` hint cannot coerce the resolved
   * value. This allows graceful handling of optional or malformed fields
   * while providing an explicit fallback. The default is itself coerced
   * through the `type` hint.
   */
  default?: any;
  /**
   * Expected type hint for the referenced value.
   * Used when the source type is unknown (e.g., HTTP response body).
   * If omitted, the value is passed through as-is (typically as JSON).
   *
   * The hint must be a known [`ValueType`] — an unrecognized name is rejected
   * when the workflow is parsed. At runtime an `integer`/`number` hint coerces
   * the resolved value; a `null` passes through, but a present value that
   * cannot be parsed as the requested type fails the step rather than
   * silently becoming `0`. Declare a `default` to supply an explicit fallback
   * for such values.
   */
  type?: null | ValueType;
  /** Path to the data using dot notation (e.g., "data.user.name") */
  value: string;
}

/** Records of one workflow to remove. */
export interface RemoveRecordsRequest {
  /** The run labels whose records to remove: 1 to 1,000. */
  labels: string[];
  /**
   * Also delete the runs that made the records as each ends, instead of
   * keeping them until retention.
   */
  purge?: boolean;
  /** The workflow, by id or slug. */
  workflow: string;
}

/** Request to rename a folder (updates all workflows in that folder and subfolders) */
export interface RenameFolderRequest {
  /** New folder path (e.g., "/Revenue/") */
  newPath: string;
  /** Current folder path (e.g., "/Sales/") */
  oldPath: string;
}

/** Response for rename folder operation */
export interface RenameFolderResponse {
  newPath: string;
  oldPath: string;
  success: boolean;
  /**
   * Number of workflows updated
   * @format int64
   * @min 0
   */
  workflowsUpdated: number;
}

/** A local binding produced by `(def name expr)`. */
export interface ReplBindingUpdate {
  name: string;
  value: any;
}

/** Request payload for `POST /api/runtime/repl/eval`. */
export interface ReplEvalRequest {
  /** Current `data` input payload (JSON value). */
  data?: any;
  /** File-local pure `(defn- ...)` helpers accumulated in the session. */
  helpers?: string[];
  /** Bound session locals from prior `(def name expr)` statements. */
  locals?: Partial<Record<string, any>>;
  /**
   * Active session `:require` specs (`runtara.core :as wf` and `runtara.string :as str`
   * are pre-bound automatically).
   */
  requires?: object[];
  /**
   * Runtara Lisp expression, `(def name expr)`, `(defn- helper [...] ...)`,
   * or full `(ns ...)` workflow source to evaluate inside the WASM sandbox.
   */
  source: string;
  /** Current persistent session `:state` map (`wf/get-state` / `wf/set-state`). */
  state?: Partial<Record<string, any>>;
  /** Optional explicit `:state` schema types; omitted keys are inferred. */
  stateSchema?: Partial<Record<string, string>>;
  /**
   * Optional timeout override in seconds (clamped to server REPL ceiling).
   * @format int64
   * @min 0
   */
  timeoutSecs?: number | null;
  /** When true, captures `debug_start` / `debug_end` step events from compiled WASM. */
  trace?: boolean;
  /** Current `:variables` map (JSON values). */
  variables?: Partial<Record<string, any>>;
}

/** Response payload for `POST /api/runtime/repl/eval`. */
export interface ReplEvalResponse {
  binding?: null | ReplBindingUpdate;
  /** @format double */
  compileMs: number;
  diagnostics?: object[];
  error?: string | null;
  /** @format double */
  execMs: number;
  helperAdded?: string | null;
  state?: Partial<Record<string, any>> | null;
  success: boolean;
  trace?: ReplTraceEvent[];
  value?: any;
}

/** A captured step-level trace event emitted by the compiled WASM guest (`track_events: true`). */
export interface ReplTraceEvent {
  kind: string;
  payload: any;
}

export interface ReplayInstanceResponse {
  instanceId: string;
  status: string;
  /** @format int32 */
  version: number;
  workflowId: string;
}

/** What a workflow told its user. */
export interface Reply {
  attachments?: Attachment[];
  /** Structured data beside the text, for a client that acts on it. */
  data?: any;
  /** What `text` is written in. */
  format?: TextFormat;
  /** The run that said it. */
  instanceId?: string | null;
  /**
   * The workflow's own id for it: a reply with an id is said once for
   * its run, however often the step that says it is run.
   */
  replyId?: string | null;
  text?: string | null;
}

/**
 * A piece of a reply as it is written. Not kept: it is sent to whoever is
 * reading the conversation then, and the `reply` with the same `replyId`
 * carries the whole of it.
 */
export interface ReplyDelta {
  instanceId: string;
  /**
   * This piece's place among the conversation's pieces: read on from it
   * (`deltasAfter`).
   * @format int64
   * @min 0
   */
  n: number;
  /**
   * Where `text` begins in the reply, in characters. A reader that has
   * less of the reply than this joined in the middle: it shows the reply
   * when its `reply` comes.
   * @format int64
   * @min 0
   */
  offset: number;
  replyId: string;
  text: string;
}

/** The reply workflow could not be started for an event, and never can be. */
export interface ReplyRouteFailed {
  reason: string;
  replyWorkflowId: string;
  /**
   * The event it was to be started for.
   * @format int64
   */
  seq: number;
}

/** Request body for `POST /api/runtime/workflows/instances/{instanceId}/retry`. */
export interface RetryInstanceRequest {
  /**
   * 1-based step number (from `GET .../steps`) from which to resume execution.
   * @format int32
   */
  fromStep: number;
}

export interface Rollup {
  /** @format int64 */
  connections: number;
  /** @format int64 */
  failing: number;
  /** @format int64 */
  handoffsToday: number;
  handsWorkTo: Handoff[];
  /** @format int64 */
  running: number;
  /** @format int64 */
  runsToday: number;
  scope: Scope;
  series24h: number[];
  /** @format int64 */
  spaces: number;
  status: StatusLabel;
  /** @format int64 */
  tables: number;
  /** @format int64 */
  waiting: number;
  /** @format int64 */
  workflows: number;
}

export interface RollupResponse {
  children: SpaceRow[];
  self: Rollup;
}

/** The run that carried the conversation ended. */
export interface RunEnded {
  error?: string | null;
  instanceId: string;
  /** `completed`, `failed` or `stopped`. */
  status: string;
}

/** A query over one workflow's runs. */
export interface RunQueryRequest {
  /**
   * What to read: `latestPerLabel`, `condition`, `unnest`, `select`,
   * `groupBy`, `aggregates`, `orderBy`, `limit`, `offset`, `count`
   * (`runtara_environment::run_query::RunQuery`).
   */
  query?: object;
  /** The workflow, by id or slug. */
  workflow: string;
}

/** OpenAPI-typed projection of [`RunQueryResult`]. */
export interface RunQueryResultDto {
  columns: string[];
  hasMore: boolean;
  rows: any[][];
  /**
   * @format int64
   * @min 0
   */
  total?: number | null;
}

/** A run began to carry the conversation. */
export interface RunStarted {
  instanceId: string;
  /** The message that started it. */
  messageId: string;
  /** The message's sender. As `text`. */
  sender?: null | Sender;
  /**
   * The message's text. Read the `message` event for it: this is kept
   * for clients written before that event, and will go.
   */
  text?: string | null;
}

/** One execution attempt of a step (historical retry attempt or current run). */
export interface RunStepAttempt {
  at: string;
  /** @format int32 */
  attempt: number;
  /** @format date-time */
  completedAt?: string | null;
  /** @format int64 */
  durationMs: number;
  error?: string | null;
  manual: boolean;
  outcome: string;
  /** @format date-time */
  startedAt: string;
  text: string;
  /** @format int64 */
  waitedMsBefore?: number | null;
}

/** Connection metadata associated with a workflow step. */
export interface RunStepConnection {
  id: string;
  title: string;
}

/** Compact run summary row returned by `GET /api/runtime/executions?view=summary` and `GET /api/runtime/search`. */
export interface RunSummary {
  decisionId?: string | null;
  /** @format int64 */
  durationMs?: number | null;
  id: string;
  runLabel?: string | null;
  spaceId?: string | null;
  spacePath: string;
  /** @format date-time */
  startedAt: string;
  startedBy: string;
  /** The person who asked for the run (their subject), when one did. */
  startedByUser?: string | null;
  /**
   * A run's display status: the engine's status (`running`, `suspended`, `completed`,
   * `failed`, `cancelled`), with `paused`, `retrying` and `sample` telling apart runs
   * the engine counts as one of those.
   */
  status: RunStatus;
  statusText?: string | null;
  workflowId: string;
  workflowName: string;
}

export interface SaveOperationView {
  /** Generic presentation choices. No domain-specific types or transformations. */
  configuration: OperationViewConfig;
  /**
   * Required when editing; a stale revision is rejected instead of losing edits.
   * @format int32
   */
  revision?: number | null;
}

export interface SaveSourceRequest {
  /**
   * The version and checksum the caller read. Required once the
   * workflow has a version.
   */
  base?: null | SourceBase;
  /** Validate (and check `base`) without writing. */
  checkOnly?: boolean;
  /** Optional canvas layout sidecar. */
  layoutSidecar?: any;
  /** The whole new source. */
  source: string;
}

export interface SavedOperationView {
  /** Generic presentation choices. No domain-specific types or transformations. */
  configuration: OperationViewConfig;
  id: string;
  /** @format int32 */
  revision: number;
  /** @format date-time */
  updatedAt: string;
}

export interface Schema {
  columns: ColumnDefinition[];
  createdAt: string;
  description?: string | null;
  id: string;
  indexes?: IndexDefinition[] | null;
  name: string;
  tableName: string;
  tenantId: string;
  updatedAt: string;
}

/** Column info from the schema, returned in preview */
export interface SchemaColumnInfo {
  name: string;
  nullable: boolean;
  type: string;
  /** Whether the column has a UNIQUE constraint */
  unique?: boolean;
}

/**
 * A field definition for input/output schemas.
 *
 * Used to define the structure of workflow inputs and outputs.
 * The field name is the key in the HashMap.
 *
 * ## Form rendering extensions
 *
 * The optional fields `label`, `placeholder`, `order`, `format`, `min`, `max`,
 * `pattern`, `properties`, `visible_when`, and `nullable` enable clients to
 * render rich forms from WaitForSignal response schemas. All are
 * backward-compatible — existing schemas without these fields continue to
 * work unchanged.
 */
export interface SchemaField {
  /**
   * Value used when the field is omitted. Workflow start inputs are filled
   * from it before the `required` check, so the run sees it.
   */
  default?: any;
  /** Human-readable description */
  description?: string | null;
  /** Allowed values (enum) */
  enum?: any[] | null;
  /** Optional display labels and descriptions for enum/boolean values. */
  enumOptions?: EnumOption[] | null;
  /** Example value for documentation */
  example?: any;
  /**
   * Display format hint for the field type.
   *
   * For `string` type: `textarea`, `date`, `datetime`, `email`, `url`,
   * `tel`, `color`, `password`, `markdown`.
   * For `number` and `integer` types: `currency` (display as a currency
   * amount).
   * Unknown formats fall back to the default input for the type.
   */
  format?: string | null;
  /**
   * For `type: "connection"` — the integration id the bound connection must
   * belong to (e.g. `hubspot`, `s3`). Drives the connection-picker filter in
   * the editor and tenant-ownership + integration validation at bind time.
   */
  integration?: string | null;
  /** For array types, the type of items in the array */
  items?: null | SchemaField;
  /**
   * Short display label for form rendering.
   * Falls back to the humanized field key name if not provided.
   */
  label?: string | null;
  /**
   * Maximum value (for numbers) or maximum length (for strings).
   * @format double
   */
  max?: number | null;
  /**
   * Minimum value (for numbers) or minimum length (for strings).
   * @format double
   */
  min?: number | null;
  /**
   * Whether the field value may be `null`: input validation accepts an
   * explicit `null` in place of the declared type.
   */
  nullable?: boolean | null;
  /**
   * Sort order for rendering fields in forms.
   * Lower values appear first. Falls back to alphabetical order if not set.
   * @format int32
   */
  order?: number | null;
  /** Regex validation pattern (for string fields). */
  pattern?: string | null;
  /** Placeholder text shown in empty inputs. */
  placeholder?: string | null;
  /**
   * Sub-fields for `type: "object"`.
   * Uses the same flat-map format recursively.
   */
  properties?: Partial<Record<string, SchemaField>> | null;
  /** Whether this field is required */
  required?: boolean;
  /**
   * Require this field when a sibling field matches the condition.
   * Enforced on submitted inputs as well as in schema-driven forms.
   */
  requiredWhen?: null | VisibleWhen;
  /** Field type (string, integer, number, boolean, array, object) */
  type: SchemaFieldType;
  /**
   * Conditional visibility — show this field only when a sibling field
   * matches a specific value.
   */
  visibleWhen?: null | VisibleWhen;
}

export interface Scope {
  cut?: string | null;
  spaceId: string;
}

export interface ScoreExpression {
  /** Output alias. Must be `[a-zA-Z_][a-zA-Z0-9_]*`. */
  alias: string;
  /**
   * Expression tree. Same shape as aggregate `EXPR`, plus the
   * whitelisted function-call form `{fn: "SIMILARITY"|"GREATEST"|"LEAST",
   * arguments: [...]}`.
   */
  expression: any;
}

/** Global search response for `GET /api/runtime/search?q=`. */
export interface SearchResponse {
  runs: RunSummary[];
  spaces: Space[];
  workflows: WorkflowSummary[];
}

/** Who is speaking, as the client says. The core makes nothing of it. */
export interface Sender {
  id: string;
  name?: string | null;
}

/** The answer to sending a message. */
export interface Sent {
  /** Why it failed. */
  detail?: string | null;
  /** Whether this id had been sent before: nothing was done again. */
  duplicate: boolean;
  /** The run it started or answered. */
  instanceId?: string | null;
  messageId: string;
  /** What became of a message. */
  state: MessageState;
  /** What came of it, where the sender asked to wait for that. */
  turn?: null | TurnSoFar;
}

export interface SetAiToolRequest {
  tool: string;
}

export interface SetRoleRequest {
  role: string;
}

/**
 * Merge values into the run's state, declared by the workflow's
 * `stateSchema`.
 *
 * The merge is shallow: each given field replaces its value, a field set to
 * `null` is cleared and arrays are replaced; fields not given are kept. Every
 * field must be declared in `stateSchema`, and each value must match its
 * declaration. Other workflows read the state with the control agent
 * (`get-state`, or `query` filtered by state) without waking the run.
 *
 * A write applies once: a replayed step changes nothing. Only the outer run
 * publishes state. When the workflow runs embedded in another or as a
 * published workflow-agent, and in a non-durable workflow, its state is
 * local: SetState and GetState work the same, but readers never see it. The
 * step's output is the values it wrote, in canonical form.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "SetState",
 *   "id": "markApproved",
 *   "values": {
 *     "stage": { "valueType": "immediate", "value": "approved" },
 *     "decidedAt": { "valueType": "reference", "value": "steps.now.outputs" }
 *   }
 * }
 * ```
 */
export interface SetStateStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
  /**
   * The state fields to write, each declared in `stateSchema`. A `null`
   * value clears the field.
   */
  values: HashMap;
}

/** Request body for `PUT /api/live/clients/{clientId}/topics`. */
export interface SetTopicsRequest {
  topics?: string[];
}

export interface SetupCompany {
  description: string;
  name: string;
}

export interface SetupCompanyPatch {
  description?: string | null;
  name?: string | null;
}

export interface SetupPatch {
  aiTool?: string | null;
  areas?: HelpArea[] | null;
  company?: null | SetupCompanyPatch;
  gettingStartedDismissed?: boolean | null;
  /** @format int32 */
  page?: number | null;
  somethingElse?: string | null;
  structure?: null | Structure;
}

export interface SetupState {
  areas: HelpArea[];
  company: SetupCompany;
  finished: boolean;
  /** @format int32 */
  page: number;
  somethingElse: string;
  structure?: null | Structure;
}

export interface SkippedInvite {
  email: string;
  reason: SkippedReason;
}

/** What a writer last read: a version and its source checksum. */
export interface SourceBase {
  /** Its `checksum` as read. */
  checksum: string;
  /**
   * The version the writer read.
   * @format int32
   */
  version: number;
}

export interface Space {
  createdAt: string;
  dimensionId?: string | null;
  icon?: string | null;
  id: string;
  name: string;
  parentId?: string | null;
  path: SpaceRef[];
  slug: string;
}

export interface SpaceOverview {
  attention: AttentionItem[];
  children: SpaceRow[];
  connections: ConnectionSummary[];
  rollup: Rollup;
  scope: Scope;
  tables: TableSummary[];
  workflows: WorkflowSummary[];
}

export interface SpaceRef {
  id: string;
  name: string;
  slug: string;
}

/**
 * What removing a space moved, or would move with `dryRun`: each item placed
 * in it now lives in `movedTo`, and a tag of it became `tagMovedTo`, or was
 * dropped when that is absent.
 */
export interface SpaceRemoval {
  /** @format int64 */
  connections: number;
  dryRun: boolean;
  /** @format int64 */
  members: number;
  movedTo: string;
  spaceId: string;
  /** @format int64 */
  tables: number;
  tagMovedTo?: string | null;
  /** @format int64 */
  triggers: number;
  /** @format int64 */
  workflows: number;
}

export interface SpaceRow {
  rollup: Rollup;
  space: Space;
  subSpaceNames: string[];
}

export interface SpacesResponse {
  dimensions: Dimension[];
  spaces: Space[];
}

/**
 * Configuration for a Split step.
 * Defines the array to iterate over and execution options.
 */
export interface SplitConfig {
  /**
   * Allow null values as input (default: false).
   * When true, null input is treated as an empty array (zero iterations).
   * When false, null input raises an error.
   */
  allowNull?: boolean | null;
  /**
   * Batch size for grouping array elements into sub-arrays before iteration.
   *
   * When 0 or unset (the default), the array is split element-by-element —
   * `[1,2,3,4,5]` yields five iterations with items `1, 2, 3, 4, 5`.
   *
   * When > 0, elements are grouped into chunks of `batch_size` (last chunk
   * may be shorter). For example with `batch_size: 2`, `[1,2,3,4,5]` yields
   * three iterations with items `[1,2]`, `[3,4]`, `[5]`. Each iteration's
   * subgraph receives an array value instead of an individual element.
   * @format int32
   * @min 0
   */
  batchSize?: number | null;
  /**
   * Convert single values to a single-element array (default: false).
   * When true, non-array values are wrapped in an array.
   * When false, non-array values raise an error.
   * `null` is not a single value here: it still fails unless `allowNull`
   * is set (unlike Filter and GroupBy, which read `null` as an empty array).
   * Use `transform/ensure-array` agent for explicit conversion.
   */
  convertSingleValue?: boolean | null;
  /** Continue execution even if some iterations fail */
  dontStopOnFailed?: boolean | null;
  /**
   * Maximum retry attempts for the split operation (default: 0 - no retries)
   * @format int32
   * @min 0
   */
  maxRetries?: number | null;
  /**
   * Maximum concurrent iterations (0 = unlimited, capped by the runtime's
   * per-agent instance pool).
   *
   * When > 1 and the Split body is an eligible single-Agent subgraph (no
   * breakpoints, no split-level retries, not a workflow-agent
   * child, no operation-scoped (suspending or control) step), iterations
   * run as CONCURRENT windows: agent calls are launched
   * as component-model-async subtasks and their I/O overlaps. Ineligible
   * shapes keep the strictly sequential execution (advisory W073).
   * Results, error routing, and `dontStopOnFailed` semantics are identical
   * to sequential execution.
   * @format int32
   * @min 0
   */
  parallelism?: number | null;
  /**
   * Base delay between retries in milliseconds (default: 1000)
   * @format int64
   * @min 0
   */
  retryDelayMs?: number | null;
  /**
   * Run iterations one at a time. `true` overrides `parallelism` (W087
   * when both are set); the default already runs sequentially unless
   * `parallelism` asks for a window.
   */
  sequential?: boolean | null;
  /**
   * Step timeout in milliseconds. If exceeded, step fails. `0` means no
   * timeout here (unlike an Agent's `timeoutMs`, where 0 fails the step;
   * W091 flags both).
   * @format int64
   * @min 0
   */
  timeoutMs?: number | null;
  /** The array to iterate over */
  value: MappingValue;
  /** Additional variables to pass to each iteration's subgraph */
  variables?: null | HashMap;
}

/**
 * Iterates over an array, executing subgraph for each item.
 *
 * Each iteration's outer-array entry is whatever the subgraph's reachable
 * `Finish` step returns (via its `inputMapping`). If `output_schema` is
 * non-empty, the per-iteration result is checked for required fields before
 * being collected — extra fields are allowed, missing required fields fail
 * the iteration. Likewise `input_schema` validates each iteration's `data`
 * (the array element) before the subgraph runs.
 */
export interface SplitStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Split configuration: array to iterate, parallelism settings, error handling */
  config?: null | SplitConfig;
  /**
   * Disable durability for this step when `Some(false)`. Skips checkpoint
   * on the split's final result; iteration subgraph steps remain durable
   * according to the enclosing workflow setting (step-level flag does not
   * leak into the subgraph).
   */
  durable?: boolean | null;
  /** Unique step identifier */
  id: string;
  /**
   * Schema defining the expected shape of each item in the array.
   * Keys are field names, values define the field type and constraints.
   *
   * Validation is permissive: required fields must be present and
   * type-compatible; extra fields are allowed. A missing required field
   * causes the iteration to fail (see `SplitConfig.dontStopOnFailed`).
   */
  inputSchema?: Partial<Record<string, SchemaField>>;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Schema defining the expected output from each iteration.
   * Keys are field names, values define the field type and constraints.
   *
   * Validation is permissive: required fields must be present and
   * type-compatible in the iteration's result; extra fields are allowed.
   * The result is whatever the subgraph's reachable Finish step returned.
   */
  outputSchema?: Partial<Record<string, SchemaField>>;
  /** Nested execution graph for each iteration */
  subgraph: ExecutionGraph;
}

export interface SqlExecuteRequest {
  params?: SqlParam[];
  /**
   * SQL command using native Postgres / SQLx positional placeholders.
   * Example: `UPDATE customers SET status = $1 WHERE id = $2`.
   */
  sql: string;
}

export interface SqlExecuteResponse {
  /**
   * @format int64
   * @min 0
   */
  rowsAffected: number;
  success: boolean;
}

/**
 * Typed positional SQL parameter. Parameters are bound in array order:
 * first item = `$1`, second item = `$2`, etc.
 */
export type SqlParam = ColumnType & {
  value: any;
};

export interface SqlQueryOneResponse {
  row: any;
  success: boolean;
}

export interface SqlQueryRequest {
  params?: SqlParam[];
  resultSchema: SqlResultColumn[];
  /**
   * SQL string using native Postgres / SQLx positional placeholders.
   * Example: `SELECT * FROM customers WHERE email = $1`.
   */
  sql: string;
}

export interface SqlQueryResponse {
  /** @min 0 */
  rowCount: number;
  rows: any[];
  success: boolean;
}

export interface SqlRawQueryRequest {
  params?: SqlParam[];
  /**
   * SQL string using native Postgres / SQLx positional placeholders.
   * Example: `SELECT * FROM customers WHERE email = $1`.
   */
  sql: string;
}

/** Expected column for typed SQL query responses. */
export type SqlResultColumn = ColumnType & {
  name: string;
  nullable?: boolean;
};

export interface Start {
  address?: string | null;
  id: string;
  label: string;
  type: StartType;
}

/** A filter on a run's published state (what its SetState steps wrote). */
export interface StateFilterDto {
  /** A top-level state field. */
  field: string;
  /** `eq`, `ne`, `in`, `lt`, `lte`, `gt`, `gte` or `exists`. */
  op: string;
  /**
   * A JSON string, number or boolean; an array of them for `in`; `true` or
   * `false` for `exists` (default `true`). A date-time string compares in
   * UTC. There is no `now`: pass the time you mean.
   */
  value?: object;
}

export interface StateSortDto {
  descending?: boolean;
  field: string;
}

/** Static person or team assignee shape (`{ kind: "person", personId, name? }` or `{ kind: "team", teamId, teamName? }`). */
export type StaticAssignee =
  | (PersonAssignee & {
      kind: "person";
    })
  | (TeamAssignee & {
      kind: "team";
    });

export interface StatusLabel {
  text: string;
  tone: Tone;
}

/** Union of all step types, discriminated by stepType field */
export type Step =
  | (FinishStep & {
      stepType: "Finish";
    })
  | (AgentStep & {
      stepType: "Agent";
    })
  | (ConditionalStep & {
      stepType: "Conditional";
    })
  | (SplitStep & {
      stepType: "Split";
    })
  | (SwitchStep & {
      stepType: "Switch";
    })
  | (EmbedWorkflowStep & {
      stepType: "EmbedWorkflow";
    })
  | (WhileStep & {
      stepType: "While";
    })
  | (LogStep & {
      stepType: "Log";
    })
  | (ErrorStep & {
      stepType: "Error";
    })
  | (FilterStep & {
      stepType: "Filter";
    })
  | (GroupByStep & {
      stepType: "GroupBy";
    })
  | (DelayStep & {
      stepType: "Delay";
    })
  | (WaitForSignalStep & {
      stepType: "WaitForSignal";
    })
  | (WaitForInstancesStep & {
      stepType: "WaitForInstances";
    })
  | (SetStateStep & {
      stepType: "SetState";
    })
  | (GetStateStep & {
      stepType: "GetState";
    })
  | (AiAgentStep & {
      stepType: "AiAgent";
    });

/** Common fields shared by all step types */
export interface StepCommon {
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/** Individual step execution event */
export interface StepEvent {
  /**
   * Execution duration in milliseconds
   * @format int64
   */
  durationMs?: number | null;
  /** Error message (only present if status is "failed") */
  error?: string | null;
  /** Step inputs (JSON string, truncated at 100KB) */
  inputs: string;
  /** Step outputs (JSON string, truncated at 100KB) */
  outputs: string;
  /**
   * Execution sequence number (0-indexed)
   * @format int64
   */
  sequence: number;
  /** Step status: "running", "completed", "failed" */
  status: string;
  /** Step identifier from workflow definition */
  stepId: string;
  /** Step type (Agent, Conditional, Split, etc.) */
  stepType: string;
  /**
   * Start time (Unix milliseconds)
   * @format int64
   */
  timestampMs: number;
}

/** Execution event for step subinstances */
export interface StepEventDto {
  eventData: any;
  /** @format int64 */
  eventId: number;
  eventType: string;
  timestamp: string;
}

/** Individual step event in the response */
export interface StepEventResponse {
  /** Associated checkpoint ID if any */
  checkpointId?: string | null;
  /**
   * When the event was created
   * @format date-time
   */
  createdAt: string;
  /** Event type (e.g., "custom") */
  eventType: string;
  /**
   * Event ID from the database
   * @format int64
   */
  id: number;
  /** Event payload (parsed JSON) */
  payload?: any;
  /** Event subtype (e.g., "step_debug_start", "step_debug_end") */
  subtype?: string | null;
}

/** Step events data container */
export interface StepEventsData {
  /** @min 0 */
  count: number;
  events: StepEvent[];
  instanceId: string;
  workflowId: string;
}

/** Response wrapper for step events with total count */
export interface StepEventsResponse {
  /** Step events response data with pagination info */
  data: StepEventsResponseData;
  message: string;
  success: boolean;
}

/** Step events response data with pagination info */
export interface StepEventsResponseData {
  /** @min 0 */
  count: number;
  events: StepEventResponse[];
  instanceId: string;
  /**
   * @format int32
   * @min 0
   */
  limit: number;
  /**
   * @format int32
   * @min 0
   */
  offset: number;
  /**
   * @format int32
   * @min 0
   */
  totalCount: number;
  workflowId: string;
}

/** Response for step subinstances query */
export interface StepSubinstancesResponse {
  /** @min 0 */
  count: number;
  instanceId: string;
  stepId: string;
  subinstances: StepEventDto[];
  success: boolean;
  timestamp: string;
}

/** Response wrapper for step summaries (used for OpenAPI documentation) */
export interface StepSummariesResponse {
  /** Step summaries response data with pagination info (used for OpenAPI documentation) */
  data: StepSummariesResponseData;
  message: string;
  success: boolean;
}

/** Step summaries response data with pagination info (used for OpenAPI documentation) */
export interface StepSummariesResponseData {
  /** @min 0 */
  count: number;
  instanceId: string;
  /**
   * @format int32
   * @min 0
   */
  limit: number;
  /**
   * @format int32
   * @min 0
   */
  offset: number;
  steps: StepSummaryResponse[];
  /**
   * @format int32
   * @min 0
   */
  totalCount: number;
  workflowId: string;
}

/** Individual step summary in the response */
export interface StepSummaryResponse {
  /** Full execution attempt history for this step */
  attempts?: RunStepAttempt[];
  /**
   * When the step completed (null if still running or `not_run`)
   * @format date-time
   */
  completedAt?: string | null;
  /** Connection metadata for this step, if any */
  connection?: null | RunStepConnection;
  /**
   * Execution duration in milliseconds
   * @format int64
   */
  durationMs?: number | null;
  /** Error details (if failed) */
  error?: any;
  /** Step input data */
  inputs?: any;
  /** Loop iteration summary stats, if applicable */
  iterationStats?: any;
  /** UI-friendly step kind label */
  kindLabel?: string | null;
  /**
   * Real launch wall-clock (epoch ms) of a parallel branch's async work.
   * @format int64
   */
  launchedAtMs?: number | null;
  /**
   * 1-based step number in graph execution order
   * @format int32
   */
  number?: number | null;
  /** Step output data (if completed) */
  outputs?: any;
  /** Parent scope ID for nesting */
  parentScopeId?: string | null;
  /** Step's scope ID for hierarchy */
  scopeId?: string | null;
  /**
   * Real settle wall-clock (epoch ms) of a parallel branch's async work.
   * @format int64
   */
  settledAtMs?: number | null;
  /**
   * When the step started (null when `not_run`)
   * @format date-time
   */
  startedAt?: string | null;
  /**
   * Step execution status: "not_run", "running", "suspended", "completed", "failed"
   * (or legacy MCP "completed" / "suspended" when filtered)
   */
  status: string;
  /** Unique step identifier */
  stepId: string;
  /** Human-readable step name */
  stepName?: string | null;
  /** Step type (e.g., "Http", "Transform", "Agent") */
  stepType: string;
}

/** Step type information */
export interface StepTypeInfo {
  category: string;
  description: string;
  id: string;
  name: string;
}

export interface StopConversation {
  /**
   * Fail the messages waiting their turn too. Left out, they keep it, and
   * the next one starts the next run.
   */
  clearQueue?: boolean;
}

/** What stopping a conversation did. */
export interface Stopped {
  /**
   * The messages that were waiting their turn and now never have it.
   * @format int64
   */
  cleared: number;
  /** The run that was asked to stop, if one carried the conversation. */
  instanceId?: string | null;
}

export interface SubmitBatchRequestDto {
  answers?: AnswerManyItemDto[];
  note?: string | null;
  operationId?: string | null;
}

export interface SubmitWorkflowActionRequest {
  note?: string | null;
  operationId: string;
  payload: any;
  requestId: string;
}

export interface SuggestedDimension {
  key: string;
  label: string;
  name: string;
  noneLabel: string;
  noun: string;
  values: string[];
}

export interface Suggestion {
  app?: string | null;
  area: HelpArea;
  id: string;
  name: string;
  source: StartSource;
  sourceLabel: string;
}

export interface SuggestionsResponse {
  aiTool?: null | AiTool;
  suggestions: Suggestion[];
}

/**
 * A single case in a Switch step.
 * Defines a match condition and the output to produce if matched.
 */
export interface SwitchCase {
  /** The value to match against (interpretation depends on match_type) */
  match: any;
  /** The type of match to perform */
  matchType: SwitchMatchType;
  /** The output to produce if this case matches */
  output: any;
  /**
   * Route label for routing switches. When present, the switch acts as a
   * branching control flow step. The label corresponds to edge labels in
   * the execution plan.
   *
   * In a routing switch, a matching case without a route outputs its own
   * `output` and takes the `default` edge (W092 warns). Write
   * `"route": "default"` to say so.
   */
  route?: string | null;
}

/**
 * Configuration for a Switch step.
 * Defines the value to switch on, the cases to match, and the default output.
 */
export interface SwitchConfig {
  /** Array of cases to match against the value */
  cases?: SwitchCase[];
  /**
   * Default output if no case matches. A routing switch then takes the
   * `default` edge.
   */
  default?: any;
  /** The value to switch on (evaluated at runtime) */
  value: MappingValue;
}

/** Multi-way branch based on value matching */
export interface SwitchStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Switch configuration: value to switch on, cases, and default */
  config?: null | SwitchConfig;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
}

/** System analytics data containing memory, disk, and CPU information */
export interface SystemAnalyticsData {
  /** CPU information */
  cpu: CpuInfo;
  /** Disk space information for the data directory */
  disk: DiskInfo;
  /** Memory information */
  memory: MemoryInfo;
}

/** Response for system analytics endpoint */
export interface SystemAnalyticsResponse {
  /** System analytics data containing memory, disk, and CPU information */
  data: SystemAnalyticsData;
  message: string;
  success: boolean;
}

export interface TableOverviewData {
  readBy: WorkflowSummary[];
  table: TableSummary;
  writtenBy: WorkflowSummary[];
}

export interface TableSummary {
  id: string;
  lastWrittenAt?: string | null;
  name: string;
  owner?: null | OwnerRef;
  /** @format int64 */
  rows: number;
  shares: string[];
  size: string;
  spaceId: string;
  spacePath: string;
  tags: string[];
  unused: boolean;
  /** @format int64 */
  usedBy: number;
  writtenByFailing: boolean;
}

/** Static team assignee on a wait-for-signal action. */
export interface TeamAssignee {
  teamId: string;
  teamName?: string | null;
}

/**
 * A template value rendered with minijinja using the full execution context.
 *
 * Templates support full minijinja syntax: variable interpolation, filters, conditionals, loops.
 *
 * Available context variables (same as reference resolution):
 * - `data.*` — workflow input data
 * - `variables.*` — workflow variables
 * - `steps.<id>.outputs.*` — previous step outputs
 * - `workflow.inputs.*` — original workflow inputs
 *
 * Example: `{ "valueType": "template", "value": "Hello {{ data.user.name }}, order {{ steps.fetch.outputs.id }}" }`
 * With filter: `{ "valueType": "template", "value": "{{ data.name | upper }}" }`
 */
export interface TemplateValue {
  /** Minijinja template string */
  value: string;
}

/**
 * Tenant metrics response data
 *
 * The bucket type is [`MetricsBucket`] itself rather than a DTO mirroring it.
 * The handler serialises those buckets straight onto the wire, so anything
 * that restates their shape here can drift from it - and did, for long enough
 * that the frontend grew fallbacks for field names the server never emitted.
 */
export interface TenantMetricsData {
  /** @format date-time */
  endTime: string;
  /** Bucket width actually used: `hourly`, `daily`, or a width like `6m`. */
  granularity: string;
  metrics: MetricsBucket[];
  /** @format date-time */
  startTime: string;
  tenantId: string;
}

/** Response for tenant metrics */
export interface TenantMetricsResponse {
  /**
   * Tenant metrics response data
   *
   * The bucket type is [`MetricsBucket`] itself rather than a DTO mirroring it.
   * The handler serialises those buckets straight onto the wire, so anything
   * that restates their shape here can drift from it - and did, for long enough
   * that the frontend grew fallbacks for field names the server never emitted.
   */
  data: TenantMetricsData;
  message: string;
  success: boolean;
}

/** Error response for agent testing */
export interface TestAgentErrorResponse {
  error: string;
  message?: string | null;
  success: boolean;
}

/**
 * Request body for testing an agent
 * @example {"connectionId":"e9af2f09-0666-43b2-9173-b1ce6ac0c739","input":{}}
 */
export interface TestAgentRequest {
  /**
   * Optional connection ID for agents that require connections (e.g., HTTP, Shopify).
   * If provided, the connection will be looked up and passed to the agent.
   * The connection must belong to the authenticated tenant and be in ACTIVE status.
   */
  connectionId?: string | null;
  /**
   * Input data for the agent (structure depends on the specific agent).
   * Most agents expect an object with specific fields, or an empty object {}.
   * If omitted, defaults to an empty object {}.
   * Example for country-name-to-iso-code: {"input": {"country_name": "Poland"}}
   * Example for calculate: {"input": {"expression": "2 + 2", "variables": {}}}
   */
  input?: object;
}

/** Response from testing an agent */
export interface TestAgentResponse {
  /**
   * Which engine actually executed this call ("components" or "legacy").
   * Omitted on legacy paths that don't surface it yet.
   */
  engine?: null | ActiveEngine;
  error?: string | null;
  /** @format double */
  executionTimeMs: number;
  /** @format double */
  maxMemoryMb?: number | null;
  output?: any;
  success: boolean;
}

/** Response payload for `PUT /api/live/clients/{clientId}/topics`. */
export interface TopicsResponse {
  cursor: string;
  topics: string[];
}

/** A message's turn, as far as it had gone when its sender stopped waiting. */
export interface TurnSoFar {
  /** The events of the turn, in order: the replies, and what ended it. */
  events: ConversationEvent[];
  /**
   * The last event read: read on from it.
   * @format int64
   */
  lastSeq: number;
  /**
   * Whether the turn is over: the run waits to be told something, or
   * ended, or the message failed. `false` when the time ran out first.
   */
  settled: boolean;
}

/** Versioned public connection update; mutable fields other than `version` are optional. */
export interface UpdateConnectionRequest {
  /** Explicit safe parameter patch used by schema-driven connection editors. */
  connectionParameterPatch?: null | ConnectionParameterPatch;
  defaultFor?: string[] | null;
  isDefaultFileStorage?: boolean | null;
  rateLimitConfig?: null | RateLimitConfigDto;
  /**
   * The secrets this request enters, sealed under the offer made for it
   * (`POST /connections/{id}/offer`). A secret is never sent readable: its
   * field in the patch holds `{"$entered": true}` and its value is in here.
   */
  sealedSecrets?: object | null;
  /** Optional home space id for organizing connections in the console. */
  spaceId?: string | null;
  /** Optional space tag ids in secondary dimensions. */
  tags?: string[] | null;
  title?: string | null;
  validUntil?: string | null;
  /**
   * Optimistic concurrency token returned by `editProjection.version`.
   * Every public update is guarded, including title-only updates.
   */
  version: string;
}

export interface UpdateInstanceRequest {
  properties: any;
}

export interface UpdateInstanceResponse {
  message: string;
  success: boolean;
}

/** Request payload for updating an invocation trigger */
export interface UpdateInvocationTriggerRequest {
  /**
   * Whether the trigger is currently active
   * @example true
   */
  active?: boolean | null;
  /** Trigger-specific configuration in JSON format */
  configuration?: object | null;
  name?: string | null;
  /**
   * Remote tenant identifier for external system triggers
   * @example "remote-tenant-789"
   */
  remote_tenant_id?: string | null;
  /**
   * Whether only a single instance of this trigger should run at a time
   * @example false
   */
  single_instance?: boolean | null;
  /** Type of trigger */
  trigger_type?: null | TriggerType;
  /**
   * Reference to the workflow to be invoked
   * @example "workflow-456"
   */
  workflow_id?: string | null;
}

export interface UpdateSchemaRequest {
  /**
   * Acknowledge that this update may drop columns and lose their data.
   * Defaults to `false`: an update that would drop a column is rejected
   * unless the drop is declared as a rename or this is set to `true`.
   */
  allow_destructive?: boolean | null;
  /**
   * Explicit column renames; preserves data across a name change instead of
   * dropping the old column and adding an empty new one.
   */
  column_renames?: ColumnRename[] | null;
  columns?: ColumnDefinition[] | null;
  description?: string | null;
  indexes?: IndexDefinition[] | null;
  name?: string | null;
}

export interface UpdateSchemaResponse {
  message: string;
  success: boolean;
}

export interface UpdateSpaceRequest {
  /** One emoji; `null` or `""` clears it, absent leaves it. */
  icon?: string | null;
  /** A new name. The slug follows it. */
  name?: string | null;
  /**
   * A new parent: the top space, or a space of the moved space's own
   * dimension. The moved space itself and the spaces inside it are refused,
   * and the top space itself does not move.
   */
  parentId?: string | null;
}

export interface UpdateTrackEventsRequest {
  /** Enable or disable step-event tracking for this workflow version */
  trackEvents: boolean;
}

/**
 * Request to change where a workflow sits: its space, and its tags (spaces of the other
 * dimensions). An absent field is left as it is; `tags` replaces the whole set.
 */
export interface UpdateWorkflowPlacementRequest {
  spaceId?: string | null;
  tags?: string[] | null;
}

export interface UpdateWorkflowRequest {
  /**
   * With `lispSource`: the version and checksum the caller last read. The
   * write is refused with `409 source_conflict` (and the current source)
   * when the version it would replace or follow no longer matches.
   */
  base?: null | SourceBase;
  /**
   * Refused: a workflow version is Lisp source (`lispSource`). Kept only
   * so a client that still sends it is told so.
   */
  executionGraph?: any;
  /** Optional visual canvas layout sidecar decoupled from `lispSource`. */
  layoutSidecar?: any;
  /**
   * Native DSL 4.0 Lisp workflow source. When provided, `executionGraph` is ignored
   * and metadata/validation/compilation run directly on the Lisp AST.
   */
  lispSource?: string | null;
  /**
   * Linear memory a run may use, in MiB (optional, keeps existing if not provided).
   * @format int32
   * @min 0
   */
  memoryMb?: number | null;
  /** Deprecated: a memory preset (S 8, M 64, L 128, XL 256 MiB). Use `memoryMb`. */
  memoryTier?: null | MemoryTier;
  /** Enable step-event tracking for this workflow version (optional, keeps existing if not provided) */
  trackEvents?: boolean | null;
}

export interface UpdateWorkflowSlugRequest {
  /** The new slug (lowercase kebab, ≤64 chars, per-tenant unique). */
  slug: string;
}

export interface UpdateWorkspaceRequest {
  description?: string | null;
  name?: string | null;
  timeZone?: string | null;
}

/** Response for validate-mappings endpoint */
export interface ValidateMappingsResponse {
  /** @min 0 */
  errorCount: number;
  issues: ValidationIssue[];
  success: boolean;
  /** @format int32 */
  version?: number | null;
  /** @min 0 */
  warningCount: number;
  workflowId: string;
}

/** Structured validation error with step context for frontend highlighting */
export interface ValidationErrorDto {
  /** Error code (e.g., "E023") */
  code: string;
  /**
   * 1-based column where the error starts.
   * @min 0
   */
  col?: number | null;
  /**
   * 1-based column where the error ends (exclusive).
   * @min 0
   */
  endCol?: number | null;
  /**
   * 1-based line where the error ends.
   * @min 0
   */
  endLine?: number | null;
  /**
   * The error's line with two lines of context, numbered as `read_source`
   * numbers them, and a caret line under the span.
   */
  excerpt?: string | null;
  /** Field name with the error (if applicable) */
  fieldName?: string | null;
  /**
   * The Split, While or WaitForSignal steps whose bodies hold `step_id`,
   * outermost first; absent for the root graph. Step ids are unique per
   * graph only, so this tells same-named steps in different bodies apart.
   */
  graphPath?: string[] | null;
  /** How to fix it, when the checker knows. */
  hint?: string | null;
  /**
   * 1-based line in the workflow's source where the error starts (the
   * child's source when `workflow_id` is set).
   * @min 0
   */
  line?: number | null;
  /** Human-readable error message */
  message: string;
  /** Additional step IDs involved (for errors spanning multiple steps) */
  relatedStepIds?: string[] | null;
  /** Step ID where the error occurred (if applicable) */
  stepId?: string | null;
  /**
   * Workflow the error belongs to when validation covered the full
   * embed closure: absent for the saved/root workflow itself, set to the
   * child workflow's id when the error lives in an embedded (grand)child.
   */
  workflowId?: string | null;
}

/** A validation issue with structured information */
export interface ValidationIssue {
  /** Category of the issue */
  category: IssueCategory;
  /** Field name in input_mapping (if applicable) */
  fieldName?: string | null;
  /** Human-readable message */
  message: string;
  /** The problematic reference path (if applicable) */
  referencePath?: string | null;
  /** Severity: error (blocking) or warning (non-blocking) */
  severity: IssueSeverity;
  /** Step ID where the issue was found */
  stepId: string;
}

/**
 * A typed variable definition with its value.
 *
 * Variables are static values available during workflow execution
 * via the `variables.*` path in mappings.
 */
export interface Variable {
  /** Human-readable description */
  description?: string | null;
  /** Variable type */
  type: VariableType;
  /** The actual value (must match the declared type) */
  value: any;
}

/** Mirror of `runtara_object_store::VectorIndexMethod` for the HTTP DTO. */
export type VectorIndexMethod =
  | {
      type: "hnsw";
    }
  | {
      /**
       * @format int32
       * @min 0
       */
      lists: number;
      type: "ivfflat";
    };

/** Response containing schemas from a specific workflow version's execution graph */
export interface VersionSchemasResponse {
  /** Input schema definition from the execution graph */
  inputSchema: any;
  /** Output schema definition from the execution graph */
  outputSchema: any;
  /**
   * State schema definition from the execution graph: the typed state a
   * run exposes. `{}` when the version declares none.
   */
  stateSchema: any;
  /** Variables defined in the execution graph */
  variables: any;
}

/**
 * Conditional visibility rule for a schema field.
 *
 * When attached to a field, the field is only shown in forms if the
 * referenced sibling field matches the condition. Only single-level
 * comparisons are supported — no complex boolean logic.
 *
 * Example:
 * ```json
 * { "field": "approved", "equals": false }
 * ```
 */
export interface VisibleWhen {
  /** Show this field when the sibling equals this value. */
  equals?: any;
  /** The sibling field name to check. */
  field: string;
  /** Show this field when the sibling does NOT equal this value. */
  notEquals?: any;
}

/**
 * Park the run, without holding a runner, until direct child runs of this
 * run finish.
 *
 * `mode: all` (the default) settles when every run in `instanceIds` has
 * finished, `any` when the first has. The optional `timeoutMs` is a business
 * deadline: when it passes, the step settles with resolution `deadline` and
 * what finished so far. It never cancels a child and is not an error. The
 * first registration's deadline stands on every replay.
 *
 * The output is the settled wait:
 * `{mode, resolution: satisfied | deadline | empty, finished: [{instanceId,
 * status, finishedAtMs, output, outputBytes, outputOmitted, error,
 * errorOmitted}], remaining: [ids], deadlineMs}`. An empty `instanceIds`
 * settles at once with resolution `empty`. Finished runs' outputs are inlined
 * up to 256 KiB each (errors 16 KiB, 3 MiB per wait); larger values are
 * omitted and flagged.
 *
 * The workflow must be durable. Targets must be direct children of the run
 * (started by it with control `start`), at most 1000 distinct ones.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "WaitForInstances",
 *   "id": "waitApprovals",
 *   "instanceIds": { "valueType": "reference", "value": "steps.startAll.outputs" },
 *   "mode": "all",
 *   "timeoutMs": { "valueType": "immediate", "value": 86400000 }
 * }
 * ```
 */
export interface WaitForInstancesStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Unique step identifier */
  id: string;
  /**
   * The runs to wait for: an array of instance ids, each a direct child of
   * this run, at most 1000 distinct ones.
   */
  instanceIds: MappingValue;
  /**
   * `all` (default): settle when every run has finished. `any`: settle when
   * the first has.
   */
  mode?: WaitForInstancesMode;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Optional business deadline in milliseconds from the first time the
   * step runs. When it passes, the step settles with resolution `deadline`;
   * children keep running.
   */
  timeoutMs?: null | MappingValue;
}

export interface WaitForSignalActionConfig {
  /** Optional assignee (person or team; absent means anyone can answer). */
  assignee?: null | ActionAssigneeConfig;
  /** Optional non-authoritative display/query context. */
  context?: Partial<Record<string, MappingValue>>;
  /**
   * Platform-level correlation fields carried with the open action,
   * e.g. {"case_id": {"valueType": "reference", "value": "data.case_id"}}.
   */
  correlation?: Partial<Record<string, MappingValue>>;
  /** Stable action key for filtering open actions, e.g. case_review_decision. */
  key?: string | null;
  /** Optional timeout behavior (`fail` | `remind`); defaults to `fail` when omitted. */
  onTimeout?: null | ActionTimeoutBehavior;
  /** Optional warning configuration (either a `MappingValue` or a structured rule). */
  warning?: null | ActionWarningConfig;
}

/**
 * Wait for an external signal before continuing execution.
 *
 * This step pauses workflow execution until an external system sends a signal
 * with the matching signal_id. The signal_id is auto-generated based on the
 * step's position in the workflow (instance_id + workflow context + step_id + loop indices).
 *
 * The `on_wait` subgraph executes immediately when the step starts waiting,
 * allowing the workflow to notify external systems of the signal_id they should
 * use to resume execution.
 *
 * Example:
 * ```json
 * {
 *   "stepType": "WaitForSignal",
 *   "id": "approval",
 *   "name": "Wait for manager approval",
 *   "onWait": {
 *     "name": "Notify approver",
 *     "entryPoint": "send_notification",
 *     "steps": {
 *       "send_notification": {
 *         "stepType": "Agent",
 *         "id": "send_notification",
 *         "agentId": "http",
 *         "capabilityId": "http-request",
 *         "inputMapping": {
 *           "url": { "valueType": "immediate", "value": "https://approval-system/request" },
 *           "body": {
 *             "valueType": "composite",
 *             "value": {
 *               "signal_id": { "valueType": "reference", "value": "variables._signal_id" },
 *               "instance_id": { "valueType": "reference", "value": "variables._instance_id" }
 *             }
 *           }
 *         }
 *       },
 *       "finish": { "stepType": "Finish", "id": "finish" }
 *     },
 *     "executionPlan": [{ "fromStep": "send_notification", "toStep": "finish" }]
 *   },
 *   "timeoutMs": { "valueType": "immediate", "value": 86400000 }
 * }
 * ```
 */
export interface WaitForSignalStep {
  /**
   * Optional platform action metadata exposed to runtime
   * action consumers. Correlation and context values are evaluated when the
   * workflow reaches the wait step.
   */
  action?: null | WaitForSignalActionConfig;
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
  /**
   * Subgraph to execute when starting to wait.
   * This runs before suspending and is typically used to notify
   * external systems of the signal_id they should use.
   * The subgraph has access to `variables._signal_id` and `variables._instance_id`.
   *
   * It runs at this step's position, so a step in it that keeps checkpoints
   * (any step except Finish, Log, Error, Conditional, Switch, Filter and
   * GroupBy without a breakpoint) needs an id no such step of the graph
   * around it, or of the other `onWait` graphs there, uses (E152): steps
   * with one id at one position share their checkpoints.
   *
   * **Ignored when this step is used as an AiAgent tool** (reached via a
   * tool-labelled edge): the tool lowering emits the durable wait but never
   * runs `onWait` (validation warns with W072).
   */
  onWait?: null | ExecutionGraph;
  /**
   * Deprecated and ignored (W088): a waiting run resumes as soon as the
   * signal arrives, so there is no polling to tune. Accepted so stored
   * definitions keep parsing; to be removed in DSL 4.0.
   * @format int64
   * @min 0
   */
  pollIntervalMs?: number | null;
  /**
   * Schema describing the expected response from the human/external system.
   * Uses the same flat-map format as workflow `inputSchema`.
   *
   * Examples:
   * - Confirm: `{"approved": {"type": "boolean", "required": true}}`
   * - Choice: `{"decision": {"type": "string", "required": true, "enum": ["approve", "reject"]}}`
   * - Text: `{"response": {"type": "string", "required": true}}`
   *
   * When used as an AI Agent tool, this schema is exposed to the LLM as tool
   * parameters and included in debug events so the frontend can render the
   * appropriate input widget.
   */
  responseSchema?: Partial<Record<string, SchemaField>> | null;
  /**
   * Optional timeout in milliseconds.
   * If the signal is not received within this duration, the step fails.
   */
  timeoutMs?: null | MappingValue;
}

/** The run waits to be told something. */
export interface WaitingForInput {
  instanceId: string;
  message: string;
  /** Name it as a message's `inReplyTo` to answer this and no other. */
  requestId: string;
  /**
   * The JSON Schema of the answer, where the run asks for a structured
   * one: send it as the message's `payload`.
   */
  responseSchema?: any;
  toolName?: string | null;
}

/** Configuration for a While step. */
export interface WhileConfig {
  /**
   * Maximum number of iterations (default: 10).
   * Prevents infinite loops.
   * @format int32
   * @min 0
   */
  maxIterations?: number | null;
  /**
   * Step timeout in milliseconds. If exceeded, step fails. `0` means no
   * timeout here (unlike an Agent's `timeoutMs`, where 0 fails the step;
   * W091 flags both).
   * @format int64
   * @min 0
   */
  timeoutMs?: number | null;
  /**
   * Additional variables to pass to every iteration's subgraph.
   * Mappings are evaluated against the parent execution scope when the
   * While step is entered, matching `SplitConfig.variables` semantics.
   */
  variables?: null | HashMap;
}

/** Conditional loop - repeat subgraph until condition is false */
export interface WhileStep {
  /** When true, execution pauses before this step in debug mode */
  breakpoint?: boolean | null;
  /**
   * The condition expression to evaluate before each iteration.
   * Loop continues while condition is true.
   */
  condition: ConditionExpression;
  /** While loop configuration */
  config?: null | WhileConfig;
  /** Unique step identifier */
  id: string;
  /** Human-readable step name */
  name?: string | null;
  /** Nested execution graph to execute on each iteration */
  subgraph: ExecutionGraph;
}

/** Complete workflow definition */
export interface Workflow {
  /**
   * Disable durability for this workflow when `false`. Copied into
   * `ExecutionGraph.durable` by `parse_workflow` when that is unset; see
   * there for how nested graphs inherit it. Default: durable.
   */
  durable?: boolean | null;
  /** The execution graph containing all steps */
  executionGraph: ExecutionGraph;
  /**
   * Memory allocation tier for workflow execution. Not read from this
   * type: the server takes it from the update request's `memoryTier`
   * and stores it on the workflow. To be removed in DSL 4.0.
   */
  memoryTier?: null | MemoryTier;
  /**
   * Enable step-level debug instrumentation. Not read from this type: the
   * server takes it from the update request's `trackEvents` (stored per
   * workflow) and `runtara-compile` from `--debug`. To be removed in DSL 4.0.
   */
  trackEvents?: boolean | null;
}

/** Public acknowledgement deliberately omits the top-level accepted response payload. */
export interface WorkflowActionReceipt {
  /** @format date-time */
  acceptedAt: string;
  decision?: null | DecisionDto;
  receiptId: string;
  requestId: string;
}

export interface WorkflowDto {
  created: string;
  /**
   * The active/current version that will be used when executing this workflow
   * Can be set explicitly via the set-current-version endpoint, otherwise defaults to latest_version
   * @format int32
   */
  currentVersionNumber: number;
  description: string;
  executionGraph: any;
  /** @format int64 */
  executionTime?: number | null;
  /** @format int64 */
  executionTimeout?: number | null;
  finished?: string | null;
  id: string;
  inputSchema: any;
  /**
   * The highest version number that exists for this workflow
   * @format int32
   */
  lastVersionNumber: number;
  /** Optional visual canvas layout sidecar decoupled from `lispSource`. */
  layoutSidecar?: any;
  /** Native DSL 4.0 Lisp workflow source when authored in Lisp. */
  lispSource?: string | null;
  /**
   * Linear memory a run of this version may use, in MiB.
   * @format int32
   * @min 0
   */
  memoryMb?: number;
  name: string;
  /** Visual notes/annotations for the workflow canvas */
  notes?: Note[];
  outputSchema: any;
  /**
   * Folder path for organization (e.g., "/Sales/Shopify/")
   * Defaults to "/" (root folder)
   */
  path?: string;
  /**
   * Stable, per-tenant-unique capability id — the workflow-as-agent exports
   * `runtara:agent-<slug>/capabilities`. Auto-derived from the name at
   * create time, editable via the dedicated slug endpoint, never re-derived
   * on rename. `None` only for rows created before the slug backfill ran.
   */
  slug?: string | null;
  spaceId?: string | null;
  started?: string | null;
  /**
   * Typed state a run of this version exposes (`executionGraph.stateSchema`).
   * A declaration only; `{}` when the version declares none.
   */
  stateSchema?: any;
  /**
   * Whether this version can hold a conversation, i.e. whether it contains a
   * step that waits for a reply. See `graph_supports_chat`. Consumers use it
   * to decide whether to offer chat at all, rather than opening a surface
   * that accepts messages nothing will ever read.
   */
  supportsChat?: boolean;
  tags?: string[];
  /** Whether this version is compiled with step-event tracking instrumentation */
  trackEvents?: boolean;
  updated: string;
  /** Default variable values (can be overridden at execution time) */
  variables?: any;
}

/** Response data for `POST /api/runtime/triggers/{id}/workflow`. */
export interface WorkflowFromTriggerResponse {
  editorUrl: string;
  runId: string;
  workflow: WorkflowSummary;
}

export interface WorkflowInstanceDto {
  /**
   * Runtime finish timestamp used by completion-date filters. May also be
   * present for a suspended attempt; absent until the runtime records it.
   */
  completedAt?: string | null;
  created: string;
  /** Currently open human decision request ID, if waiting on a signal/decision. */
  decisionId?: string | null;
  /**
   * Wall-clock duration in milliseconds (`null` while the run is live).
   * @format int64
   */
  durationMs?: number | null;
  /**
   * Instance-level failure reason. Carries the host-side crash reason (e.g. a
   * guest trap such as "guest memory limit exceeded") for runs that died without
   * the SDK reporting a terminal status, so the failure is not silent in the API.
   */
  error?: string | null;
  /** Latest failed step's structured error, batched into list results. */
  errorSummary?: null | OperationErrorSummary;
  /** @format double */
  executionDurationSeconds?: number | null;
  /**
   * Where a live execution stands: `running`, `waiting_in_process` (its
   * resources stay allocated while it waits), `suspended` (resources
   * released, wakes on its own) or `paused` (only a resume relaunches it).
   * Absent (`null`) for an execution that is not live.
   */
  executionPhase?: null | ExecutionPhase;
  /**
   * 1-based number of the step that failed when `status == "failed"`.
   * @format int32
   */
  failedStep?: number | null;
  /**
   * What the run's guest wrote to stdout and stderr, as its runner captured
   * it (the first capture is kept). Only on a single execution's detail;
   * absent when the runner keeps no capture, as for a durable embedded run.
   */
  guestOutput?: string | null;
  /** Whether this execution has pending human input requests (AI Agent waiting for signal) */
  hasPendingInput?: boolean;
  id: string;
  inputs: InstanceInputs;
  /** @format double */
  maxMemoryMb?: number | null;
  outputs?: any;
  /**
   * The execution whose `control:start` step started this one; absent for
   * executions started any other way.
   */
  parentInstanceId?: string | null;
  /** @format double */
  processingOverheadSeconds?: number | null;
  /** @format double */
  queueDurationSeconds?: number | null;
  /** UTC timestamp of the most recent manual retry-from-step, if any. */
  retriedAt?: string | null;
  /**
   * 1-based step number requested on the most recent manual retry-from-step, if any.
   * @format int32
   */
  retriedFromStep?: number | null;
  /** Optional immutable label supplied when the execution starts. */
  runLabel?: string | null;
  /** Space ID containing the workflow, if assigned. */
  spaceId?: string | null;
  /** Space path below top-level dimension (`""` when directly inside the top space). */
  spacePath?: string | null;
  /** UTC timestamp when execution actually started running (falls back to creation time when queued). */
  startedAt?: string | null;
  /** Trigger / initiator kind (`manual`, `schedule`, `webhook`, `child_run`, `sample`, `unknown`). */
  startedBy?: string | null;
  /** UTC timestamp when the run was initiated. */
  startedByAt?: string | null;
  /** The person who asked for the run (their subject), when one did. */
  startedByUser?: string | null;
  /**
   * The run's published state, as its SetState steps wrote it (declared by
   * the workflow's `stateSchema`). Query lists return only explicitly selected fields.
   */
  state?: any;
  /** When the published state last changed (RFC 3339). */
  stateUpdatedAt?: string | null;
  /** Current execution status */
  status: RunStatus;
  /** Human-readable status subtitle (failure error, wait reason, pause note, etc.). */
  statusText?: string | null;
  steps?: WorkflowStepDto[];
  /**
   * Why a `suspended` execution is not running; absent otherwise. Only a
   * `paused` run needs a resume: the others wake on their own (a signal,
   * the runs they wait on, a timer, or recovery).
   */
  suspensionReason?: null | SuspensionReason;
  tags?: string[];
  /** Reason for termination (set for all terminal states including successful completion) */
  terminationType?: null | TerminationType;
  updated: string;
  /** @format int32 */
  usedVersion: number;
  /**
   * Workflow version number (alias for `usedVersion` on `RunDetail`).
   * @format int32
   */
  version?: number | null;
  /**
   * What the execution waits for, while it waits for its run label: the
   * label, the run holding it, and how many runs wait ahead of it.
   */
  waitingFor?: object | null;
  workflowId: string;
  /** Workflow name (populated when listing all executions) */
  workflowName?: string | null;
}

/** Daily aggregated metrics */
export interface WorkflowMetricsDaily {
  /** @format double */
  avgDurationSeconds?: number | null;
  /** @format double */
  avgMemoryMb?: number | null;
  /** @format double */
  avgProcessingOverheadSeconds?: number | null;
  /** @format double */
  avgQueueDurationSeconds?: number | null;
  /** @format date-time */
  dayBucket?: string | null;
  /** @format int64 */
  failureCount?: number | null;
  /** @format int64 */
  invocationCount?: number | null;
  /** @format double */
  maxDurationSeconds?: number | null;
  /** @format double */
  maxMemoryMb?: number | null;
  /** @format double */
  maxProcessingOverheadSeconds?: number | null;
  /** @format double */
  maxQueueDurationSeconds?: number | null;
  /** @format double */
  minDurationSeconds?: number | null;
  /** @format double */
  minMemoryMb?: number | null;
  /** @format double */
  minProcessingOverheadSeconds?: number | null;
  /** @format double */
  minQueueDurationSeconds?: number | null;
  /** @format int64 */
  successCount?: number | null;
  /** @format double */
  successRatePercent?: number | null;
  tenantId: string;
  /** @format int64 */
  timeoutCount?: number | null;
  /** @format int32 */
  version: number;
  workflowId: string;
}

/** Response for workflow metrics (daily) */
export interface WorkflowMetricsDailyResponse {
  /** Response data for workflow metrics endpoint */
  data: WorkflowMetricsData;
  message: string;
  success: boolean;
}

/** Response data for workflow metrics endpoint */
export interface WorkflowMetricsData {
  /** @format date-time */
  endTime: string;
  granularity: string;
  metrics: WorkflowMetricsDaily[];
  /** @format date-time */
  startTime: string;
  /** @format int32 */
  version?: number | null;
  workflowId: string;
}

/** Hourly metrics for a workflow */
export interface WorkflowMetricsHourly {
  /** @format date-time */
  created_at: string;
  /** @format int32 */
  failure_count: number;
  /** @format date-time */
  hour_bucket: string;
  /** @format int64 */
  id: number;
  /** @format int32 */
  invocation_count: number;
  /** @format double */
  max_duration_seconds?: number | null;
  /** @format double */
  max_memory_mb?: number | null;
  /** @format double */
  max_processing_overhead_seconds?: number | null;
  /** @format double */
  max_queue_duration_seconds?: number | null;
  /** @format double */
  min_duration_seconds?: number | null;
  /** @format double */
  min_memory_mb?: number | null;
  /** @format double */
  min_processing_overhead_seconds?: number | null;
  /** @format double */
  min_queue_duration_seconds?: number | null;
  side_effect_counts: any;
  /** @format int32 */
  success_count: number;
  tenant_id: string;
  /** @format int32 */
  timeout_count: number;
  /** @format double */
  total_duration_seconds?: number | null;
  /** @format double */
  total_memory_mb?: number | null;
  /** @format double */
  total_processing_overhead_seconds?: number | null;
  /** @format double */
  total_queue_duration_seconds?: number | null;
  /** @format date-time */
  updated_at: string;
  /** @format int32 */
  version: number;
  workflow_id: string;
}

/** Response data for workflow metrics hourly endpoint */
export interface WorkflowMetricsHourlyData {
  /** @format date-time */
  endTime: string;
  granularity: string;
  metrics: WorkflowMetricsHourly[];
  /** @format date-time */
  startTime: string;
  /** @format int32 */
  version?: number | null;
  workflowId: string;
}

/** Response for workflow metrics (hourly) */
export interface WorkflowMetricsHourlyResponse {
  /** Response data for workflow metrics hourly endpoint */
  data: WorkflowMetricsHourlyData;
  message: string;
  success: boolean;
}

export interface WorkflowOverviewData {
  attention: AttentionItem[];
  connections: ConnectionSummary[];
  handsWorkTo?: null | WorkflowSummary;
  reads: TableSummary[];
  startedFrom: WorkflowSummary[];
  steps: WorkflowStepSummary[];
  /** @format int32 */
  version: number;
  workflow: WorkflowSummary;
  writes: TableSummary[];
}

/** The published workflow version a workflow-agent capability runs. */
export interface WorkflowRunTarget {
  /** The version has a path that parks (a durable wait or sleep). */
  parks?: boolean;
  /**
   * @format int32
   * @min 0
   */
  version: number;
  workflowId: string;
}

export interface WorkflowRuntimeAction {
  actionId: string;
  actionKey?: string | null;
  actionKind: string;
  context?: any;
  correlation?: any;
  id: string;
  inputSchema?: any;
  instanceId: string;
  label: string;
  message: string;
  requestId: string;
  /** @format date-time */
  requestedAt?: string | null;
  runtime: any;
  schemaFormat: string;
  signalId: string;
  status: string;
  targetId: string;
  targetKind: string;
  workflowId: string;
}

export interface WorkflowRuntimeActionPage {
  actions: WorkflowRuntimeAction[];
  page: WorkflowRuntimeActionPageInfo;
  workflowId: string;
}

export interface WorkflowRuntimeActionPageInfo {
  hasNextPage: boolean;
  /** @format int64 */
  offset: number;
  /** @format int64 */
  size: number;
  /** @format int64 */
  totalCount: number;
}

/** A workflow whose runs can be queried, with the state its runs keep. */
export interface WorkflowState {
  description?: string | null;
  name?: string | null;
  slug?: string | null;
  /**
   * The newest version's state schema: each field's type, label and
   * description, with nested `properties` and array `items`.
   */
  stateSchema: object;
  workflowId: string;
}

/** Overall workflow statistics */
export interface WorkflowStats {
  /** @format double */
  avgDurationSeconds?: number | null;
  /** @format double */
  avgMemoryMb?: number | null;
  /** @format double */
  avgProcessingOverheadSeconds?: number | null;
  /** @format double */
  avgQueueDurationSeconds?: number | null;
  /** @format double */
  maxDurationSeconds?: number | null;
  /** @format double */
  maxMemoryMb?: number | null;
  /** @format double */
  maxProcessingOverheadSeconds?: number | null;
  /** @format double */
  maxQueueDurationSeconds?: number | null;
  /** @format double */
  minDurationSeconds?: number | null;
  /** @format double */
  minMemoryMb?: number | null;
  /** @format double */
  minProcessingOverheadSeconds?: number | null;
  /** @format double */
  minQueueDurationSeconds?: number | null;
  /** @format double */
  p95DurationSeconds?: number | null;
  /** @format double */
  p95QueueDurationSeconds?: number | null;
  /** @format double */
  p99DurationSeconds?: number | null;
  /** @format double */
  p99QueueDurationSeconds?: number | null;
  /** @format double */
  successRatePercent?: number | null;
  /** @format int64 */
  totalFailures?: number | null;
  /** @format int64 */
  totalInvocations?: number | null;
  /** @format int64 */
  totalSuccesses?: number | null;
  /** @format int64 */
  totalTimeouts?: number | null;
}

/** Statistics data */
export interface WorkflowStatsData {
  /** Overall workflow statistics */
  stats: WorkflowStats;
  /** @format int32 */
  version?: number | null;
  workflowId: string;
}

/** Response for workflow statistics */
export interface WorkflowStatsResponse {
  /** Statistics data */
  data: WorkflowStatsData;
  message: string;
  success: boolean;
}

export interface WorkflowStepDto {
  connectionDataId?: string | null;
  created: string;
  /** @format int64 */
  executionTime?: number | null;
  /** @format int64 */
  executionTimeout?: number | null;
  finished?: string | null;
  id: string;
  inputMapping?: any;
  inputs?: any;
  /** @format int32 */
  maxDepth?: number | null;
  nextStepId?: string | null;
  outputs?: any;
  started?: string | null;
  stepLabel?: string | null;
  stepName?: string | null;
  stepType?: string | null;
  subInstances?: string[];
  updated: string;
  workflowInstanceId?: string | null;
}

export interface WorkflowStepSummary {
  kindLabel: string;
  name: string;
  /** @min 0 */
  number: number;
}

export interface WorkflowSummary {
  id: string;
  lastRun?: null | LastRunSummary;
  latestFailedRunId?: string | null;
  name: string;
  needsAttention: boolean;
  needsConnection?: string | null;
  owner?: null | OwnerRef;
  /** @format int64 */
  runsToday: number;
  /** @format int64 */
  samplesReceived: number;
  shares: string[];
  spaceId: string;
  spacePath: string;
  start?: null | Start;
  status: StatusLabel;
  /** @format int64 */
  stepCount: number;
  tags: string[];
  updated: string;
}

/** Response returned when workflow validation fails */
export interface WorkflowValidationErrorResponse {
  /** Summary message describing the validation failure */
  message: string;
  /** Always false for error responses */
  success: boolean;
  /** Detailed validation errors with step context */
  validationErrors: ValidationErrorDto[];
}

export interface WorkflowVersionInfoDto {
  /**
   * Raw compilation status from `workflow_compilations.compilation_status`.
   * `"success"`, `"failed"`, or `"pending"`. Null when the worker has
   * never written a row for this version (brand-new save). Lets the UI
   * distinguish "build failed, retry available" from "compile worker
   * hasn't picked it up yet".
   */
  compilationStatus?: string | null;
  /** Whether this version has been compiled */
  compiled: boolean;
  /** Timestamp when this version was compiled (RFC3339 format, null if not compiled) */
  compiledAt?: string | null;
  createdAt: string;
  /**
   * Error message recorded by the worker when compilation failed. Only
   * populated when `compilationStatus == "failed"`.
   */
  errorMessage?: string | null;
  /** Whether this is the current/active version used for execution */
  isActive: boolean;
  /**
   * Linear memory the compiled workflow allocates when it starts, in
   * bytes: its memory tier must be at least this. Null if the version
   * isn't compiled or was compiled before the floor was recorded.
   * @format int64
   */
  memoryFloorBytes?: number | null;
  /**
   * Size of the generated workflow-logic crate source files in bytes
   * (Cargo.toml + src/lib.rs + wit/world.wit + workflow.wac). Useful for
   * gauging how large the codegen output is for a workflow. Null when
   * the version pre-dates the column being added.
   * @format int32
   */
  packageSize?: number | null;
  /** Whether step-event tracking is enabled for this version */
  trackEvents: boolean;
  updatedAt: string;
  versionId: string;
  /** @format int32 */
  versionNumber: number;
  /**
   * Size of the composed `workflow.wasm` binary in bytes. Populated on
   * successful compile; null if the version isn't compiled.
   * @format int32
   */
  wasmSize?: number | null;
  workflowId: string;
}

export interface Workspace {
  description: string;
  host: string;
  me: WorkspaceMe;
  name: string;
  tenantId: string;
  timeZone: string;
  topSpaceId: string;
}

export interface WorkspaceMe {
  id: string;
  initials: string;
  name: string;
  teamIds: string[];
}

export type QueryParamsType = Record<string | number, any>;
export type ResponseFormat = keyof Omit<Body, "body" | "bodyUsed">;

export interface FullRequestParams extends Omit<RequestInit, "body"> {
  /** set parameter to `true` for call `securityWorker` for this request */
  secure?: boolean;
  /** request path */
  path: string;
  /** content type of request body */
  type?: ContentType;
  /** query params */
  query?: QueryParamsType;
  /** format of response (i.e. response.json() -> format: "json") */
  format?: ResponseFormat;
  /** request body */
  body?: unknown;
  /** base url */
  baseUrl?: string;
  /** request cancellation token */
  cancelToken?: CancelToken;
}

export type RequestParams = Omit<
  FullRequestParams,
  "body" | "method" | "query" | "path"
>;

export interface ApiConfig<SecurityDataType = unknown> {
  baseUrl?: string;
  baseApiParams?: Omit<RequestParams, "baseUrl" | "cancelToken" | "signal">;
  securityWorker?: (
    securityData: SecurityDataType | null,
  ) => Promise<RequestParams | void> | RequestParams | void;
  customFetch?: typeof fetch;
}

export interface HttpResponse<D extends unknown, E extends unknown = unknown>
  extends Response {
  data: D;
  error: E;
}

type CancelToken = Symbol | string | number;

export type ContentType =
  | "application/json"
  | "application/vnd.api+json"
  | "multipart/form-data"
  | "application/x-www-form-urlencoded"
  | "text/plain";

export class HttpClient<SecurityDataType = unknown> {
  public baseUrl: string = "";
  private securityData: SecurityDataType | null = null;
  private securityWorker?: ApiConfig<SecurityDataType>["securityWorker"];
  private abortControllers = new Map<CancelToken, AbortController>();
  private customFetch = (...fetchParams: Parameters<typeof fetch>) =>
    fetch(...fetchParams);

  private baseApiParams: RequestParams = {
    credentials: "same-origin",
    headers: {},
    redirect: "follow",
    referrerPolicy: "no-referrer",
  };

  constructor(apiConfig: ApiConfig<SecurityDataType> = {}) {
    Object.assign(this, apiConfig);
  }

  public setSecurityData = (data: SecurityDataType | null) => {
    this.securityData = data;
  };

  protected encodeQueryParam(key: string, value: any) {
    const encodedKey = encodeURIComponent(key);
    return `${encodedKey}=${encodeURIComponent(typeof value === "number" ? value : `${value}`)}`;
  }

  protected addQueryParam(query: QueryParamsType, key: string) {
    return this.encodeQueryParam(key, query[key]);
  }

  protected addArrayQueryParam(query: QueryParamsType, key: string) {
    const value = query[key];
    return value.map((v: any) => this.encodeQueryParam(key, v)).join("&");
  }

  protected toQueryString(rawQuery?: QueryParamsType): string {
    const query = rawQuery || {};
    const keys = Object.keys(query).filter(
      (key) => "undefined" !== typeof query[key],
    );
    return keys
      .map((key) =>
        Array.isArray(query[key])
          ? this.addArrayQueryParam(query, key)
          : this.addQueryParam(query, key),
      )
      .join("&");
  }

  protected addQueryParams(rawQuery?: QueryParamsType): string {
    const queryString = this.toQueryString(rawQuery);
    return queryString ? `?${queryString}` : "";
  }

  private contentFormatters: Record<ContentType, (input: any) => any> = {
    ["application/json"]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    ["application/vnd.api+json"]: (input: any) =>
      input !== null && (typeof input === "object" || typeof input === "string")
        ? JSON.stringify(input)
        : input,
    ["text/plain"]: (input: any) =>
      input !== null && typeof input !== "string"
        ? JSON.stringify(input)
        : input,
    ["multipart/form-data"]: (input: any) => {
      if (input instanceof FormData) {
        return input;
      }

      return Object.keys(input || {}).reduce((formData, key) => {
        const property = input[key];
        formData.append(
          key,
          property instanceof Blob
            ? property
            : typeof property === "object" && property !== null
              ? JSON.stringify(property)
              : `${property}`,
        );
        return formData;
      }, new FormData());
    },
    ["application/x-www-form-urlencoded"]: (input: any) =>
      this.toQueryString(input),
  };

  protected mergeRequestParams(
    params1: RequestParams,
    params2?: RequestParams,
  ): RequestParams {
    return {
      ...this.baseApiParams,
      ...params1,
      ...(params2 || {}),
      headers: {
        ...(this.baseApiParams.headers || {}),
        ...(params1.headers || {}),
        ...((params2 && params2.headers) || {}),
      },
    };
  }

  protected createAbortSignal = (
    cancelToken: CancelToken,
  ): AbortSignal | undefined => {
    if (this.abortControllers.has(cancelToken)) {
      const abortController = this.abortControllers.get(cancelToken);
      if (abortController) {
        return abortController.signal;
      }
      return void 0;
    }

    const abortController = new AbortController();
    this.abortControllers.set(cancelToken, abortController);
    return abortController.signal;
  };

  public abortRequest = (cancelToken: CancelToken) => {
    const abortController = this.abortControllers.get(cancelToken);

    if (abortController) {
      abortController.abort();
      this.abortControllers.delete(cancelToken);
    }
  };

  public request = async <T = any, E = any>({
    body,
    secure,
    path,
    type,
    query,
    format,
    baseUrl,
    cancelToken,
    ...params
  }: FullRequestParams): Promise<HttpResponse<T, E>> => {
    const secureParams =
      ((typeof secure === "boolean" ? secure : this.baseApiParams.secure) &&
        this.securityWorker &&
        (await this.securityWorker(this.securityData))) ||
      {};
    const requestParams = this.mergeRequestParams(params, secureParams);
    const queryString = query && this.toQueryString(query);
    const payloadFormatter = this.contentFormatters[type || "application/json"];
    const responseFormat = format || requestParams.format;

    return this.customFetch(
      `${baseUrl || this.baseUrl || ""}${path}${queryString ? `?${queryString}` : ""}`,
      {
        ...requestParams,
        headers: {
          ...(requestParams.headers || {}),
          ...(type && type !== "multipart/form-data"
            ? { "Content-Type": type }
            : {}),
        },
        signal:
          (cancelToken
            ? this.createAbortSignal(cancelToken)
            : requestParams.signal) || null,
        body:
          typeof body === "undefined" || body === null
            ? null
            : payloadFormatter(body),
      },
    ).then(async (response) => {
      const r = response as HttpResponse<T, E>;
      r.data = null as unknown as T;
      r.error = null as unknown as E;

      const responseToParse = responseFormat ? response.clone() : response;
      const data = !responseFormat
        ? r
        : await responseToParse[responseFormat]()
            .then((data) => {
              if (r.ok) {
                r.data = data;
              } else {
                r.error = data;
              }
              return r;
            })
            .catch((e) => {
              r.error = e;
              return r;
            });

      if (cancelToken) {
        this.abortControllers.delete(cancelToken);
      }

      if (!response.ok) throw data;
      return data;
    });
  };
}

/**
 * @title Runtara API
 * @version 1
 * @license AGPL-3.0-or-later
 *
 * API for managing workflow definitions with versioning support
 */
export class Api<
  SecurityDataType extends unknown,
> extends HttpClient<SecurityDataType> {
  api = {
    /**
     * No description
     *
     * @tags live-controller
     * @name PutClientTopics
     * @summary Replace the active topic subscription set for an open SSE client (`PUT /api/live/clients/{clientId}/topics`).
     * @request PUT:/api/live/clients/{clientId}/topics
     * @secure
     */
    putClientTopics: (
      clientId: string,
      data: SetTopicsRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseTopicsResponse, ErrorResponse>({
        path: `/api/live/clients/${clientId}/topics`,
        method: "PUT",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags live-controller
     * @name GetLiveStream
     * @summary Open an SSE live event stream (`GET /api/live/stream`).
     * @request GET:/api/live/stream
     * @secure
     */
    getLiveStream: (
      query?: {
        /** Required client tab/connection identifier. */
        clientId?: string;
        /** Optional fallback cursor when `Last-Event-ID` header is absent. */
        lastEventId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, ErrorResponse>({
        path: `/api/live/stream`,
        method: "GET",
        query: query,
        secure: true,
        ...params,
      }),

    /**
     * @description This is a PUBLIC endpoint (no JWT required) — called by the OAuth provider redirecting the user's browser after consent. The tenant comes from the flow the state names. A tenant this process does not serve is sent on to its own callback URL, which the edge routes to the process that serves it.
     *
     * @tags oauth-callback
     * @name TenantlessCallbackHandler
     * @summary Handle the OAuth2 provider callback, for a connection whose redirect URI names no tenant.
     * @request GET:/api/oauth/callback
     */
    tenantlessCallbackHandler: (
      query?: {
        /** Authorization code returned by the provider */
        code?: string;
        /** Opaque state value naming the flow */
        state?: string;
        /** Error code if the provider reports a failure */
        error?: string;
        /** Human-readable error description from the provider */
        error_description?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/oauth/callback`,
        method: "GET",
        query: query,
        ...params,
      }),

    /**
     * @description This is a PUBLIC endpoint (no JWT required) — called by the OAuth provider redirecting the user's browser after consent. The consent popup is then sent on to the console's landing page, which tells the console from the console's own origin.
     *
     * @tags oauth-callback
     * @name CallbackHandler
     * @summary Handle the OAuth2 provider callback, for a connection registered with its tenant's own redirect URI.
     * @request GET:/api/oauth/{tenant_id}/callback
     */
    callbackHandler: (
      tenantId: string,
      query?: {
        /** Authorization code returned by the provider */
        code?: string;
        /** Opaque state value naming the flow */
        state?: string;
        /** Error code if the provider reports a failure */
        error?: string;
        /** Human-readable error description from the provider */
        error_description?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/oauth/${tenantId}/callback`,
        method: "GET",
        query: query,
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name GetAiTool
     * @request GET:/api/onboarding/ai-tool
     * @secure
     */
    getAiTool: (params: RequestParams = {}) =>
      this.request<ApiResponseAiToolState, ErrorResponse>({
        path: `/api/onboarding/ai-tool`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name PutAiTool
     * @request PUT:/api/onboarding/ai-tool
     * @secure
     */
    putAiTool: (data: SetAiToolRequest, params: RequestParams = {}) =>
      this.request<ApiResponseAiToolState, ErrorResponse>({
        path: `/api/onboarding/ai-tool`,
        method: "PUT",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name GetGettingStarted
     * @request GET:/api/onboarding/getting-started
     * @secure
     */
    getGettingStarted: (params: RequestParams = {}) =>
      this.request<ApiResponseGettingStarted, ErrorResponse>({
        path: `/api/onboarding/getting-started`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name DismissGettingStarted
     * @request POST:/api/onboarding/getting-started/dismiss
     * @secure
     */
    dismissGettingStarted: (params: RequestParams = {}) =>
      this.request<ApiResponseGettingStarted, ErrorResponse>({
        path: `/api/onboarding/getting-started/dismiss`,
        method: "POST",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name CreateOrganisation
     * @request POST:/api/onboarding/organisation
     * @secure
     */
    createOrganisation: (
      data: CreateOrganisationRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseCreateOrganisationResponse, ErrorResponse>({
        path: `/api/onboarding/organisation`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name GetSetup
     * @request GET:/api/onboarding/setup
     * @secure
     */
    getSetup: (params: RequestParams = {}) =>
      this.request<ApiResponseSetupState, ErrorResponse>({
        path: `/api/onboarding/setup`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name PatchSetup
     * @request PATCH:/api/onboarding/setup
     * @secure
     */
    patchSetup: (data: SetupPatch, params: RequestParams = {}) =>
      this.request<ApiResponseSetupState, ErrorResponse>({
        path: `/api/onboarding/setup`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name FinishSetup
     * @request POST:/api/onboarding/setup/finish
     * @secure
     */
    finishSetup: (params: RequestParams = {}) =>
      this.request<ApiResponseSetupState, ErrorResponse>({
        path: `/api/onboarding/setup/finish`,
        method: "POST",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name GetOrganisationSuggestion
     * @request GET:/api/onboarding/structures/{structure}/suggestion
     * @secure
     */
    getOrganisationSuggestion: (
      structure: string,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseOrganisationSuggestion, ErrorResponse>({
        path: `/api/onboarding/structures/${structure}/suggestion`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags onboarding-controller
     * @name GetSuggestions
     * @request GET:/api/onboarding/suggestions
     * @secure
     */
    getSuggestions: (params: RequestParams = {}) =>
      this.request<ApiResponseSuggestionsResponse, ErrorResponse>({
        path: `/api/onboarding/suggestions`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description Without `q`, `limit` and `cursor` the answer is the full list ([`ListAgentsResponse`]), as it always was. With any of them it is a page of the catalog's summaries ([`AgentsPage`]): the agents matching `q` (by their own or their capabilities' ids, names and descriptions), best match first, then by id; `nextCursor` continues it. A page carries an `ETag` and answers `304` to a matching `If-None-Match`.
     *
     * @tags agents-controller
     * @name ListAgentsHandler
     * @summary Get all available agents (without capabilities details).
     * @request GET:/api/runtime/agents
     */
    listAgentsHandler: (
      query?: {
        /**
         * Text to match against the agents' and their capabilities' ids,
         * names and descriptions (case- and diacritics-insensitive, at most 200
         * characters).
         */
        q?: string;
        /**
         * Page size: default 50, at most 200.
         * @min 0
         */
        limit?: number;
        /** The `nextCursor` of the previous page. */
        cursor?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListAgentsAnswer, void>({
        path: `/api/runtime/agents`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags agents-controller
     * @name GetAgentHandler
     * @summary Get a specific agent by name
     * @request GET:/api/runtime/agents/{name}
     */
    getAgentHandler: (name: string, params: RequestParams = {}) =>
      this.request<any, void>({
        path: `/api/runtime/agents/${name}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description With `q`, the capabilities matching it, best first, then by id; without, by id. A capability search group's `nextCursor` continues here with the same `q`.
     *
     * @tags agents-controller
     * @name ListAgentCapabilitiesHandler
     * @summary A page of one agent's capabilities, as summaries (no schemas).
     * @request GET:/api/runtime/agents/{name}/capabilities
     */
    listAgentCapabilitiesHandler: (
      name: string,
      query?: {
        /** Text to match (as for agents). Ordered best match first, then by id. */
        q?: string;
        /**
         * Page size: default 50, at most 200.
         * @min 0
         */
        limit?: number;
        /** The `nextCursor` of the previous page, or a search group's. */
        cursor?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<AgentCapabilitiesPage, void>({
        path: `/api/runtime/agents/${name}/capabilities`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags agents-controller
     * @name GetCapabilityHandler
     * @summary Get a specific capability within an agent
     * @request GET:/api/runtime/agents/{name}/capabilities/{capability_id}
     */
    getCapabilityHandler: (
      name: string,
      capabilityId: string,
      params: RequestParams = {},
    ) =>
      this.request<any, void>({
        path: `/api/runtime/agents/${name}/capabilities/${capabilityId}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description This endpoint allows testing agents in isolation. Pass `?engine=components` to force the embedded wasmtime path or `?engine=legacy` to force the dispatcher image; the default `auto` routes to components when a WASM component is loaded for the agent.
     *
     * @tags agents-controller
     * @name TestAgentHandler
     * @summary Test an agent capability with given input
     * @request POST:/api/runtime/agents/{name}/capabilities/{capability_id}/test
     */
    testAgentHandler: (
      name: string,
      capabilityId: string,
      data: TestAgentRequest,
      query?: {
        /** Engine: auto | components | legacy (default: auto) */
        engine?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<TestAgentResponse, TestAgentErrorResponse>({
        path: `/api/runtime/agents/${name}/capabilities/${capabilityId}/test`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags agents-controller
     * @name GetAgentConnectionSchemaHandler
     * @summary Get connection schema for an agent (STUB)
     * @request GET:/api/runtime/agents/{name}/connection-schema
     */
    getAgentConnectionSchemaHandler: (
      name: string,
      params: RequestParams = {},
    ) =>
      this.request<any, void>({
        path: `/api/runtime/agents/${name}/connection-schema`,
        method: "GET",
        ...params,
      }),

    /**
     * No description
     *
     * @tags analytics-controller
     * @name GetSystemAnalyticsHandler
     * @summary Get system analytics including memory, disk space, and CPU information
     * @request GET:/api/runtime/analytics/system
     */
    getSystemAnalyticsHandler: (params: RequestParams = {}) =>
      this.request<SystemAnalyticsResponse, any>({
        path: `/api/runtime/analytics/system`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags api-keys-controller
     * @name ListApiKeys
     * @summary List all API keys for the authenticated tenant. Key hashes are never exposed.
     * @request GET:/api/runtime/api-keys
     * @secure
     */
    listApiKeys: (params: RequestParams = {}) =>
      this.request<ApiKey[], void>({
        path: `/api/runtime/api-keys`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags api-keys-controller
     * @name CreateApiKey
     * @summary Create a new API key for the authenticated tenant. The plaintext key is returned ONCE in the response — store it securely.
     * @request POST:/api/runtime/api-keys
     * @secure
     */
    createApiKey: (data: CreateApiKeyRequest, params: RequestParams = {}) =>
      this.request<CreateApiKeyResponse, void>({
        path: `/api/runtime/api-keys`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Unlike [`revoke_api_key`] (a caller revoking their *own* key, gated by ownership), this deactivates another user's keys, so it is gated on the caller's role. It is the durable counterpart to the live membership gate: the membership gate denies a removed user's key while the `member:{sub}` entry is absent; this flips `is_revoked` and writes the Valkey denylist so the keys stay dead regardless of membership-policy mode, and show as revoked in listings. smo-management (which observes removals) is the intended caller on a member-remove event; an Owner/Admin can also invoke it directly to off-board someone immediately. Inferring removal inside runtara (auto-revoking on a `NOT_A_MEMBER` lookup) is deliberately avoided — a transient Valkey miss during a membership rewrite would permanently kill a valid key — so revocation is only ever driven by this explicit, authorized action.
     *
     * @tags api-keys-controller
     * @name RevokeUserKeys
     * @summary Revoke **every** API key issued by a given user in this tenant — the authoritative action for deactivating a departing member's keys (SYN-939, §6.2). Owner/Admin only.
     * @request POST:/api/runtime/api-keys/users/{user_id}/revoke
     * @secure
     */
    revokeUserKeys: (userId: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/api-keys/users/${userId}/revoke`,
        method: "POST",
        secure: true,
        ...params,
      }),

    /**
     * No description
     *
     * @tags api-keys-controller
     * @name RevokeApiKey
     * @summary Revoke an API key. The key can no longer be used for authentication.
     * @request DELETE:/api/runtime/api-keys/{id}
     * @secure
     */
    revokeApiKey: (id: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/api-keys/${id}`,
        method: "DELETE",
        secure: true,
        ...params,
      }),

    /**
     * @description Answers each found capability under its agent (the agent as `GET /api/runtime/agents/{name}` answers it, with only the capabilities asked for), and lists apart those not found. Agents and capabilities are matched as the single lookups match them.
     *
     * @tags agents-controller
     * @name CapabilitySchemasHandler
     * @summary The full schemas of up to 100 capabilities at once.
     * @request POST:/api/runtime/capabilities/schemas
     */
    capabilitySchemasHandler: (
      data: CapabilitySchemasRequest,
      params: RequestParams = {},
    ) =>
      this.request<CapabilitySchemasResponse, void>({
        path: `/api/runtime/capabilities/schemas`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Each group is an agent's summary, its best `per_agent` matching capabilities, and a cursor for more of them (`GET /api/runtime/agents/{name}/capabilities?q=&cursor=`). Groups are ordered by their best match, then by agent id; `nextCursor` pages them. Ranking: an exact id or name, then a prefix, then a word prefix, then a substring of a name, then of a description; case- and diacritics-insensitive. An agent that matches by itself answers its capabilities as matches.
     *
     * @tags agents-controller
     * @name SearchCapabilitiesHandler
     * @summary Search capabilities across every agent, grouped by agent.
     * @request GET:/api/runtime/capabilities/search
     */
    searchCapabilitiesHandler: (
      query?: {
        /** Text to match (as for agents). */
        q?: string;
        /**
         * Groups (agents) per page: default 50, at most 200.
         * @min 0
         */
        limit?: number;
        /** The `nextCursor` of the previous page. */
        cursor?: string;
        /**
         * Capabilities per group: default 5, at most 50.
         * @min 0
         */
        per_agent?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<CapabilitySearchResponse, void>({
        path: `/api/runtime/capabilities/search`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name ListConnectionsHandler
     * @summary List all connections for a tenant SECURITY: Does NOT return connection_parameters field
     * @request GET:/api/runtime/connections
     */
    listConnectionsHandler: (
      query?: {
        /** Filter by integration ID (connection type identifier) */
        integrationId?: string;
        /** Filter by status (UNKNOWN, ACTIVE, REQUIRES_RECONNECTION, INVALID_CREDENTIALS, PENDING_CONFIRMATION) */
        status?: string;
        /** Include rate limit statistics for each connection */
        includeRateLimitStats?: boolean;
        /** Time interval for rate limit stats: 1h, 24h, 7d, 30d (default: 24h) */
        interval?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListConnectionsResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name CreateConnectionHandler
     * @summary Create a new connection
     * @request POST:/api/runtime/connections
     */
    createConnectionHandler: (
      data: CreateConnectionRequest,
      params: RequestParams = {},
    ) =>
      this.request<CreateConnectionResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the canonical list of authentication / credential types. Used by the frontend to populate auth type selectors when creating connections.
     *
     * @tags connections-controller
     * @name ListConnectionAuthTypesHandler
     * @summary List all connection auth types
     * @request GET:/api/runtime/connections/auth-types
     */
    listConnectionAuthTypesHandler: (params: RequestParams = {}) =>
      this.request<ListConnectionAuthTypesResponse, any>({
        path: `/api/runtime/connections/auth-types`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the canonical list of connection categories with display names and descriptions. Used by the frontend to populate category filters and grouping UI.
     *
     * @tags connections-controller
     * @name ListConnectionCategoriesHandler
     * @summary List all connection categories
     * @request GET:/api/runtime/connections/categories
     */
    listConnectionCategoriesHandler: (params: RequestParams = {}) =>
      this.request<ListConnectionCategoriesResponse, any>({
        path: `/api/runtime/connections/categories`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Takes the request that will create the connection, with `{"$entered": true}` in place of each secret and no `sealedSecrets`. Answers with seal's offer and the id the connection will have. The secrets are sealed under the offer as one JSON object of field name to value, and the same request is then saved with that envelope as `sealedSecrets` and the id as `connectionId`.
     *
     * @tags connections-controller
     * @name OfferForCreateHandler
     * @summary What to seal a new connection's secrets under
     * @request POST:/api/runtime/connections/offer
     */
    offerForCreateHandler: (
      data: CreateConnectionRequest,
      params: RequestParams = {},
    ) =>
      this.request<ConnectionOfferResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/offer`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Automatically searches for connections that match the operator using: - Direct match: connection_type = operatorName (case-insensitive) - Integration match: integration_id IN operator.integrationIds For example, "Shopify" operator finds connections with: - connection_type = "shopify" (direct Shopify connections) - integration_id = "shopify_access_token" (HTTP connections for Shopify) The operator's supported integration_ids are automatically looked up from the operator registry. SECURITY: Does NOT return connection_parameters field
     *
     * @tags connections-controller
     * @name GetConnectionsByOperatorHandler
     * @summary Get connections by operator name
     * @request GET:/api/runtime/connections/operator/{operatorName}
     */
    getConnectionsByOperatorHandler: (
      operatorName: string,
      query?: {
        /** Filter by status (UNKNOWN, ACTIVE, REQUIRES_RECONNECTION, INVALID_CREDENTIALS, PENDING_CONFIRMATION) */
        status?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListConnectionsResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/operator/${operatorName}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Returns all registered connection types with their parameter schemas. This endpoint is used by the frontend to dynamically generate connection forms.
     *
     * @tags connections-controller
     * @name ListConnectionTypesHandler
     * @summary List all available connection types
     * @request GET:/api/runtime/connections/types
     */
    listConnectionTypesHandler: (params: RequestParams = {}) =>
      this.request<ListConnectionTypesResponse, any>({
        path: `/api/runtime/connections/types`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the connection type schema for the given integration_id. This endpoint is used by the frontend to get the form schema for a specific connection type.
     *
     * @tags connections-controller
     * @name GetConnectionTypeHandler
     * @summary Get a specific connection type by integration_id
     * @request GET:/api/runtime/connections/types/{integration_id}
     */
    getConnectionTypeHandler: (
      integrationId: string,
      params: RequestParams = {},
    ) =>
      this.request<ConnectionTypeResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/types/${integrationId}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name GetConnectionHandler
     * @summary Get a single connection by ID SECURITY: Does NOT return connection_parameters field
     * @request GET:/api/runtime/connections/{id}
     */
    getConnectionHandler: (
      id: string,
      query?: {
        include?: string | null;
      },
      params: RequestParams = {},
    ) =>
      this.request<ConnectionResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name UpdateConnectionHandler
     * @summary Update a connection
     * @request PUT:/api/runtime/connections/{id}
     */
    updateConnectionHandler: (
      id: string,
      data: UpdateConnectionRequest,
      params: RequestParams = {},
    ) =>
      this.request<ConnectionResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name DeleteConnectionHandler
     * @summary Delete a connection
     * @request DELETE:/api/runtime/connections/{id}
     */
    deleteConnectionHandler: (id: string, params: RequestParams = {}) =>
      this.request<DeleteConnectionResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}`,
        method: "DELETE",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name GetConnectionMetadataHandler
     * @summary Resolve a connection to its non-secret runtime/editor descriptor.
     * @request GET:/api/runtime/connections/{id}/metadata
     */
    getConnectionMetadataHandler: (id: string, params: RequestParams = {}) =>
      this.request<ConnectionDescriptor, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/metadata`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description The frontend should open this URL in a popup window, in the same browser: the response sets a cookie, for this flow alone, that the callback needs. After user consent, the provider redirects to the connection's redirect URI.
     *
     * @tags connections-controller
     * @name AuthorizeHandler
     * @summary Generate an OAuth2 authorization URL for a connection.
     * @request GET:/api/runtime/connections/{id}/oauth/authorize
     */
    authorizeHandler: (id: string, params: RequestParams = {}) =>
      this.request<OAuthAuthorizeResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/oauth/authorize`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name ConfirmHandler
     * @summary Confirm the authorization a flow started without a browser obtained: the connection becomes usable. Only a member signed in to the console.
     * @request POST:/api/runtime/connections/{id}/oauth/confirm
     */
    confirmHandler: (
      id: string,
      data: OAuthPendingDecision,
      params: RequestParams = {},
    ) =>
      this.request<void, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/oauth/confirm`,
        method: "POST",
        body: data,
        type: "application/json",
        ...params,
      }),

    /**
     * @description Whoever opens the link authorizes at the provider; the connection then waits as `PENDING_CONFIRMATION`, unusable, until a member confirms it in the console within 15 minutes.
     *
     * @tags connections-controller
     * @name LinkHandler
     * @summary Start an OAuth2 flow without a browser, for an API client or an MCP tool to hand someone a link.
     * @request POST:/api/runtime/connections/{id}/oauth/link
     */
    linkHandler: (id: string, params: RequestParams = {}) =>
      this.request<OAuthLinkResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/oauth/link`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name PendingHandler
     * @summary What a connection's authorization waiting for confirmation connected, and who started it. No secrets.
     * @request GET:/api/runtime/connections/{id}/oauth/pending
     */
    pendingHandler: (id: string, params: RequestParams = {}) =>
      this.request<OAuthPendingResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/oauth/pending`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name RejectHandler
     * @summary Reject the authorization a flow started without a browser obtained: its tokens are dropped and revoked at the provider. Only a member signed in to the console.
     * @request POST:/api/runtime/connections/{id}/oauth/reject
     */
    rejectHandler: (
      id: string,
      data: OAuthPendingDecision,
      params: RequestParams = {},
    ) =>
      this.request<void, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/oauth/reject`,
        method: "POST",
        body: data,
        type: "application/json",
        ...params,
      }),

    /**
     * @description Takes the request that will update the connection, with `{"$entered": true}` in place of each secret and no `sealedSecrets`. The secrets are sealed under the offer as one JSON object of field name to value, and the same request is then saved with that envelope as `sealedSecrets`.
     *
     * @tags connections-controller
     * @name OfferForUpdateHandler
     * @summary What to seal the secrets an update enters under
     * @request POST:/api/runtime/connections/{id}/offer
     */
    offerForUpdateHandler: (
      id: string,
      data: UpdateConnectionRequest,
      params: RequestParams = {},
    ) =>
      this.request<ConnectionOfferResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/offer`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name GetConnectionOverviewHandler
     * @summary Get connection overview (R4 compat: connection summary + usedBy workflows)
     * @request GET:/api/runtime/connections/{id}/overview
     */
    getConnectionOverviewHandler: (id: string, params: RequestParams = {}) =>
      this.request<any, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/overview`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns historical rate limit events including requests, rate limited events, and retries for the specified connection. Data is retained for 30 days.
     *
     * @tags rate-limits-controller
     * @name GetConnectionRateLimitHistoryHandler
     * @summary Get rate limit history (timeline) for a connection
     * @request GET:/api/runtime/connections/{id}/rate-limit-history
     */
    getConnectionRateLimitHistoryHandler: (
      id: string,
      query?: {
        /**
         * Maximum events to return (default: 100, max: 1000)
         * @format int64
         */
        limit?: number;
        /**
         * Number of events to skip for pagination
         * @format int64
         */
        offset?: number;
        /** Filter by event type: request, rate_limited, retry */
        event_type?: string;
        /** Filter events after this ISO 8601 timestamp */
        from?: string;
        /** Filter events before this ISO 8601 timestamp */
        to?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<RateLimitHistoryResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/rate-limit-history`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Returns real-time rate limit state from Redis combined with configuration from PostgreSQL for the specified connection.
     *
     * @tags rate-limits-controller
     * @name GetConnectionRateLimitStatusHandler
     * @summary Get rate limit status for a single connection
     * @request GET:/api/runtime/connections/{id}/rate-limit-status
     */
    getConnectionRateLimitStatusHandler: (
      id: string,
      params: RequestParams = {},
    ) =>
      this.request<GetRateLimitStatusResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/rate-limit-status`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns aggregated event counts in time buckets (per-minute, hourly, or daily). Supports filtering by tag to see which agent/step generated the requests. Data is retained for 30 days.
     *
     * @tags rate-limits-controller
     * @name GetConnectionRateLimitTimelineHandler
     * @summary Get time-bucketed rate limit timeline for a connection
     * @request GET:/api/runtime/connections/{id}/rate-limit-timeline
     */
    getConnectionRateLimitTimelineHandler: (
      id: string,
      query?: {
        /** Start time (ISO 8601), defaults to 1 hour ago */
        startTime?: string;
        /** End time (ISO 8601), defaults to now */
        endTime?: string;
        /** Time granularity: minute, hourly, daily (default: minute) */
        granularity?: string;
        /** Filter by tag (e.g. agent name like 'shopify_graphql') */
        tag?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<RateLimitTimelineResponse, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/rate-limit-timeline`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags connections-controller
     * @name ResolveConnectionResourceHandler
     * @summary Enumerate a resource exposed by a tenant-owned connection.
     * @request POST:/api/runtime/connections/{id}/resources
     */
    resolveConnectionResourceHandler: (
      id: string,
      data: ConnectionResourceRequest,
      params: RequestParams = {},
    ) =>
      this.request<ConnectionResourcePage, ConnectionErrorResponse>({
        path: `/api/runtime/connections/${id}/resources`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name CreateDimension
     * @request POST:/api/runtime/dimensions
     * @secure
     */
    createDimension: (
      data: CreateDimensionRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseDimension, ErrorResponse>({
        path: `/api/runtime/dimensions`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description This endpoint provides immediate execution results without creating database records or checkpoints. Ideal for low-latency use cases. Accepts ANY HTTP method (GET, POST, PUT, DELETE, PATCH, etc.) Request data (method, URI, headers, body) is forwarded to the workflow as inputs. Always executes the latest version of the workflow. # Performance - First execution: ~50-100ms overhead + execution time - Cached executions: ~5-10ms overhead + execution time - Hard timeout: 30 seconds # Limitations - No execution history in database - No checkpoint/replay support - Not suitable for long-running workflows
     *
     * @tags Event Capture
     * @name CaptureHttpEventSync
     * @summary Execute a workflow synchronously with minimal latency
     * @request POST:/api/runtime/events/http-sync/{workflow_id}
     */
    captureHttpEventSync: (
      workflowId: string,
      data: string,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/events/http-sync/${workflowId}`,
        method: "POST",
        body: data,
        format: "json",
        ...params,
      }),

    /**
     * @description When a trigger is found for the given trigger_id: 1. Looks up the trigger in invocation_trigger table 2. Validates trigger is active 3. Commits a TriggerEvent plus admission reservation to the durable outbox 4. Returns instance_id for tracking Returns 404 if trigger is not found. Accepts ANY HTTP method (GET, POST, PUT, DELETE, PATCH, etc.) Body is optional and can be any content type including multipart/form-data
     *
     * @tags Event Capture
     * @name CaptureHttpEvent
     * @summary HTTP trigger execution endpoint
     * @request POST:/api/runtime/events/http/{trigger_id}/{action}
     */
    captureHttpEvent: (
      triggerId: string,
      action: string,
      data: string,
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/runtime/events/http/${triggerId}/${action}`,
        method: "POST",
        body: data,
        ...params,
      }),

    /**
     * No description
     *
     * @tags executions-controller
     * @name ListAllExecutionsHandler
     * @summary List all executions across all workflows with filtering, sorting, and pagination
     * @request GET:/api/runtime/executions
     */
    listAllExecutionsHandler: (
      query?: {
        /** View mode: omit for legacy `WorkflowInstanceDto` page, or `"summary"` for `RunSummary` page. */
        view?: string;
        /** Optional root/ancestor space scope (`SpaceService`). */
        spaceId?: string;
        /** Optional dimension branch cut within the space scope. */
        cut?: string;
        /**
         * Display status bucket filter when `view=summary`:
         * `all` (default), `failed`, `suspended`, `running`, `completed`, `cancelled`.
         */
        show?: string;
        /** Time range preset (`today`, `yesterday`, `7d`, `custom`; defaults to `today` when `view=summary`). */
        range?: string;
        /** Case-insensitive literal substring search across execution labels and metadata. */
        search?: string;
        /** Exact execution label (duplicates are returned). */
        runLabel?: string;
        /**
         * Only the children of this run: the executions its `control:start`
         * steps started.
         */
        parentInstanceId?: string;
        /**
         * Page number (0-based, default: 0)
         * @format int32
         */
        page?: number;
        /**
         * Page size (default: 20, max: 100)
         * @format int32
         */
        size?: number;
        /** Filter by workflow ID */
        workflowId?: string;
        /**
         * Filter by status. Comma-separated, lowercase; an execution matches if it
         * holds any one of them (queued, compiling, running, suspended, completed,
         * failed, timeout, cancelled).
         */
        status?: string;
        /**
         * Filter by created date - from (inclusive, ISO 8601)
         * @format date-time
         */
        createdFrom?: string;
        /**
         * Filter by created date - to (inclusive, ISO 8601)
         * @format date-time
         */
        createdTo?: string;
        /**
         * Filter by completed date - from (inclusive, ISO 8601)
         * @format date-time
         */
        completedFrom?: string;
        /**
         * Filter by completed date - to (inclusive, ISO 8601)
         * @format date-time
         */
        completedTo?: string;
        /** Sort by field (default: completedAt). Options: createdAt, completedAt, status, workflowId */
        sortBy?: string;
        /** Sort order (default: desc). Options: asc, desc */
        sortOrder?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListAllExecutionsResponse, any>({
        path: `/api/runtime/executions`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags executions-controller
     * @name QueryExecutionsHandler
     * @summary List executions filtered by published state (plus the GET listing's filters), optionally projecting selected state fields.
     * @request POST:/api/runtime/executions/query
     */
    queryExecutionsHandler: (
      data: QueryExecutionsRequest,
      params: RequestParams = {},
    ) =>
      this.request<ListAllExecutionsResponse, any>({
        path: `/api/runtime/executions/query`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags executions-controller
     * @name ExecutionSummaryHandler
     * @request POST:/api/runtime/executions/summary
     */
    executionSummaryHandler: (
      data: ExecutionSummaryRequest,
      params: RequestParams = {},
    ) =>
      this.request<ExecutionSummaryResponse, any>({
        path: `/api/runtime/executions/summary`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflows-controller
     * @name EvaluateExpressionHandler
     * @summary Evaluate one pure Runtara Lisp expression on the engine: compiled with no effects and run in a sandbox with limits on its fuel and memory. With `form`, the expression is a schema field's `:visible-when` or `:required-when` and reads the form's values. An expression that does not parse, fails or runs past its limits answers 200 with `success: false`.
     * @request POST:/api/runtime/expressions/evaluate
     */
    evaluateExpressionHandler: (
      data: EvaluateExpressionRequest,
      params: RequestParams = {},
    ) =>
      this.request<EvaluateExpressionResponse, void>({
        path: `/api/runtime/expressions/evaluate`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name AcceptInvitation
     * @request POST:/api/runtime/invitations/accept
     * @secure
     */
    acceptInvitation: (
      data: AcceptInvitationRequest,
      params: RequestParams = {},
    ) =>
      this.request<AcceptedInvitation, PlainErrorResponse>({
        path: `/api/runtime/invitations/accept`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-step-type-api
     * @name GetWorkflowStepTypesHandler
     * @summary Get all available workflow step types
     * @request GET:/api/runtime/metadata/workflow/step-types
     */
    getWorkflowStepTypesHandler: (params: RequestParams = {}) =>
      this.request<void, any>({
        path: `/api/runtime/metadata/workflow/step-types`,
        method: "GET",
        ...params,
      }),

    /**
     * No description
     *
     * @tags metrics-controller
     * @name GetTenantMetrics
     * @summary Get tenant-level metrics aggregated across all workflows (hourly)
     * @request GET:/api/runtime/metrics/tenant
     */
    getTenantMetrics: (
      query?: {
        /** Start time (ISO 8601), defaults to 24 hours ago */
        startTime?: string;
        /** End time (ISO 8601), defaults to now */
        endTime?: string;
        /** Bucket width: 'hourly', 'daily', or a <count><unit> width such as '1m', '6m', '24m', '2h' (default: hourly) */
        granularity?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<TenantMetricsResponse, MetricsResponse>({
        path: `/api/runtime/metrics/tenant`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags metrics-controller
     * @name GetWorkflowMetrics
     * @summary Get metrics for a specific workflow
     * @request GET:/api/runtime/metrics/workflows/{workflow_id}
     */
    getWorkflowMetrics: (
      workflowId: string,
      query?: {
        /** Start time (ISO 8601), defaults to 24h ago */
        startTime?: string;
        /** End time (ISO 8601), defaults to now */
        endTime?: string;
        /**
         * Specific version, or all versions if not specified
         * @format int32
         */
        version?: number;
        /** Time granularity: 'hourly' or 'daily' (default: daily) */
        granularity?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<WorkflowMetricsHourlyResponse, MetricsResponse>({
        path: `/api/runtime/metrics/workflows/${workflowId}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags metrics-controller
     * @name GetWorkflowStats
     * @summary Get overall statistics for a workflow (all time)
     * @request GET:/api/runtime/metrics/workflows/{workflow_id}/stats
     */
    getWorkflowStats: (
      workflowId: string,
      query?: {
        /**
         * Specific version, or all versions if not specified
         * @format int32
         */
        version?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<WorkflowStatsResponse, MetricsResponse>({
        path: `/api/runtime/metrics/workflows/${workflowId}/stats`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Creates a new instance of an object with type-validated properties. All values are validated against the schema definition including type checking, nullable constraints, and enum values. **Type Requirements:** - `string` - Provide string value - `integer` - Provide integer value (JavaScript number without decimals) - `decimal` - Provide number value (JavaScript number with decimals) - `boolean` - Provide boolean value (true/false) - `timestamp` - Provide ISO 8601 string (e.g., "2025-01-15T10:00:00Z") - `json` - Provide any JSON value (object, array, string, number, boolean, null) - `enum` - Provide string matching one of the allowed values
     *
     * @tags object-model
     * @name CreateInstance
     * @summary Create a new instance
     * @request POST:/api/runtime/object-model/instances
     * @secure
     */
    createInstance: (
      data: CreateInstanceRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<CreateInstanceResponse, any>({
        path: `/api/runtime/object-model/instances`,
        method: "POST",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name GetInstancesBySchemaName
     * @summary Get instances by schema name
     * @request GET:/api/runtime/object-model/instances/schema/name/{schema_name}
     */
    getInstancesBySchemaName: (
      schemaName: string,
      query?: {
        /**
         * Pagination offset (default: 0)
         * @format int64
         */
        offset?: number;
        /**
         * Pagination limit (default: 100)
         * @format int64
         */
        limit?: number;
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListInstancesResponse, any>({
        path: `/api/runtime/object-model/instances/schema/name/${schemaName}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name AggregateInstances
     * @summary Aggregate instances with GROUP BY for a specific schema.
     * @request POST:/api/runtime/object-model/instances/schema/{name}/aggregate
     */
    aggregateInstances: (
      name: string,
      data: AggregateRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<AggregateResponse, any>({
        path: `/api/runtime/object-model/instances/schema/${name}/aggregate`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Exports filtered and sorted instances from a schema as a CSV file. Supports column selection and all existing filter/sort capabilities.
     *
     * @tags api::handlers::csv_import_export
     * @name ExportCsv
     * @summary Export instances as CSV
     * @request POST:/api/runtime/object-model/instances/schema/{name}/export-csv
     */
    exportCsv: (
      name: string,
      data: CsvExportRequest,
      query?: {
        /** Optional connection ID */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/runtime/object-model/instances/schema/${name}/export-csv`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name FilterInstances
     * @summary Filter instances with condition-based queries for a specific schema
     * @request POST:/api/runtime/object-model/instances/schema/{name}/filter
     */
    filterInstances: (
      name: string,
      data: FilterRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<FilterInstancesResponse, any>({
        path: `/api/runtime/object-model/instances/schema/${name}/filter`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Imports CSV data into a schema with column mapping. Supports create (insert) and upsert modes. Accepts multipart/form-data or JSON with base64. Atomic: all rows validated first, none imported if any fail.
     *
     * @tags api::handlers::csv_import_export
     * @name ImportCsv
     * @summary Import CSV data
     * @request POST:/api/runtime/object-model/instances/schema/{name}/import-csv
     */
    importCsv: (
      name: string,
      query?: {
        /** Optional connection ID */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<CsvImportResponse, void>({
        path: `/api/runtime/object-model/instances/schema/${name}/import-csv`,
        method: "POST",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Parses CSV headers and sample rows, returns schema columns and auto-suggested column mappings. Accepts multipart/form-data or JSON with base64.
     *
     * @tags api::handlers::csv_import_export
     * @name ImportCsvPreview
     * @summary Preview CSV import
     * @request POST:/api/runtime/object-model/instances/schema/{name}/import-csv/preview
     */
    importCsvPreview: (
      name: string,
      query?: {
        /** Optional connection ID */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ImportPreviewResponse, void>({
        path: `/api/runtime/object-model/instances/schema/${name}/import-csv/preview`,
        method: "POST",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name GetInstancesBySchema
     * @summary Get instances by schema ID
     * @request GET:/api/runtime/object-model/instances/schema/{schema_id}
     */
    getInstancesBySchema: (
      schemaId: string,
      query?: {
        /**
         * Pagination offset (default: 0)
         * @format int64
         */
        offset?: number;
        /**
         * Pagination limit (default: 100)
         * @format int64
         */
        limit?: number;
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListInstancesResponse, any>({
        path: `/api/runtime/object-model/instances/schema/${schemaId}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Creates multiple instances in a single transaction. If any validation fails, no rows are inserted.
     *
     * @tags object-model
     * @name BulkCreateInstances
     * @summary Bulk create instances
     * @request POST:/api/runtime/object-model/instances/{schema_id}/bulk
     * @secure
     */
    bulkCreateInstances: (
      schemaId: string,
      data: BulkCreateRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<BulkCreateResponse, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/bulk`,
        method: "POST",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Soft deletes multiple instances in a single operation.
     *
     * @tags object-model
     * @name BulkDeleteInstances
     * @summary Bulk delete instances
     * @request DELETE:/api/runtime/object-model/instances/{schema_id}/bulk
     * @secure
     */
    bulkDeleteInstances: (
      schemaId: string,
      data: BulkDeleteRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<BulkDeleteResponse, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/bulk`,
        method: "DELETE",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Updates multiple instances in a single transaction. Supports two modes: `byCondition` applies the same properties to every row matching the condition; `byIds` applies per-row properties to each listed id.
     *
     * @tags object-model
     * @name BulkUpdateInstances
     * @summary Bulk update instances
     * @request PATCH:/api/runtime/object-model/instances/{schema_id}/bulk
     * @secure
     */
    bulkUpdateInstances: (
      schemaId: string,
      data: BulkUpdateRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<BulkUpdateResponse, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/bulk`,
        method: "PATCH",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Retrieves a specific instance by its ID. Requires the schema ID to locate the correct table.
     *
     * @tags object-model
     * @name GetInstanceById
     * @summary Get a single instance by ID
     * @request GET:/api/runtime/object-model/instances/{schema_id}/{instance_id}
     * @secure
     */
    getInstanceById: (
      schemaId: string,
      instanceId: string,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<GetInstanceResponse, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/${instanceId}`,
        method: "GET",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * @description Updates an existing instance with type-validated properties. Only provided fields are updated.
     *
     * @tags object-model
     * @name UpdateInstance
     * @summary Update an instance
     * @request PUT:/api/runtime/object-model/instances/{schema_id}/{instance_id}
     * @secure
     */
    updateInstance: (
      schemaId: string,
      instanceId: string,
      data: UpdateInstanceRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<UpdateInstanceResponse, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/${instanceId}`,
        method: "PUT",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Soft deletes an instance (sets deleted flag to true). The instance can be recovered.
     *
     * @tags object-model
     * @name DeleteInstance
     * @summary Delete an instance
     * @request DELETE:/api/runtime/object-model/instances/{schema_id}/{instance_id}
     * @secure
     */
    deleteInstance: (
      schemaId: string,
      instanceId: string,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/object-model/instances/${schemaId}/${instanceId}`,
        method: "DELETE",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name ListSchemas
     * @summary List all schemas with pagination
     * @request GET:/api/runtime/object-model/schemas
     */
    listSchemas: (
      query?: {
        /**
         * Pagination offset (default: 0)
         * @format int64
         */
        offset?: number;
        /**
         * Pagination limit (default: 100)
         * @format int64
         */
        limit?: number;
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListSchemasResponse, any>({
        path: `/api/runtime/object-model/schemas`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Creates a new object schema with typed columns and indexes. Each schema generates a dedicated PostgreSQL table in the object model database with automatic tenant isolation. **Supported Column Types:** - `string` - Unlimited text (TEXT) - `integer` - 64-bit integer (BIGINT) - `decimal` - Fixed-point decimal with precision/scale (NUMERIC) - `boolean` - True/false (BOOLEAN) - `timestamp` - UTC timestamp (TIMESTAMP WITH TIME ZONE) - `json` - Binary JSON (JSONB) - `enum` - String with allowed values (TEXT with CHECK constraint) **Auto-managed Columns:** Every table automatically includes: id, created_at, updated_at, deleted
     *
     * @tags object-model
     * @name CreateSchema
     * @summary Create a new schema
     * @request POST:/api/runtime/object-model/schemas
     * @secure
     */
    createSchema: (
      data: CreateSchemaRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<CreateSchemaResponse, any>({
        path: `/api/runtime/object-model/schemas`,
        method: "POST",
        query: query,
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name GetSchemaByName
     * @summary Get a schema by name
     * @request GET:/api/runtime/object-model/schemas/name/{name}
     */
    getSchemaByName: (
      name: string,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<GetSchemaResponse, any>({
        path: `/api/runtime/object-model/schemas/name/${name}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name GetSchemaById
     * @summary Get a schema by ID
     * @request GET:/api/runtime/object-model/schemas/{id}
     */
    getSchemaById: (
      id: string,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<GetSchemaResponse, any>({
        path: `/api/runtime/object-model/schemas/${id}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name UpdateSchema
     * @summary Update a schema
     * @request PUT:/api/runtime/object-model/schemas/{id}
     */
    updateSchema: (
      id: string,
      data: UpdateSchemaRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<UpdateSchemaResponse, any>({
        path: `/api/runtime/object-model/schemas/${id}`,
        method: "PUT",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name DeleteSchema
     * @summary Delete a schema
     * @request DELETE:/api/runtime/object-model/schemas/{id}
     */
    deleteSchema: (
      id: string,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/object-model/schemas/${id}`,
        method: "DELETE",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name GetSchemaOverview
     * @summary Get table overview (`GET /api/runtime/object-model/schemas/{id}/overview`, R4 compat).
     * @request GET:/api/runtime/object-model/schemas/{id}/overview
     */
    getSchemaOverview: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponseTableOverviewData, any>({
        path: `/api/runtime/object-model/schemas/${id}/overview`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name ExecuteSql
     * @summary Execute a positional SQL command and return rows affected.
     * @request POST:/api/runtime/object-model/sql/execute
     */
    executeSql: (
      data: SqlExecuteRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<SqlExecuteResponse, any>({
        path: `/api/runtime/object-model/sql/execute`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description SQL uses native Postgres / SQLx placeholders (`$1`, `$2`, ...). Parameters are bound in array order and result rows are validated against `resultSchema`.
     *
     * @tags object-model
     * @name QuerySql
     * @summary Execute a typed positional SQL query.
     * @request POST:/api/runtime/object-model/sql/query
     */
    querySql: (
      data: SqlQueryRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<SqlQueryResponse, any>({
        path: `/api/runtime/object-model/sql/query`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name QuerySqlOne
     * @summary Execute a typed positional SQL query that must return exactly one row.
     * @request POST:/api/runtime/object-model/sql/query-one
     */
    querySqlOne: (
      data: SqlQueryRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<SqlQueryOneResponse, any>({
        path: `/api/runtime/object-model/sql/query-one`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags object-model
     * @name QuerySqlRaw
     * @summary Execute a positional SQL query and return raw rows without result-schema validation.
     * @request POST:/api/runtime/object-model/sql/query-raw
     */
    querySqlRaw: (
      data: SqlRawQueryRequest,
      query?: {
        /** Optional connection ID for database selection */
        connectionId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<SqlQueryResponse, any>({
        path: `/api/runtime/object-model/sql/query-raw`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name OperationProcesses
     * @request GET:/api/runtime/operations/processes
     */
    operationProcesses: (params: RequestParams = {}) =>
      this.request<ApiResponseVecOperationProcess, any>({
        path: `/api/runtime/operations/processes`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name OperationQueues
     * @request GET:/api/runtime/operations/queues
     */
    operationQueues: (
      query?: {
        /** Decision inbox scope: 'me' or 'team' (when omitted, returns legacy queue list) */
        for?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseVecOperationQueue, any>({
        path: `/api/runtime/operations/queues`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name QueryOperationRequests
     * @request POST:/api/runtime/operations/requests/query
     */
    queryOperationRequests: (
      data: QueryOperationRequests,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseOperationRequestPage, any>({
        path: `/api/runtime/operations/requests/query`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name SubmitOperationRequestsBatch
     * @request POST:/api/runtime/operations/requests/submit-batch
     */
    submitOperationRequestsBatch: (
      data: SubmitBatchRequestDto,
      params: RequestParams = {},
    ) =>
      this.request<
        ApiResponseAnswerManyResultDto,
        InputSubmissionErrorResponse
      >({
        path: `/api/runtime/operations/requests/submit-batch`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name GetOperationRequest
     * @request GET:/api/runtime/operations/requests/{requestId}
     */
    getOperationRequest: (requestId: string, params: RequestParams = {}) =>
      this.request<ApiResponseDecisionDto, ErrorResponse>({
        path: `/api/runtime/operations/requests/${requestId}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name ListOperationViews
     * @request GET:/api/runtime/operations/views
     */
    listOperationViews: (params: RequestParams = {}) =>
      this.request<ApiResponseVecSavedOperationView, any>({
        path: `/api/runtime/operations/views`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name CreateOperationView
     * @request POST:/api/runtime/operations/views
     */
    createOperationView: (
      data: SaveOperationView,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSavedOperationView, void>({
        path: `/api/runtime/operations/views`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name UpdateOperationView
     * @request PUT:/api/runtime/operations/views/{id}
     */
    updateOperationView: (
      id: string,
      data: SaveOperationView,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSavedOperationView, void>({
        path: `/api/runtime/operations/views/${id}`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags operations-controller
     * @name DeleteOperationView
     * @request DELETE:/api/runtime/operations/views/{id}
     */
    deleteOperationView: (
      id: string,
      query: {
        /** @format int32 */
        revision: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/runtime/operations/views/${id}`,
        method: "DELETE",
        query: query,
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name GetPeople
     * @request GET:/api/runtime/people
     * @secure
     */
    getPeople: (params: RequestParams = {}) =>
      this.request<People, PlainErrorResponse>({
        path: `/api/runtime/people`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name CreateInvitations
     * @request POST:/api/runtime/people/invitations
     * @secure
     */
    createInvitations: (data: InviteRequest, params: RequestParams = {}) =>
      this.request<InviteResponse, PlainErrorResponse>({
        path: `/api/runtime/people/invitations`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name DeleteInvitation
     * @request DELETE:/api/runtime/people/invitations/{id}
     * @secure
     */
    deleteInvitation: (id: string, params: RequestParams = {}) =>
      this.request<void, PlainErrorResponse>({
        path: `/api/runtime/people/invitations/${id}`,
        method: "DELETE",
        secure: true,
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name LeaveWorkspace
     * @request POST:/api/runtime/people/leave
     * @secure
     */
    leaveWorkspace: (params: RequestParams = {}) =>
      this.request<void, PlainErrorResponse>({
        path: `/api/runtime/people/leave`,
        method: "POST",
        secure: true,
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name RemoveMember
     * @request DELETE:/api/runtime/people/{userId}
     * @secure
     */
    removeMember: (userId: string, params: RequestParams = {}) =>
      this.request<void, PlainErrorResponse>({
        path: `/api/runtime/people/${userId}`,
        method: "DELETE",
        secure: true,
        ...params,
      }),

    /**
     * No description
     *
     * @tags people-controller
     * @name SetMemberRole
     * @request PATCH:/api/runtime/people/{userId}
     * @secure
     */
    setMemberRole: (
      userId: string,
      data: SetRoleRequest,
      params: RequestParams = {},
    ) =>
      this.request<void, PlainErrorResponse>({
        path: `/api/runtime/people/${userId}`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        ...params,
      }),

    /**
     * @description Returns real-time rate limit state from Redis combined with configuration from PostgreSQL for all connections. Optionally includes aggregated period stats based on the interval parameter.
     *
     * @tags rate-limits-controller
     * @name ListRateLimitsHandler
     * @summary List rate limit status for all tenant connections
     * @request GET:/api/runtime/rate-limits
     */
    listRateLimitsHandler: (
      query?: {
        /** Time interval for aggregated stats: 1h, 24h, 7d, 30d (default: 24h) */
        interval?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListRateLimitsResponse, ConnectionErrorResponse>({
        path: `/api/runtime/rate-limits`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflows-controller
     * @name EvalReplHandler
     * @summary Evaluate a Runtara Lisp REPL expression, `(def ...)`, `(defn- ...)`, or inline workflow inside the tenant's isolated WASM sandbox with no durable run or approval persisted.
     * @request POST:/api/runtime/repl/eval
     */
    evalReplHandler: (data: ReplEvalRequest, params: RequestParams = {}) =>
      this.request<ReplEvalResponse, void>({
        path: `/api/runtime/repl/eval`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags runs
     * @name RunQueryHandler
     * @summary Query one workflow's runs: filter, group and aggregate them by run columns and by paths into their state, nested objects and arrays included.
     * @request POST:/api/runtime/runs/query
     */
    runQueryHandler: (data: RunQueryRequest, params: RequestParams = {}) =>
      this.request<ApiResponseRunQueryResultDto, ErrorResponse>({
        path: `/api/runtime/runs/query`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags runs
     * @name RunRemoveHandler
     * @summary Remove records of one workflow. Each label's record is gone from queries, `get-latest-run` and the label's history at once, and the next run started with the label begins a new record. Runs of the label already started, running or waiting for it, are not stopped: they run to their end, apart from the new record (`draining` counts them).
     * @request POST:/api/runtime/runs/remove
     */
    runRemoveHandler: (
      data: RemoveRecordsRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/runs/remove`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags runs
     * @name RunStateHandler
     * @summary The tenant's workflows, each with the state schema its runs keep: what to write `POST /api/runtime/runs/query` from.
     * @request GET:/api/runtime/runs/state
     */
    runStateHandler: (params: RequestParams = {}) =>
      this.request<ApiResponseVecWorkflowState, ErrorResponse>({
        path: `/api/runtime/runs/state`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags executions-controller
     * @name SearchHandler
     * @summary Search across spaces, workflows, and runs for global search (`GET /api/runtime/search?q=`).
     * @request GET:/api/runtime/search
     */
    searchHandler: (
      query?: {
        /** Search query string (empty returns empty buckets). */
        q?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSearchResponse, any>({
        path: `/api/runtime/search`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags signals
     * @name SubmitSignal
     * @summary Accept a response for an authorized managed request, or replay its receipt.
     * @request POST:/api/runtime/signals/{instanceId}
     */
    submitSignal: (
      instanceId: string,
      data: SubmitWorkflowActionRequest,
      params: RequestParams = {},
    ) =>
      this.request<
        ApiResponseWorkflowActionReceipt,
        InputSubmissionErrorResponse
      >({
        path: `/api/runtime/signals/${instanceId}`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name ListSpaces
     * @request GET:/api/runtime/spaces
     * @secure
     */
    listSpaces: (params: RequestParams = {}) =>
      this.request<ApiResponseSpacesResponse, ErrorResponse>({
        path: `/api/runtime/spaces`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name CreateSpace
     * @request POST:/api/runtime/spaces
     * @secure
     */
    createSpace: (data: CreateSpaceRequest, params: RequestParams = {}) =>
      this.request<ApiResponseSpace, ErrorResponse>({
        path: `/api/runtime/spaces`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name DeleteSpace
     * @request DELETE:/api/runtime/spaces/{spaceId}
     * @secure
     */
    deleteSpace: (
      spaceId: string,
      query?: {
        /** Count what would move, and change nothing. */
        dryRun?: boolean;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSpaceRemoval, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}`,
        method: "DELETE",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name UpdateSpace
     * @request PATCH:/api/runtime/spaces/{spaceId}
     * @secure
     */
    updateSpace: (
      spaceId: string,
      data: UpdateSpaceRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSpace, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name GetGroupingSuggestion
     * @request GET:/api/runtime/spaces/{spaceId}/grouping-suggestion
     * @secure
     */
    getGroupingSuggestion: (spaceId: string, params: RequestParams = {}) =>
      this.request<ApiResponseOptionGroupingSuggestion, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/grouping-suggestion`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name ApplyGrouping
     * @request POST:/api/runtime/spaces/{spaceId}/grouping:apply
     * @secure
     */
    applyGrouping: (
      spaceId: string,
      data: ApplyGroupingRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseApplyGroupingResponse, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/grouping:apply`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name DismissGrouping
     * @request POST:/api/runtime/spaces/{spaceId}/grouping:dismiss
     * @secure
     */
    dismissGrouping: (spaceId: string, params: RequestParams = {}) =>
      this.request<void, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/grouping:dismiss`,
        method: "POST",
        secure: true,
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name GetSpaceGroups
     * @request GET:/api/runtime/spaces/{spaceId}/groups
     * @secure
     */
    getSpaceGroups: (
      spaceId: string,
      query?: {
        by?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseGroupsResponse, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/groups`,
        method: "GET",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name GetSpaceOverview
     * @request GET:/api/runtime/spaces/{spaceId}/overview
     * @secure
     */
    getSpaceOverview: (
      spaceId: string,
      query?: {
        cut?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSpaceOverview, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/overview`,
        method: "GET",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name GetSpaceRollup
     * @request GET:/api/runtime/spaces/{spaceId}/rollup
     * @secure
     */
    getSpaceRollup: (
      spaceId: string,
      query?: {
        cut?: string;
        children?: boolean;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseRollupResponse, ErrorResponse>({
        path: `/api/runtime/spaces/${spaceId}/rollup`,
        method: "GET",
        query: query,
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags spaces-controller
     * @name BatchCreateSpaces
     * @request POST:/api/runtime/spaces:batch
     * @secure
     */
    batchCreateSpaces: (
      data: BatchCreateSpacesRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseBatchCreateSpacesResponse, ErrorResponse>({
        path: `/api/runtime/spaces:batch`,
        method: "POST",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the JSON Schema for the core DSL structure including: - Registered step types - Execution graph format - Data mapping DSL
     *
     * @tags Specifications
     * @name GetDslSpec
     * @summary Get the current DSL specification
     * @request GET:/api/runtime/specs/dsl
     */
    getDslSpec: (params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/specs/dsl`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Specifications
     * @name GetDslChangelog
     * @summary Get the DSL changelog
     * @request GET:/api/runtime/specs/dsl/changelog
     */
    getDslChangelog: (params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/specs/dsl/changelog`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns a list of all available step types with full JSON Schema for each. This is generated dynamically from static step metadata.
     *
     * @tags Specifications
     * @name ListStepTypes
     * @summary List all step types with their schemas
     * @request GET:/api/runtime/specs/dsl/steps
     */
    listStepTypes: (params: RequestParams = {}) =>
      this.request<void, any>({
        path: `/api/runtime/specs/dsl/steps`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the full JSON Schema for the specified step type.
     *
     * @tags Specifications
     * @name GetStepTypeSchema
     * @summary Get schema for a specific step type
     * @request GET:/api/runtime/specs/dsl/steps/{stepType}
     */
    getStepTypeSchema: (stepType: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/specs/dsl/steps/${stepType}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Currently only the embedded version is available.
     *
     * @tags Specifications
     * @name GetDslSpecVersion
     * @summary Get a specific version of the DSL spec
     * @request GET:/api/runtime/specs/dsl/{version}
     */
    getDslSpecVersion: (version: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/specs/dsl/${version}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Specifications
     * @name GetSpecVersions
     * @summary Get all available spec versions
     * @request GET:/api/runtime/specs/versions
     */
    getSpecVersions: (params: RequestParams = {}) =>
      this.request<void, any>({
        path: `/api/runtime/specs/versions`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns registry-backed metadata about available step types. No database or external dependencies - just static DSL metadata.
     *
     * @tags workflow-controller
     * @name ListStepTypesHandler
     * @summary List all supported step types
     * @request GET:/api/runtime/steps
     */
    listStepTypesHandler: (params: RequestParams = {}) =>
      this.request<ListStepTypesResponse, void>({
        path: `/api/runtime/steps`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name ListInvocationTriggers
     * @summary List all invocation triggers
     * @request GET:/api/runtime/triggers
     */
    listInvocationTriggers: (params: RequestParams = {}) =>
      this.request<ApiResponseVecInvocationTrigger, void>({
        path: `/api/runtime/triggers`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name CreateInvocationTrigger
     * @summary Create a new invocation trigger
     * @request POST:/api/runtime/triggers
     */
    createInvocationTrigger: (
      data: CreateInvocationTriggerRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseInvocationTrigger, void>({
        path: `/api/runtime/triggers`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name GetInvocationTrigger
     * @summary Get a single invocation trigger by ID
     * @request GET:/api/runtime/triggers/{id}
     */
    getInvocationTrigger: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponseInvocationTrigger, void>({
        path: `/api/runtime/triggers/${id}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name UpdateInvocationTrigger
     * @summary Update an invocation trigger by ID
     * @request PUT:/api/runtime/triggers/{id}
     */
    updateInvocationTrigger: (
      id: string,
      data: UpdateInvocationTriggerRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseInvocationTrigger, void>({
        path: `/api/runtime/triggers/${id}`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name DeleteInvocationTrigger
     * @summary Delete an invocation trigger by ID
     * @request DELETE:/api/runtime/triggers/{id}
     */
    deleteInvocationTrigger: (id: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/triggers/${id}`,
        method: "DELETE",
        ...params,
      }),

    /**
     * @description The address is the trigger's id, so the start gets a new id; the old address stops working at once. Its settings, workflow and webhook check stay as they were. Runs it started before keep naming the old id.
     *
     * @tags Invocation Triggers
     * @name ReplaceTriggerAddress
     * @summary Give a request start a new address (`POST /api/runtime/triggers/{id}/address`).
     * @request POST:/api/runtime/triggers/{id}/address
     */
    replaceTriggerAddress: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponseInvocationTrigger, void>({
        path: `/api/runtime/triggers/${id}/address`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name SampleInvocationTrigger
     * @summary Send a synthetic sample event for a pending trigger (`POST /api/runtime/triggers/{id}/sample`).
     * @request POST:/api/runtime/triggers/{id}/sample
     */
    sampleInvocationTrigger: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponsePendingStart, void>({
        path: `/api/runtime/triggers/${id}/sample`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Invocation Triggers
     * @name CreateWorkflowFromTrigger
     * @summary Create a workflow from a received start trigger (`POST /api/runtime/triggers/{id}/workflow`).
     * @request POST:/api/runtime/triggers/{id}/workflow
     */
    createWorkflowFromTrigger: (
      id: string,
      data: CreateWorkflowFromTriggerRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowFromTriggerResponse, void>({
        path: `/api/runtime/triggers/${id}/workflow`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ListWorkflowsHandler
     * @summary List all workflows for a tenant with pagination and optional folder filtering
     * @request GET:/api/runtime/workflows
     */
    listWorkflowsHandler: (
      query: {
        /**
         * Page number (0-based, default: 0)
         * @format int32
         */
        page?: number;
        /**
         * Page size (default: 20, max: 100)
         * @format int32
         */
        pageSize?: number;
        /** Filter by folder path (e.g., '/Sales/'). If not provided, returns all workflows. */
        path?: string;
        /** If true and path is provided, includes workflows in subfolders (default: false) */
        recursive: boolean;
        /** Search workflows by name (case-insensitive substring match) */
        search?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponsePageWorkflowDto, any>({
        path: `/api/runtime/workflows`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name CreateWorkflowHandler
     * @summary Create a new workflow with auto-generated ID
     * @request POST:/api/runtime/workflows/create
     */
    createWorkflowHandler: (
      data: CreateWorkflowRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowDto, any>({
        path: `/api/runtime/workflows/create`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name DryRunHandler
     * @summary Dry-run a workflow: compiled as deploy would compile it, every effect answered by `mocks`, nothing durable written.
     * @request POST:/api/runtime/workflows/dry-run
     */
    dryRunHandler: (data: DryRunRequest, params: RequestParams = {}) =>
      this.request<DryRunResponse, any>({
        path: `/api/runtime/workflows/dry-run`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name DryRunPrepareHandler
     * @summary Every effect a dry run of the workflow must answer, in source order, with a mock skeleton to fill in. Static: nothing runs.
     * @request POST:/api/runtime/workflows/dry-run/prepare
     */
    dryRunPrepareHandler: (
      data: DryRunPrepareRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/dry-run/prepare`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ListFoldersHandler
     * @summary List all folders (distinct paths) for a tenant
     * @request GET:/api/runtime/workflows/folders
     */
    listFoldersHandler: (params: RequestParams = {}) =>
      this.request<FoldersResponse, any>({
        path: `/api/runtime/workflows/folders`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Authorization: gated by `workflow:folder_rename` (see `permission_for`), which is Owner/Admin only. This is a tenant-wide bulk op — it rewrites the `path` of every workflow under the prefix, other members' included — so it is deliberately kept off the Member-`Allow` `workflow:update` permission. The route gate is the whole control; no per-resource ownership check applies (the op spans many resources with different owners by design).
     *
     * @tags workflow-controller
     * @name RenameFolderHandler
     * @summary Rename a folder (updates all workflows with matching path prefix).
     * @request PUT:/api/runtime/workflows/folders/rename
     */
    renameFolderHandler: (
      data: RenameFolderRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseRenameFolderResponse, any>({
        path: `/api/runtime/workflows/folders/rename`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Validates the execution graph with the checks saving it applies: the runtara-workflows validation with the embedded child workflows it references (loaded from the database) and the tenant's published workflow-agents (read from its staging directory), the existence of the connections it pins, and the definition limits. Pass `workflowId` when validating a saved workflow's graph, so that a child embedding that workflow is checked against this graph, as on save.
     *
     * @tags workflow-controller
     * @name ValidateGraphHandler
     * @summary Validate graph structure
     * @request POST:/api/runtime/workflows/graph/validate
     */
    validateGraphHandler: (
      data: any,
      query?: {
        /** Id of the workflow whose graph this is */
        workflowId?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/runtime/workflows/graph/validate`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name GetExecutionMetricsHandler
     * @summary Get execution results for a workflow instance
     * @request GET:/api/runtime/workflows/instances/{instance_id}
     */
    getExecutionMetricsHandler: (
      instanceId: string,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowInstanceDto, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description A waiting run (parked on a timer, a signal or a restart) pauses immediately: `data.outcome` is `applied` and no timer or signal resumes it until an explicit resume. A running run pauses at its next checkpoint (`requested`). An already paused run is `unchanged`.
     *
     * @tags workflow-controller
     * @name PauseInstanceHandler
     * @summary Pause a workflow instance
     * @request POST:/api/runtime/workflows/instances/{instance_id}/pause
     */
    pauseInstanceHandler: (instanceId: string, params: RequestParams = {}) =>
      this.request<ApiResponseInstanceCommandOutcomeDto, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/pause`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ReplayInstanceHandler
     * @summary Replay a workflow instance with the same inputs
     * @request POST:/api/runtime/workflows/instances/{instance_id}/replay
     */
    replayInstanceHandler: (instanceId: string, params: RequestParams = {}) =>
      this.request<ApiResponseReplayInstanceResponse, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/replay`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * @description Relaunches a suspended instance from its last checkpoint (`data.outcome` `applied`). Failed, cancelled and completed runs are not resumable (400 `Instance not resumable`); use replay to run them again.
     *
     * @tags workflow-controller
     * @name ResumeInstanceHandler
     * @summary Resume a paused workflow instance
     * @request POST:/api/runtime/workflows/instances/{instance_id}/resume
     */
    resumeInstanceHandler: (instanceId: string, params: RequestParams = {}) =>
      this.request<ApiResponseInstanceCommandOutcomeDto, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/resume`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name RetryInstanceHandler
     * @summary Retry a failed workflow instance from a specific 1-based step number.
     * @request POST:/api/runtime/workflows/instances/{instance_id}/retry
     */
    retryInstanceHandler: (
      instanceId: string,
      data: RetryInstanceRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowInstanceDto, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/retry`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Note: This endpoint is currently not implemented as execution event data is stored in runtara-environment and requires querying the environment.
     *
     * @tags workflow-controller
     * @name GetStepSubinstancesHandler
     * @summary Get step subinstances (execution events) for a specific step
     * @request GET:/api/runtime/workflows/instances/{instance_id}/steps/{step_id}/subinstances
     */
    getStepSubinstancesHandler: (
      instanceId: string,
      stepId: string,
      params: RequestParams = {},
    ) =>
      this.request<any, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/steps/${stepId}/subinstances`,
        method: "GET",
        ...params,
      }),

    /**
     * @description `data.outcome` is `applied` when the run ended at once (a parked or queued run), `requested` when a running run stops cooperatively (forced after 5 s), and `already_terminal` when it had already finished.
     *
     * @tags workflow-controller
     * @name StopInstanceHandler
     * @summary Stop a running workflow instance
     * @request POST:/api/runtime/workflows/instances/{instance_id}/stop
     */
    stopInstanceHandler: (instanceId: string, params: RequestParams = {}) =>
      this.request<ApiResponseInstanceCommandOutcomeDto, ErrorResponse>({
        path: `/api/runtime/workflows/instances/${instanceId}/stop`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name SearchWorkflowSourceHandler
     * @summary Search the text of the tenant's workflow sources.
     * @request GET:/api/runtime/workflows/source/search
     */
    searchWorkflowSourceHandler: (
      query: {
        /** Text to find (literal unless `regex`). */
        pattern: string;
        /** Treat `pattern` as a regular expression. */
        regex?: boolean;
        /** Comma-separated workflow ids to search (default: all). */
        workflowIds?: string | null;
        /** Only workflows in this folder (or below it). */
        folder?: string | null;
        /** `latest` (default) or `current`. */
        version?: string | null;
        /**
         * Lines of context before and after each match (default 0, at most 10).
         * @min 0
         */
        context?: number | null;
        /**
         * Most matching lines to return (default 100, at most 500).
         * @min 0
         */
        limit?: number | null;
      },
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/source/search`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name GetWorkflowHandler
     * @summary Get a specific workflow by ID and optional version
     * @request GET:/api/runtime/workflows/{id}
     */
    getWorkflowHandler: (
      id: string,
      query?: {
        /**
         * Version number (defaults to latest)
         * @format int32
         */
        versionNumber?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowDto, any>({
        path: `/api/runtime/workflows/${id}`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name CloneWorkflowHandler
     * @summary Clone a workflow with all its versions
     * @request POST:/api/runtime/workflows/{id}/clone
     */
    cloneWorkflowHandler: (
      id: string,
      data: CloneWorkflowRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/clone`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Each with its title, what its client keeps about it, whether a run carries it, and the last thing said in it, shortened. A page says where the next begins (`next`): ask again with it as `cursor`.
     *
     * @tags Conversations
     * @name ListConversations
     * @summary A workflow's conversations, most recently active first.
     * @request GET:/api/runtime/workflows/{id}/conversations
     */
    listConversations: (
      id: string,
      query?: {
        /** Only keys that begin with this */
        prefix?: string;
        /** A page's `next` */
        cursor?: string;
        /**
         * At most this many, up to 200 (50 unless given)
         * @format int32
         * @min 0
         */
        limit?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseConversationList, void>({
        path: `/api/runtime/workflows/${id}/conversations`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Conversations
     * @name GetConversation
     * @summary A conversation as it stands: its active run, what that run waits for, and how many messages wait their turn.
     * @request GET:/api/runtime/workflows/{id}/conversations/{key}
     */
    getConversation: (id: string, key: string, params: RequestParams = {}) =>
      this.request<ApiResponseConversationState, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description The key is the client's: the same key always reaches the same conversation. `replyWorkflowId` sets the workflow started with each reply and each "waiting for input"; `null` removes it; left out, it is kept.
     *
     * @tags Conversations
     * @name OpenConversation
     * @summary Open the conversation a key names with a workflow, or find it.
     * @request PUT:/api/runtime/workflows/{id}/conversations/{key}
     */
    openConversation: (
      id: string,
      key: string,
      data: OpenConversation,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseConversationState, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags Conversations
     * @name DeleteConversation
     * @summary Delete a conversation and what was said in it.
     * @request DELETE:/api/runtime/workflows/{id}/conversations/{key}
     */
    deleteConversation: (id: string, key: string, params: RequestParams = {}) =>
      this.request<void, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}`,
        method: "DELETE",
        ...params,
      }),

    /**
     * @description Events are numbered (`seq`) and kept: read on with `after`. **As a stream.** With `Accept: text/event-stream` this is server-sent events, each `id: <seq>`, `event: <kind>`, `data: <the event>`. It sends what is kept after `after` (or `Last-Event-ID`), then `caught_up`, then each event as it is said: nothing is polled for. `caught_up` is not kept and has no id. The stream tells the client when to connect again (`retry`), sends a comment while nothing is said so that no proxy closes it, and ends after ten minutes: connect again with `Last-Event-ID` and nothing is missed. A browser's `EventSource` cannot send an `Authorization` header; read it with `fetch`. A tenant holds a bounded number of streams open (`429 CONVERSATION_STREAMS_FULL` past it). **Replies as they are written.** A stream that asks for every kind, or names `reply_delta`, is sent the pieces of a reply as the run writes them (`reply_delta`: `replyId`, `offset`, `text`). They are not kept and have no id; the `reply` with the same `replyId` carries the whole of it. **Reading back.** `order=desc` reads from the newest, and `before=<seq>` reads on from there, newest first: how a UI shows the last screen and loads more as its user scrolls up. `kinds` names the kinds wanted, separated by commas (`message,reply` for what was said and none of a run's working); it holds for a stream too. **As one request.** Without that header, `wait` holds the request that many seconds (25 at most) for an event when there is none: answered at once if there is something, when there is, or empty when the time is up. For a client that makes one request at a time.
     *
     * @tags Conversations
     * @name ConversationEvents
     * @summary What a conversation has for its user: replies, that it waits for input, what its run is doing, and when a run starts and ends.
     * @request GET:/api/runtime/workflows/{id}/conversations/{key}/events
     */
    conversationEvents: (
      id: string,
      key: string,
      query?: {
        /**
         * Read on from this event
         * @format int64
         */
        after?: number;
        /**
         * At most this many, up to 500
         * @format int32
         * @min 0
         */
        limit?: number;
        /**
         * Without a stream: wait this many seconds for an event, up to 25
         * @format int32
         * @min 0
         */
        wait?: number;
        /**
         * Read back: the events before this one, newest first
         * @format int64
         */
        before?: number;
        /** `desc` for newest first */
        order?: string;
        /** Only these kinds, separated by commas */
        kinds?: string;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseVecConversationEvent, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}/events`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description With no active run the message starts one. If the run waits for input the message answers it. If the run is busy the message waits its turn; a conversation holds a bounded number of them and refuses one past it with `429 CONVERSATION_QUEUE_FULL`. The same `id` again is the same message: nothing is done twice, and `duplicate` says so. With `wait`, the answer waits that many seconds for the message's turn to be over (the run waits to be told something, or ended, or the message failed) and carries the turn's events in `turn`, with `settled` false if the time ran out first. One request is then a whole exchange.
     *
     * @tags Conversations
     * @name SendMessage
     * @summary Send a message into a conversation, at any time.
     * @request POST:/api/runtime/workflows/{id}/conversations/{key}/messages
     */
    sendMessage: (
      id: string,
      key: string,
      data: Message,
      query?: {
        /**
         * Wait this many seconds for the message's turn, up to 120
         * @format int32
         * @min 0
         */
        wait?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseSent, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}/messages`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description As stopping a run does: it ends when it has, and the conversation says so then (`run_ended`, with `status: stopped`). With no run, nothing is stopped and that is not an error.
     *
     * @tags Conversations
     * @name StopConversation
     * @summary Stop the run that carries a conversation.
     * @request POST:/api/runtime/workflows/{id}/conversations/{key}/stop
     */
    stopConversation: (
      id: string,
      key: string,
      data: StopConversation,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseStopped, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}/stop`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description The token acts as the caller who makes it, held to reading and sending in this conversation and nothing else, until it expires (`ttlSeconds`, an hour unless given, a day at most). Every message sent with it is from `sender`, which the page cannot change. It is handed over once; present it as `Authorization: Bearer <token>` to this conversation's state, messages, events (a stream too) and stop. A token makes no tokens.
     *
     * @tags Conversations
     * @name IssueConversationToken
     * @summary Make a credential for one conversation, for a page that talks to the workflow for its end user.
     * @request POST:/api/runtime/workflows/{id}/conversations/{key}/token
     */
    issueConversationToken: (
      id: string,
      key: string,
      data: IssueToken,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseIssuedToken, void>({
        path: `/api/runtime/workflows/${id}/conversations/${key}/token`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name DeleteWorkflowHandler
     * @summary Delete a workflow and all its versions (soft delete)
     * @request POST:/api/runtime/workflows/{id}/delete
     */
    deleteWorkflowHandler: (id: string, params: RequestParams = {}) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/delete`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ExecuteWorkflowHandler
     * @summary Execute a workflow by scheduling it with inputs (defaults to active version)
     * @request POST:/api/runtime/workflows/{id}/execute
     */
    executeWorkflowHandler: (
      id: string,
      data: ExecuteWorkflowRequest,
      query?: {
        /**
         * Specific version to execute (defaults to current)
         * @format int32
         */
        version?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ExecuteWorkflowResponse, ErrorResponse>({
        path: `/api/runtime/workflows/${id}/execute`,
        method: "POST",
        query: query,
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * @description Authorization: gated by `workflow:update` (see `permission_for`). For Member that is tenant-wide `Allow` (collaborative editing — workflows are versioned), so no per-resource ownership check is needed here; move is consistently permitted for anyone who may update. If `workflow:update` is ever narrowed back to `Own` for Member, this handler must extract the caller and call `require_ownership` (as `update`/`delete` do) — otherwise it fails open.
     *
     * @tags workflow-controller
     * @name MoveWorkflowHandler
     * @summary Move a workflow to a different folder.
     * @request PUT:/api/runtime/workflows/{id}/move
     */
    moveWorkflowHandler: (
      id: string,
      data: MoveWorkflowRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseMoveWorkflowResponse, any>({
        path: `/api/runtime/workflows/${id}/move`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name GetWorkflowOverviewHandler
     * @summary Get workflow overview (`GET /api/runtime/workflows/{id}/overview`, R4 compat)
     * @request GET:/api/runtime/workflows/{id}/overview
     */
    getWorkflowOverviewHandler: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponseWorkflowOverviewData, any>({
        path: `/api/runtime/workflows/${id}/overview`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Authorization: gated by `workflow:update`, as moving a workflow between folders is (see `move_workflow_handler` on why no ownership check applies).
     *
     * @tags workflow-controller
     * @name UpdateWorkflowPlacementHandler
     * @summary Change a workflow's space and/or tags, validated as creating one validates them. Answers the workflow's summary, and publishes `workflow.changed` to the spaces it left and joined.
     * @request PATCH:/api/runtime/workflows/{id}/placement
     */
    updateWorkflowPlacementHandler: (
      id: string,
      data: UpdateWorkflowPlacementRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/placement`,
        method: "PATCH",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name PublishWorkflowAgentHandler
     * @summary Publish a workflow AS an agent: compile the current (or latest) version with the PublishedAgent ABI, synthesize catalog metadata from its input/output schemas, and stage both into the tenant's workflow-agent dir. Any parent workflow can then target it as `agentId: <slug>, capabilityId: "run"`.
     * @request POST:/api/runtime/workflows/{id}/publish-agent
     */
    publishWorkflowAgentHandler: (id: string, params: RequestParams = {}) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/publish-agent`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ScheduleWorkflowHandler
     * @summary Schedule a workflow execution (placeholder - not implemented)
     * @request POST:/api/runtime/workflows/{id}/schedule
     */
    scheduleWorkflowHandler: (
      id: string,
      data: any,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/schedule`,
        method: "POST",
        body: data,
        type: "application/json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name UpdateWorkflowSlugHandler
     * @summary Update a workflow's slug — the stable capability id a workflow-as-agent exports. Identity-level write (never rides the graph-JSON path); always allowed — a parent that composed `agent-<oldslug>` keeps that pin until it recompiles.
     * @request PUT:/api/runtime/workflows/{id}/slug
     */
    updateWorkflowSlugHandler: (
      id: string,
      data: UpdateWorkflowSlugRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/slug`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ReadWorkflowSourceHandler
     * @summary Read a version's Lisp source, with its checksum and where it stands.
     * @request GET:/api/runtime/workflows/{id}/source
     */
    readWorkflowSourceHandler: (
      id: string,
      query?: {
        /**
         * Version to read; the latest when absent.
         * @format int32
         */
        version?: number | null;
        /** Also return the layout sidecar's content (`layoutSidecarJson`). */
        includeSidecar?: boolean;
      },
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/source`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name SaveWorkflowSourceHandler
     * @summary Save a workflow's source: a new version when the latest is the current one, else the latest in place. The source must validate; `base` must match the version written (else `409 source_conflict` with the current source).
     * @request PUT:/api/runtime/workflows/{id}/source
     */
    saveWorkflowSourceHandler: (
      id: string,
      data: SaveSourceRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/source`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name UnpublishWorkflowAgentHandler
     * @summary Unpublish a workflow-agent: take the workflow's published agent out of the tenant's catalog, so no workflow can be compiled with it any more. The workflow stays, with its slug; parents that already composed the agent keep their copy, as when the workflow is deleted. Unpublishing what is not published does nothing.
     * @request POST:/api/runtime/workflows/{id}/unpublish-agent
     */
    unpublishWorkflowAgentHandler: (id: string, params: RequestParams = {}) =>
      this.request<any, any>({
        path: `/api/runtime/workflows/${id}/unpublish-agent`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name UpdateWorkflowHandler
     * @summary Update a workflow by creating a new version
     * @request POST:/api/runtime/workflows/{id}/update
     */
    updateWorkflowHandler: (
      id: string,
      data: UpdateWorkflowRequest,
      params: RequestParams = {},
    ) =>
      this.request<any, WorkflowValidationErrorResponse>({
        path: `/api/runtime/workflows/${id}/update`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ValidateMappingsHandler
     * @summary Validate workflow mappings without full compilation Returns validation issues (errors and warnings) for reference paths, types, and connections
     * @request POST:/api/runtime/workflows/{id}/validate-mappings
     */
    validateMappingsHandler: (
      id: string,
      query?: {
        /**
         * Version number (defaults to latest)
         * @format int32
         */
        versionNumber?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ValidateMappingsResponse, ErrorResponse>({
        path: `/api/runtime/workflows/${id}/validate-mappings`,
        method: "POST",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ListWorkflowVersionsHandler
     * @summary Get all versions of a specific workflow
     * @request GET:/api/runtime/workflows/{id}/versions
     */
    listWorkflowVersionsHandler: (id: string, params: RequestParams = {}) =>
      this.request<ApiResponseVecWorkflowVersionInfoDto, any>({
        path: `/api/runtime/workflows/${id}/versions`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name CompilationProgressHandler
     * @summary Get current compilation progress for a workflow version. Reads Redis for intermediate state (queued, preparing, generating, building, composing, registering); falls through to the DB for terminal state (success or failed); returns `unknown` if neither has it. Designed for polling (~1s) from the frontend save flow.
     * @request GET:/api/runtime/workflows/{id}/versions/{version}/compilation-progress
     */
    compilationProgressHandler: (
      id: string,
      version: number,
      params: RequestParams = {},
    ) =>
      this.request<CompilationProgressResponse, ErrorResponse>({
        path: `/api/runtime/workflows/${id}/versions/${version}/compilation-progress`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name CompileWorkflowHandler
     * @summary Compile a specific workflow by tenant ID, workflow ID, and version
     * @request POST:/api/runtime/workflows/{id}/versions/{version}/compile
     */
    compileWorkflowHandler: (
      workflowId: string,
      version: string,
      id: string,
      params: RequestParams = {},
    ) =>
      this.request<CompileWorkflowResponse, ErrorResponse>({
        path: `/api/runtime/workflows/${id}/versions/${version}/compile`,
        method: "POST",
        format: "json",
        ...params,
      }),

    /**
     * @description Returns the input schema, output schema, state schema, and variables from the execution graph of a specific workflow version.
     *
     * @tags workflow-controller
     * @name GetVersionSchemasHandler
     * @summary Get schemas for a specific workflow version
     * @request GET:/api/runtime/workflows/{id}/versions/{version}/schemas
     */
    getVersionSchemasHandler: (
      id: string,
      version: number,
      params: RequestParams = {},
    ) =>
      this.request<VersionSchemasResponse, void>({
        path: `/api/runtime/workflows/${id}/versions/${version}/schemas`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ToggleTrackEventsHandler
     * @summary Toggle step-event tracking for a specific workflow version
     * @request PUT:/api/runtime/workflows/{id}/versions/{version}/track-events
     */
    toggleTrackEventsHandler: (
      id: string,
      version: number,
      data: UpdateTrackEventsRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowDto, any>({
        path: `/api/runtime/workflows/${id}/versions/${version}/track-events`,
        method: "PUT",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags actions
     * @name ListWorkflowOpenActions
     * @request GET:/api/runtime/workflows/{workflowId}/actions
     */
    listWorkflowOpenActions: (
      workflowId: string,
      query?: {
        /** @format int32 */
        page?: number | null;
        /** @format int32 */
        size?: number | null;
      },
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkflowRuntimeActionPage, void>({
        path: `/api/runtime/workflows/${workflowId}/actions`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags actions
     * @name ListWorkflowInstanceOpenActions
     * @request GET:/api/runtime/workflows/{workflowId}/instances/{instanceId}/actions
     */
    listWorkflowInstanceOpenActions: (
      workflowId: string,
      instanceId: string,
      params: RequestParams = {},
    ) =>
      this.request<void, void>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/actions`,
        method: "GET",
        ...params,
      }),

    /**
     * No description
     *
     * @tags actions
     * @name SubmitWorkflowAction
     * @request POST:/api/runtime/workflows/{workflowId}/instances/{instanceId}/actions/{actionId}/submit
     */
    submitWorkflowAction: (
      workflowId: string,
      instanceId: string,
      actionId: string,
      data: SubmitWorkflowActionRequest,
      params: RequestParams = {},
    ) =>
      this.request<
        ApiResponseWorkflowActionReceipt,
        InputSubmissionErrorResponse
      >({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/actions/${actionId}/submit`,
        method: "POST",
        body: data,
        type: "application/json",
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags step-events
     * @name GetPendingInput
     * @summary Get authoritative pending requests, including suspended waits.
     * @request GET:/api/runtime/workflows/{workflowId}/instances/{instanceId}/pending-input
     */
    getPendingInput: (
      workflowId: string,
      instanceId: string,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponsePendingInputPage, void>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/pending-input`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description GET /api/runtime/workflows/{workflow_id}/instances/{instance_id}/step-events Retrieves debug step events from runtara-environment. The workflow must be compiled with track_events enabled for events to be recorded.
     *
     * @tags workflow-controller
     * @name GetStepEvents
     * @summary Handler to get step events for a workflow execution
     * @request GET:/api/runtime/workflows/{workflowId}/instances/{instanceId}/step-events
     */
    getStepEvents: (
      workflowId: string,
      instanceId: string,
      query?: {
        /** Filter by event type (e.g., "custom", "started", "completed") */
        eventType?: string | null;
        /** Filter by subtype (e.g., "step_debug_start", "step_debug_end", "workflow_log") */
        subtype?: string | null;
        /**
         * Limit number of results (default: 100, max: 1000)
         * @format int32
         * @min 0
         */
        limit?: number | null;
        /**
         * Pagination offset
         * @format int32
         * @min 0
         */
        offset?: number | null;
        /**
         * Filter events created after this timestamp (ISO 8601 format)
         * @format date-time
         */
        createdAfter?: string | null;
        /**
         * Filter events created before this timestamp (ISO 8601 format)
         * @format date-time
         */
        createdBefore?: string | null;
        /** Full-text search in event payload JSON */
        payloadContains?: string | null;
        /** Filter events by scope ID (for hierarchical step events in Split/While/EmbedWorkflow) */
        scopeId?: string | null;
        /** Filter events by parent scope ID (use "null" for root-level events) */
        parentScopeId?: string | null;
        /** When true, only return events from root scopes (no parent scope) */
        rootScopesOnly?: boolean | null;
        /** Sort order for results: "asc" (oldest first) or "desc" (newest first, default) */
        sortOrder?: string | null;
      },
      params: RequestParams = {},
    ) =>
      this.request<StepEventsResponse, any>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/step-events`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description GET /api/runtime/workflows/{workflow_id}/instances/{instance_id}/steps Returns unified step records with paired start/end events. Each step appears once with its complete lifecycle information (inputs, outputs, duration, status).
     *
     * @tags workflow-controller
     * @name GetStepSummaries
     * @summary Handler to get step summaries for a workflow execution
     * @request GET:/api/runtime/workflows/{workflowId}/instances/{instanceId}/steps
     */
    getStepSummaries: (
      workflowId: string,
      instanceId: string,
      query?: {
        /**
         * Limit number of results (default: 100, max: 1000)
         * @format int32
         * @min 0
         */
        limit?: number | null;
        /**
         * Pagination offset
         * @format int32
         * @min 0
         */
        offset?: number | null;
        /** Sort order: "asc" (oldest first) or "desc" (newest first, default) */
        sortOrder?: string | null;
        /**
         * Filter by status: "running", "suspended", "completed", or "failed".
         * An unfinished step reads "suspended" while its instance is suspended
         * and takes the instance's status once the instance is terminal.
         */
        status?: string | null;
        /** Filter by step type (e.g., "Http", "Transform", "Agent") */
        stepType?: string | null;
        /** Filter by scope ID (for hierarchical steps in Split/While/EmbedWorkflow) */
        scopeId?: string | null;
        /** Filter by parent scope ID */
        parentScopeId?: string | null;
        /** When true, only return steps from root scopes (no parent) */
        rootScopesOnly?: boolean | null;
        /**
         * Comma-separated list of step IDs to restrict the result to
         * (step IDs containing commas cannot be filtered on)
         */
        stepIds?: string | null;
      },
      params: RequestParams = {},
    ) =>
      this.request<StepSummariesResponse, any>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/steps`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name ListInstancesHandler
     * @summary List all workflow instances for a given tenant and workflow
     * @request GET:/api/runtime/workflows/{workflow_id}/instances
     */
    listInstancesHandler: (
      workflowId: string,
      query?: {
        /**
         * Page number (default: 0)
         * @format int32
         */
        page?: number;
        /**
         * Page size (default: 10)
         * @format int32
         */
        size?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<PageWorkflowInstanceHistoryDto, ErrorResponse>({
        path: `/api/runtime/workflows/${workflowId}/instances`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workflow-controller
     * @name GetInstanceHandler
     * @summary Get a workflow instance by workflow_id and instance_id with all available data
     * @request GET:/api/runtime/workflows/{workflow_id}/instances/{instance_id}
     */
    getInstanceHandler: (
      workflowId: string,
      instanceId: string,
      params: RequestParams = {},
    ) =>
      this.request<LegacyWorkflowInstanceDto, ErrorResponse>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}`,
        method: "GET",
        format: "json",
        ...params,
      }),

    /**
     * @description Checkpoints come back in the store's order — `(created_at, checkpoint_id)` descending, so newest first — and `page` walks that one order rather than re-ordering the rows on the way out. Each row's `seq` is its position in that full ordered list, not in the page it happened to arrive on.
     *
     * @tags workflow-controller
     * @name ListInstanceCheckpointsHandler
     * @summary List checkpoints for a workflow instance via runtara management SDK
     * @request GET:/api/runtime/workflows/{workflow_id}/instances/{instance_id}/checkpoints
     */
    listInstanceCheckpointsHandler: (
      workflowId: string,
      instanceId: string,
      query?: {
        /**
         * Page number (default: 0)
         * @format int32
         */
        page?: number;
        /**
         * Page size (default: 20, max: 100)
         * @format int32
         */
        size?: number;
      },
      params: RequestParams = {},
    ) =>
      this.request<ListCheckpointsResponse, ErrorResponse>({
        path: `/api/runtime/workflows/${workflowId}/instances/${instanceId}/checkpoints`,
        method: "GET",
        query: query,
        format: "json",
        ...params,
      }),

    /**
     * @description Updates which version is marked as "current" for execution. Note: Requires database migration to add current_version column.
     *
     * @tags workflow-controller
     * @name SetCurrentVersionHandler
     * @summary Set the current version for a workflow
     * @request POST:/api/runtime/workflows/{workflow_id}/versions/{version_number}/set-current
     */
    setCurrentVersionHandler: (
      workflowId: string,
      versionNumber: number,
      params: RequestParams = {},
    ) =>
      this.request<void, ErrorResponse>({
        path: `/api/runtime/workflows/${workflowId}/versions/${versionNumber}/set-current`,
        method: "POST",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workspace-controller
     * @name GetWorkspace
     * @request GET:/api/runtime/workspace
     * @secure
     */
    getWorkspace: (params: RequestParams = {}) =>
      this.request<ApiResponseWorkspace, ErrorResponse>({
        path: `/api/runtime/workspace`,
        method: "GET",
        secure: true,
        format: "json",
        ...params,
      }),

    /**
     * No description
     *
     * @tags workspace-controller
     * @name UpdateWorkspace
     * @request PATCH:/api/runtime/workspace
     * @secure
     */
    updateWorkspace: (
      data: UpdateWorkspaceRequest,
      params: RequestParams = {},
    ) =>
      this.request<ApiResponseWorkspace, ErrorResponse>({
        path: `/api/runtime/workspace`,
        method: "PATCH",
        body: data,
        secure: true,
        type: "application/json",
        format: "json",
        ...params,
      }),
  };
}
