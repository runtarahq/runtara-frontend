// Types for the console's API (the runtara-server API as the console uses it).
// Shared by the UI and the mock server: if this file and 13-api.md disagree,
// 13-api.md wins and this file is wrong.
import type {
	DiagnosticView,
	LayoutSidecar,
	WasmAgentInfo,
	WasmCapabilityInfo
} from '#lib/studio/types.js';

export type { LayoutSidecar };
export type AgentInfo = WasmAgentInfo;
export type AgentCapabilityInfo = WasmCapabilityInfo;

export type Id = string;
export type Cursor = string;

// ---------------------------------------------------------------- envelope

export interface ApiOk<T> {
	success: true;
	data: T;
	message?: string;
}

/** Existing ErrorResponse. */
export interface ApiError {
	success: false;
	error: string;
	message: string;
}

/** Existing Spring-style page (PageWorkflowDto). */
export interface Page<T> {
	content: T[];
	number: number;
	size: number;
	totalElements: number;
	totalPages: number;
	first: boolean;
	last: boolean;
	numberOfElements: number;
}

// ---------------------------------------------------------------- shared

export type Tone = 'ok' | 'waiting' | 'failed' | 'running' | 'muted';

export interface StatusLabel {
	tone: Tone;
	text: string;
}

export interface Scope {
	spaceId: Id;
	cut?: Id;
}

// ---------------------------------------------------------------- 0 access (existing)

export type Permission =
	| 'workflow:read'
	| 'workflow:create'
	| 'workflow:update'
	| 'workflow:delete'
	| 'workflow:execute'
	| 'workflow:folder_rename'
	| 'invocation_history:read'
	| 'trigger:read'
	| 'trigger:create'
	| 'trigger:update'
	| 'trigger:delete'
	| 'connection:read'
	| 'connection:create'
	| 'connection:update'
	| 'connection:delete'
	| 'database:read'
	| 'database:create'
	| 'database:update'
	| 'database:delete'
	| 'analytics:read'
	| 'user_management:access';

export interface Me {
	org_id: string | null;
	user_id: string | null;
	email: string | null;
	name: string | null;
	role: string | null;
	scope: string;
	permissions: Partial<Record<Permission, 'allow' | 'own'>>;
	auth_provider?: string | null;
	invitations_supported?: boolean;
}

export interface MyTenants {
	tenants: { id: string; name: string | null; role: string | null }[];
}

export interface Health {
	status: string;
	version: string;
	commit?: string;
}

/** Which of a workspace's limits a `LIMIT_EXCEEDED` refusal names. */
export type LimitName =
	| 'maxWorkflows'
	| 'maxApiKeys'
	| 'apiRequestsPerMinute'
	| 'compilationsPerHour'
	| 'workflowCallsPerMinute'
	| 'maxConcurrentExecutions';

/**
 * A 403/429 `LIMIT_EXCEEDED` body: the request would go over one of the workspace's limits.
 * 429 (with `retryAfterSeconds`) for a rate or the runs in flight, 403 for a count or bulk size.
 */
export interface LimitRefusal {
	code: 'LIMIT_EXCEEDED';
	error?: string;
	message?: string;
	limit: LimitName | (string & {});
	maximum: number;
	retryAfterSeconds?: number;
}

// ---------------------------------------------------------------- 1.1 workspace

/** Renames the workspace, updates its description, or changes its time zone (Settings). */
export interface UpdateWorkspaceRequest {
	name?: string;
	description?: string;
	timeZone?: string;
}

// ---------------------------------------------------------------- connecting an app (existing)

/** Condition expression used by `FormConditions` (`visible` / `required`). */
export interface FormConditionExpr {
	op?: string;
	field?: string;
	value?: unknown;
	values?: unknown[];
	conditions?: FormConditionExpr[];
	condition?: FormConditionExpr;
}

/** Existing: one field of a connection type's form (the parts the console uses). */
export interface ConnectionFormField {
	type?: string;
	label?: string | null;
	/** For AI agents and tools; people read `summary`. */
	description?: string | null;
	/** One plain sentence for a person filling it in; show `description` where it is absent. */
	summary?: string | null;
	placeholder?: string | null;
	default?: unknown;
	order?: number | null;
	required?: boolean;
	secret?: boolean;
	enumValues?: unknown[] | null;
	control?: {
		kind?: string;
		options?: Array<{ value: unknown; label: string }>;
	} | null;
	conditions?: {
		visible?: FormConditionExpr | null;
		required?: FormConditionExpr | null;
	} | null;
	/** `read_write`: shown and changed with `set`; `write`: replaced with `write`, never read back; `read`: shown only. */
	access?: 'read' | 'read_write' | 'write' | null;
	format?: string | null;
	section?: string | null;
}

export interface SshKeyscanRequest {
	host: string;
	port?: number;
}

export interface SshKeyscanKey {
	algorithm: string;
	publicKey: string;
	fingerprint: string;
}

export interface SshKeyscanResponse {
	host: string;
	port: number;
	keys: SshKeyscanKey[];
}

/** Existing ConnectionTypeDto, the parts the console uses. */
export interface ConnectionType {
	integrationId: string;
	displayName: string;
	category?: string | null;
	/** For AI agents and tools (MCP); people read `summary`. */
	description?: string | null;
	/** One plain sentence for a person choosing the app; show `description` where it is absent. */
	summary?: string | null;
	/** Whether a connection of the type can be tested (`POST /connections/{id}/test`). */
	testable?: boolean;
	/** Whether a connection of the type can be tested before it is saved (`POST /connections/test`). */
	testableBeforeSave?: boolean;
	/** OAuth apps the platform registered for this type, to connect with instead of one's own. */
	managedApps?: OAuthAppSummary[];
	formDefinition: { fields?: Record<string, ConnectionFormField> };
	/** Fields that must be sent sealed (distinguished from merely masked fields). */
	sealedFields?: string[];
	/** Sealed fields whose values should be trimmed before sealing. */
	trimmedFields?: string[];
	/** Present for types connected by signing in to the app (OAuth). */
	oauthConfig?: unknown;
}

/** An OAuth app the platform registered with a provider. */
export interface OAuthAppSummary {
	id: string;
	displayName: string;
	integrationId: string;
	scopes: string;
	requiredScopes: string;
}

/** `GET /connections/{id}/oauth/authorize`: where to send the person to sign in. */
export interface OAuthAuthorizeResponse {
	authorizationUrl: string;
	/** The address the app must have registered to send them back to. */
	redirectUri: string;
}

/** A sign-in that finished without the console, waiting for a member to confirm it. */
export interface PendingConfirmation {
	id: string;
	/** The account signed in to, when the app says which. */
	account?: { id?: string; display?: string } | null;
	startedBy: string;
	authorizedAt?: string | null;
	pendingUntil: string;
}

