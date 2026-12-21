// The console's HTTP client for the Core and Onboarding APIs (13-api.md).
// Every call returns its data and the Live-Cursor the data already includes.
// Existing runtime endpoints are backed by the OpenAPI-generated RuntimeApi client.
import { withTenant } from '#lib/app/access.js';
import { limitNotice } from '#lib/app/limits.js';
import {
	Api as RuntimeApi,
	type CreateApiKeyRequest,
	type HttpResponse
} from './generated/RuntaraRuntimeApi';
import type * as T from './types';
import { tidyDecision, tidyQuestion } from '#lib/domain/decision-words.js';

export type * as RuntimeApiTypes from './generated/RuntaraRuntimeApi';

export class ApiRequestError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		/** The error response body, for errors that carry data (e.g. a 409 source_conflict). */
		readonly body?: unknown
	) {
		super(plainRefusal(status, message));
	}
}

/**
 * The server's permission refusals name a permission ("Your role does not permit
 * workflow:execute"); people read what it means instead.
 */
export function plainRefusal(status: number, message: string): string {
	if (status !== 403) return message;
	const m = /does not permit ([a-z_]+):([a-z_]+)/i.exec(message);
	if (!m) return message;
	const what: Record<string, string> = {
		'workflow:execute': 'run workflows',
		'workflow:create': 'make workflows',
		'workflow:update': 'change workflows',
		'workflow:delete': 'delete this workflow',
		'trigger:create': 'add starts',
		'trigger:update': 'change starts',
		'trigger:delete': 'remove starts',
		'connection:create': 'connect apps',
		'connection:delete': 'remove connections',
		'workflow:folder_rename': 'change spaces'
	};
	const action = what[`${m[1]}:${m[2]}`.toLowerCase()] ?? 'do that';
	return `Your role here does not let you ${action}. An owner or admin can change your role.`;
}

export interface Result<D> {
	data: D;
	cursor: T.Cursor;
}

type Query = Record<string, string | number | boolean | undefined | null>;

/** Who is calling and for which workspace (13, Part 0); set once the session is known. */
export interface RequestContext {
	base: string;
	tenant: string | null;
	strip: boolean;
	token: () => Promise<string | null>;
	/** Static headers attached to every API and live-stream request (e.g. X-Requested-With in trust_proxy mode). */
	extraHeaders?: Record<string, string>;
	/** A 503: the server is in maintenance. */
	onUnavailable?: () => void;
	/** A 401: try silent refresh; return true to retry the request once. */
	onUnauthorized?: () => Promise<boolean> | boolean;
	/** A 403/429 `LIMIT_EXCEEDED`: the request would go over one of the workspace's limits. */
	onLimit?: (refusal: T.LimitRefusal) => void;
	/** A 403 NOT_A_MEMBER: the caller was removed from the workspace while signed in. */
	onNotMember?: () => void;
}

const ctx: RequestContext = {
	base: (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, ''),
	tenant: null,
	strip: true,
	token: () => Promise.resolve(null)
};

export function configureRequests(next: Partial<RequestContext>) {
	Object.assign(ctx, next);
	if (next.base !== undefined) ctx.base = next.base.replace(/\/$/, '');
}
/** Tests in Node need an absolute origin. */
export function setApiBase(url: string) {
	ctx.base = url.replace(/\/$/, '');
}
export function apiBase() {
	return ctx.base;
}
export function requestContext(): Readonly<RequestContext> {
	return ctx;
}

/**
 * A space id the console made up because the server has no spaces (headless): the server
 * does not know it, so list queries leave it (and its cut) out instead of sending it.
 */
let placeholderSpaceId: string | null = null;
export function setPlaceholderSpace(id: string | null) {
	placeholderSpaceId = id;
}

export function url(path: string, query?: Query, noTenant = false): string {
	const q = new URLSearchParams();
	const dropScope = placeholderSpaceId !== null && query?.spaceId === placeholderSpaceId;
	for (const [k, v] of Object.entries(query ?? {})) {
		if (dropScope && (k === 'spaceId' || k === 'cut')) continue;
		if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
	}
	const qs = q.toString();
	const resolved = noTenant ? path : withTenant(path, ctx.tenant, ctx.strip);
	return `${ctx.base}${resolved}${qs ? `?${qs}` : ''}`;
}

export async function authHeaders(): Promise<Record<string, string>> {
	const token = await ctx.token();
	return {
		...ctx.extraHeaders,
		...(token ? { Authorization: `Bearer ${token}` } : {})
	};
}

const NO_TENANT_PATHS = new Set(['/api/runtime/me/tenants', '/health']);

function normalizeHeaders(h?: HeadersInit): Record<string, string> {
	if (!h) return {};
	if (h instanceof Headers) return Object.fromEntries(h.entries());
	if (Array.isArray(h)) return Object.fromEntries(h);
	return { ...h };
}

