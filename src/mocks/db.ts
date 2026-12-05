// The mock server's in-memory database. Records are richer than the API's
// projections; engine.ts derives everything the API returns from them.
import type {
	AiTool,
	AnswerManyResult,
	ConnectionStatus,
	Dimension,
	ExecutionPlan,
	FactType,
	HelpArea,
	Id,
	LayoutSidecar,
	OwnerRef,
	PendingStart,
	RunStatus,
	RunStep,
	SchemaField,
	SetupState,
	Space,
	Start,
	StatusLabel,
	Structure,
	SubmitDecisionResponse,
	WorkflowDraft,
	Workspace
} from '#lib/api/types.js';

export interface StepDef {
	stepId?: Id;
	name: string;
	type: string; // "Http", "Table", "Condition", "Slack", "HumanInput", …
	kindLabel: string; // "HTTP · Supplier API"
	connectionId?: Id;
	tableId?: Id;
}

export interface WorkflowRec {
	id: Id;
	name: string;
	description?: string;
	spaceId: Id;
	tags: Id[];
	shares?: Id[];
	owner?: OwnerRef | null;
	start: Start | null;
	steps: StepDef[];
	/** Hand-off: a workflow this one calls (02). */
	calls: Id | null;
	/** Tables its steps save to (the runtime's Table step); fixtures only. */
	writes: Id[];
	connectionIds: Id[];
	needsApp: string | null;
	version: number;
	created: string;
	updated: string;
	lispSource?: string | null;
	layoutSidecar?: LayoutSidecar | null;
	trackEvents?: boolean;
	memoryMb?: number;
	path?: string;
	/** The state its runs save (records, 16). */
	stateSchema?: Record<string, SchemaField> | null;
}

export interface ConnectionRec {
	id: Id;
	title: string;
	app: string;
	spaceId: Id;
	tags: Id[];
	shares?: Id[];
	owner?: OwnerRef | null;
	status: ConnectionStatus;
	health: StatusLabel;
	validUntil: string | null;
	createdAt: string;
}

/**
 * A table a workflow's Table steps read or write. The console no longer shows tables (08);
 * the fixtures keep them only so those steps can name what they use.
 */
export interface TableRec {
	id: Id;
	name: string;
	spaceId: Id;
}

export interface RunRec {
	id: Id;
	workflowId: Id;
	startedAt: string;
	durationMs: number | null;
	status: RunStatus;
	startedBy: string;
	startedByAt: string;
	failedStep: number | null;
	decisionId: Id | null;
	retriedAt: string | null;
	retriedFromStep: number | null;
	/** True when this run called another space's workflow (a hand-off). */
	handoff: boolean;
	payload: unknown;
	version: number;
	/** Optional fields (absent in older saved state). */
	runLabel?: string | null;
	parentId?: Id | null;
	state?: Record<string, unknown> | null;
	stateUpdatedAt?: string | null;
	/** What a paused run was doing before, to resume it. */
	pausedFrom?: RunStatus | null;
	/** A stop by a person. */
	stoppedByPerson?: boolean;
}

/**
 * A run waiting at a wait-for-signal step, as the platform holds it: the
 * action (label, message, context, requestedAt) and the step's config,
 * already evaluated against the run's data. Fields marked NEW are the
 * optional wait-step extensions in 13-api.md 1.9.
 */
export interface WaitRec {
	id: Id;
	requestId: Id;
	runId: Id;
	workflowId: Id;
	label: string;
	message: string;
	context: [string, string][];
	actionKey?: string;
	questionTemplate?: string;
	factTypes?: Record<string, FactType>;
	factValues?: Record<string, string | number | null>;
	responseSchema: Record<string, SchemaField>;
	/** NEW */
	warning: string | null;
	/** NEW */
	assignee: { kind: 'person' | 'team'; id: Id } | null;
	timeoutMs: number | null;
	/** NEW */
	onTimeout: 'fail' | 'remind' | null;
	requestedAt: string;
	status: 'open' | 'answered';
	receipt: { payload: Record<string, unknown>; note: string | null; by: Id; at: string } | null;
}