/** What `POST /connections/{id}/test` and `POST /connections/test` found. */
export interface ConnectionTestResult {
	result: 'ok' | 'refused' | 'unreachable' | 'failed';
	/** The connection's status after the test; absent for one not saved yet. */
	status?: ConnectionStatus | null;
	/** One plain sentence to show. */
	message: string;
	providerStatus?: number | null;
	checkedAt: string;
	durationMs: number;
}

export interface ConnectionTypesResponse {
	connectionTypes: ConnectionType[];
	count: number;
	success: boolean;
}

/** seal's offer: passed to the sealer as it is. */
export interface SealOffer {
	public_key: string;
	kid: string;
	keyset: string;
	item: string;
	field: string;
	policy: unknown;
}

/** Existing: what to seal a new connection's secrets under. */
export interface ConnectionOfferResponse {
	connectionId: string;
	fields?: Record<string, string>;
	notAfter?: number | null;
	offer: SealOffer;
}

/** Whether a secret is set, without its value. */
export interface ConnectionSecretState {
	configured: boolean;
	clearable: boolean;
}

/** What an editor may show of a connection, and the version an update must name. */
export interface ConnectionEditProjection {
	/** Current values of the fields that are not secrets. */
	values: Record<string, unknown>;
	secretState: Record<string, ConnectionSecretState>;
	/** The concurrency token: every update sends it, and a stale one is a 409. */
	version: string;
}

/** A single connection, as `GET /connections/{id}` gives it. */
export interface ConnectionDetail {
	id: string;
	title: string;
	integrationId?: string | null;
	status: ConnectionStatus;
	spaceId?: string | null;
	updatedAt: string;
	editProjection?: ConnectionEditProjection | null;
}

export interface ConnectionDetailResponse {
	connection: ConnectionDetail;
	success: boolean;
}

/** Changes to a connection's parameters. A blank string never clears a field. */
export interface ConnectionParameterPatch {
	/** New values for fields that are not secrets. */
	set?: Record<string, unknown>;
	/** Replaced secrets: each holds `{ "$entered": true }`; its value goes sealed. */
	write?: Record<string, unknown>;
	/** Fields cleared on purpose, only those the projection says are clearable. */
	clear?: string[];
}

/** Existing UpdateConnectionRequest, the parts the console sends. */
export interface UpdateConnectionRequest {
	version: string;
	title?: string | null;
	connectionParameterPatch?: ConnectionParameterPatch | null;
	/** Present only on the save (PUT), never on the offer. */
	sealedSecrets?: Record<string, unknown> | null;
}

/** Existing CreateConnectionRequest, the parts the console sends. */
export interface CreateConnectionRequest {
	title: string;
	integrationId: string;
	connectionId?: string;
	/** Secret fields hold { "$entered": true }; their values go sealed. */
	connectionParameters: Record<string, unknown>;
	sealedSecrets?: Record<string, unknown> | null;
	/** NEW: the space the connection lives in (02); the top space when absent. */
	spaceId?: Id;
}

export interface CreateConnectionResponse {
	connectionId: string;
	message: string;
	success: boolean;
}

// ---------------------------------------------------------------- management (Settings)

/** Existing runtime API (/api/runtime/api-keys): an API key; the key itself is never returned again. */
export interface ApiKey {
	id: string;
	name: string;
	key_prefix: string;
	created_at: string;
	created_by?: string | null;
	issuing_user_id?: string;
	jti?: string | null;
	scope?: string | null;
	last_used_at?: string | null;
	expires_at?: string | null;
	is_revoked: boolean;
	org_id: string;
}

/** Existing: the plaintext key, shown once. */
export type CreateApiKeyResponse = ApiKey & { key: string };

export type ApiKeyScopeInput = 'full' | 'read_only' | string[];

export interface CreateApiKeyInput {
	name: string;
	scope?: ApiKeyScopeInput | null;
	expires_at?: string | null;
}

export interface PermissionsMatrixResponse {
	version: number;
	roles: MemberRole[];
	permissions: Record<string, Record<string, 'allow' | 'own' | 'deny'>>;
}

export type MemberRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface Member {
	id: string;
	name: string | null;
	email: string;
	role: MemberRole;
	joinedAt: string;
	you: boolean;
}

export interface Invitation {
	id: string;
	email: string;
	role: MemberRole;
	spaceId?: Id | null;
	invitedAt: string;
	invitedBy: string | null;
	/** The inviter's name (or email), when the server knows it. */
	invitedByName?: string | null;
	expiresAt: string;
	/** Its accept link: only in the answer that made it. */
	link?: string;
	/** Whether it was emailed: only in the answer that made it. */
	emailed?: boolean;
}

export interface AcceptedInvitation {
	tenant: Id;
	role: MemberRole;
	/** The space the invitation said they work in: where they start. */
	spaceId?: Id | null;
}

/** NEW: who is in the workspace and who is invited. */
export interface People {
	members: Member[];
	invitations: Invitation[];
	authMode?: string;
	invitationsSupported?: boolean;
}

export interface InviteRequest {
	emails: string[];
	role: MemberRole;
	spaceId?: Id | null;
}

export interface InviteResponse {
	invitations: Invitation[];
	skipped: { email: string; reason: 'member' | 'invited' | 'invalid' }[];
}

export interface Workspace {
	tenantId: Id;
	name: string;
	description: string;
	topSpaceId: Id;
	timeZone: string;
	host: string;
	me: { id: Id; name: string; initials: string; teamIds: Id[] };
}

export interface WorkspaceLimits {
	maxConcurrentExecutions: number | null;
	apiRequestsPerMinute: number | null;
	compilationsPerHour: number | null;
	workflowCallsPerMinute: number | null;
	maxWorkflows: number | null;
	maxApiKeys: number | null;
}

export interface WorkspaceUsage {
	workflows: number;
	apiKeys: number;
	activeExecutions: number;
}

export interface WorkspaceLimitsResponse {
	limits: WorkspaceLimits;
	usage: WorkspaceUsage;
	managedBy: string;
}

export interface PlatformOAuthAppSummary {
	id: string;
	integrationId: string;
	displayName: string;
	scopes: string;
	requiredScopes: string;
}

export interface PlatformOAuthAppsResponse {
	apps: PlatformOAuthAppSummary[];
	managedBy: string;
}

export interface UserPreferences {
	theme?: 'system' | 'light' | 'dark' | null;
	timezone?: string | null;
	defaultSpaceId?: string | null;
	studioDefaultMode?: 'visual' | 'split' | 'code' | null;
	compactDensity?: boolean | null;
}

export type UpdateUserPreferencesRequest = Partial<UserPreferences>;

// ---------------------------------------------------------------- 1.2 spaces