async function dispatchFetch(
	targetUrl: string,
	makeInit: () => Promise<RequestInit>,
	retried = false
): Promise<Response> {
	let res: Response;
	try {
		res = await fetch(targetUrl, await makeInit());
	} catch {
		throw new ApiRequestError(0, 'network', 'Runtara cannot be reached right now.');
	}
	if (res.status === 503) {
		ctx.onUnavailable?.();
		throw new ApiRequestError(503, 'unavailable', 'Runtara is being updated.');
	}
	if (res.status === 401) {
		if (!retried && ctx.onUnauthorized && (await ctx.onUnauthorized())) {
			return dispatchFetch(targetUrl, makeInit, true);
		}
		throw new ApiRequestError(401, 'unauthorized', 'Your session has expired.');
	}
	if (res.status === 403 || res.status === 429) {
		const body = (await res
			.clone()
			.json()
			.catch(() => null)) as (Partial<T.LimitRefusal> & { error?: string }) | null;
		if (body?.error === 'NOT_A_MEMBER') {
			ctx.onNotMember?.();
			throw new ApiRequestError(
				403,
				'NOT_A_MEMBER',
				'You are no longer a member of this workspace.'
			);
		}
		if (body?.code === 'LIMIT_EXCEEDED') {
			const refusal = body as T.LimitRefusal;
			ctx.onLimit?.(refusal);
			throw new ApiRequestError(
				res.status,
				'LIMIT_EXCEEDED',
				refusal.limit && refusal.maximum !== undefined
					? limitNotice(refusal).text
					: (body.message ?? 'This workspace has reached one of its limits.'),
				body
			);
		}
	}
	return res;
}

async function send(
	method: string,
	path: string,
	opts: { query?: Query; body?: unknown; noTenant?: boolean }
): Promise<Response> {
	return dispatchFetch(url(path, opts.query, opts.noTenant), async () => ({
		method,
		headers: {
			...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
			...(await authHeaders())
		},
		body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
	}));
}

async function runtimeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
	const qIdx = raw.indexOf('?');
	const path = qIdx >= 0 ? raw.slice(0, qIdx) : raw;
	const qs = qIdx >= 0 ? raw.slice(qIdx) : '';
	const resolved = NO_TENANT_PATHS.has(path) ? path : withTenant(path, ctx.tenant, ctx.strip);
	const targetUrl = `${ctx.base}${resolved}${qs}`;

	return dispatchFetch(targetUrl, async () => ({
		...init,
		headers: {
			...normalizeHeaders(init?.headers),
			...(await authHeaders())
		},
		body: init?.body ?? undefined
	}));
}

/** OpenAPI-generated Runtara Runtime API client wired to tenant prefixing, auth refresh, and error hooks. */
export const runtimeApi = new RuntimeApi({
	baseUrl: '',
	customFetch: runtimeFetch
});

type RawErrorBody = {
	error?: string;
	code?: string;
	message?: string | null;
};

async function toGeneratedError(err: unknown): Promise<ApiRequestError> {
	if (err instanceof ApiRequestError) return err;
	if (err && typeof err === 'object' && 'status' in err) {
		const res = err as HttpResponse<unknown, unknown>;
		let body: RawErrorBody | null = null;
		if (res.error && typeof res.error === 'object' && !(res.error instanceof Error)) {
			body = res.error;
		} else if (typeof res.clone === 'function' && !res.bodyUsed) {
			body = (await res
				.clone()
				.json()
				.catch(() => null)) as RawErrorBody | null;
		}
		return new ApiRequestError(
			res.status,
			body?.code ?? body?.error ?? 'unknown',
			body?.message || body?.error || 'Something went wrong.',
			body ?? undefined
		);
	}
	return new ApiRequestError(0, 'unknown', 'Something went wrong.');
}

async function callGeneratedPlain<D>(promise: Promise<HttpResponse<unknown, unknown>>): Promise<D> {
	try {
		const res = await promise;
		if (res.status === 204) return undefined as D;
		return res.data as D;
	} catch (err) {
		throw await toGeneratedError(err);
	}
}

async function callGeneratedEnvelope<D>(
	promise: Promise<HttpResponse<unknown, unknown>>
): Promise<Result<D>> {
	let res: HttpResponse<unknown, unknown>;
	try {
		res = await promise;
	} catch (err) {
		throw await toGeneratedError(err);
	}
	const cursor = res.headers.get('Live-Cursor') ?? '';
	if (res.status === 202 || res.status === 204) {
		if (res.data === null || res.data === undefined) {
			return { data: undefined as D, cursor };
		}
		if (typeof res.data === 'object' && 'data' in res.data) {
			return { data: (res.data as T.ApiOk<D>).data, cursor };
		}
		return { data: res.data as D, cursor };
	}
	if (res.data && typeof res.data === 'object' && 'success' in res.data) {
		const envelope = res.data as T.ApiOk<D> | (T.ApiError & { code?: string });
		if (envelope.success === false) {
			throw new ApiRequestError(
				res.status,
				envelope.code ?? envelope.error ?? 'unknown',
				envelope.message || envelope.error || 'Something went wrong.'
			);
		}
		return { data: envelope.data, cursor };
	}
	return { data: res.data as D, cursor };
}

async function request<D>(
	method: string,
	path: string,
	opts: { query?: Query; body?: unknown; noTenant?: boolean } = {}
): Promise<Result<D>> {
	const res = await send(method, path, opts);
	const cursor = res.headers.get('Live-Cursor') ?? '';
	if (res.status === 202 || res.status === 204) {
		const text = await res.text();
		if (!text) return { data: undefined as D, cursor };
		const json = JSON.parse(text) as T.ApiOk<D>;
		return { data: json.data, cursor };
	}
	const json = (await res.json().catch(() => null)) as
		T.ApiOk<D> | (T.ApiError & { code?: string }) | null;
	if (!res.ok || !json || json.success === false) {
		const err = json && json.success === false ? json : null;
		throw new ApiRequestError(
			res.status,
			err?.code ?? err?.error ?? 'unknown',
			err?.message || err?.error || 'Something went wrong.',
			json ?? undefined
		);
	}
	return { data: json.data, cursor };
}

/** Existing endpoints that answer plain JSON, without the { success, data } envelope. */
async function getPlain<D>(path: string, noTenant = false): Promise<D> {
	const res = await send('GET', path, { noTenant });
	if (!res.ok) throw new ApiRequestError(res.status, 'unknown', 'Something went wrong.');
	return (await res.json()) as D;
}

