// The event simulator: makes things happen on the mock server so live
// behaviour can be seen and tested. In the browser it is `window.__mock`.
import type { Id } from '#lib/api/types.js';
import type { LimitName, Permission } from '#lib/api/types.js';
import { VIEWER_PERMISSIONS, permissionMap, type Engine } from './engine';

export interface Simulator {
	/** Starts a run now. Defaults to a workflow deep in Finance › Payables › Vendor bills. */
	newRun(workflowId?: Id): Id;
	/** Moves a running run one step on. */
	runStep(runId: Id): void;
	/** Fails the step a run is on. Defaults to the newest running run. */
	failStep(runId?: Id): Id;
	/** Finishes a run. */
	finishRun(runId: Id): void;
	/** A new question waiting on me (or my team, or anyone). Returns the decision id. */
	newDecision(opts?: {
		team?: boolean;
		anyone?: boolean;
		question?: string;
		workflowId?: Id;
		actionKey?: string;
		questionTemplate?: string;
		context?: [string, string][];
	}): Id;
	/** The AI tool's first MCP request arrives. */
	mcpRequest(): void;
	/** A real first payload arrives at the newest listening start. */
	firstPayload(startId?: Id): void;
	/** Cuts the event stream. With forget, the server also loses subscriptions. */
	dropConnection(opts?: { forget?: boolean }): void;
	/** Accepts streams again; the client reconnects. */
	restoreConnection(): void;
	/** Makes API requests whose path contains `part` fail (null stops it); 500 unless a status and body are given. */
	failRequests(part: string | null, opts?: { status?: number; body?: unknown }): void;
	/** Sets the caller's permissions: 'owner' (everything), 'viewer' (read only), or an explicit list. */
	setPermissions(role: 'owner' | 'viewer' | string[]): void;
	/** Sets one of the workspace's limits (null lifts it); going over it is refused with LIMIT_EXCEEDED. */
	setLimit(limit: LimitName, maximum: number | null): void;
	/** Puts the server in or out of maintenance (503 everywhere). */
	setMaintenance(on: boolean): void;
	/** The version /health reports. */
	setServerVersion(version: string): void;
	/** Starts a run as a child of another (control:start). */
	newChildRun(parentRunId: Id, workflowId?: Id): Id;
	/** Who holds which topics right now. */
	subscriptions(): Record<string, string[]>;
	/** Workflow ids by name, for tests. */
	workflowId(name: string): Id | undefined;
	/** The latest start still listening for its first payload, or null. */
	latestListeningId(): Id | null;
}

export function createSimulator(engine: Engine): Simulator {
	const deepWorkflow = () =>
		engine.db.workflows.find((w) => w.name === 'Read invoices that arrive by email')?.id ??
		engine.db.workflows[0]?.id;
	return {
		newRun(workflowId) {
			const id = workflowId ?? deepWorkflow();
			if (!id) throw new Error('No workflow to run');
			return engine.startRun(id).id;
		},
		runStep(runId) {
			engine.advanceRun(runId);
		},
		failStep(runId) {
			const id = runId ?? engine.db.runs.find((r) => r.status === 'running')?.id ?? this.newRun();
			engine.failRun(id);
			return id;
		},
		finishRun(runId) {
			engine.finishRun(runId);
		},
		newDecision(opts) {
			return engine.createDecision(opts).id;
		},
		mcpRequest() {
			engine.mcpRequest();
		},
		latestListeningId() {
			return engine.latestListening()?.id ?? null;
		},
		firstPayload(startId) {
			const s = startId ? engine.pendingStart(startId) : engine.latestListening();
			if (!s) throw new Error('No start is listening');
			engine.receive(s.id, 'real');
		},
		dropConnection(opts) {
			engine.bus.drop(opts);
		},
		restoreConnection() {
			engine.bus.restore();
			if (typeof window !== 'undefined') window.dispatchEvent(new Event('online'));
		},
		failRequests(part, opts) {
			engine.failing = part
				? { part, status: opts?.status ?? 500, body: opts?.body ?? null }
				: null;
		},
		setPermissions(role) {
			const list =
				role === 'owner'
					? (Object.keys(defaultPermissions()) as Permission[])
					: role === 'viewer'
						? VIEWER_PERMISSIONS
						: (role as Permission[]);
			engine.access = {
				...engine.access,
				me: {
					...engine.access.me,
					role: typeof role === 'string' ? role : 'custom',
					permissions: permissionMap(list)
				}
			};
		},
		setLimit(limit, maximum) {
			const limits = { ...engine.access.limits };
			if (maximum === null) delete limits[limit];
			else limits[limit] = maximum;
			engine.access = { ...engine.access, limits };
		},
		setMaintenance(on) {
			engine.access = { ...engine.access, maintenance: on };
			if (!on && typeof window !== 'undefined') window.dispatchEvent(new Event('online'));
		},
		setServerVersion(version) {
			engine.access = { ...engine.access, serverVersion: version };
		},
		newChildRun(parentRunId, workflowId) {
			const id =
				workflowId ??
				engine.db.workflows.find((w) => w.name === 'Issue refunds')?.id ??
				engine.db.workflows[0].id;
			return engine.startRun(id, { parentId: parentRunId }).id;
		},
		subscriptions() {
			return engine.bus.subscriptions();
		},
		workflowId(name) {
			return engine.db.workflows.find((w) => w.name === name)?.id;
		}
	};
}

function defaultPermissions() {
	return permissionMap([
		'workflow:read',
		'workflow:create',
		'workflow:update',
		'workflow:delete',
		'workflow:execute',
		'workflow:folder_rename',
		'invocation_history:read',
		'trigger:read',
		'trigger:create',
		'trigger:update',
		'trigger:delete',
		'connection:read',
		'connection:create',
		'connection:update',
		'connection:delete',
		'database:read',
		'database:create',
		'database:update',
		'database:delete',
		'analytics:read'
	]);
}