export interface Dimension {
	id: Id;
	key: string;
	name: string;
	noun: string;
	noneLabel: string;
	position: number;
}

export interface SpaceRef {
	id: Id;
	name: string;
	slug: string;
}

export interface Space {
	id: Id;
	name: string;
	slug: string;
	parentId: Id | null;
	dimensionId: Id | null;
	path: SpaceRef[];
	/** One emoji shown in place of the monogram; null for the monogram (06). */
	icon: string | null;
	createdAt: string;
}

export interface SpacesResponse {
	spaces: Space[];
	dimensions: Dimension[];
}

export interface CreateSpaceRequest {
	name: string;
	parentId: Id;
	dimensionId?: Id;
	icon?: string | null;
}

/**
 * Changes a space: a field left out stays. `icon` null brings back the monogram; `name` renames
 * it (its slug follows); `parentId` moves it under the top space or a space of its own dimension.
 */
export interface UpdateSpaceRequest {
	icon?: string | null;
	name?: string;
	parentId?: Id;
}

export type UpdateSpaceError =
	| 'invalid_name'
	| 'duplicate_name'
	| 'name_is_other_space'
	| 'top_space'
	| 'move_into_itself'
	| 'other_dimension';

/**
 * What removing a space moves, or would move with `dryRun`: what is placed in it goes to
 * `movedTo` (its parent); a tag of it becomes `tagMovedTo`, or is dropped when that is absent.
 */
export interface SpaceRemoval {
	spaceId: Id;
	dryRun: boolean;
	movedTo: Id;
	tagMovedTo?: Id | null;
	workflows: number;
	connections: number;
	tables: number;
	triggers: number;
	members: number;
	invitations: number;
}

export type CreateSpaceError = 'duplicate_name' | 'name_is_other_space' | 'region_not_top_level';

export interface CreateDimensionRequest {
	key: string;
	name: string;
	noun: string;
	noneLabel: string;
}

export interface BatchCreateSpacesRequest {
	spaces: { ref: string; name: string; parentId?: Id; parentRef?: string; dimensionId: Id }[];
}

export interface BatchCreateSpacesResponse {
	spaces: Space[];
	refs: Record<string, Id>;
}

// ---------------------------------------------------------------- 1.3 roll-ups

export interface Handoff {
	toSpaceId: Id;
	toSpaceName: string;
	workflowId: Id;
	workflowName: string;
	countToday: number;
}

export interface Rollup {
	scope: Scope;
	runsToday: number;
	failing: number;
	waiting: number;
	running: number;
	handoffsToday: number;
	/**
	 * The start of the day `handoffsToday` counts, in the workspace's time zone (runtara #581):
	 * the runs counted are those listed with `handoffFromSpaceId` from then on.
	 */
	handoffsSince?: string | null;
	workflows: number;
	connections: number;
	spaces: number;
	series24h: number[];
	handsWorkTo: Handoff[];
	status: StatusLabel;
}

export interface SpaceRow {
	space: Space;
	subSpaceNames: string[];
	rollup: Rollup;
}

export interface RollupResponse {
	self: Rollup;
	children: SpaceRow[];
}

export interface GroupRow {
	value: Space | null;
	label: string;
	note: string | null;
	rollup: Rollup;
	children: GroupRow[];
}

export interface GroupsResponse {
	dimension: Dimension;
	rows: GroupRow[];
}

// ---------------------------------------------------------------- 1.4 overview

export type AttentionItem =
	| {
			kind: 'failure';
			at: string;
			runId: Id;
			workflowId: Id;
			workflowName: string;
			spacePath: string;
			text: string;
	  }
	| {
			kind: 'decision';
			at: string;
			decisionId: Id;
			runId?: Id;
			question: string;
			spacePath: string;
	  };

/** A workflow's own page (08, "Item pages"). */
export interface WorkflowOverview {
	workflow: WorkflowSummary;
	version: number;
	steps: { number: number; name: string; kindLabel: string }[];
	/** Its failed run and open questions, newest first. */
	attention: AttentionItem[];
	connections: ConnectionSummary[];
	/** The workflow it hands work to, and the workflows that hand work to it. */
	handsWorkTo: WorkflowSummary | null;
	startedFrom: WorkflowSummary[];
}

/** A connection's own page (08). */
export interface ConnectionOverview {
	connection: ConnectionSummary;
	usedBy: WorkflowSummary[];
}

export interface SpaceOverview {
	scope: Scope;
	rollup: Rollup;
	children: SpaceRow[];
	attention: AttentionItem[];
	workflows: WorkflowSummary[];
	connections: ConnectionSummary[];
}

// ---------------------------------------------------------------- 1.5 workflows

export type StartType = 'request' | 'schedule' | 'email' | 'app' | 'workflow';

export interface Start {
	id: Id;
	type: StartType;
	label: string;
	address: string | null;
}

export type OwnerRef =
	{ kind: 'person'; id: Id; name: string } | { kind: 'team'; id: Id; name: string };

export interface PublishedWorkflowAgent {
	slug: string;
	version: number;
}

export interface PublishWorkflowAgentResult {
	slug: string;
	agentId: string;
	capabilityId: string;
	workflowId: Id;
	version: number;
	wasmSizeBytes?: number;
	parks?: boolean;
	parkingSites?: Array<{ stepId: string; stepType: string }>;
}

export interface WorkflowSummary {
	id: Id;
	name: string;
	slug?: string | null;
	publishedAgent?: PublishedWorkflowAgent | null;
	spaceId: Id;
	spacePath: string;
	tags: Id[];
	shares: Id[];
	owner: OwnerRef | null;
	start: Start | null;
	stepCount: number;
	needsConnection: string | null;
	samplesReceived: number;
	lastRun: { id: Id; at: string; status: RunStatus } | null;
	latestFailedRunId: Id | null;
	status: StatusLabel;
	needsAttention: boolean;
	runsToday: number;
	updated: string;
}

export interface CreateWorkflowRequest {
	name: string;
	description?: string;
	spaceId?: Id;
	tags?: Id[];
	memoryMb?: number | null;
	slug?: string | null;
	path?: string | null;
	lispSource?: string | null;
	layoutSidecar?: LayoutSidecar | null;
}

// ---------------------------------------------------------------- 1.6 connections

/** Existing enum. */
export type ConnectionStatus =
	'UNKNOWN' | 'ACTIVE' | 'REQUIRES_RECONNECTION' | 'INVALID_CREDENTIALS' | 'PENDING_CONFIRMATION';

export interface ConnectionSummary {
	id: Id;
	title: string;
	app: string;
	spaceId: Id;
	spacePath: string;
	tags: Id[];
	shares: Id[];
	owner: OwnerRef | null;
	usedBy: number;
	credentials: string;
	health: StatusLabel;
	needsAttention: boolean;
	status: ConnectionStatus;
	validUntil: string | null;
}