/** Existing plain-JSON runtime endpoints: errors as { error, code?, message? }. */
async function plain<D>(method: string, path: string, body?: unknown): Promise<D> {
	const res = await send(method, path, { body });
	if (!res.ok) {
		const e = (await res.json().catch(() => null)) as {
			error?: string;
			code?: string;
			message?: string | null;
		} | null;
		throw new ApiRequestError(
			res.status,
			e?.code ?? e?.error ?? 'unknown',
			e?.message || e?.error || 'Something went wrong.'
		);
	}
	const text = res.status === 204 ? '' : await res.text();
	return (text ? JSON.parse(text) : undefined) as D;
}

const get = <D>(path: string, query?: Query) => request<D>('GET', path, { query });
const post = <D>(path: string, body?: unknown) => request<D>('POST', path, { body: body ?? {} });
const enc = (v: string) => encodeURIComponent(v);

/** A catalog query without its empty parts (an absent `q` and a null cursor are not sent). */
function catalogQuery(
	query: T.CatalogPageQuery,
	extra: Record<string, string | number> = {}
): Record<string, string | number> {
	const out: Record<string, string | number> = { ...extra };
	if (query.q?.trim()) out.q = query.q.trim();
	if (query.limit !== undefined) out.limit = query.limit;
	if (query.cursor) out.cursor = query.cursor;
	return out;
}

const RT = '/api/runtime';
const OB = '/api/onboarding';

export interface LibraryQuery {
	spaceId?: string;
	cut?: string;
	deep?: boolean;
	q?: string;
	flag?: string;
	sort?: string;
	page?: number;
	size?: number;
}

export const access = {
	me: () => getPlain<T.Me>('/api/runtime/me'),
	/** Asked without a tenant in the path. */
	myTenants: async () => {
		const res = await send('GET', '/api/runtime/me/tenants', { noTenant: true });
		if (!res.ok)
			throw new ApiRequestError(res.status, 'unknown', 'Your workspaces could not be loaded.');
		return (await res.json()) as T.MyTenants;
	},
	/** At the server's root, without a tenant. */
	health: async (): Promise<{ status: number; body: T.Health | null }> => {
		const res = await fetch(`${ctx.base}/health`);
		return { status: res.status, body: res.ok ? ((await res.json()) as T.Health) : null };
	}
};