export interface OnboardingRec {
	setup: SetupState;
	aiTool: AiTool | null;
	aiStatus: 'none' | 'waiting' | 'connected';
	aiConnectedAt: string | null;
	gettingStartedDismissed: boolean;
	members: number;
	structure: Structure | null;
	areas: HelpArea[];
}

export interface AccessRec {
	me: import('#lib/api/types.js').Me;
	tenants: import('#lib/api/types.js').MyTenants['tenants'];
	/** The workspace's limits the mock enforces (none unless a test sets one). */
	limits?: Partial<Record<import('#lib/api/types.js').LimitName, number>>;
	serverVersion: string;
	maintenance: boolean;
}

export interface Db {
	fixture: 'acme' | 'fresh';
	seq: number; // id counter
	workspace: Workspace;
	dimensions: Dimension[];
	spaces: Space[];
	workflows: WorkflowRec[];
	/** A start's settings as saved through PUT /triggers/{id} (a schedule's expression). */
	startConfig?: Record<Id, Record<string, unknown>>;
	/** A workflow start's own settings as saved through PUT /triggers/{id}. */
	startMeta?: Record<Id, { active?: boolean; name?: string; single_instance?: boolean }>;
	/** Starts added to an existing workflow (POST /triggers with its workflow). */
	addedStarts?: {
		id: Id;
		workflowId: Id;
		type: 'HTTP' | 'CRON' | 'EMAIL' | 'APPLICATION';
		created: string;
	}[];
	connections: ConnectionRec[];
	tables: TableRec[];
	/** Newest first. */
	runs: RunRec[];
	/** Materialised steps for runs that were opened or changed. */
	steps: Record<Id, RunStep[]>;
	decisions: WaitRec[];
	/** Team names, for assignees. */
	teams: Record<Id, string>;
	starts: Record<Id, PendingStart>;
	onboarding: OnboardingRec;
	/** Access (13, Part 0) as the simulator set it; defaults when absent. */
	access?: AccessRec;
	/** Settings: people and API keys; made on first use when absent. */
	people?: import('#lib/api/types.js').People;
	apiKeys?: import('#lib/api/types.js').ApiKey[];
	/** Client operationId idempotency cache for single & bulk decision answers. */
	idempotency?: Record<
		string,
		{ kind: 'submit'; receipt: SubmitDecisionResponse } | { kind: 'bulk'; result: AnswerManyResult }
	>;
	/** Workflow editor drafts and published execution plans (Spec 15). */
	plans?: Record<Id, { draft?: WorkflowDraft; live?: ExecutionPlan }>;
}

// ---------------------------------------------------------------- helpers

/** Deterministic PRNG (mulberry32) so fixtures are the same every load. */
export function rng(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function nextId(db: Db, prefix: string): Id {
	db.seq += 1;
	return `${prefix}_${db.seq.toString(36).padStart(6, '0')}`;
}

function localDateTimeParts(timeZone: string, ms: number) {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).formatToParts(new Date(ms));
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	return {
		year: get('year'),
		month: get('month'),
		day: get('day'),
		hour: get('hour') % 24,
		minute: get('minute'),
		second: get('second')
	};
}

/** Midnight today in a time zone, as epoch ms. */
export function startOfDay(timeZone: string, now = Date.now()): number {
	const nowSecMs = Math.floor(now / 1000) * 1000;
	const p = localDateTimeParts(timeZone, nowSecMs);
	const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	const targetWallAsUtc = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0);
	let candidate = targetWallAsUtc - (wallAsUtc - nowSecMs);
	for (let i = 0; i < 2; i++) {
		const cp = localDateTimeParts(timeZone, candidate);
		const candidateWallAsUtc = Date.UTC(
			cp.year,
			cp.month - 1,
			cp.day,
			cp.hour,
			cp.minute,
			cp.second
		);
		const diff = targetWallAsUtc - candidateWallAsUtc;
		if (diff === 0) break;
		candidate += diff;
	}
	return candidate;
}

export function hourStart(now = Date.now()): number {
	return now - (now % 3_600_000);
}

export function iso(ms: number): string {
	return new Date(ms).toISOString();
}