// ---------------------------------------------------------------- 1.8 runs

// The engine's words (running, suspended, completed, failed, cancelled), with paused,
// retrying and sample telling apart runs the engine counts as one of those.
export type RunStatus =
	'running' | 'paused' | 'suspended' | 'failed' | 'completed' | 'cancelled' | 'retrying' | 'sample';

export type RunFilter = 'all' | 'failed' | 'suspended' | 'running' | 'completed' | 'cancelled';
export type RunRange = 'today' | 'yesterday' | '7d' | 'custom';

export interface RunSummary {
	id: Id;
	workflowId: Id;
	workflowName: string;
	spaceId: Id;
	spacePath: string;
	startedBy: string;
	/** The person who started it (their subject), when one did. */
	startedByUser?: string | null;
	startedAt: string;
	durationMs: number | null;
	status: RunStatus;
	statusText: string;
	decisionId: Id | null;
	/** Left out by the run detail when the run has none. */
	runLabel?: string | null;
}

/** The Activity filters a listing and its numbers share (09). */
export interface RunQuery {
	spaceId?: Id;
	cut?: Id;
	show?: RunFilter;
	range?: RunRange;
	search?: string;
	runLabel?: string;
	workflowId?: Id;
	parentInstanceId?: Id;
	/** Only the runs this space's workflows handed to another space (runtara #581). */
	handoffFromSpaceId?: Id;
	/** A dimension branch cut within `handoffFromSpaceId`. */
	handoffCut?: Id;
	createdFrom?: string;
	createdTo?: string;
}

export type ExecutionSummaryRequest = Omit<RunQuery, 'show' | 'parentInstanceId'>;

/** Existing ExecutionSummary, plus byDisplayStatus (NEW). */
export interface ExecutionSummary {
	counts: Partial<Record<string, number>>;
	total: number;
	byDisplayStatus: Record<RunStatus, number>;
}

/** One side (`allow` or `deny`) of a space/tag/id scope rule. */
export interface RunPermissionScopePart {
	spaces?: string[];
	tags?: string[];
	ids?: string[];
}

/** A single space/tag/id scope rule (`deny` wins over `allow`). */
export interface RunPermissionScopeRule {
	allow?: RunPermissionScopePart;
	deny?: RunPermissionScopePart;
}

/** Which child workflows a run may start (`"any"`, one rule, or a stacked conjunction of rules). */
export type RunStartPermission = 'any' | RunPermissionScopeRule | RunPermissionScopeRule[];

/** Which connections a run may reach across all connection-bearing host endpoints. */
export type RunConnectionsPermission =
	'any' | 'declared' | RunPermissionScopeRule | RunPermissionScopeRule[];

/** Unauthenticated outbound public HTTP policy. */
export type RunPublicHttpPermission = 'any' | 'none' | { allowHosts: string[] };

/** Signal sending policy (`send-signal`). */
export type RunSignalPermission =
	'any' | 'lineage' | 'none' | { lineage?: boolean; actionKeys?: string[] };

/** Child control policy (`cancel`, `pause`, `resume`). */
export type RunControlPermission = 'children' | 'none';

/** Control read policy (`runs_query`, `runs_latest`, `list_workflows`). */
export type RunReadsPermission = 'tenant' | 'lineage';

/** Effective within-tenant permission set stored on a run (`docs/run-permissions.md`). */
export interface RunPermissions {
	start?: RunStartPermission;
	signal?: RunSignalPermission;
	control?: RunControlPermission;
	connections?: RunConnectionsPermission;
	publicHttp?: RunPublicHttpPermission;
	reads?: RunReadsPermission;
}

export interface RunDetail extends RunSummary {
	version: number;
	startedByAt: string;
	failedStep: number | null;
	retriedAt: string | null;
	retriedFromStep: number | null;
	/** Optional fields below are left out by the server when empty. */
	parentInstanceId?: Id | null;
	executionPhase:
		'running' | 'waiting_in_process' | 'suspended' | 'paused' | 'waiting_for_label' | null;
	waitingFor?: { label: string; holder: Id; ahead: number } | null;
	suspensionReason?: SuspensionReason | null;
	terminationType: TerminationType | null;
	/** Why the run itself stopped, when no step said so (a crash, or outliving :max-lifetime). */
	error?: string | null;
	queueDurationSeconds: number | null;
	processingOverheadSeconds?: number | null;
	maxMemoryMb: number | null;
	guestOutput?: string | null;
	state?: Record<string, unknown> | null;
	stateUpdatedAt?: string | null;
	inputs?: unknown;
	/** What the workflow returned, once finished. */
	outputs?: unknown;
	/** The version this run executed. */
	usedVersion?: number;
	/** Effective narrowed permission set; absent when the run holds unrestricted tenant authority. */
	permissions?: RunPermissions | null;
}

export type SuspensionReason =
	'paused' | 'waiting_signal' | 'waiting_instances' | 'sleeping' | 'shutdown';
export type TerminationType =
	| 'normal_completion'
	| 'user_initiated'
	| 'queue_timeout'
	| 'execution_timeout'
	| 'system_error'
	| 'label_refused';

/** Existing pause answer. */
export interface PauseResult {
	outcome: 'applied' | 'requested' | 'unchanged' | 'already_terminal';
}

export type StepStatus = 'not_run' | 'running' | 'completed' | 'failed' | 'suspended';

export interface StepAttempt {
	at: string;
	outcome: 'completed' | 'failed' | 'timed_out';
	durationMs: number;
	waitedMsBefore: number | null;
	manual: boolean;
	text: string;
}

export interface RunStepDecision {
	requestId: string;
	stepId: string;
	status: string;
	answeredBy?: string | null;
	answeredByName?: string | null;
	note?: string | null;
	acceptedAt?: string | null;
	value?: unknown;
}

export interface RunStep {
	stepId: Id;
	number: number;
	stepName: string;
	stepType: string;
	kindLabel: string;
	/** Qualified effect name for module steps (e.g. `"ai-tools/text-completion"`). */
	effect?: string | null;
	status: StepStatus;
	startedAt: string | null;
	durationMs: number | null;
	inputs: unknown;
	outputs: unknown;
	error: unknown;
	connection: { id: Id; title: string } | null;
	attempts: StepAttempt[];
	iterationStats?: { completed: number; total: number; failed: number };
	/** Decision metadata (note, responder, timestamp, value) when this step waited on a human. */
	decision?: RunStepDecision | null;
	/**
	 * NEW (runtara 16): whether the author named the step. An unnamed step is shown by its kind;
	 * its id says nothing about it.
	 */
	named: boolean;
	scopeId?: string | null;
	parentScopeId?: string | null;
	iterationIndex?: number | null;
	childScopeIds?: string[] | null;
	fromVersion?: number | null;
	launchedAtMs?: number | null;
	settledAtMs?: number | null;
}