export const core = {
	workspace: () => get<T.Workspace>(`${RT}/workspace`),
	spaces: () => get<T.SpacesResponse>(`${RT}/spaces`),
	createSpace: (req: T.CreateSpaceRequest) => post<T.Space>(`${RT}/spaces`, req),
	createDimension: (req: T.CreateDimensionRequest) =>
		callGeneratedEnvelope<T.Dimension>(runtimeApi.api.createDimension(req)),
	templates: () =>
		callGeneratedEnvelope<T.StarterTemplatesResponse>(runtimeApi.api.listTemplatesHandler()).then(
			(r) => r.data
		),
	llmModels: (provider?: string) =>
		callGeneratedPlain<T.LlmModelsCatalogResponse>(
			runtimeApi.api.getLlmModelsHandler(provider ? { provider } : undefined)
		),
	updateWorkspace: (req: T.UpdateWorkspaceRequest) =>
		request<T.Workspace>('PATCH', `${RT}/workspace`, { body: req }),
	updateSpace: (spaceId: T.Id, req: T.UpdateSpaceRequest) =>
		request<T.Space>('PATCH', `${RT}/spaces/${enc(spaceId)}`, { body: req }),
	/** Removes a space with nothing inside it; `dryRun` only counts what would move. */
	removeSpace: (spaceId: T.Id, opts?: { dryRun?: boolean }) =>
		request<T.SpaceRemoval>('DELETE', `${RT}/spaces/${enc(spaceId)}`, {
			query: opts?.dryRun ? { dryRun: true } : undefined
		}),
	rollup: (scope: T.Scope, children = false) =>
		get<T.RollupResponse>(`${RT}/spaces/${enc(scope.spaceId)}/rollup`, {
			cut: scope.cut,
			children
		}),
	groups: (spaceId: string, by: string) =>
		get<T.GroupsResponse>(`${RT}/spaces/${enc(spaceId)}/groups`, { by }),
	overview: (scope: T.Scope) =>
		get<T.SpaceOverview>(`${RT}/spaces/${enc(scope.spaceId)}/overview`, { cut: scope.cut }),
	spaceAiUsage: (
		spaceId: string,
		query?: { cut?: string; since?: string; until?: string; workflowId?: string }
	) =>
		callGeneratedEnvelope<T.AiUsageRollupResponse>(
			runtimeApi.api.getSpaceAiUsage(enc(spaceId), query)
		).then((r) => r.data),
	workflows: (q: LibraryQuery) =>
		get<T.Page<T.WorkflowSummary>>(`${RT}/workflows`, { view: 'summary', ...q }),
	/** Where a workflow lives (`spaceId`) and the other-dimension spaces it is in (`tags`). */
	placeWorkflow: (id: string, req: { spaceId?: string; tags?: string[] }) =>
		request<T.WorkflowSummary>('PATCH', `${RT}/workflows/${enc(id)}/placement`, { body: req }).then(
			(r) => r.data
		),
	connections: (q: LibraryQuery) =>
		get<T.Page<T.ConnectionSummary>>(`${RT}/connections`, { view: 'summary', ...q }),
	workflowOverview: (id: string) => get<T.WorkflowOverview>(`${RT}/workflows/${enc(id)}/overview`),
	connectionOverview: (id: string) =>
		get<T.ConnectionOverview>(`${RT}/connections/${enc(id)}/overview`),
	runs: (q: T.RunQuery & { page?: number; size?: number }) =>
		get<T.Page<T.RunSummary>>(`${RT}/executions`, { view: 'summary', ...q }),
	runSummary: (req: T.ExecutionSummaryRequest) =>
		post<T.ExecutionSummary>(`${RT}/executions/summary`, req),
	run: (id: string) => get<T.RunDetail>(`${RT}/workflows/instances/${enc(id)}`),
	steps: (
		workflowId: string,
		runId: string,
		opts?: {
			expandScopes?: boolean;
			scopeId?: string;
			parentScopeId?: string;
			rootScopesOnly?: boolean;
			stepIds?: string[];
			status?: string;
			sortOrder?: 'asc' | 'desc';
			limit?: number;
			offset?: number;
		}
	) =>
		get<T.StepsResponse>(
			`${RT}/workflows/${enc(workflowId)}/instances/${enc(runId)}/steps`,
			opts
				? {
						expandScopes: opts.expandScopes,
						scopeId: opts.scopeId,
						parentScopeId: opts.parentScopeId,
						rootScopesOnly: opts.rootScopesOnly,
						stepIds: opts.stepIds?.length ? opts.stepIds.join(',') : undefined,
						status: opts.status,
						sortOrder: opts.sortOrder,
						limit: opts.limit,
						offset: opts.offset
					}
				: undefined
		),
	stepEvents: (
		workflowId: string,
		runId: string,
		query?: {
			eventType?: string;
			subtype?: string;
			scopeId?: string;
			parentScopeId?: string;
			rootScopesOnly?: boolean;
			sortOrder?: 'asc' | 'desc';
			limit?: number;
			offset?: number;
			payloadContains?: string;
			createdAfter?: string;
			createdBefore?: string;
		}
	) =>
		get<T.StepEventsResponse>(
			`${RT}/workflows/${enc(workflowId)}/instances/${enc(runId)}/step-events`,
			query
		),
	checkInstanceUpgrade: (instanceId: string, reqOrVersion?: number | T.UpgradeCheckRequest) =>
		callGeneratedEnvelope<T.UpgradeCheck>(
			runtimeApi.api.checkUpgradeHandler(
				enc(instanceId),
				typeof reqOrVersion === 'number' ? { version: reqOrVersion } : (reqOrVersion ?? {})
			)
		).then((r) => r.data),
	upgradeInstance: (instanceId: string, req: T.UpgradeApplyRequest) =>
		callGeneratedEnvelope<T.UpgradeApplied>(
			runtimeApi.api.applyUpgradeHandler(enc(instanceId), req)
		).then((r) => r.data),
	listUpgradeRuns: (workflowId: string) =>
		callGeneratedEnvelope<T.UpgradeJob[]>(
			runtimeApi.api.listRunUpgradesHandler(enc(workflowId))
		).then((r) => r.data),
	startUpgradeRuns: (workflowId: string, req: T.UpgradeRunsRequest = {}) =>
		callGeneratedEnvelope<T.UpgradeJob>(
			runtimeApi.api.startRunUpgradesHandler(enc(workflowId), req)
		).then((r) => r.data),
	getUpgradeRunJob: (
		workflowId: string,
		jobId: string,
		query?: { after?: string; limit?: number; moved?: boolean }
	) =>
		callGeneratedEnvelope<T.UpgradeJobView>(
			runtimeApi.api.getRunUpgradesHandler(enc(workflowId), enc(jobId), query)
		).then((r) => r.data),
	cancelUpgradeRunJob: (workflowId: string, jobId: string) =>
		callGeneratedEnvelope<T.UpgradeJobView>(
			runtimeApi.api.cancelRunUpgradesHandler(enc(workflowId), enc(jobId))
		).then((r) => r.data),
	retry: (runId: string, fromStep: number) =>
		post<T.RunDetail>(`${RT}/workflows/instances/${enc(runId)}/retry`, { fromStep }),
	pause: (runId: string) =>
		callGeneratedEnvelope<T.PauseResult>(runtimeApi.api.pauseInstanceHandler(enc(runId))),
	resume: (runId: string) =>
		callGeneratedEnvelope<void>(runtimeApi.api.resumeInstanceHandler(enc(runId))),
	stop: (runId: string) =>
		callGeneratedEnvelope<void>(runtimeApi.api.stopInstanceHandler(enc(runId))),
	replay: (runId: string) =>
		callGeneratedEnvelope<{ instanceId: string; status: string }>(
			runtimeApi.api.replayInstanceHandler(enc(runId))
		),
	decisions: (
		who: 'me' | 'team' | 'all',
		status: 'open' | 'all' = 'open',
		query?: T.DecisionQuery
	) =>
		post<T.DecisionsResponse>(`${RT}/operations/requests/query`, {
			for: who,
			status,
			question: query?.question,
			filters: query?.filters,
			sort: query?.sort
		} satisfies T.OperationsRequestsQuery).then((r) =>
			Array.isArray(r.data?.items)
				? { ...r, data: { ...r.data, items: r.data.items.map(tidyDecision) } }
				: r
		),
	decisionQuestions: (who: 'me' | 'team' | 'all') =>
		get<T.DecisionQuestionsResponse>(`${RT}/operations/queues`, { for: who }).then((r) =>
			Array.isArray(r.data?.items)
				? { ...r, data: { ...r.data, items: r.data.items.map(tidyQuestion) } }
				: r
		),
	decision: (id: string) =>
		get<T.Decision>(`${RT}/operations/requests/${enc(id)}`).then((r) =>
			r.data && Array.isArray(r.data.facts) ? { ...r, data: tidyDecision(r.data) } : r
		),
	answer: (d: T.Decision, payload: Record<string, unknown>, note?: string) =>
		post<T.SubmitDecisionResponse>(
			`${RT}/workflows/${enc(d.workflowId)}/instances/${enc(d.runId)}/actions/${enc(d.id)}/submit`,
			{
				operationId: crypto.randomUUID(),
				requestId: d.requestId,
				payload,
				note: note?.trim() || undefined
			} satisfies T.SubmitDecisionRequest
		).then((r) =>
			r.data?.decision && Array.isArray(r.data.decision.facts)
				? { ...r, data: { ...r.data, decision: tidyDecision(r.data.decision) } }
				: r
		),
	answerMany: (req: T.AnswerManyRequest) =>
		post<T.AnswerManyResult>(`${RT}/operations/requests/submit-batch`, req).then((r) =>
			r.data
				? {
						...r,
						data: {
							...r.data,
							answered: Array.isArray(r.data.answered)
								? r.data.answered.map((a) => (Array.isArray(a.facts) ? tidyDecision(a) : a))
								: r.data.answered,
							alreadyAnswered: Array.isArray(r.data.alreadyAnswered)
								? r.data.alreadyAnswered.map((a) => (Array.isArray(a.facts) ? tidyDecision(a) : a))
								: r.data.alreadyAnswered
						}
					}
				: r
		),
	search: (q: string) => get<T.SearchResponse>(`${RT}/search`, { q }),
	issueStart: (req: T.IssueStartRequest) => post<T.PendingStart>(`${RT}/triggers`, req),
	pendingStart: (id: string) => get<T.PendingStart>(`${RT}/triggers/${enc(id)}`),
	sendSample: (id: string) => post<void>(`${RT}/triggers/${enc(id)}/sample`),
	createFromStart: (id: string, req: T.CreateFromStartRequest) =>
		post<T.CreateFromStartResponse>(`${RT}/triggers/${enc(id)}/workflow`, req),
	cancelStart: (id: string) =>
		callGeneratedEnvelope<void>(runtimeApi.api.deleteInvocationTrigger(enc(id))),
	/** The starts (triggers) of one workflow. */
	workflowStarts: (workflowId: string) =>
		callGeneratedEnvelope<T.InvocationTrigger[]>(runtimeApi.api.listInvocationTriggers()).then(
			(r) => ({ ...r, data: r.data.filter((t) => t.workflow_id === workflowId) })
		),
	updateStart: (id: string, req: T.UpdateInvocationTriggerRequest) =>
		callGeneratedEnvelope<T.InvocationTrigger>(
			runtimeApi.api.updateInvocationTrigger(enc(id), req)
		),
	/** A new start for an existing workflow (POST /triggers with its workflow). */
	addStart: (req: T.CreateInvocationTriggerRequest) =>
		callGeneratedEnvelope<T.InvocationTrigger>(runtimeApi.api.createInvocationTrigger(req)),
	/** A request start's new id and address; the old address stops working. */
	newStartAddress: (id: string) =>
		callGeneratedEnvelope<T.InvocationTrigger>(runtimeApi.api.replaceTriggerAddress(enc(id))),
	removeStart: (id: string) =>
		callGeneratedEnvelope<void>(runtimeApi.api.deleteInvocationTrigger(enc(id))),
	workflowVersions: (id: string) =>
		callGeneratedEnvelope<T.WorkflowVersionInfo[]>(
			runtimeApi.api.listWorkflowVersionsHandler(enc(id))
		),
	// Records (existing runtime endpoints, Spec 16).
	runStates: () => callGeneratedEnvelope<T.WorkflowState[]>(runtimeApi.api.runStateHandler()),
	queryRuns: (req: T.RunQueryRequest) =>
		callGeneratedEnvelope<T.RunQueryResult>(runtimeApi.api.runQueryHandler(req)),
	// DSL 4.0 Studio, Agents & REPL (plain & enveloped per runtara-server).
	agents: () => callGeneratedPlain<T.ListAgentsResponse>(runtimeApi.api.listAgentsHandler()),
	agent: (name: string) =>
		callGeneratedPlain<T.AgentInfo>(runtimeApi.api.getAgentHandler(enc(name))),
	testCapability: (agentName: string, capabilityId: string, body: T.TestAgentRequest) =>
		callGeneratedPlain<T.TestAgentResponse>(
			runtimeApi.api.testAgentHandler(enc(agentName), enc(capabilityId), body)
		),
	// The agent catalog as summaries, paged and searched; schemas only for the capabilities asked
	// for (runtara-cloud docs/agent-catalog-api.md, A1–A3). The Studio never loads all of it.
	/** A page of agent summaries (`GET /agents?q=&limit=&cursor=`), best match first. */
	agentsPage: (query: T.CatalogPageQuery = {}) =>
		callGeneratedPlain<T.AgentsPage>(
			runtimeApi.api.listAgentsHandler(catalogQuery(query, { limit: query.limit ?? 50 }))
		),
	/** A page of one agent's capability summaries; a search group's cursor continues here. */
	agentCapabilities: (agentId: string, query: T.CatalogPageQuery = {}) =>
		callGeneratedPlain<T.AgentCapabilitiesPage>(
			runtimeApi.api.listAgentCapabilitiesHandler(enc(agentId), catalogQuery(query))
		),
	/** One search across every agent, grouped by agent, a few capabilities each. */
	searchCapabilities: (query: T.CapabilitySearchQuery = {}) =>
		callGeneratedPlain<T.CapabilitySearchResponse>(
			runtimeApi.api.searchCapabilitiesHandler(
				catalogQuery(query, query.perAgent !== undefined ? { per_agent: query.perAgent } : {})
			)
		),
	/** The full schemas of the capabilities asked for (at most 100), under their agents. */
	capabilitySchemas: (capabilities: T.CapabilityRef[]) =>
		callGeneratedPlain<T.CapabilitySchemasResponse>(
			runtimeApi.api.capabilitySchemasHandler({ capabilities })
		),
	/** A workflow and one version of it: the latest, unless `versionNumber` is given. */
	workflowDetail: (id: string, versionNumber?: number) =>
		callGeneratedEnvelope<T.WorkflowDetail>(
			runtimeApi.api.getWorkflowHandler(
				enc(id),
				versionNumber !== undefined ? { versionNumber } : undefined
			)
		).then((r) => r.data),
	createWorkflow: (body: T.CreateWorkflowRequest) =>
		callGeneratedEnvelope<T.WorkflowDetail>(
			runtimeApi.api.createWorkflowHandler({
				...body,
				description: body.description ?? ''
			})
		).then((r) => r.data),
	updateWorkflow: (id: string, body: T.UpdateWorkflowPayload) =>
		plain<T.UpdateWorkflowResult>('POST', `${RT}/workflows/${enc(id)}/update`, body),
	updateWorkflowSlug: (id: string, slug: string) =>
		callGeneratedEnvelope<{ slug: string }>(
			runtimeApi.api.updateWorkflowSlugHandler(enc(id), { slug })
		).then((r) => r.data),
	publishWorkflowAgent: (id: string) =>
		callGeneratedEnvelope<T.PublishWorkflowAgentResult>(
			runtimeApi.api.publishWorkflowAgentHandler(enc(id))
		).then((r) => r.data),
	unpublishWorkflowAgent: (id: string) =>
		callGeneratedEnvelope<{ slug: string }>(
			runtimeApi.api.unpublishWorkflowAgentHandler(enc(id))
		).then((r) => r.data),
	/** A version's Lisp source with its checksum (the latest when `version` is absent). */
	workflowSource: (id: string, opts?: { version?: number; includeSidecar?: boolean }) =>
		get<T.WorkflowSource>(`${RT}/workflows/${enc(id)}/source`, {
			version: opts?.version,
			includeSidecar: opts?.includeSidecar
		}).then((r) => r.data),
	/**
	 * Save a workflow's source against the version and checksum it was read at (`base`).
	 * A newer write in between fails with 409 `source_conflict`; see `sourceConflictOf`.
	 */
	saveWorkflowSource: (id: string, body: T.SaveSourceRequest) =>
		request<T.SaveSourceResult>('PUT', `${RT}/workflows/${enc(id)}/source`, { body }).then(
			(r) => r.data
		),
	deleteWorkflow: (id: string) => plain<void>('POST', `${RT}/workflows/${enc(id)}/delete`),
	cloneWorkflow: (id: string, req: { name: string; spaceId?: string | null }) =>
		plain<{ workflowId: string; newWorkflowId: string; slug?: string; spaceId?: string | null }>(
			'POST',
			`${RT}/workflows/${enc(id)}/clone`,
			req
		),
	compileWorkflow: (id: string, version: string | number) =>
		plain<T.CompileWorkflowResult>(
			'POST',
			`${RT}/workflows/${enc(id)}/versions/${enc(String(version))}/compile`
		),
	/**
	 * Make `version` the live (current) one new runs get. Saves after it write a new version
	 * (the draft) instead of changing the live one; runs already going keep theirs.
	 */
	setCurrentVersion: (id: string, version: number) =>
		callGeneratedPlain<unknown>(runtimeApi.api.setCurrentVersionHandler(enc(id), version)),
	/** Start a run; `version` pins the version to run (the server's default is the current one). */
	executeWorkflow: (id: string, body: T.ExecuteWorkflowPayload, version?: number) =>
		callGeneratedEnvelope<T.ExecuteWorkflowResult>(
			runtimeApi.api.executeWorkflowHandler(
				enc(id),
				body,
				version !== undefined ? { version } : undefined
			)
		).then((r) => r.data),
	replEval: (body: T.ReplEvalRequest) => plain<T.ReplEvalResponse>('POST', `${RT}/repl/eval`, body),
	// Dry runs (with optional in-memory blobFixtures)
	dryRunPrepare: (body: T.DryRunPrepareRequest) =>
		plain<T.DryRunPrepareResponse>('POST', `${RT}/workflows/dry-run/prepare`, body),
	dryRunWorkflow: (body: T.DryRunRequest) =>
		plain<T.DryRunResponse>('POST', `${RT}/workflows/dry-run`, body),
	// BlobRef direct upload, metadata, safe preview URLs, and workspace BYO blob storage
	initBlobUpload: (body: T.BlobUploadInitRequest) =>
		plain<T.BlobUploadInitResponse>('POST', `${RT}/blobs/upload-init`, body),
	uploadBlobContent: async (
		init: Pick<T.BlobUploadInitResponse, 'blobId' | 'uploadMode' | 'uploadUrl'>,
		file: Blob,
		contentType: string
	): Promise<void> => {
		const isPresigned = init.uploadMode === 'presigned_put' && /^https?:\/\//i.test(init.uploadUrl);
		const res = isPresigned
			? await fetch(init.uploadUrl, {
					method: 'PUT',
					headers: { 'Content-Type': contentType || 'application/octet-stream' },
					body: file
				})
			: await dispatchFetch(url(init.uploadUrl), async () => ({
					method: 'PUT',
					headers: {
						'Content-Type': contentType || 'application/octet-stream',
						...(await authHeaders())
					},
					body: file
				}));
		if (!res.ok) {
			const body = (await res.json().catch(() => null)) as {
				error?: string;
				message?: string;
			} | null;
			throw new ApiRequestError(
				res.status,
				body?.error ?? 'BLOB_UPLOAD_FAILED',
				body?.message ?? `File upload failed (${res.status}).`
			);
		}
	},
	commitBlobUpload: (blobId: string) =>
		plain<T.BlobRef>('POST', `${RT}/blobs/${enc(blobId)}/commit`),
	uploadBlob: async (file: File, opts?: { idempotencyKey?: string }): Promise<T.BlobRef> => {
		const contentType = file.type || 'application/octet-stream';
		const init = await core.initBlobUpload({
			filename: file.name || null,
			contentType,
			sizeBytes: file.size,
			idempotencyKey: opts?.idempotencyKey ?? null
		});
		if (init.maxBytes > 0 && file.size > init.maxBytes) {
			throw new ApiRequestError(
				413,
				'BLOB_QUOTA_EXCEEDED',
				`File exceeds the maximum allowed size (${init.maxBytes} bytes).`
			);
		}
		await core.uploadBlobContent(init, file, contentType);
		return core.commitBlobUpload(init.blobId);
	},
	getBlobMeta: (blobId: string) => plain<T.BlobRef>('GET', `${RT}/blobs/${enc(blobId)}/meta`),
	getBlobPreviewUrl: (blobId: string) =>
		plain<T.BlobPreviewUrlResponse>('GET', `${RT}/blobs/${enc(blobId)}/preview-url`),
	getTenantBlobConfig: () => plain<T.TenantBlobConfig>('GET', `${RT}/workspace/blob-storage`),
	putTenantBlobConfig: (body: T.TenantBlobConfig) =>
		plain<T.TenantBlobConfig>('PUT', `${RT}/workspace/blob-storage`, body),
	// Connecting an app: the existing connection endpoints (plain JSON).
	connectionTypes: () =>
		callGeneratedPlain<T.ConnectionTypesResponse>(runtimeApi.api.listConnectionTypesHandler()),
	connectionOffer: (req: T.CreateConnectionRequest) =>
		callGeneratedPlain<T.ConnectionOfferResponse>(runtimeApi.api.offerForCreateHandler(req)),
	/** Engine-side SSRF-guarded SSH host-key scan for SFTP connection setup. */
	sshKeyscan: (body: T.SshKeyscanRequest) =>
		plain<T.SshKeyscanResponse>('POST', `${RT}/connections/ssh-keyscan`, body),
	/** Removes the connection; workflows that use it fail at those steps until they get another. */
	removeConnection: (id: string) =>
		callGeneratedPlain<void>(runtimeApi.api.deleteConnectionHandler(enc(id))),
	createConnection: (req: T.CreateConnectionRequest) =>
		callGeneratedPlain<T.CreateConnectionResponse>(runtimeApi.api.createConnectionHandler(req)),
	/**
	 * Starts signing in to a connection's app: where to send the person. Sent with credentials:
	 * the answer sets a cookie, for this flow alone, that binds it to this browser and must come
	 * back with the app's redirect to the API's host, wherever the console is served from.
	 */
	oauthAuthorize: async (id: string) => {
		const res = await dispatchFetch(
			url(`${RT}/connections/${enc(id)}/oauth/authorize`),
			async () => ({
				method: 'GET',
				credentials: 'include',
				headers: await authHeaders()
			})
		);
		if (!res.ok) {
			const e = (await res.json().catch(() => null)) as RawErrorBody | null;
			throw new ApiRequestError(
				res.status,
				e?.code ?? e?.error ?? 'unknown',
				e?.message || e?.error || 'Signing in could not start.'
			);
		}
		return (await res.json()) as T.OAuthAuthorizeResponse;
	},
	/** A sign-in that finished without the console and waits for a member to confirm it. */
	oauthPending: (id: string) =>
		plain<{ pending?: T.PendingConfirmation | null }>(
			'GET',
			`${RT}/connections/${enc(id)}/oauth/pending`
		).then((r) => r.pending ?? null),
	/** Confirms (the connection becomes usable) or rejects the pending sign-in `pendingId`. */
	oauthDecide: (id: string, pendingId: string, decision: 'confirm' | 'reject') =>
		plain<void>('POST', `${RT}/connections/${enc(id)}/oauth/${decision}`, { pendingId }),
	/** Tests a saved connection with one cheap request; its status follows the answer. */
	testConnection: (id: string) =>
		plain<{ data: T.ConnectionTestResult }>('POST', `${RT}/connections/${enc(id)}/test`).then(
			(r) => r.data
		),
	/** Tests a connection before it is saved: the request `createConnection` would send. */
	testUnsavedConnection: (req: T.CreateConnectionRequest) =>
		plain<{ data: T.ConnectionTestResult }>('POST', `${RT}/connections/test`, req).then(
			(r) => r.data
		),
	/** One connection with its edit projection: values, which secrets are set, and its version. */
	connection: (id: string) =>
		callGeneratedPlain<T.ConnectionDetailResponse>(runtimeApi.api.getConnectionHandler(enc(id))),
	/** What to seal the secrets an update enters under. Send the same request to updateConnection. */
	connectionUpdateOffer: (id: string, req: T.UpdateConnectionRequest) =>
		callGeneratedPlain<T.ConnectionOfferResponse>(
			runtimeApi.api.offerForUpdateHandler(enc(id), req)
		),
	/** Changes a connection in place: its id, and every workflow bound to it, stay the same. */
	updateConnection: (id: string, req: T.UpdateConnectionRequest) =>
		callGeneratedPlain<T.ConnectionDetailResponse>(
			runtimeApi.api.updateConnectionHandler(enc(id), req)
		)
};