/** Existing StepSummariesResponseData, with RunStep rows. */
export interface StepsResponse {
	count: number;
	instanceId: Id;
	workflowId: Id;
	limit: number;
	offset: number;
	totalCount: number;
	steps: RunStep[];
}

export interface StepEvent {
	id: number;
	eventType: string;
	subtype?: string | null;
	checkpointId?: string | null;
	payload?: unknown;
	createdAt: string;
}

export interface StepEventsResponse {
	count: number;
	events: StepEvent[];
	instanceId: Id;
	limit: number;
	offset: number;
	totalCount: number;
	workflowId: Id;
}

export interface RetryRequest {
	fromStep: number;
}

// ---------------------------------------------------------------- 1.9 decisions

/** Existing SchemaField (the subset the console renders), plus NEW enumOptions. */
export interface SchemaField {
	type: 'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object' | 'file' | 'connection';
	label?: string | null;
	description?: string | null;
	required?: boolean;
	enum?: unknown[] | null;
	/** NEW: a name and an effect per enum value. */
	enumOptions?: { value: unknown; label: string; description?: string | null }[] | null;
	default?: unknown;
	/** An example value, for documentation and placeholders. */
	example?: unknown;
	/** string: textarea, date, datetime, email, url, tel, color, password, markdown; numbers: currency. */
	format?: string | null;
	placeholder?: string | null;
	order?: number | null;
	/** The smallest number, or the shortest text. */
	min?: number | null;
	/** The largest number, or the longest text. */
	max?: number | null;
	/** A regular expression text must match. */
	pattern?: string | null;
	/** For `connection`: the integration id the connection must belong to (e.g. `s3_compatible`). */
	integration?: string | null;
	/** An explicit null is accepted in place of the declared type. */
	nullable?: boolean | null;
	/** Sub-fields of an object (records read them as columns, 16). */
	properties?: Record<string, SchemaField> | null;
	/** What a list holds. */
	items?: SchemaField | null;
	/** Required only when a sibling field has (or has not) a value: "reason, when rejecting". */
	requiredWhen?: FieldCondition | null;
	/** Shown only when a sibling field has (or has not) a value. */
	visibleWhen?: FieldCondition | null;
}

export interface FieldCondition {
	field: string;
	equals?: unknown;
	notEquals?: unknown;
}

export type DecisionAnswer =
	| {
			kind: 'choice';
			field: string;
			options: { value: unknown; label: string; effect: string | null }[];
			default: unknown;
	  }
	| { kind: 'form'; schema: Record<string, SchemaField> };

export type Assignee =
	{ kind: 'person'; personId: Id; name: string } | { kind: 'team'; teamId: Id; teamName: string };

export interface Decision {
	id: Id;
	requestId: Id;
	runId: Id;
	workflowId: Id;
	workflowName: string;
	spaceId: Id;
	spacePath: string;
	question: string;
	why: string | null;
	/** The run's label: which record the question is about ("SO-24103"). */
	runLabel?: string | null;
	facts: { label: string; value: string }[];
	questionKey: string;
	factValues: Record<string, string | number | null>;
	warning: string | null;
	answer: DecisionAnswer;
	bulk: boolean;
	assignee: Assignee | null;
	deadline: { at: string; onTimeout: 'fail' | 'remind' | 'fallback' } | null;
	askedAt: string;
	status: 'open' | 'answered' | 'closed';
	answered: { value: unknown; label: string; note: string | null; by: Id; at: string } | null;
	/** Why a closed decision can no longer be answered; present only when `status` is `closed`. */
	closureReason?: DecisionClosureReason | null;
}

/** expired: nobody answered by its deadline; abandoned: the run stopped waiting for it;
 *  instance_terminated: its run ended. */
export type DecisionClosureReason = 'expired' | 'abandoned' | 'instance_terminated';

export interface DecisionsResponse {
	items: Decision[];
	counts: { me: number; team: number; all?: number };
}

export type FactType = 'number' | 'money' | 'date' | 'text';

export interface DecisionQuestion {
	key: string;
	question: string;
	workflowId: Id;
	workflowName: string;
	spacePath: string;
	open: number;
	oldestAt: string;
	facts: { key: string; label: string; type: FactType }[];
	answers: { value: unknown; label: string; effect: string | null }[];
	canEdit: boolean;
}

export interface DecisionQuestionsResponse {
	items: DecisionQuestion[];
}

export interface DecisionQuery {
	question?: string;
	filters?: Record<string, string | number | undefined | null>;
	sort?: string;
}

export interface OperationsRequestsQuery {
	for: 'me' | 'team' | 'all';
	status?: 'open' | 'all';
	question?: string;
	filters?: Record<string, string | number | undefined | null>;
	sort?: string;
}

export interface AnswerManyRequest {
	operationId: string;
	answers: { decisionId: Id; value: unknown }[];
	note?: string;
}

export interface AnswerManyResult {
	answered: Decision[];
	alreadyAnswered: Decision[];
	invalid: { decisionId: Id; code: 'INPUT_INVALID_PAYLOAD' | 'NOT_ALLOWED' }[];
}

export type AskWarningOp =
	'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'contains' | 'exists' | (string & {});

export interface AskAPersonStep {
	actionKey?: string;
	mode?: 'choice' | 'yesno' | 'form';
	question: string;
	why: string | null;
	facts: { key: string; label: string; value: string }[];
	answers: { value: string; label: string; effect: string | null }[];
	defaultAnswer: string | null;
	formSchema?: Record<string, SchemaField>;
	assignee: Assignee | null;
	within: number | null;
	onTimeout: 'remind' | 'fail';
	warning: { fact: string; op: AskWarningOp; value: unknown; text: string } | null;
}

export interface PreviewQuestionRequest {
	step: AskAPersonStep;
	instanceId?: Id;
}

// ---------------------------------------------------------------- 1.9b workflow editor (15)

export type MappingValue =
	| { type: 'reference'; stepId?: string; path: string; default?: unknown; typeHint?: string }
	| { type: 'immediate'; value: unknown }
	| { type: 'template'; template: string }
	| { type: 'composite'; fields?: Record<string, MappingValue>; items?: MappingValue[] };

export interface ConditionRule {
	id?: string;
	fact?: MappingValue;
	op: string;
	value?: MappingValue;
}

export interface ConditionExpr {
	logic: 'and' | 'or';
	not?: boolean;
	rules: (ConditionRule | ConditionExpr)[];
}