/** The stored source a save collided with, when `err` is a 409 source_conflict. */
export function sourceConflictOf(err: unknown): T.SourceConflict | null {
	if (!(err instanceof ApiRequestError) || err.code !== 'source_conflict') return null;
	const current = (err.body as { current?: T.SourceConflict } | undefined)?.current;
	return current && typeof current.source === 'string' ? current : null;
}

export const onboarding = {
	setup: () => get<T.SetupState>(`${OB}/setup`),
	patchSetup: (patch: T.SetupPatch) =>
		request<T.SetupState>('PATCH', `${OB}/setup`, { body: patch }),
	finishSetup: () => post<T.SetupState>(`${OB}/setup/finish`),
	skipSetup: () => post<T.SetupState>(`${OB}/setup/skip`),
	suggestion: (s: T.Structure) =>
		get<T.OrganisationSuggestion>(`${OB}/structures/${enc(s)}/suggestion`),
	createOrganisation: (req: T.CreateOrganisationRequest) =>
		post<T.CreateOrganisationResponse>(`${OB}/organisation`, req),
	aiTool: () => get<T.AiToolState>(`${OB}/ai-tool`),
	setAiTool: (tool: T.AiTool) => request<T.AiToolState>('PUT', `${OB}/ai-tool`, { body: { tool } }),
	gettingStarted: () => get<T.GettingStarted>(`${OB}/getting-started`),
	dismissGettingStarted: () => post<T.GettingStarted>(`${OB}/getting-started/dismiss`),
	suggestions: () => get<T.SuggestionsResponse>(`${OB}/suggestions`)
};