export interface ExecutionStep {
	id: Id;
	name?: string;
	stepType: string;
	description?: string;
	connectionId?: Id;
	connectionRef?: MappingValue;
	tableId?: Id;
	action?: string;
	inputMapping?: Record<string, MappingValue>;
	next?: Id | null;
	onTrue?: Id | null;
	onFalse?: Id | null;
	cases?: {
		value: unknown;
		label?: string;
		next?: Id | null;
		outputs?: Record<string, MappingValue>;
	}[];
	defaultCase?: Id | null;
	branches?: { id: Id; label?: string; entryPoint?: Id | null }[];
	joinStepId?: Id | null;
	loopBody?: Id | null;
	items?: MappingValue;
	parallel?: boolean;
	maxConcurrency?: MappingValue | number;
	maxIterations?: MappingValue | number;
	onItemError?: 'stop' | 'continue';
	errorCode?: string;
	errorMessage?: string;
	errorKind?: 'temporary' | 'permanent';
	severity?: 'error' | 'warning' | (string & {});
	workflowId?: Id;
	pinnedVersion?: number | null;
	message?: MappingValue | string;
	outputSchema?: Record<string, SchemaField>;
	durationMs?: MappingValue | number;
	until?: MappingValue;
	actionKey?: string;
	label?: string;
	mode?: 'choice' | 'yesno' | 'form';
	context?: Record<string, MappingValue>;
	responseSchema?: Record<string, SchemaField>;
	warning?: AskAPersonStep['warning'] | MappingValue | null;
	assignee?: Assignee | null;
	onTimeout?: 'fail' | 'remind';
	waitForMode?: 'all' | 'any';
	condition?: ConditionExpr;
	conditionalPaths?: { priority: number; condition: ConditionExpr; next: Id }[];
	onError?: Id | null;
	errorPaths?: { priority: number; condition: ConditionExpr; next: Id }[];
	onWait?: Id | null;
	maxRetries?: number;
	retryDelayMs?: number;
	timeoutMs?: number;
	breakpoint?: boolean;
	outputs?: Record<string, MappingValue>;
	position?: { x: number; y: number };
	[key: string]: unknown;
}

export interface WorkflowNote {
	id: Id;
	text: string;
	anchorStepId?: Id | null;
}

export interface ExecutionPlan {
	entryPoint: Id | null;
	inputSchema?: Record<string, SchemaField>;
	steps: Record<Id, ExecutionStep>;
	notes?: WorkflowNote[];
	labelConcurrency?: number | null;
	labelRequired?: boolean;
	carryStateForward?: boolean;
	keepLatestPerLabel?: boolean;
	[key: string]: unknown;
}

export interface ValidationProblem {
	code: string;
	severity: 'error' | 'warning';
	stepId?: Id;
	field?: string;
	message: string;
}

export interface WorkflowDraft {
	workflowId: Id;
	baseVersion: number;
	version: number;
	hasDraft: boolean;
	changesCount: number;
	executionPlan: ExecutionPlan;
	problems: ValidationProblem[];
	updatedAt: string;
	waitingCount?: number;
}

export interface StepTypeSchema {
	stepType: string;
	label: string;
	description?: string;
	fields: Record<string, SchemaField>;
	outputs?: Record<string, SchemaField>;
}

export interface WorkspaceTeam {
	id: Id;
	name: string;
	spaceId?: Id | null;
}

export interface WorkspacePerson {
	id: Id;
	name: string;
	email?: string;
}

/** Existing SubmitWorkflowActionRequest; the payload is what the responseSchema asks for. NEW: note. */
export interface SubmitDecisionRequest {
	operationId: string;
	requestId: string;
	payload: Record<string, unknown>;
	note?: string;
}

/** Existing WorkflowActionReceipt, plus the answered decision (NEW). */
export interface SubmitDecisionResponse {
	acceptedAt: string;
	receiptId: string;
	requestId: string;
	decision: Decision;
}

// ---------------------------------------------------------------- 1.10 search

export interface SearchResponse {
	spaces: Space[];
	workflows: WorkflowSummary[];
	/** Connections whose name matches, across the workspace (runtara #492). */
	connections?: ConnectionSummary[];
	runs: RunSummary[];
}

// ---------------------------------------------------------------- 1.11 starts

export type StartSource = 'request' | 'schedule' | 'email' | 'app';

export interface IssueStartRequest {
	spaceId: Id;
	tags?: Id[];
	source: StartSource;
	name?: string;
	app?: string;
	suggestionId?: string;
}

export interface PendingStart {
	id: Id;
	spaceId: Id;
	tags: Id[];
	source: StartSource;
	name: string;
	heading: string;
	value: string;
	valueAction: 'copy' | 'edit' | 'connect';
	waitingLine: string;
	secondaryAction: string;
	status: 'listening' | 'received';
	payload: unknown;
	receivedVia: 'real' | 'sample' | null;
	suggestionId?: string | null;
}

export interface CreateFromStartRequest {
	name?: string;
	open: boolean;
	suggestionId?: string;
}

export interface CreateFromStartResponse {
	workflow: WorkflowSummary;
	runId: Id;
	editorUrl: string | null;
}

// ---------------------------------------------------------------- 1.12 records (existing)

export interface WorkflowState {
	workflowId: Id;
	slug: string | null;
	name: string | null;
	description: string | null;
	stateSchema: Record<string, SchemaField>;
}

export interface RunQueryRequest {
	workflow: string;
	query: {
		latestPerLabel?: boolean;
		condition?: { op: string; arguments?: unknown[] };
		unnest?: string;
		select?: string[];
		groupBy?: string[];
		aggregates?: { fn: string; path?: string; as?: string }[];
		orderBy?: { path: string; desc?: boolean }[];
		limit?: number;
		offset?: number;
		count?: boolean;
	};
}

export interface RunQueryResult {
	columns: string[];
	rows: unknown[][];
	total?: number;
	hasMore: boolean;
}

// ---------------------------------------------------------------- 2 onboarding

export type HelpArea =
	'orders' | 'documents' | 'reconciliation' | 'approvals' | 'support' | 'other';
export type Structure = 'team' | 'region' | 'team_region' | 'client' | 'clean';
export type AiTool = 'claude' | 'chatgpt' | 'grok' | 'mistral' | 'gemini' | 'other';
export type SetupPage = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface SetupState {
	page: SetupPage;
	areas: HelpArea[];
	somethingElse: string;
	company: { name: string; description: string };
	structure: Structure | null;
	finished: boolean;
	skipped?: boolean;
	skippedAt?: string | null;
}

export type SetupPatch = Partial<Omit<SetupState, 'finished' | 'skipped' | 'skippedAt'>>;

export interface SuggestedDimension {
	key: string;
	name: string;
	noun: string;
	noneLabel: string;
	label: string;
	values: string[];
}

export interface OrganisationSuggestion {
	structure: Structure;
	dimensions: SuggestedDimension[];
	note: string | null;
}