export const live = {
	streamUrl: (clientId: string, lastEventId: string | null) =>
		url('/api/live/stream', { clientId, lastEventId }),
	setTopics: async (clientId: string, topics: string[]): Promise<Result<T.TopicsResponse>> => {
		const res = await send('PUT', `/api/live/clients/${enc(clientId)}/topics`, {
			body: { topics }
		});
		const cursor = res.headers.get('Live-Cursor') ?? '';
		const json = (await res.json().catch(() => null)) as
			T.ApiOk<T.TopicsResponse> | T.ApiError | T.TopicsResponse | null;
		if (!res.ok || !json || ('success' in json && json.success === false)) {
			const err = json && 'success' in json && json.success === false ? json : null;
			throw new ApiRequestError(
				res.status,
				err?.error ?? 'unknown',
				err?.message ?? 'Something went wrong.'
			);
		}
		const data = 'data' in json ? json.data : json;
		return { data, cursor: cursor || data.cursor };
	}
};

/** Settings: API keys (/api/runtime/api-keys), people, roles and invitations (/api/runtime/people/*). */
export const management = {
	apiKeys: () => callGeneratedPlain<T.ApiKey[]>(runtimeApi.api.listApiKeys()),
	createApiKey: (req: string | T.CreateApiKeyInput) => {
		const body = typeof req === 'string' ? { name: req } : req;
		return callGeneratedPlain<T.CreateApiKeyResponse>(
			runtimeApi.api.createApiKey(body as CreateApiKeyRequest)
		);
	},
	revokeApiKey: (id: string) => callGeneratedPlain<void>(runtimeApi.api.revokeApiKey(enc(id))),
	permissions: () => getPlain<T.PermissionsMatrixResponse>(`${RT}/permissions`, true),
	people: () => plain<T.People>('GET', `${RT}/people`),
	invite: (req: T.InviteRequest) =>
		plain<T.InviteResponse>('POST', `${RT}/people/invitations`, req),
	revokeInvitation: (id: string) => plain<void>('DELETE', `${RT}/people/invitations/${enc(id)}`),
	setRole: (userId: string, role: T.MemberRole) =>
		plain<void>('PATCH', `${RT}/people/${enc(userId)}`, { role }),
	removeMember: (userId: string) => plain<void>('DELETE', `${RT}/people/${enc(userId)}`),
	/** Leave the workspace (any member but the last owner). */
	leave: () => plain<void>('POST', `${RT}/people/leave`),
	workspaceLimits: () =>
		get<T.WorkspaceLimitsResponse>(`${RT}/workspace/limits`).then((r) => r.data),
	platformOAuthApps: () =>
		get<T.PlatformOAuthAppsResponse>(`${RT}/workspace/oauth-apps`).then((r) => r.data),
	myPreferences: () => get<T.UserPreferences>(`${RT}/me/preferences`).then((r) => r.data),
	updateMyPreferences: (patch: T.UpdateUserPreferencesRequest) =>
		request<T.UserPreferences>('PATCH', `${RT}/me/preferences`, { body: patch }).then(
			(r) => r.data
		),
	/** In the workspace the invitation is to, which the caller is not a member of yet. */
	acceptInvitation: async (tenant: string, token: string) => {
		const res = await send('POST', withTenant(`${RT}/invitations/accept`, tenant, ctx.strip), {
			body: { token },
			noTenant: true
		});
		const body = (await res.json().catch(() => null)) as
			(T.AcceptedInvitation & { code?: string; message?: string }) | null;
		if (!res.ok)
			throw new ApiRequestError(
				res.status,
				body?.code ?? 'unknown',
				body?.message || 'The invitation could not be accepted.'
			);
		return body as T.AcceptedInvitation;
	}
};