export interface CreateOrganisationRequest {
	structure: Structure;
	dimensions: { key: string; name: string; noun: string; noneLabel: string; values: string[] }[];
}

export interface CreateOrganisationResponse {
	dimensions: Dimension[];
	spaces: Space[];
}

export interface AiToolState {
	tool: AiTool | null;
	mcpAddress: string;
	status: 'none' | 'waiting' | 'connected';
	connectedAt: string | null;
}

export type GettingStartedKey = 'first_workflow' | 'decide_next' | 'ai_tool' | 'invite';

export interface GettingStartedItem {
	key: GettingStartedKey;
	state: 'open' | 'done' | 'locked';
	detail: string | null;
	workflowId: Id | null;
}

export interface GettingStarted {
	dismissed: boolean;
	items: GettingStartedItem[];
}

export interface Suggestion {
	id: Id;
	area: HelpArea;
	name: string;
	source: StartSource;
	sourceLabel: string;
	app: string | null;
}

export interface SuggestionsResponse {
	suggestions: Suggestion[];
	aiTool: AiTool | null;
}

// ---------------------------------------------------------------- 3 events

export interface LiveEnvelope<T extends string, D> {
	cursor: Cursor;
	type: T;
	at: string;
	topics: string[];
	data: D;
	refetch?: boolean;
}

export interface RunOutputChunk {
	text?: string;
	done?: boolean;
	turn?: number;
}

export interface LiveEventMap {
	ready: { clientId: string; cursor: Cursor; resumed: boolean; topics: string[] };
	resync: { topics: string[] };
	'rollup.changed': { rollup: Rollup };
	'run.started': { run: RunSummary };
	'run.changed': { run: RunSummary };
	'run.step': { runId: Id; step: RunStep };
	'run.output': { runId: Id; output: RunOutputChunk };
	'workflow.changed': { workflow: WorkflowSummary };
	'connection.changed': { connection: ConnectionSummary };
	'space.created': { space: Space };
	'space.changed': { space: Space };
	'space.deleted': { spaceId: Id; parentId: Id };
	'decision.created': { decision: Decision };
	'decision.answered': { decision: Decision };
	'decision.closed': { decision: Decision };
	'waiting.count': { me: number; team: number };
	'onboarding.ai_tool.connected': { state: AiToolState };
	'start.received': { start: PendingStart };
}

export type LiveEventType = keyof LiveEventMap;

export type LiveEvent = {
	[K in LiveEventType]: LiveEnvelope<K, LiveEventMap[K]>;
}[LiveEventType];

export interface TopicsResponse {
	topics: string[];
	cursor: Cursor;
}

// ---------------------------------------------------------------- 4 DSL 4.0 Studio & REPL

export interface AgentSummary {
	id: string;
	name: string;
	description: string;
	componentBacked: boolean;
	supportsConnections: boolean;
	integrationIds: string[];
}

export interface ListAgentsResponse {
	agents: AgentSummary[];
}

// The agent catalog as summaries, paged and searched; schemas only on demand
// (runtara-cloud docs/agent-catalog-api.md, A1–A3).

/** An agent as the catalog's listing and search answer it: no capability's schema. */
export interface CatalogAgentSummary {
	id: string;
	name: string;
	description: string;
	supportsConnections: boolean;
	integrationIds: string[];
	hasSideEffects: boolean;
	capabilityCount: number;
	/** A workflow the workspace published as an agent. */
	published: boolean;
}

/** A capability without its input and output schemas. */
export interface CapabilitySummary {
	id: string;
	name: string;
	displayName?: string | null;
	/** For AI agents and tools; people read `summary`. */
	description?: string | null;
	/** One plain sentence for a person choosing it; show `description` where it is absent. */
	summary?: string | null;
	/** The connection types it takes, each by its own display name (runtara #581). */
	connectionTypes?: ConnectionTypeRef[];
	tags?: string[];
	hasSideEffects: boolean;
}

/** A connection type a capability takes. */
export interface ConnectionTypeRef {
	integrationId: string;
	displayName: string;
}

/** `GET /agents?q=&limit=&cursor=`. */
export interface AgentsPage {
	agents: CatalogAgentSummary[];
	/** The next page's cursor; null on the last. */
	nextCursor?: string | null;
}

/** `GET /agents/{id}/capabilities?q=&limit=&cursor=`. */
export interface AgentCapabilitiesPage {
	agent: CatalogAgentSummary;
	capabilities: CapabilitySummary[];
	nextCursor?: string | null;
}

/** One agent's matches in a search, and the cursor for more of them (per-agent list, same q). */
export interface CapabilitySearchGroup {
	agent: CatalogAgentSummary;
	capabilities: CapabilitySummary[];
	nextCursor?: string | null;
}

/** `GET /capabilities/search?q=&limit=&cursor=&per_agent=`: grouped by agent, best first. */
export interface CapabilitySearchResponse {
	groups: CapabilitySearchGroup[];
	/** The next page of groups; null on the last. */
	nextCursor?: string | null;
}

/** One capability of one agent. */
export interface CapabilityRef {
	agentId: string;
	capabilityId: string;
}

/** `POST /capabilities/schemas`: each agent with only the capabilities asked for, full schemas. */
export interface CapabilitySchemasResponse {
	agents: AgentInfo[];
	notFound: CapabilityRef[];
}

export interface CatalogPageQuery {
	q?: string;
	limit?: number;
	cursor?: string | null;
}

export interface CapabilitySearchQuery extends CatalogPageQuery {
	perAgent?: number;
}

export interface WorkflowDetail {
	id: Id;
	name: string;
	description: string;
	created: string;
	updated: string;
	currentVersionNumber: number;
	lastVersionNumber: number;
	lispSource?: string | null;
	layoutSidecar?: LayoutSidecar | null;
	inputSchema?: unknown;
	outputSchema?: unknown;
	stateSchema?: unknown;
	variables?: unknown;
	memoryMb?: number;
	path?: string;
	slug?: string | null;
	publishedAgent?: PublishedWorkflowAgent | null;
	notes?: WorkflowNote[];
	spaceId?: Id;
	version?: number;
	/** The compiled plan: its label settings say whether a start needs a label (16). */
	executionGraph?: ExecutionPlan | string | null;
}

export interface UpdateWorkflowPayload {
	lispSource?: string | null;
	layoutSidecar?: LayoutSidecar | null;
	durable?: boolean | null;
	memoryMb?: number | null;
	memoryTier?: string | null;
}

/** The version and checksum a source edit was based on (13; PUT /workflows/{id}/source). */
export interface SourceBase {
	version: number;
	checksum: string;
}

/** GET /workflows/{id}/source. */
export interface WorkflowSource {
	workflowId: Id;
	version: number;
	latestVersion: number;
	currentVersion: number;
	isLatest: boolean;
	isCurrent: boolean;
	checksum: string;
	compiled: boolean;
	layoutSidecar: 'present' | 'absent';
	/** With includeSidecar=true. */
	layoutSidecarJson?: LayoutSidecar | null;
	source: string;
}

/** PUT /workflows/{id}/source. */
export interface SaveSourceRequest {
	source: string;
	/** Required once the workflow has a version. */
	base?: SourceBase | null;
	layoutSidecar?: LayoutSidecar | null;
	checkOnly?: boolean;
}

export interface SaveSourceResult {
	/** The version written: a new one when the latest is the current, else the latest in place. */
	version: number;
	createdVersion: boolean;
	checksum: string;
	warnings: unknown[];
	saved: boolean;
}

/** A 409 source_conflict's `current`: what is stored now. */
export interface SourceConflict {
	version: number;
	checksum: string;
	source: string;
}

export interface UpdateWorkflowResult {
	success: boolean;
	message?: string;
	workflowId: string;
	version: string | number;
	timestamp?: string;
	warnings?: string[];
	compilation?: { status: string };
	validationErrors?: unknown[];
}

export interface CompileWorkflowResult {
	success: boolean;
	message?: string;
	workflowId: string;
	version: string | number;
	recompiled?: boolean;
	timestamp?: string;
	imageId?: string;
	registered?: boolean;
	binarySize?: number;
	binaryChecksum?: string;
	translatedPath?: string;
	error?: string;
}

export interface ExecuteWorkflowPayload {
	inputs: {
		data?: Record<string, unknown>;
		variables?: Record<string, unknown>;
		[key: string]: unknown;
	};
	debug?: boolean | null;
	runLabel?: string | null;
	permissions?: RunPermissions | null;
}

export interface ExecuteWorkflowResult {
	instanceId: string;
	status: string;
}

export interface ReplEvalRequest {
	source: string;
	requires?: Array<{ namespace: string; alias?: string }>;
	helpers?: string[];
	locals?: Record<string, unknown>;
	data?: unknown;
	variables?: Record<string, unknown>;
	state?: Record<string, unknown>;
	stateSchema?: Record<string, string>;
	trace?: boolean;
	timeoutSecs?: number | null;
}

export interface ReplBindingUpdate {
	name: string;
	value: unknown;
}

export interface ReplTraceEvent {
	kind: string;
	payload?: unknown;
	stepId?: string;
	message?: string;
	data?: unknown;
}

export interface ReplEvalResponse {
	success: boolean;
	value?: unknown;
	binding?: ReplBindingUpdate | null;
	helperAdded?: string | null;
	state?: Record<string, unknown> | null;
	trace?: ReplTraceEvent[];
	diagnostics?: DiagnosticView[];
	error?: string | null;
	compileMs: number;
	execMs: number;
	/** Sent by engines before runtara 14.0.1; newer ones leave it out. */
	stdlibMode?: string;
}

// ---------------------------------------------------------------- BlobRef & workspace blob storage

/** Canonical opaque BlobRef sentinel handle (`crates/runtara-dsl/src/blob_ref.rs`). */
export interface BlobRef {
	$runtaraBlob: string;
	filename?: string | null;
	contentType: string;
	sizeBytes: number;
	sha256?: string | null;
}

export interface BlobUploadInitRequest {
	filename?: string | null;
	contentType: string;
	sizeBytes?: number | null;
	idempotencyKey?: string | null;
}

export interface BlobUploadInitResponse {
	blobId: string;
	uploadMode: 'presigned_put' | 'engine_proxy';
	uploadUrl: string;
	maxBytes: number;
	expiresAt: string;
}

export interface BlobPreviewUrlResponse {
	url: string;
	mode: string;
	expiresAt: string;
	contentType: string;
	filename?: string | null;
	activeMime: boolean;
}

export interface TenantBlobConfig {
	storageMode: 'platform_scratch' | 'byo_connection';
	connectionId?: string | null;
	bucket?: string | null;
	prefix?: string | null;
	ttlPolicy: 'retain' | 'ephemeral';
}

export interface DryRunBlobFixture {
	filename?: string | null;
	contentType: string;
	sizeBytes?: number | null;
	sha256?: string | null;
	contentText?: string | null;
	contentBase64?: string | null;
}

export type DryRunUnmockedMode = 'error' | 'synthesize' | 'real';

export interface DryRunPrepareRequest {
	workflowId?: string | null;
	version?: number | null;
	source?: string | null;
}

export interface DryRunPrepareResponse {
	effects?: Array<{
		key: string;
		kind: string;
		capability?: string | null;
		line?: number | null;
	}>;
	mocks?: Record<string, unknown>;
}

export interface DryRunRequest {
	workflowId?: string | null;
	version?: number | null;
	source?: string | null;
	data?: unknown;
	mocks?: Record<string, unknown>;
	clock?: number | null;
	unmocked?: DryRunUnmockedMode;
	variables?: Record<string, unknown>;
	state?: Record<string, unknown>;
	timeoutSecs?: number | null;
	blobFixtures?: Record<string, DryRunBlobFixture>;
}

export interface DryRunTraceEntry {
	key: string;
	kind: string;
	iteration?: number | null;
	line?: number | null;
	input: unknown;
	inputCheck?: string[];
	output?: unknown;
	outputCheck?: string[];
	mocked: string;
}

export interface DryRunResponse {
	outcome: string;
	output?: unknown;
	error?: { code?: string; message?: string } | null;
	trace: DryRunTraceEntry[];
	compileMs?: number;
	execMs?: number;
}

// ---------------------------------------------------------------- starts, versions, upgrades, capability test & AI harness DTOs

export type {
	AiUsageRollupResponse,
	CreateInvocationTriggerRequest,
	InvocationTrigger,
	LlmModelInfo,
	LlmModelsCatalogResponse,
	LlmModelsErrorResponse,
	ModelUsageBreakdownDto,
	PublishedWorkflowAgentDto,
	StarterTemplateDto as StarterTemplate,
	StarterTemplatesResponse,
	TestAgentErrorResponse,
	TestAgentRequest,
	TestAgentResponse,
	TokenUsageTotalsDto,
	UpgradableRun,
	UpgradableRuns,
	UpgradableRunsPage,
	UpdateInvocationTriggerRequest,
	UpgradeApplied,
	UpgradeApplyRequest,
	UpgradeCheck,
	UpgradeCheckRequest,
	UpgradeDecision,
	UpgradeJob,
	UpgradeJobRun,
	UpgradeJobState,
	UpgradeJobView,
	UpgradeRunsRequest,
	WorkflowUsageBreakdownDto,
	WorkflowVersionInfoDto as WorkflowVersionInfo
} from './generated/RuntaraRuntimeApi';
