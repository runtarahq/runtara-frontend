// The mock server's logic: queries that build every API shape in 13-api.md
// from the records in db.ts, and changes that publish live events.
import type {
	InvocationTrigger,
	WorkflowVersionInfo,
	RunQueryRequest,
	SpaceRemoval,
	RunQueryResult,
	WorkflowState,
	AgentInfo,
	AiTool,
	AiToolState,
	AnswerManyRequest,
	AnswerManyResult,
	ApiKey,
	AttentionItem,
	CompileWorkflowResult,
	ConnectionOverview,
	ConnectionOfferResponse,
	ConnectionSummary,
	ConnectionType,
	ConnectionTypesResponse,
	CreateApiKeyResponse,
	CreateConnectionRequest,
	CreateConnectionResponse,
	CreateOrganisationRequest,
	CreateWorkflowRequest,
	Decision,
	DecisionQuery,
	DecisionQuestion,
	DecisionQuestionsResponse,
	Dimension,
	ExecuteWorkflowPayload,
	ExecuteWorkflowResult,
	ExecutionPlan,
	ExecutionStep,
	ExecutionSummary,
	FactType,
	GettingStarted,
	GroupRow,
	Handoff,
	Id,
	Invitation,
	LimitName,
	InviteResponse,
	IssueStartRequest,
	LayoutSidecar,
	ListAgentsResponse,
	AgentCapabilitiesPage,
	AgentsPage,
	CapabilityRef,
	CapabilitySchemasResponse,
	CapabilitySearchResponse,
	Me,
	Member,
	MemberRole,
	OrganisationSuggestion,
	Page,
	PauseResult,
	PendingStart,
	People,
	Permission,
	ReplEvalRequest,
	ReplEvalResponse,
	Rollup,
	RunDetail,
	RunFilter,
	RunQuery,
	RunStatus,
	RunStep,
	RunSummary,
	Scope,
	SearchResponse,
	SetupPatch,
	SetupState,
	Space,
	SpaceOverview,
	SpaceRow,
	StartSource,
	Structure,
	SubmitDecisionResponse,
	Suggestion,
	UpdateWorkflowPayload,
	SaveSourceRequest,
	SaveSourceResult,
	WorkflowSource,
	UpdateWorkflowResult,
	WorkflowDetail,
	WorkflowOverview,
	WorkflowSummary,
	Workspace
} from '#lib/api/types.js';
import {
	addAgentCapabilitiesToCatalog,
	ensureWasmLoaded,
	isAgentCatalogComplete,
	normalizeLayoutSidecar,
	projectLispFlowGraph,
	projectLispFlowGraphSync,
	validateLispWorkflow
} from '#lib/studio/wasm.js';
import { AGENT_CATALOG_MOCK, evaluateMockRepl } from './repl';
import {
	agentCapabilitiesPage,
	CatalogQueryError,
	capabilitySchemas,
	findAgent,
	listAgentsPage,
	searchCapabilities,
	type PageArgs as CatalogPageArgs
} from './catalog';
import { answerFromSchema, answerLabel, humanise } from '#lib/domain/decisions.js';
import { compareRecent } from '#lib/domain/sections.js';
import { runStatusLabel, spaceStatus, workflowStatus } from '#lib/domain/status.js';
import { parseScopeKey, topicArg, topicKind } from '#lib/domain/topics.js';
import { SpaceTree, type Tagged } from '#lib/domain/tree.js';
import { checkSpaceName } from '#lib/domain/validation.js';
import { LiveBus } from './bus';
import {
	hourStart,
	iso,
	nextId,
	startOfDay,
	type Db,
	type RunRec,
	type WaitRec,
	type WorkflowRec
} from './db';
import { addDimension, addSpace } from './fixtures/build';
import { parseIcon } from '#lib/domain/icon.js';
import { kindWords, stepName } from '#lib/studio/words.js';
import { slugify } from '#lib/domain/tree.js';
import { QueryError, queryRuns } from './records';

/**
 * A workflow's versions as the Studio's draft rule needs them (spec 13 §1.9b): `version` is the
 * latest; `currentVersion` the live one (unset: the latest is live, as on older workflows);
 * `sourceVersions` each stored version's source, for `GET /source?version=`.
 */
type VersionedWorkflowRec = WorkflowRec & {
	currentVersion?: number | null;
	sourceVersions?: Record<string, { source: string; layoutSidecar: LayoutSidecar | null }>;
};

function liveVersionOf(w: WorkflowRec): number {
	const current = (w as VersionedWorkflowRec).currentVersion;
	return typeof current === 'number' && current >= 1 && current <= w.version ? current : w.version;
}

/** Remember the latest version's source before it is replaced or a newer one is written. */
function keepVersionSource(w: WorkflowRec): void {
	if (!w.lispSource) return;
	const rec = w as VersionedWorkflowRec;
	rec.sourceVersions ??= {};
	rec.sourceVersions[String(w.version)] = {
		source: w.lispSource,
		layoutSidecar: w.layoutSidecar ?? null
	};
}

export class ApiFailure extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		/** Extra fields for the error body (e.g. a source_conflict's `current`). */
		readonly extra?: Record<string, unknown>
	) {
		super(message);
	}
}

/** A stable stand-in for the server's SHA-256 source checksum (FNV-1a, hex). */
function sourceChecksum(source: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < source.length; i++) {
		h ^= source.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h.toString(16).padStart(8, '0');
}

/** The server's refusal of a request that would go over one of the workspace's limits. */
export function limitExceeded(limit: LimitName, maximum: number): ApiFailure {
	return new ApiFailure(
		403,
		'LIMIT_EXCEEDED',
		`This tenant has reached its ${limit} limit (${maximum}).`,
		{ limit, maximum }
	);
}

interface Index {
	tree: SpaceTree;
	todayStart: number;
	runsByWf: Map<Id, RunRec[]>;
	openDecisionsByWf: Map<Id, WaitRec[]>;
	failing: Set<Id>;
}

const TERMINAL: RunStatus[] = ['failed', 'completed', 'retrying'];

export class Engine {
	readonly bus = new LiveBus();
	private idx: Index | null = null;
	private timers = new Set<ReturnType<typeof setTimeout>>();
	/** Requests whose path contains this text fail (the simulator's failRequests). */
	failing: { part: string; status: number; body: unknown } | null = null;
	/** Access (13, Part 0): who the caller is and what the workspace may use. Kept with the data. */
	get access(): NonNullable<Db['access']> {
		this.db.access ??= defaultAccess(this.db);
		return this.db.access;
	}
	set access(a: NonNullable<Db['access']>) {
		this.db.access = a;
		this.onChange?.();
	}
	/** Called after every change (the browser persists the db). */
	onChange: (() => void) | null = null;

	constructor(public db: Db) {}

	replace(db: Db) {
		this.db = db;
		this.idx = null;
		for (const t of this.timers) clearTimeout(t);
		this.timers.clear();
		this.bus.reset();
	}

	// ------------------------------------------------------------ index

	private index(): Index {
		if (this.idx) return this.idx;
		const db = this.db;
		const tree = new SpaceTree(db.spaces, db.dimensions);
		const runsByWf = new Map<Id, RunRec[]>();
		for (const r of db.runs) {
			const list = runsByWf.get(r.workflowId) ?? [];
			list.push(r);
			runsByWf.set(r.workflowId, list);
		}
		const openDecisionsByWf = new Map<Id, WaitRec[]>();
		for (const d of db.decisions) {
			if (d.status !== 'open') continue;
			const list = openDecisionsByWf.get(d.workflowId) ?? [];
			list.push(d);
			openDecisionsByWf.set(d.workflowId, list);
		}
		const failing = new Set<Id>();
		for (const [wfId, runs] of runsByWf) {
			const latest = runs.find((r) => TERMINAL.includes(r.status));
			if (latest && (latest.status === 'failed' || latest.status === 'retrying')) failing.add(wfId);
		}
		this.idx = {
			tree,
			todayStart: startOfDay(db.workspace.timeZone),
			runsByWf,
			openDecisionsByWf,
			failing
		};
		return this.idx;
	}

	tree(): SpaceTree {
		return this.index().tree;
	}

	private changed() {
		this.idx = null;
		this.onChange?.();
	}

	private hasPerm(p: Permission): boolean {
		const perms = this.access.me.permissions ?? {};
		if (p === 'user_management:access') return p in perms;
		if (Object.keys(perms).length === 0) return true;
		return p in perms;
	}

	private requirePerm(p: Permission) {
		if (!this.hasPerm(p)) {
			throw new ApiFailure(403, 'FORBIDDEN', 'You do not have permission to do this.');
		}
	}

	private requireManageWorkspace() {
		const me = this.access.me;
		if (Object.keys(me.permissions ?? {}).length === 0 && me.role === null) return;
		if (
			!('user_management:access' in (me.permissions ?? {})) &&
			!['owner', 'admin'].includes(me.role ?? '')
		) {
			throw new ApiFailure(
				403,
				'FORBIDDEN',
				'Only an admin or owner can change workspace settings.'
			);
		}
	}

	/** Refuses going over one of the workspace's count limits, as the server does (LIMIT_EXCEEDED, 403). */
	private requireUnder(limit: LimitName, current: number) {
		const maximum = this.access.limits?.[limit];
		if (maximum !== undefined && current >= maximum) throw limitExceeded(limit, maximum);
	}

	// ------------------------------------------------------------ workspace and spaces

	spacesResponse() {
		const t = this.tree();
		const order: Space[] = [];
		const walk = (s: Space) => {
			order.push(s);
			for (const c of t.childrenOf(s.id)) walk(c);
		};
		walk(t.top);
		return { spaces: order, dimensions: this.db.dimensions };
	}

	private space(id: Id): Space {
		const s = this.tree().get(id);
		if (!s) throw new ApiFailure(404, 'not_found', 'No such space.');
		return s;
	}

	private validScope(scope: Scope): Scope {
		this.space(scope.spaceId);
		if (scope.cut) this.space(scope.cut);
		return scope;
	}

	/** Direct sub-spaces shown under a space; at the top, the first dimension's only (05). */
	visibleChildren(spaceId: Id): Space[] {
		const t = this.tree();
		if (spaceId === t.top.id) {
			const first = t.firstDimension();
			return first ? t.childrenIn(spaceId, first.id) : t.childrenOf(spaceId);
		}
		return t.childrenOf(spaceId);
	}

	createSpace(req: { name: string; parentId: Id; dimensionId?: Id; icon?: string | null }): Space {
		this.requirePerm('workflow:folder_rename');
		const t = this.tree();
		const parent = this.space(req.parentId);
		const name = (req.name ?? '').trim();
		if (!name || name.length > 60)
			throw new ApiFailure(422, 'invalid_name', 'Give the space a name.');
		let dimensionId = parent.dimensionId;
		if (parent.parentId === null) {
			dimensionId = req.dimensionId ?? t.firstDimension()?.id ?? null;
			if (!dimensionId) {
				// Start clean: the first space creates the first dimension.
				dimensionId = addDimension(this.db, {
					key: 'function',
					name: 'Function',
					noun: 'team',
					noneLabel: 'No function'
				}).id;
				this.idx = null;
			}
		} else if (req.dimensionId && req.dimensionId !== parent.dimensionId) {
			throw new ApiFailure(409, 'region_not_top_level', 'A region is always top level.');
		}
		const check = checkSpaceName(this.tree(), { name, parentId: parent.id, dimensionId });
		if (!check.ok) {
			const code = check.error.startsWith('There is already')
				? 'duplicate_name'
				: 'name_is_other_space';
			throw new ApiFailure(409, code, check.error);
		}
		const icon = this.icon(req.icon);
		const space = addSpace(this.db, name, parent.id, dimensionId!, undefined, undefined, icon);
		this.changed();
		this.publishSpaceCreated(space);
		return space;
	}

	/**
	 * Changes a space (06): its icon (null brings back the monogram), its name (the slug follows)
	 * and its parent: the top space or a space of its own dimension, never itself or inside it.
	 * A field left out stays; the top space is not renamed or moved here.
	 */
	updateSpace(spaceId: Id, req: { icon?: string | null; name?: string; parentId?: Id }): Space {
		this.requirePerm('workflow:folder_rename');
		const space = this.space(spaceId);
		const t0 = this.tree();
		const renaming = req.name !== undefined && req.name !== null;
		const moving = req.parentId !== undefined && req.parentId !== null;
		if ((renaming || moving) && !space.parentId) {
			throw new ApiFailure(409, 'top_space', 'The top space is renamed in workspace settings.');
		}
		let parentId = space.parentId;
		if (moving) {
			const parent = this.space(req.parentId!);
			if (t0.within(parent.id, space.id)) {
				throw new ApiFailure(409, 'move_into_itself', 'A space cannot move inside itself.');
			}
			if (parent.parentId && parent.dimensionId !== space.dimensionId) {
				throw new ApiFailure(
					409,
					'other_dimension',
					'A space moves only among spaces of its own dimension.'
				);
			}
			parentId = parent.id;
		}
		const name = renaming ? req.name!.trim() : space.name;
		if (renaming && !name) throw new ApiFailure(422, 'invalid_name', 'A space needs a name.');
		if (renaming || moving) {
			const others = new SpaceTree(
				this.db.spaces.filter((s) => s.id !== space.id),
				this.db.dimensions
			);
			const check = checkSpaceName(others, {
				name,
				parentId: parentId!,
				dimensionId: space.dimensionId
			});
			if (!check.ok) {
				const code = check.error.startsWith('There is already')
					? 'duplicate_name'
					: 'name_is_other_space';
				throw new ApiFailure(409, code, check.error);
			}
		}
		const slug =
			renaming || moving ? this.siblingSlug(parentId!, slugify(name), space.id) : space.slug;
		const next: Space = {
			...space,
			name,
			slug,
			parentId,
			icon: req.icon === undefined ? space.icon : this.icon(req.icon)
		};
		this.db.spaces[this.db.spaces.indexOf(space)] = next;
		if (renaming || moving) this.relinkPaths();
		this.idx = null;
		this.changed();
		const fresh = this.space(spaceId);
		const t = this.tree();
		const prevParent = space.parentId;
		this.bus.publish('space.changed', { space: fresh }, (topic) => {
			const kind = topicKind(topic);
			if (kind !== 'contents' && kind !== 'contents-deep') return false;
			const scope = parseScopeKey(topicArg(topic));
			if (scope.cut) return false;
			// Its parent's page shows its card; its own page shows it in the header. A moved
			// space also leaves the views of where it was.
			if (scope.spaceId === spaceId) return true;
			for (const p of [fresh.parentId, prevParent]) {
				if (!p) continue;
				if (kind === 'contents' ? scope.spaceId === p : t.within(p, scope.spaceId)) return true;
			}
			return false;
		});
		return fresh;
	}

	/** A slug for `base` among a parent's children, not counting the space itself. */
	private siblingSlug(parentId: Id, base: string, self: Id): string {
		const taken = new Set(
			this.db.spaces.filter((s) => s.parentId === parentId && s.id !== self).map((s) => s.slug)
		);
		let slug = base;
		let i = 2;
		while (taken.has(slug)) slug = `${base}-${i++}`;
		return slug;
	}

	/** Rebuilds every space's path from its parents, after a rename or a move. */
	private relinkPaths() {
		const byId = new Map(this.db.spaces.map((s) => [s.id, s]));
		const pathOf = (s: Space): Space['path'] => {
			if (!s.parentId) return [];
			const p = byId.get(s.parentId)!;
			return [...pathOf(p), { id: p.id, name: p.name, slug: p.slug }];
		};
		this.db.spaces = this.db.spaces.map((s) => ({ ...s, path: pathOf(s) }));
	}

	/**
	 * Removes a space with no spaces inside it (06). What is placed in it moves to its parent; a
	 * tag of it becomes the parent, or is dropped when the parent is the top space. `dryRun`
	 * counts only.
	 */
	removeSpace(spaceId: Id, dryRun: boolean): SpaceRemoval {
		this.requirePerm('workflow:folder_rename');
		const space = this.space(spaceId);
		if (!space.parentId) {
			throw new ApiFailure(409, 'top_space', 'The top space cannot be removed.');
		}
		if (this.db.spaces.some((s) => s.parentId === spaceId)) {
			throw new ApiFailure(409, 'has_children', 'Move or remove the spaces inside it first.');
		}
		const parentId = space.parentId;
		const tagTo = parentId === this.db.workspace.topSpaceId ? null : parentId;
		const placed = <T extends { spaceId: Id }>(xs: T[]) => xs.filter((x) => x.spaceId === spaceId);
		const result: SpaceRemoval = {
			spaceId,
			dryRun,
			movedTo: parentId,
			tagMovedTo: tagTo,
			workflows: placed(this.db.workflows).length,
			connections: placed(this.db.connections).length,
			tables: placed(this.db.tables).length,
			triggers: 0,
			members: 0,
			invitations: 0
		};
		if (dryRun) return result;
		const retag = (tags: Id[]) => {
			if (!tags.includes(spaceId)) return tags;
			const rest = tags.filter((x) => x !== spaceId);
			return tagTo && !rest.includes(tagTo) ? [...rest, tagTo] : rest;
		};
		for (const w of this.db.workflows) {
			if (w.spaceId === spaceId) w.spaceId = parentId;
			w.tags = retag(w.tags);
		}
		for (const c of this.db.connections) {
			if (c.spaceId === spaceId) c.spaceId = parentId;
			c.tags = retag(c.tags);
		}
		for (const tb of this.db.tables) if (tb.spaceId === spaceId) tb.spaceId = parentId;
		this.db.spaces = this.db.spaces.filter((s) => s.id !== spaceId);
		this.idx = null;
		this.changed();
		const t = this.tree();
		this.bus.publish('space.deleted', { spaceId, parentId }, (topic) => {
			const kind = topicKind(topic);
			if (kind !== 'contents' && kind !== 'contents-deep') return false;
			const scope = parseScopeKey(topicArg(topic));
			if (scope.spaceId === spaceId || scope.cut === spaceId) return true;
			return kind === 'contents' ? scope.spaceId === parentId : t.within(parentId, scope.spaceId);
		});
		this.publishRollupsFor([{ spaceId: parentId, tags: [] }]);
		return result;
	}

	private icon(v: unknown): string | null {
		if (v === undefined || v === null || v === '') return null;
		const parsed = typeof v === 'string' ? parseIcon(v) : { ok: false as const };
		if (!parsed.ok) throw new ApiFailure(422, 'invalid_icon', 'An icon is one emoji.');
		return parsed.icon;
	}

	createDimension(req: { key: string; name: string; noun: string; noneLabel: string }): Dimension {
		if (this.db.dimensions.length >= 2)
			throw new ApiFailure(409, 'too_many_dimensions', 'A workspace has at most two dimensions.');
		const d = addDimension(this.db, req);
		this.changed();
		return d;
	}

	batchCreateSpaces(req: {
		spaces: { ref: string; name: string; parentId?: Id; parentRef?: string; dimensionId: Id }[];
	}): { spaces: Space[]; refs: Record<string, Id> } {
		const snapshot = JSON.stringify(this.db.spaces);
		const refs: Record<string, Id> = {};
		const created: Space[] = [];
		try {
			for (const e of req.spaces) {
				const parentId = e.parentRef
					? refs[e.parentRef]
					: (e.parentId ?? this.db.workspace.topSpaceId);
				const name = e.name.trim();
				if (!name) throw new ApiFailure(422, 'empty_value', 'Every space needs a name.');
				const t = new SpaceTree(this.db.spaces, this.db.dimensions);
				const check = checkSpaceName(t, { name, parentId, dimensionId: e.dimensionId });
				if (!check.ok) throw new ApiFailure(409, 'duplicate_name', `${e.ref}: ${check.error}`);
				const s = addSpace(this.db, name, parentId, e.dimensionId);
				refs[e.ref] = s.id;
				created.push(s);
			}
		} catch (err) {
			this.db.spaces = JSON.parse(snapshot) as Space[];
			throw err;
		}
		this.changed();
		for (const s of created) this.publishSpaceCreated(s);
		return { spaces: created, refs };
	}

	private publishSpaceCreated(space: Space) {
		const t = this.tree();
		this.bus.publish('space.created', { space }, (topic) => {
			const kind = topicKind(topic);
			if (kind !== 'contents' && kind !== 'contents-deep') return false;
			const scope = parseScopeKey(topicArg(topic));
			if (scope.cut) return false;
			return kind === 'contents'
				? scope.spaceId === space.parentId
				: t.within(space.parentId!, scope.spaceId);
		});
		if (space.parentId) this.publishRollupsFor([{ spaceId: space.parentId, tags: [] }]);
	}

	// ------------------------------------------------------------ roll-ups

	private inScope(item: Tagged, scope: Scope) {
		return this.tree().inScope(item, scope);
	}

	private runsToday(wfId: Id): RunRec[] {
		const { runsByWf, todayStart } = this.index();
		const out: RunRec[] = [];
		for (const r of runsByWf.get(wfId) ?? []) {
			if (Date.parse(r.startedAt) < todayStart) break;
			out.push(r);
		}
		return out;
	}

	rollup(scope: Scope, noValueOf?: Id): Rollup {
		const t = this.tree();
		const { runsByWf, openDecisionsByWf, failing } = this.index();
		const member = (x: Tagged) =>
			noValueOf
				? t.belongs(x, scope.spaceId) && t.hasNoValueOf(x, noValueOf)
				: this.inScope(x, scope);
		const wfs = this.db.workflows.filter(member);
		const nowHour = hourStart();
		const series = new Array<number>(24).fill(0);
		let runsToday = 0;
		let running = 0;
		let waiting = 0;
		let failingN = 0;
		let handoffsToday = 0;
		const targets = new Map<Id, Handoff>();
		const wfIds = new Set(wfs.map((w) => w.id));
		for (const w of wfs) {
			if (failing.has(w.id)) failingN++;
			waiting += openDecisionsByWf.get(w.id)?.length ?? 0;
			const target = w.calls ? this.db.workflows.find((x) => x.id === w.calls) : undefined;
			const crossSpace = target && target.spaceId !== w.spaceId;
			for (const r of runsByWf.get(w.id) ?? []) {
				const at = Date.parse(r.startedAt);
				if (r.status === 'running' || r.status === 'retrying') running++;
				const bucket = 23 - Math.floor((nowHour - hourStart(at)) / 3_600_000);
				if (bucket >= 0 && bucket < 24) series[bucket]++;
				if (at >= this.index().todayStart) {
					runsToday++;
					if (r.handoff && crossSpace) {
						handoffsToday++;
						if (target && !wfIds.has(target.id) && !member(target)) {
							const h = targets.get(target.id) ?? {
								toSpaceId: target.spaceId,
								toSpaceName: t.get(target.spaceId)?.name ?? '',
								workflowId: target.id,
								workflowName: target.name,
								countToday: 0
							};
							h.countToday++;
							targets.set(target.id, h);
						}
					}
				}
			}
		}
		const spaces = scope.cut || noValueOf ? 0 : this.visibleChildren(scope.spaceId).length;
		return {
			scope,
			runsToday,
			failing: failingN,
			waiting,
			running,
			handoffsToday,
			workflows: wfs.length,
			connections: this.db.connections.filter(member).length,
			spaces,
			series24h: series,
			handsWorkTo: [...targets.values()].sort((a, b) => b.countToday - a.countToday),
			status: spaceStatus(failingN, waiting, wfs.length)
		};
	}

	spaceRow(space: Space): SpaceRow {
		return {
			space,
			subSpaceNames: this.tree()
				.childrenOf(space.id)
				.map((s) => s.name),
			rollup: this.rollup({ spaceId: space.id })
		};
	}

	rollupResponse(scope: Scope, children: boolean) {
		this.validScope(scope);
		return {
			self: this.rollup(scope),
			children:
				children && !scope.cut
					? this.visibleChildren(scope.spaceId).map((s) => this.spaceRow(s))
					: []
		};
	}

	groups(spaceId: Id, by: Id): { dimension: Dimension; rows: GroupRow[] } {
		const t = this.tree();
		const space = this.space(spaceId);
		const dimension = t.dimension(by);
		if (!dimension) throw new ApiFailure(404, 'not_found', 'No such dimension.');
		if (space.dimensionId === by)
			throw new ApiFailure(422, 'same_dimension', 'Group by another dimension.');
		const row = (value: Space): GroupRow => ({
			value,
			label: value.name,
			note: t.childrenOf(value.id).length
				? t
						.childrenOf(value.id)
						.map((c) => c.name)
						.join(', ')
				: null,
			rollup: this.rollup({ spaceId, cut: value.id }),
			children: t.childrenOf(value.id).map(row)
		});
		const rows = t.childrenIn(t.top.id, by).map(row);
		rows.push({
			value: null,
			label: dimension.noneLabel,
			note: `Work for every ${dimension.noun}`,
			rollup: this.rollup({ spaceId }, by),
			children: []
		});
		return { dimension, rows };
	}

	// ------------------------------------------------------------ summaries

	workflowSummary(
		w: WorkflowRec,
		scopeSpaceId: Id = this.db.workspace.topSpaceId
	): WorkflowSummary {
		const { runsByWf, openDecisionsByWf, failing } = this.index();
		const runs = runsByWf.get(w.id) ?? [];
		const real = runs.filter((r) => r.status !== 'sample');
		const samples = runs.length - real.length;
		const last = runs[0] ?? null;
		const latestFailed = runs.find((r) => r.status === 'failed') ?? null;
		const isFailing = failing.has(w.id);
		const isWaiting = (openDecisionsByWf.get(w.id)?.length ?? 0) > 0;
		return {
			id: w.id,
			name: w.name,
			spaceId: w.spaceId,
			spacePath: this.tree().pathBelow(w.spaceId, scopeSpaceId),
			tags: w.tags,
			shares: w.shares ?? [],
			owner: w.owner ?? null,
			start: w.start,
			stepCount: w.steps.length,
			needsConnection: w.needsApp,
			samplesReceived: samples,
			lastRun: last ? { id: last.id, at: last.startedAt, status: last.status } : null,
			latestFailedRunId: isFailing && latestFailed ? latestFailed.id : null,
			status: workflowStatus({
				failing: isFailing,
				waiting: isWaiting,
				stepCount: w.steps.length,
				needsConnection: w.needsApp,
				realRuns: real.length,
				samplesReceived: samples,
				hasStart: !!w.start
			}),
			needsAttention: isFailing || isWaiting,
			runsToday: this.runsToday(w.id).length,
			updated: w.updated
		};
	}

	connectionSummary(c: Db['connections'][number], scope: Scope): ConnectionSummary {
		const usedBy = this.db.workflows.filter(
			(w) => w.connectionIds.includes(c.id) && this.inScope(w, scope)
		).length;
		return {
			id: c.id,
			title: c.title,
			app: c.app,
			spaceId: c.spaceId,
			spacePath: this.tree().pathBelow(c.spaceId, scope.spaceId),
			tags: c.tags,
			shares: c.shares ?? [],
			owner: c.owner ?? null,
			usedBy,
			credentials: 'Key sealed',
			health: c.health,
			needsAttention: c.health.tone !== 'ok',
			status: c.status,
			validUntil: c.validUntil
		};
	}

	runSummary(r: RunRec): RunSummary {
		const w = this.db.workflows.find((x) => x.id === r.workflowId)!;
		const label = runStatusLabel(r.status);
		return {
			id: r.id,
			workflowId: w.id,
			workflowName: w.name,
			spaceId: w.spaceId,
			spacePath: this.tree().fullPath(w.spaceId),
			startedBy: r.startedBy,
			startedAt: r.startedAt,
			durationMs: r.durationMs,
			status: r.status,
			statusText:
				r.status === 'failed' && r.failedStep ? `Failed at step ${r.failedStep}` : label.text,
			decisionId: r.status === 'suspended' ? r.decisionId : null,
			runLabel: r.runLabel ?? null
		};
	}

	runDetail(id: Id): RunDetail {
		const r = this.run(id);
		return {
			...this.runSummary(r),
			version: r.version,
			startedByAt: r.startedByAt,
			failedStep: r.status === 'failed' ? r.failedStep : null,
			retriedAt: r.retriedAt,
			retriedFromStep: r.retriedFromStep,
			...this.runDiagnostics(r)
		};
	}

	/** Existing instance fields, derived deterministically for the mock. */
	private runDiagnostics(r: RunRec) {
		const h = [...r.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
		const ended = ['failed', 'completed', 'cancelled', 'sample'].includes(r.status);
		const terminationType: RunDetail['terminationType'] = !ended
			? null
			: r.status === 'cancelled'
				? 'user_initiated'
				: r.status === 'failed' && (r.durationMs ?? 0) > 60_000
					? 'execution_timeout'
					: 'normal_completion';
		const suspensionReason: RunDetail['suspensionReason'] =
			r.status === 'paused' ? 'paused' : r.status === 'suspended' ? 'waiting_signal' : null;
		const failed = r.status === 'failed';
		return {
			parentInstanceId: r.parentId ?? null,
			executionPhase: (r.status === 'paused'
				? 'paused'
				: r.status === 'suspended'
					? 'suspended'
					: r.status === 'running' || r.status === 'retrying'
						? 'running'
						: null) as RunDetail['executionPhase'],
			suspensionReason,
			terminationType,
			queueDurationSeconds: ((h % 900) + 40) / 1000,
			processingOverheadSeconds: ((h % 300) + 20) / 1000,
			maxMemoryMb: 8 + (h % 56),
			guestOutput: failed
				? `starting step ${Math.max(1, (r.failedStep ?? 1) - 1)}\nstep ${r.failedStep ?? 1}: request timed out after 30000 ms\nstep ${r.failedStep ?? 1}: giving up after 3 attempts\n`
				: ended
					? 'done\n'
					: null,
			state: r.state ?? null,
			stateUpdatedAt: r.stateUpdatedAt ?? null,
			inputs: r.payload ?? null
		};
	}

	private run(id: Id): RunRec {
		const r = this.db.runs.find((x) => x.id === id);
		if (!r) throw new ApiFailure(404, 'not_found', 'No such run.');
		return r;
	}

	// ------------------------------------------------------------ overview and lists

	/** Failures and open questions of the workflows that pass `include`, newest first. */
	private attentionFor(include: (w: WorkflowRec) => boolean, baseSpaceId: Id): AttentionItem[] {
		const t = this.tree();
		const { failing, runsByWf } = this.index();
		const attention: AttentionItem[] = [];
		for (const w of this.db.workflows) {
			if (!failing.has(w.id) || !include(w)) continue;
			const r = runsByWf.get(w.id)!.find((x) => x.status === 'failed' || x.status === 'retrying');
			if (!r) continue;
			attention.push({
				kind: 'failure',
				at: r.startedAt,
				runId: r.id,
				workflowId: w.id,
				workflowName: w.name,
				spacePath: t.pathBelow(w.spaceId, baseSpaceId),
				text: r.failedStep ? `Failed at step ${r.failedStep}` : 'Failed'
			});
		}
		for (const d of this.db.decisions) {
			if (d.status !== 'open') continue;
			const w = this.db.workflows.find((x) => x.id === d.workflowId)!;
			if (!include(w)) continue;
			attention.push({
				kind: 'decision',
				at: d.requestedAt,
				decisionId: d.id,
				question: d.label,
				spacePath: t.pathBelow(w.spaceId, baseSpaceId)
			});
		}
		return attention.sort((a, b) => compareRecent(a.at, b.at));
	}

	// ------------------------------------------------------------ item pages (08)

	workflowOverview(id: Id): WorkflowOverview {
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		const top = this.db.workspace.topSpaceId;
		const scope = { spaceId: top };
		const called = w.calls ? this.db.workflows.find((x) => x.id === w.calls) : undefined;
		return {
			workflow: this.workflowSummary(w, top),
			version: w.version,
			steps: w.steps.map((st, i) => ({ number: i + 1, name: st.name, kindLabel: st.kindLabel })),
			attention: this.attentionFor((x) => x.id === w.id, top),
			connections: this.db.connections
				.filter((c) => w.connectionIds.includes(c.id))
				.map((c) => this.connectionSummary(c, scope)),
			handsWorkTo: called ? this.workflowSummary(called, top) : null,
			startedFrom: this.db.workflows
				.filter((x) => x.calls === w.id)
				.map((x) => this.workflowSummary(x, top))
		};
	}

	connectionOverview(id: Id): ConnectionOverview {
		const c = this.db.connections.find((x) => x.id === id);
		if (!c) throw new ApiFailure(404, 'not_found', 'No such connection.');
		const top = this.db.workspace.topSpaceId;
		return {
			connection: this.connectionSummary(c, { spaceId: top }),
			usedBy: this.db.workflows
				.filter((w) => w.connectionIds.includes(c.id))
				.map((w) => this.workflowSummary(w, top))
		};
	}

	overview(scope: Scope): SpaceOverview {
		this.validScope(scope);
		const inCut = (x: Tagged) => this.inScope(x, scope);
		const direct = (x: Tagged) => (scope.cut ? inCut(x) : x.spaceId === scope.spaceId);
		const attention = this.attentionFor(inCut, scope.spaceId);
		return {
			scope,
			rollup: this.rollup(scope),
			children: scope.cut ? [] : this.visibleChildren(scope.spaceId).map((s) => this.spaceRow(s)),
			attention,
			workflows: this.db.workflows
				.filter(direct)
				.map((w) => this.workflowSummary(w, scope.spaceId)),
			connections: this.db.connections.filter(direct).map((c) => this.connectionSummary(c, scope))
		};
	}

	private member(scope: Scope | null, deep: boolean) {
		return (x: Tagged) => {
			if (!scope) return true;
			if (scope.cut || deep) return this.inScope(x, scope);
			return x.spaceId === scope.spaceId;
		};
	}

	listWorkflows(p: ListParams): Page<WorkflowSummary> {
		const scope = p.spaceId ? this.validScope({ spaceId: p.spaceId, cut: p.cut }) : null;
		let items = this.db.workflows
			.filter(this.member(scope, p.deep))
			.map((w) => this.workflowSummary(w, scope?.spaceId));
		if (p.q) items = items.filter((w) => w.name.toLowerCase().includes(p.q!.toLowerCase()));
		if (p.flag === 'attention') items = items.filter((w) => w.needsAttention);
		items.sort(
			p.sort === 'name'
				? (a, b) => a.name.localeCompare(b.name)
				: (a, b) => compareRecent(a.lastRun?.at ?? null, b.lastRun?.at ?? null)
		);
		return paginate(items, p.page, p.size);
	}

	listConnections(p: ListParams): Page<ConnectionSummary> {
		const scope = p.spaceId
			? this.validScope({ spaceId: p.spaceId, cut: p.cut })
			: { spaceId: this.db.workspace.topSpaceId };
		let items = this.db.connections
			.filter(this.member(p.spaceId ? scope : null, p.deep))
			.map((c) => this.connectionSummary(c, scope));
		if (p.q) items = items.filter((c) => c.title.toLowerCase().includes(p.q!.toLowerCase()));
		if (p.flag === 'attention') items = items.filter((c) => c.needsAttention);
		const rank = { failed: 0, waiting: 1, running: 2, ok: 3, muted: 4 } as const;
		items.sort(
			p.sort === 'name'
				? (a, b) => a.title.localeCompare(b.title)
				: (a, b) => rank[a.health.tone] - rank[b.health.tone] || a.title.localeCompare(b.title)
		);
		return paginate(items, p.page, p.size);
	}

	// ------------------------------------------------------------ connecting an app

	connectionTypes(): ConnectionTypesResponse {
		return { connectionTypes: CONNECTION_TYPES, count: CONNECTION_TYPES.length, success: true };
	}

	private connectionRequest(req: Partial<CreateConnectionRequest>) {
		const type = CONNECTION_TYPES.find((t) => t.integrationId === req.integrationId);
		if (!type) throw new ApiFailure(422, 'unknown_type', 'Pick an app to connect.');
		const title = (req.title ?? '').trim();
		if (!title || title.length > 60)
			throw new ApiFailure(422, 'invalid_title', 'Give the connection a name.');
		const params = req.connectionParameters ?? {};
		const fields = type.formDefinition.fields ?? {};
		for (const [name, f] of Object.entries(fields)) {
			const v = params[name];
			if (f.required && (v === undefined || v === '' || v === null))
				throw new ApiFailure(422, 'missing_field', `${f.label ?? name} is needed.`);
			// A secret sent readable is refused (existing rule).
			if (f.secret && v !== undefined && !(typeof v === 'object' && v !== null && '$entered' in v))
				throw new ApiFailure(422, 'secret_not_sealed', `${f.label ?? name} must be sealed.`);
		}
		return { type, title, fields };
	}

	connectionOffer(req: Partial<CreateConnectionRequest>): ConnectionOfferResponse {
		this.requirePerm('connection:create');
		this.connectionRequest(req);
		return {
			connectionId: nextId(this.db, 'c'),
			notAfter: Math.floor(Date.now() / 1000) + 600,
			offer: {
				public_key: 'mock',
				kid: 'mock-1',
				keyset: 'connections',
				item: 'new',
				field: 'secrets',
				policy: null
			}
		};
	}

	createConnection(req: Partial<CreateConnectionRequest>): CreateConnectionResponse {
		this.requirePerm('connection:create');
		const { type, title, fields } = this.connectionRequest(req);
		const hasSecrets = Object.values(fields).some((f) => f.secret);
		if (hasSecrets && (!req.connectionId || !req.sealedSecrets))
			throw new ApiFailure(422, 'secret_not_sealed', 'The key must be sealed under an offer.');
		if (this.db.connections.some((c) => c.title.toLowerCase() === title.toLowerCase()))
			throw new ApiFailure(
				409,
				'duplicate_title',
				`There is already a connection called ${title}.`
			);
		const spaceId =
			req.spaceId && this.db.spaces.some((s) => s.id === req.spaceId)
				? req.spaceId
				: this.db.workspace.topSpaceId;
		const id = req.connectionId ?? nextId(this.db, 'c');
		const conn = {
			id,
			title,
			app: type.displayName,
			spaceId,
			tags: [],
			status: 'ACTIVE' as const,
			health: { tone: 'ok' as const, text: 'Healthy' },
			validUntil: null,
			createdAt: new Date().toISOString()
		};
		this.db.connections.push(conn);
		this.changed();
		this.publishConnection(conn);
		this.publishRollupsFor([conn]);
		return { connectionId: id, message: 'Connected.', success: true };
	}

	// ------------------------------------------------------------ settings

	updateWorkspace(req: { name?: string; description?: string; timeZone?: string }): Workspace {
		this.requireManageWorkspace();
		const next = { ...this.db.workspace };
		if (req.name !== undefined) {
			const name = req.name.trim();
			if (!name || name.length > 60)
				throw new ApiFailure(422, 'invalid_name', 'Give the workspace a name.');
			next.name = name;
		}
		if (req.description !== undefined) {
			next.description = req.description.trim();
		}
		if (req.timeZone !== undefined) {
			try {
				new Intl.DateTimeFormat('en', { timeZone: req.timeZone });
			} catch {
				throw new ApiFailure(422, 'invalid_time_zone', 'That is not a time zone.');
			}
			next.timeZone = req.timeZone;
		}
		this.db.workspace = next;
		this.db.onboarding.setup.company = {
			name: next.name,
			description: next.description
		};
		const top = this.db.spaces.find((s) => s.id === next.topSpaceId);
		if (top) top.name = next.name;
		this.changed();
		if (top) {
			this.bus.publish('space.changed', { space: top }, (topic) => {
				const kind = topicKind(topic);
				if (kind !== 'contents' && kind !== 'contents-deep') return false;
				const scope = parseScopeKey(topicArg(topic));
				return !scope.cut && scope.spaceId === top.id;
			});
		}
		return next;
	}

	get people(): People {
		this.db.people ??= defaultPeople(this.db);
		return this.db.people;
	}

	invite(req: { emails?: string[]; role?: MemberRole; spaceId?: Id | null }): InviteResponse {
		this.requireManageWorkspace();
		const role = req.role ?? 'member';
		if (!['owner', 'admin', 'member', 'viewer'].includes(role))
			throw new ApiFailure(422, 'invalid_role', 'Pick a role.');
		const spaceId = req.spaceId ?? null;
		if (spaceId !== null) this.space(spaceId);
		const people = this.people;
		const invitations: Invitation[] = [];
		const skipped: InviteResponse['skipped'] = [];
		for (const raw of req.emails ?? []) {
			const email = raw.trim().toLowerCase();
			if (!email) continue;
			if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) skipped.push({ email, reason: 'invalid' });
			else if (people.members.some((m) => m.email === email))
				skipped.push({ email, reason: 'member' });
			else if (
				people.invitations.some((i) => i.email === email) ||
				invitations.some((i) => i.email === email)
			)
				skipped.push({ email, reason: 'invited' });
			else
				invitations.push({
					id: nextId(this.db, 'inv'),
					email,
					role,
					spaceId,
					invitedAt: new Date().toISOString(),
					invitedBy: this.db.workspace.me.name,
					expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString()
				});
		}
		this.db.people = { ...people, invitations: [...invitations, ...people.invitations] };
		this.changed();
		// Each new invitation's link is answered once, as the server does.
		const made = invitations.map((i) => ({
			...i,
			link: `${globalThis.location?.origin ?? ''}/invitations/accept?tenant=${this.db.workspace.tenantId}&token=${i.id}`,
			emailed: false
		}));
		return { invitations: made, skipped };
	}

	/** The server's rules: an admin neither touches an owner nor makes one; a workspace keeps an owner. */
	private memberNamed(userId: string): Member {
		const m = this.people.members.find((x) => x.id === userId);
		if (!m) throw new ApiFailure(404, 'not_found', 'No such member.');
		return m;
	}
	private keepsAnOwner(m: Member) {
		if (m.role === 'owner' && this.people.members.filter((x) => x.role === 'owner').length <= 1)
			throw new ApiFailure(409, 'last_owner', 'A workspace keeps at least one owner.');
	}

	setRole(userId: string, role: MemberRole): void {
		this.requireManageWorkspace();
		if (!['owner', 'admin', 'member', 'viewer'].includes(role))
			throw new ApiFailure(422, 'invalid_role', 'Pick a role.');
		const m = this.memberNamed(userId);
		if (role !== 'owner') this.keepsAnOwner(m);
		const people = this.people;
		this.db.people = {
			...people,
			members: people.members.map((x) => (x.id === userId ? { ...x, role } : x))
		};
		this.changed();
	}

	removeMember(userId: string): void {
		this.requireManageWorkspace();
		this.keepsAnOwner(this.memberNamed(userId));
		const people = this.people;
		this.db.people = { ...people, members: people.members.filter((x) => x.id !== userId) };
		this.changed();
	}

	/** POST /people/leave: anyone but the last owner. */
	leave(): void {
		const me = this.people.members.find((m) => m.you);
		if (!me) throw new ApiFailure(404, 'not_found', 'You are not a member here.');
		this.keepsAnOwner(me);
		this.db.people = {
			...this.people,
			members: this.people.members.filter((x) => x.id !== me.id)
		};
		this.changed();
	}

	revokeInvitation(id: string): void {
		this.requireManageWorkspace();
		const people = this.people;
		if (!people.invitations.some((i) => i.id === id))
			throw new ApiFailure(404, 'not_found', 'No such invitation.');
		this.db.people = { ...people, invitations: people.invitations.filter((i) => i.id !== id) };
		this.changed();
	}

	get apiKeys(): ApiKey[] {
		this.db.apiKeys ??= defaultApiKeys(this.db);
		return this.db.apiKeys;
	}

	createApiKey(req: { name?: string }): CreateApiKeyResponse {
		this.requireManageWorkspace();
		this.requireUnder('maxApiKeys', this.apiKeys.filter((k) => !k.is_revoked).length);
		const name = (req.name ?? '').trim();
		if (!name || name.length > 60)
			throw new ApiFailure(422, 'invalid_name', 'Give the key a name.');
		const secret = `rt_${Array.from({ length: 32 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('')}`;
		const key: ApiKey = {
			id: crypto.randomUUID(),
			name,
			key_prefix: secret.slice(0, 7),
			created_at: new Date().toISOString(),
			created_by: this.db.workspace.me.name,
			last_used_at: null,
			expires_at: null,
			is_revoked: false,
			org_id: this.db.workspace.tenantId
		};
		this.db.apiKeys = [key, ...this.apiKeys];
		this.changed();
		return { ...key, key: secret };
	}

	revokeApiKey(id: string): void {
		this.requireManageWorkspace();
		if (!this.apiKeys.some((k) => k.id === id))
			throw new ApiFailure(404, 'not_found', 'No such key.');
		this.db.apiKeys = this.apiKeys.map((k) => (k.id === id ? { ...k, is_revoked: true } : k));
		this.changed();
	}

	private rangeStart(q: RunQuery): [number, number] {
		const today = this.index().todayStart;
		const range = q.range ?? 'today';
		if (range === 'custom') {
			const from = q.createdFrom ? Date.parse(q.createdFrom) : -Infinity;
			const to = q.createdTo ? Date.parse(q.createdTo) : Infinity;
			return [Number.isNaN(from) ? -Infinity : from, Number.isNaN(to) ? Infinity : to];
		}
		if (range === 'yesterday') return [today - 86_400_000, today];
		if (range === '7d') return [today - 6 * 86_400_000, Infinity];
		return [today, Infinity];
	}

	/** Runs matching every Activity filter except the status one (09, 13 1.8). */
	private runsMatching(q: RunQuery): RunRec[] {
		const scope = q.spaceId ? this.validScope({ spaceId: q.spaceId, cut: q.cut }) : null;
		const [from, to] = this.rangeStart(q);
		const wfs = new Map(
			this.db.workflows.filter((w) => !scope || this.inScope(w, scope)).map((w) => [w.id, w])
		);
		const needle = q.search?.trim().toLowerCase() ?? '';
		return this.db.runs.filter((r) => {
			const w = wfs.get(r.workflowId);
			if (!w) return false;
			const at = Date.parse(r.startedAt);
			if (at < from || at >= to) return false;
			if (q.workflowId && r.workflowId !== q.workflowId) return false;
			if (q.parentInstanceId && r.parentId !== q.parentInstanceId) return false;
			if (q.runLabel && r.runLabel !== q.runLabel) return false;
			if (needle) {
				const hay = `${r.runLabel ?? ''} ${w.name} ${r.id} ${r.status}`.toLowerCase();
				if (!hay.includes(needle)) return false;
			}
			return true;
		});
	}

	listRuns(p: RunQuery & { page: number; size: number }): Page<RunSummary> {
		let runs = this.runsMatching(p);
		const show = p.show ?? 'all';
		if (show !== 'all') runs = runs.filter((r) => matchesFilter(r.status, show));
		return paginate(
			runs.map((r) => this.runSummary(r)),
			p.page,
			p.size
		);
	}

	executionSummary(req: RunQuery): ExecutionSummary {
		const runs = this.runsMatching(req);
		const by: Record<RunStatus, number> = {
			running: 0,
			paused: 0,
			suspended: 0,
			failed: 0,
			completed: 0,
			cancelled: 0,
			retrying: 0,
			sample: 0
		};
		const counts: Record<string, number> = {};
		for (const r of runs) {
			by[r.status]++;
			const legacy =
				r.status === 'suspended' || r.status === 'paused'
					? 'suspended'
					: r.status === 'completed' || r.status === 'sample'
						? 'completed'
						: r.status === 'cancelled'
							? 'cancelled'
							: r.status === 'retrying'
								? 'running'
								: r.status;
			counts[legacy] = (counts[legacy] ?? 0) + 1;
		}
		return { counts, total: runs.length, byDisplayStatus: by };
	}

	search(q: string): SearchResponse {
		const needle = q.trim().toLowerCase();
		if (!needle) return { spaces: [], workflows: [], runs: [] };
		const t = this.tree();
		return {
			spaces: this.db.spaces
				.filter((s) => s.parentId && s.name.toLowerCase().includes(needle))
				.slice(0, 8),
			workflows: this.db.workflows
				.filter((w) => w.name.toLowerCase().includes(needle))
				.slice(0, 8)
				.map((w) => this.workflowSummary(w, t.top.id)),
			runs: this.db.runs
				.filter((r) => r.id.toLowerCase() === needle)
				.slice(0, 8)
				.map((r) => this.runSummary(r))
		};
	}

	// ------------------------------------------------------------ steps

	steps(runId: Id): RunStep[] {
		const r = this.run(runId);
		if (!this.db.steps[r.id]) this.db.steps[r.id] = synthesiseSteps(this.db, r);
		return this.db.steps[r.id];
	}

	// ------------------------------------------------------------ decisions

	/** The API's Decision, projected from the wait step and its action (13-api.md 1.9). */
	decisionView(d: WaitRec): Decision {
		const w = this.db.workflows.find((x) => x.id === d.workflowId)!;
		const answer = answerFromSchema(d.responseSchema);
		const assignee: Decision['assignee'] = !d.assignee
			? null
			: d.assignee.kind === 'person'
				? {
						kind: 'person',
						personId: d.assignee.id,
						name:
							d.assignee.id === this.db.workspace.me.id ? this.db.workspace.me.name : d.assignee.id
					}
				: {
						kind: 'team',
						teamId: d.assignee.id,
						teamName: this.db.teams[d.assignee.id] ?? d.assignee.id
					};
		const field = answer.kind === 'choice' ? answer.field : null;
		const factTypes = inferFactTypes(d);
		const factValues = inferFactValues(d, factTypes);
		return {
			id: d.id,
			requestId: d.requestId,
			runId: d.runId,
			workflowId: w.id,
			workflowName: w.name,
			spaceId: w.spaceId,
			spacePath: this.tree().fullPath(w.spaceId),
			question: d.label,
			why: d.message.trim() || null,
			runLabel: this.db.runs.find((r) => r.id === d.runId)?.runLabel ?? null,
			// Keys are the labels; identifier-like keys (day_rate) are humanised.
			facts: d.context.map(([key, value]) => ({
				label: /^[a-z0-9_]+$/.test(key) ? humanise(key) : key,
				value
			})),
			questionKey: `${d.workflowId}/${d.actionKey ?? d.id}`,
			factValues,
			warning: d.warning?.trim() || null,
			answer,
			bulk: answer.kind === 'choice',
			assignee,
			deadline: d.timeoutMs
				? { at: iso(Date.parse(d.requestedAt) + d.timeoutMs), onTimeout: d.onTimeout ?? 'fail' }
				: null,
			askedAt: d.requestedAt,
			status: d.status,
			answered: d.receipt
				? {
						value: field ? d.receipt.payload[field] : d.receipt.payload,
						label: answerLabel(answer, field ? d.receipt.payload[field] : null),
						note: d.receipt.note,
						by: d.receipt.by,
						at: d.receipt.at
					}
				: null
		};
	}

	private waitsOn(d: WaitRec, who: 'me' | 'team' | 'all'): boolean {
		if (who === 'all') return true;
		const me = this.db.workspace.me;
		if (who === 'me') return d.assignee?.kind === 'person' && d.assignee.id === me.id;
		// My teams: assigned to one of my teams, or to nobody (anyone can answer).
		return !d.assignee || (d.assignee.kind === 'team' && me.teamIds.includes(d.assignee.id));
	}

	decisions(who: 'me' | 'team' | 'all', status: 'open' | 'all', query?: DecisionQuery) {
		let items = this.db.decisions
			.filter((d) => this.waitsOn(d, who) && (status === 'all' || d.status === 'open'))
			.map((d) => this.decisionView(d));

		if (query?.question) {
			items = items.filter((d) => d.questionKey === query.question);
		}
		if (query?.filters) {
			for (const [rawKey, rawVal] of Object.entries(query.filters)) {
				const bound = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
				if (bound === undefined || bound === null || bound === '') continue;
				if (!rawKey.startsWith('f.')) continue;
				const rest = rawKey.slice(2);
				if (rest.endsWith('.min')) {
					const fk = rest.slice(0, -4);
					items = items.filter((d) => {
						const v = d.factValues[fk];
						return v !== null && v !== undefined && compareFact(v, bound) >= 0;
					});
				} else if (rest.endsWith('.max')) {
					const fk = rest.slice(0, -4);
					items = items.filter((d) => {
						const v = d.factValues[fk];
						return v !== null && v !== undefined && compareFact(v, bound) <= 0;
					});
				} else {
					const needle = String(bound).toLowerCase();
					const numBound = typeof bound === 'number' ? bound : Number(bound);
					items = items.filter((d) => {
						const v = d.factValues[rest];
						if (v === null || v === undefined) return false;
						if (typeof v === 'number' && !Number.isNaN(numBound)) {
							return v === numBound;
						}
						return String(v).toLowerCase().includes(needle);
					});
				}
			}
		}

		const sort = query?.sort ?? 'asked';
		items.sort((a, b) => {
			if (sort === '-asked') return a.askedAt < b.askedAt ? 1 : a.askedAt > b.askedAt ? -1 : 0;
			if (sort.startsWith('f.') || sort.startsWith('-f.')) {
				const desc = sort.startsWith('-');
				const fk = sort.slice(desc ? 3 : 2);
				const cmp = compareFactValues(a.factValues[fk], b.factValues[fk]);
				if (cmp !== 0) return desc ? -cmp : cmp;
			}
			return a.askedAt < b.askedAt ? -1 : a.askedAt > b.askedAt ? 1 : 0;
		});

		return {
			items,
			counts: {
				...this.waitingCounts(),
				all: this.db.decisions.filter((d) => d.status === 'open').length
			}
		};
	}

	decisionQuestions(who: 'me' | 'team' | 'all'): DecisionQuestionsResponse {
		const grouped = new Map<string, WaitRec[]>();
		for (const d of this.db.decisions) {
			if (d.status !== 'open' || !this.waitsOn(d, who)) continue;
			const key = `${d.workflowId}/${d.actionKey ?? d.id}`;
			const list = grouped.get(key) ?? [];
			list.push(d);
			grouped.set(key, list);
		}
		const canEdit = this.hasPerm('workflow:update');
		const items: DecisionQuestion[] = [];
		for (const [key, list] of grouped) {
			const sorted = [...list].sort((a, b) => (a.requestedAt < b.requestedAt ? -1 : 1));
			const oldest = sorted[0];
			const newest = sorted[sorted.length - 1];
			const w = this.db.workflows.find((x) => x.id === newest.workflowId)!;
			const types = inferFactTypes(newest);
			const actionKey = key.includes('/') ? key.slice(key.indexOf('/') + 1) : key;
			const livePlan = this.db.plans?.[w.id]?.live;
			const liveStep = livePlan
				? Object.values(livePlan.steps ?? {}).find(
						(s) => s.stepType === 'WaitForSignal' && s.actionKey === actionKey
					)
				: undefined;
			const liveAnswer = liveStep?.responseSchema
				? answerFromSchema(liveStep.responseSchema)
				: null;
			const answer =
				liveAnswer && liveAnswer.kind === 'choice' && liveAnswer.options.length > 0
					? liveAnswer
					: answerFromSchema(newest.responseSchema);
			const questionTemplate = liveStep?.label?.trim()
				? liveStep.label
				: (newest.questionTemplate ?? newest.label);
			const facts =
				liveStep?.context && Object.keys(liveStep.context).length > 0
					? Object.keys(liveStep.context).map((k) => ({
							key: k,
							label: /^[a-z0-9_]+$/.test(k) ? humanise(k) : k,
							type: types[k] ?? 'text'
						}))
					: newest.context.map(([k]) => ({
							key: k,
							label: /^[a-z0-9_]+$/.test(k) ? humanise(k) : k,
							type: types[k] ?? 'text'
						}));
			items.push({
				key,
				question: questionTemplate.replace(/\[[^\]]+\]/g, '…'),
				workflowId: w.id,
				workflowName: w.name,
				spacePath: this.tree().fullPath(w.spaceId),
				open: list.length,
				oldestAt: oldest.requestedAt,
				facts,
				answers: answer.kind === 'choice' ? answer.options : [],
				canEdit
			});
		}
		items.sort(
			(a, b) => b.open - a.open || (a.oldestAt < b.oldestAt ? -1 : a.oldestAt > b.oldestAt ? 1 : 0)
		);
		return { items };
	}

	waitingCounts() {
		const open = this.db.decisions.filter((d) => d.status === 'open');
		return {
			me: open.filter((d) => this.waitsOn(d, 'me')).length,
			team: open.filter((d) => this.waitsOn(d, 'team')).length
		};
	}

	private waitRec(id: Id): WaitRec {
		const d = this.db.decisions.find((x) => x.id === id);
		if (!d) throw new ApiFailure(404, 'not_found', 'No such decision.');
		return d;
	}

	decision(id: Id): Decision {
		return this.decisionView(this.waitRec(id));
	}

	/** Validates a payload against the step's responseSchema, as the platform does. */
	private checkPayload(d: WaitRec, payload: Record<string, unknown>) {
		for (const [key, f] of Object.entries(d.responseSchema)) {
			const v = payload?.[key];
			if (v === undefined || v === null || v === '') {
				if (f.required)
					throw new ApiFailure(422, 'INPUT_INVALID_PAYLOAD', `${f.label ?? key} is required.`);
				continue;
			}
			if (f.enum && !f.enum.includes(v))
				throw new ApiFailure(422, 'INPUT_INVALID_PAYLOAD', 'Pick one of the answers.');
			if (f.type === 'boolean' && typeof v !== 'boolean')
				throw new ApiFailure(422, 'INPUT_INVALID_PAYLOAD', 'Pick one of the answers.');
			if ((f.type === 'number' || f.type === 'integer') && typeof v !== 'number')
				throw new ApiFailure(422, 'INPUT_INVALID_PAYLOAD', `${f.label ?? key} must be a number.`);
		}
	}

	answerDecision(
		workflowId: Id,
		runId: Id,
		actionId: Id,
		payload: Record<string, unknown>,
		note?: string,
		operationId?: string
	): Decision {
		return this.submitDecision(workflowId, runId, actionId, payload, note, operationId).decision;
	}

	submitDecision(
		workflowId: Id,
		runId: Id,
		actionId: Id,
		payload: Record<string, unknown>,
		note?: string,
		operationId?: string,
		requestId?: string
	): SubmitDecisionResponse {
		this.requirePerm('workflow:execute');
		if (operationId) {
			const cached = this.db.idempotency?.[operationId];
			if (cached?.kind === 'submit') return cached.receipt;
		}
		const d = this.waitRec(actionId);
		if (d.workflowId !== workflowId || d.runId !== runId)
			throw new ApiFailure(404, 'INPUT_NOT_FOUND', 'No such question for this run.');
		if (d.status !== 'open')
			throw new ApiFailure(409, 'INPUT_ALREADY_ANSWERED', 'Someone answered this already.');
		this.checkPayload(d, payload);
		if (note && note.length > 2000)
			throw new ApiFailure(422, 'INPUT_INVALID_REQUEST', 'The note is too long.');
		d.status = 'answered';
		d.receipt = {
			payload,
			note: note?.trim() || null,
			by: this.db.workspace.me.id,
			at: new Date().toISOString()
		};
		const r = this.run(d.runId);
		r.status = 'running';
		const steps = this.steps(r.id);
		const human = steps.find((s) => s.status === 'suspended');
		if (human) {
			human.status = 'completed';
			human.durationMs = Date.now() - Date.parse(human.startedAt ?? r.startedAt);
			human.outputs = { ...payload, ...(d.receipt.note ? { note: d.receipt.note } : {}) };
		}
		this.changed();
		const view = this.decisionView(d);
		this.publishDecision(d, view, 'decision.answered');
		this.publishRun(r, 'run.changed');
		if (human)
			this.bus.publish('run.step', { runId: r.id, step: human }, (t) => t === `run:${r.id}`);
		this.later(() => this.finishRun(r.id), 600);
		const receipt: SubmitDecisionResponse = {
			acceptedAt: d.receipt.at,
			receiptId: `rcpt_${operationId ?? d.id}`,
			requestId: requestId ?? d.requestId,
			decision: view
		};
		if (operationId) {
			this.db.idempotency ??= {};
			this.db.idempotency[operationId] = { kind: 'submit', receipt };
			this.onChange?.();
		}
		return receipt;
	}

	answerMany(req: AnswerManyRequest): AnswerManyResult {
		this.requirePerm('workflow:execute');
		if (req.operationId) {
			const cached = this.db.idempotency?.[req.operationId];
			if (cached?.kind === 'bulk') return cached.result;
		}
		if (!Array.isArray(req.answers) || req.answers.length > 200)
			throw new ApiFailure(422, 'INPUT_INVALID_REQUEST', 'Too many answers at once.');
		if (req.note && req.note.length > 2000)
			throw new ApiFailure(422, 'INPUT_INVALID_REQUEST', 'The note is too long.');

		const answered: Decision[] = [];
		const alreadyAnswered: Decision[] = [];
		const invalid: AnswerManyResult['invalid'] = [];
		const note = req.note?.trim() || null;

		for (const item of req.answers) {
			const d = this.db.decisions.find((x) => x.id === item.decisionId);
			if (!d) {
				invalid.push({ decisionId: item.decisionId, code: 'INPUT_INVALID_PAYLOAD' });
				continue;
			}
			if (d.status !== 'open') {
				alreadyAnswered.push(this.decisionView(d));
				continue;
			}
			const ans = answerFromSchema(d.responseSchema);
			if (ans.kind !== 'choice') {
				invalid.push({ decisionId: item.decisionId, code: 'INPUT_INVALID_PAYLOAD' });
				continue;
			}
			const payload = { [ans.field]: item.value };
			try {
				this.checkPayload(d, payload);
			} catch {
				invalid.push({ decisionId: item.decisionId, code: 'INPUT_INVALID_PAYLOAD' });
				continue;
			}
			d.status = 'answered';
			d.receipt = {
				payload,
				note,
				by: this.db.workspace.me.id,
				at: new Date().toISOString()
			};
			const r = this.run(d.runId);
			r.status = 'running';
			const steps = this.steps(r.id);
			const human = steps.find((s) => s.status === 'suspended');
			if (human) {
				human.status = 'completed';
				human.durationMs = Date.now() - Date.parse(human.startedAt ?? r.startedAt);
				human.outputs = { ...payload, ...(note ? { note } : {}) };
				this.bus.publish('run.step', { runId: r.id, step: human }, (t) => t === `run:${r.id}`);
			}
			const view = this.decisionView(d);
			const who = this.waitsOn(d, 'me') ? 'me' : 'team';
			this.bus.publish('decision.answered', { decision: view }, (t) => t === `decisions:${who}`);
			this.publishRun(r, 'run.changed');
			this.later(() => this.finishRun(r.id), 600);
			answered.push(view);
		}
		if (answered.length > 0) {
			this.changed();
			this.bus.publish('waiting.count', this.waitingCounts(), (t) => t === 'waiting-count');
		}
		const result: AnswerManyResult = { answered, alreadyAnswered, invalid };
		if (req.operationId) {
			this.db.idempotency ??= {};
			this.db.idempotency[req.operationId] = { kind: 'bulk', result };
			this.onChange?.();
		}
		return result;
	}

	private pickPreviewRun(workflowId: Id, actionKey?: string): RunRec | undefined {
		const wfRuns = this.db.runs.filter((r) => r.workflowId === workflowId);
		if (wfRuns.length === 0) return undefined;
		if (actionKey) {
			const waitingForAction = wfRuns.find((r) => {
				if (r.status !== 'suspended' || !r.decisionId) return false;
				return this.db.decisions.some((d) => d.id === r.decisionId && d.actionKey === actionKey);
			});
			if (waitingForAction) return waitingForAction;
		}
		const waitingRun = wfRuns.find((r) => r.status === 'suspended');
		if (waitingRun) return waitingRun;
		const reachedRun = wfRuns.find((r) => {
			if (r.status === 'sample') return false;
			if (r.status === 'completed') return true;
			if (r.state && Object.keys(r.state).length > 0) return true;
			const waitStep = this.steps(r.id).find(
				(s) => s.stepType === 'WaitForSignal' || s.stepType === 'HumanInput'
			);
			return Boolean(waitStep && waitStep.status !== 'not_run');
		});
		return reachedRun ?? wfRuns[0];
	}

	// ------------------------------------------------------------ run changes

	/** Starts a run of a workflow now (the simulator's "a new run"). */
	startRun(
		workflowId: Id,
		opts: { status?: RunStatus; payload?: unknown; parentId?: Id; runLabel?: string } = {}
	): RunRec {
		const w = this.db.workflows.find((x) => x.id === workflowId);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		const now = Date.now();
		const r: RunRec = {
			id: `run_${Math.floor(Math.random() * 0xffffff)
				.toString(16)
				.padStart(6, '0')}`,
			workflowId,
			startedAt: iso(now),
			durationMs: null,
			status: opts.status ?? 'running',
			startedBy: w.start?.label ?? 'Started by hand',
			startedByAt: `${w.start?.label ?? 'Started by hand'} · ${clockIn(this.db, now)}`,
			failedStep: null,
			decisionId: null,
			retriedAt: null,
			retriedFromStep: null,
			handoff: w.calls !== null,
			payload: opts.payload ?? null,
			version: w.version,
			parentId: opts.parentId ?? null,
			runLabel: opts.runLabel ?? null
		};
		this.db.runs.unshift(r);
		if (r.status === 'sample') r.durationMs = 0;
		this.db.steps[r.id] = synthesiseSteps(this.db, r);
		this.changed();
		this.publishRun(r, 'run.started');
		return r;
	}

	/** Advances a running run by one step; finishes it after the last. */
	advanceRun(runId: Id): RunRec {
		const r = this.run(runId);
		if (r.status !== 'running' && r.status !== 'retrying') return r;
		const steps = this.steps(r.id);
		const cur = steps.find((s) => s.status === 'running');
		const next = steps.find((s) => s.status === 'not_run');
		if (cur) {
			cur.status = 'completed';
			cur.durationMs = Math.max(120, Date.now() - Date.parse(cur.startedAt ?? r.startedAt));
			cur.outputs = cur.outputs ?? { ok: true };
			this.bus.publish('run.step', { runId: r.id, step: cur }, (t) => t === `run:${r.id}`);
		}
		if (next) {
			next.status = 'running';
			next.startedAt = new Date().toISOString();
			this.bus.publish('run.step', { runId: r.id, step: next }, (t) => t === `run:${r.id}`);
			this.changed();
		} else {
			this.finishRun(r.id);
		}
		return r;
	}

	/** Fails the step a run is on: the run turns red in place. */
	failRun(runId: Id): RunRec {
		const r = this.run(runId);
		const steps = this.steps(r.id);
		let cur = steps.find((s) => s.status === 'running');
		if (!cur) {
			cur = steps.find((s) => s.status === 'not_run') ?? steps[steps.length - 1];
			cur.startedAt = new Date().toISOString();
		}
		cur.status = 'failed';
		cur.durationMs = 30_000;
		cur.outputs = null;
		cur.error = {
			code: 'TIMEOUT',
			message: `${cur.connection?.title ?? 'The app'} did not answer within 30 s.`
		};
		cur.attempts = [
			{
				at: cur.startedAt!,
				outcome: 'timed_out',
				durationMs: 30_000,
				waitedMsBefore: null,
				manual: false,
				text: 'Timed out after 30s'
			},
			{
				at: cur.startedAt!,
				outcome: 'timed_out',
				durationMs: 30_000,
				waitedMsBefore: 8_000,
				manual: false,
				text: 'Waited 8s, timed out after 30s — gave up'
			}
		];
		r.status = 'failed';
		r.failedStep = cur.number;
		r.durationMs = Date.now() - Date.parse(r.startedAt);
		this.changed();
		this.bus.publish('run.step', { runId: r.id, step: cur }, (t) => t === `run:${r.id}`);
		this.publishRun(r, 'run.changed');
		return r;
	}

	finishRun(runId: Id): RunRec {
		const r = this.run(runId);
		if (r.status !== 'running' && r.status !== 'retrying') return r;
		const steps = this.steps(r.id);
		for (const s of steps) {
			if (s.status === 'running' || s.status === 'not_run') {
				s.status = 'completed';
				s.startedAt = s.startedAt ?? new Date().toISOString();
				s.durationMs = s.durationMs ?? 240;
				s.outputs = s.outputs ?? { ok: true };
				this.bus.publish('run.step', { runId: r.id, step: s }, (t) => t === `run:${r.id}`);
			}
		}
		r.status = 'completed';
		r.failedStep = null;
		r.durationMs = Date.now() - Date.parse(r.startedAt);
		this.changed();
		this.publishRun(r, 'run.changed');
		return r;
	}

	// ------------------------------------------------------------ pause, resume, stop (10)

	pauseRun(runId: Id): PauseResult {
		this.requirePerm('workflow:execute');
		const r = this.run(runId);
		if (r.status === 'paused') return { outcome: 'unchanged' };
		if (r.status !== 'running' && r.status !== 'retrying' && r.status !== 'suspended')
			throw new ApiFailure(409, 'not_live', 'Only a run in progress can be paused.');
		// A waiting run pauses at once; a running one at its next step (the mock applies both now).
		const outcome = r.status === 'suspended' ? 'applied' : 'requested';
		r.pausedFrom = r.status;
		r.status = 'paused';
		this.changed();
		this.publishRun(r, 'run.changed');
		return { outcome };
	}

	resumeRun(runId: Id) {
		this.requirePerm('workflow:execute');
		const r = this.run(runId);
		if (r.status !== 'paused')
			throw new ApiFailure(409, 'not_paused', 'Only a paused run can be resumed.');
		r.status = r.pausedFrom ?? 'running';
		r.pausedFrom = null;
		this.changed();
		this.publishRun(r, 'run.changed');
		if (r.status === 'retrying') this.scheduleRetry(r.id);
	}

	stopRun(runId: Id) {
		this.requirePerm('workflow:execute');
		const r = this.run(runId);
		if (!['running', 'retrying', 'suspended', 'paused'].includes(r.status))
			throw new ApiFailure(409, 'not_live', 'Only a run in progress can be stopped.');
		r.status = 'cancelled';
		r.stoppedByPerson = true;
		r.pausedFrom = null;
		r.durationMs = Date.now() - Date.parse(r.startedAt);
		for (const st of this.steps(r.id)) {
			if (st.status === 'running' || st.status === 'suspended') {
				st.status = 'not_run';
				this.bus.publish('run.step', { runId: r.id, step: st }, (t) => t === `run:${r.id}`);
			}
		}
		// A stopped run no longer waits on anyone.
		const open = this.db.decisions.findIndex((d) => d.runId === r.id && d.status === 'open');
		if (open !== -1) this.db.decisions.splice(open, 1);
		this.changed();
		this.publishRun(r, 'run.changed');
		if (open !== -1)
			this.bus.publish('waiting.count', this.waitingCounts(), (t) => t === 'waiting-count');
	}

	/** Retry from a step (10): earlier steps keep their output; the run keeps its id. */
	retry(runId: Id, fromStep: number): RunDetail {
		this.requirePerm('workflow:execute');
		const r = this.run(runId);
		if (r.status !== 'failed')
			throw new ApiFailure(409, 'not_failed', 'Only a failed run can be retried.');
		const steps = this.steps(r.id);
		if (!Number.isInteger(fromStep) || fromStep < 1 || fromStep > (r.failedStep ?? steps.length))
			throw new ApiFailure(422, 'invalid_step', 'Retry from the failed step or one before it.');
		const now = new Date().toISOString();
		r.status = 'retrying';
		r.retriedAt = now;
		r.retriedFromStep = fromStep;
		for (const s of steps) {
			if (s.number < fromStep) continue;
			if (s.number === fromStep) {
				s.status = 'running';
				s.startedAt = now;
				s.error = null;
				s.attempts = [
					...s.attempts,
					{
						at: now,
						outcome: 'completed',
						durationMs: 820,
						waitedMsBefore: null,
						manual: true,
						text: 'You retried · answered in 820 ms'
					}
				];
			} else {
				s.status = 'not_run';
				s.startedAt = null;
				s.durationMs = null;
			}
		}
		this.changed();
		for (const s of steps.filter((x) => x.number >= fromStep))
			this.bus.publish('run.step', { runId: r.id, step: s }, (t) => t === `run:${r.id}`);
		this.publishRun(r, 'run.changed');
		this.scheduleRetry(r.id);
		return this.runDetail(r.id);
	}

	/** Retry speed; tests may set it to 0 and drive steps by hand. */
	retryStepMs = 500;

	private scheduleRetry(runId: Id) {
		if (this.retryStepMs <= 0) return;
		const tick = () => {
			const r = this.db.runs.find((x) => x.id === runId);
			if (!r || r.status !== 'retrying') return;
			this.advanceRun(runId);
			if (r.status === 'retrying') this.later(tick, this.retryStepMs);
		};
		this.later(tick, this.retryStepMs);
	}

	replay(runId: Id): RunRec {
		this.requirePerm('workflow:execute');
		const r = this.run(runId);
		return this.startRun(r.workflowId);
	}

	/** A new question (the simulator's "a new decision"): for me, my team, or anyone. */
	createDecision(
		opts: {
			workflowId?: Id;
			question?: string;
			team?: boolean;
			anyone?: boolean;
			actionKey?: string;
			questionTemplate?: string;
			context?: [string, string][];
		} = {}
	): Decision {
		const w =
			this.db.workflows.find((x) => x.id === opts.workflowId) ??
			this.db.workflows.find((x) => x.name === 'Approve expenses') ??
			this.db.workflows[0];
		if (!w) throw new ApiFailure(409, 'no_workflows', 'There is no workflow to ask from.');
		const r = this.startRun(w.id, { status: 'suspended' });
		const me = this.db.workspace.me;
		const context: [string, string][] = opts.context ?? [
			['Who', 'Jonas Becker'],
			['Trip', 'Hamburg trade fair'],
			['Amount', '€612.40']
		];
		const d: WaitRec = {
			id: nextId(this.db, 'act'),
			requestId: nextId(this.db, 'req'),
			runId: r.id,
			workflowId: w.id,
			label: opts.question ?? 'Approve Jonas’s travel expenses of €612?',
			message: 'Expenses over €500 need a person to agree.',
			context,
			actionKey: opts.actionKey ?? 'ask_expenses',
			questionTemplate:
				opts.questionTemplate ??
				(opts.question ? opts.question : "Approve [Who]'s travel expenses of [Amount]?"),
			responseSchema: {
				decision: {
					type: 'string',
					required: true,
					enum: ['approve', 'ask_for_receipts'],
					enumOptions: [
						{
							value: 'approve',
							label: 'Approve',
							description: 'Jonas is paid with the next payroll.'
						},
						{
							value: 'ask_for_receipts',
							label: 'Ask for receipts',
							description: 'Jonas gets an email asking for the missing receipts.'
						}
					],
					default: 'approve'
				}
			},
			warning: null,
			assignee: opts.anyone
				? null
				: opts.team
					? { kind: 'team', id: me.teamIds[0] ?? 't_ops' }
					: { kind: 'person', id: me.id },
			timeoutMs: 18 * 3_600_000,
			onTimeout: 'remind',
			requestedAt: new Date().toISOString(),
			status: 'open',
			receipt: null
		};
		r.decisionId = d.id;
		this.db.decisions.push(d);
		const steps = this.steps(r.id);
		const human = steps[Math.min(1, steps.length - 1)];
		steps.forEach((s, i) => {
			if (i < steps.indexOf(human)) {
				s.status = 'completed';
				s.startedAt = r.startedAt;
				s.durationMs = 200;
			}
		});
		human.status = 'suspended';
		human.startedAt = new Date().toISOString();
		this.changed();
		this.publishRun(r, 'run.changed');
		const view = this.decisionView(d);
		this.publishDecision(d, view, 'decision.created');
		return view;
	}

	private later(fn: () => void, ms: number) {
		const t = setTimeout(() => {
			this.timers.delete(t);
			fn();
		}, ms);
		this.timers.add(t);
	}

	// ------------------------------------------------------------ publishing

	private publishRun(r: RunRec, type: 'run.started' | 'run.changed') {
		const w = this.db.workflows.find((x) => x.id === r.workflowId)!;
		const run = this.runSummary(r);
		this.bus.publish(type, { run }, (topic) => {
			if (topic === `run:${r.id}`) return type === 'run.changed';
			if (topicKind(topic) !== 'activity') return false;
			return this.inScope(w, parseScopeKey(topicArg(topic)));
		});
		this.publishWorkflow(w);
		this.publishRollupsFor([w]);
	}

	private publishWorkflow(w: WorkflowRec) {
		const t = this.tree();
		this.bus.publishPerClient(
			'workflow.changed',
			(topic) => {
				const kind = topicKind(topic);
				if (kind !== 'contents' && kind !== 'contents-deep') return false;
				const scope = parseScopeKey(topicArg(topic));
				const direct = kind === 'contents' && !scope.cut;
				return direct ? w.spaceId === scope.spaceId : t.inScope(w, scope);
			},
			(matched) => {
				const scopeId = parseScopeKey(topicArg(matched[0])).spaceId;
				return { workflow: this.workflowSummary(w, scopeId) };
			}
		);
	}

	private publishConnection(c: Db['connections'][number]) {
		const t = this.tree();
		this.bus.publishPerClient(
			'connection.changed',
			(topic) => {
				const kind = topicKind(topic);
				if (kind !== 'contents' && kind !== 'contents-deep') return false;
				const scope = parseScopeKey(topicArg(topic));
				const direct = kind === 'contents' && !scope.cut;
				return direct ? c.spaceId === scope.spaceId : t.inScope(c, scope);
			},
			(matched) => {
				const scope = parseScopeKey(topicArg(matched[0]));
				return { connection: this.connectionSummary(c, scope) };
			}
		);
	}

	private publishDecision(
		d: WaitRec,
		view: Decision,
		type: 'decision.created' | 'decision.answered'
	) {
		const who = this.waitsOn(d, 'me') ? 'me' : 'team';
		this.bus.publish(type, { decision: view }, (t) => t === `decisions:${who}`);
		this.bus.publish('waiting.count', this.waitingCounts(), (t) => t === 'waiting-count');
	}

	/** One rollup.changed per subscribed scope that contains any of the items. */
	publishRollupsFor(items: Tagged[]) {
		const t = this.tree();
		for (const topic of this.bus.subscribedTopics()) {
			if (topicKind(topic) !== 'rollup') continue;
			const scope = parseScopeKey(topicArg(topic));
			if (!t.get(scope.spaceId)) continue;
			if (!items.some((x) => t.inScope(x, scope))) continue;
			this.bus.publish('rollup.changed', { rollup: this.rollup(scope) }, (x) => x === topic);
		}
	}

	// ------------------------------------------------------------ starts (core 1.11)

	issueStart(req: IssueStartRequest): PendingStart {
		this.requirePerm('trigger:create');
		this.space(req.spaceId);
		const id = nextId(this.db, 'st');
		const ws = this.db.workspace;
		const app = req.app ?? 'Stripe';
		const base = {
			id,
			spaceId: req.spaceId,
			tags: req.tags ?? [],
			source: req.source,
			name: req.name?.trim() || 'Untitled workflow',
			status: 'listening' as const,
			payload: null,
			receivedVia: null
		};
		const bySource: Record<StartSource, Omit<PendingStart, keyof typeof base>> = {
			request: {
				heading: 'Here is its address.',
				value: `${ws.host}/api/runtime/${ws.tenantId}/events/http/${id}/run`,
				valueAction: 'copy',
				waitingLine: 'Listening for the first request',
				secondaryAction: 'Send a sample instead'
			},
			schedule: {
				heading: 'Every day at 06:00.',
				value: '0 6 * * * · UTC',
				valueAction: 'edit',
				waitingLine: 'Next run tomorrow at 06:00',
				secondaryAction: 'Run once now'
			},
			email: {
				heading: 'Here is its inbox.',
				value: `${ws.tenantId}-orders@in.runtara.com`,
				valueAction: 'copy',
				waitingLine: 'Waiting for the first message',
				secondaryAction: 'Send a sample instead'
			},
			app: {
				heading: `Connect ${app}.`,
				value: `${app} · ${APP_EVENTS[app] ?? 'payment_intent.payment_failed'}`,
				valueAction: 'connect',
				waitingLine: 'Not connected yet',
				secondaryAction: 'Use a sample event'
			}
		};
		const start: PendingStart = { ...base, ...bySource[req.source] };
		this.db.starts[id] = start;
		this.changed();
		return start;
	}

	pendingStart(id: Id): PendingStart {
		const s = this.db.starts[id];
		if (!s) throw new ApiFailure(404, 'not_found', 'No such start.');
		return s;
	}

	/** A payload arrives at a pending start, real or sample. */
	receive(id: Id, via: 'real' | 'sample', payload?: unknown): PendingStart {
		const s = this.pendingStart(id);
		s.status = 'received';
		s.receivedVia = via;
		s.payload = payload ?? samplePayload(s.source, s.name);
		this.changed();
		this.bus.publish('start.received', { start: s }, (t) => t === `start:${id}`);
		return s;
	}

	/** The latest start still listening (the simulator's "first payload"). */
	latestListening(): PendingStart | null {
		const all = Object.values(this.db.starts).filter((s) => s.status === 'listening');
		return all[all.length - 1] ?? null;
	}

	createFromStart(id: Id, name: string | undefined, open: boolean) {
		this.requirePerm('workflow:create');
		const s = this.pendingStart(id);
		if (s.status !== 'received')
			throw new ApiFailure(409, 'not_received', 'Nothing has arrived yet.');
		const now = new Date().toISOString();
		const wfId = nextId(this.db, 'wf');
		const labels: Record<StartSource, string> = {
			request: 'Request · /orders',
			schedule: 'Every day at 06:00',
			email: `Email · ${this.db.workspace.tenantId}-orders@`,
			app: s.value
		};
		const wfName = name?.trim() || s.name;
		const defaultSource = `(ns workflow.main
  (:require [runtara.core :as wf]))

(def config
  {:name ${JSON.stringify(wfName)}})

(defn run [data]
  {:ok true})
`;
		const w: WorkflowRec = {
			id: wfId,
			name: wfName,
			spaceId: s.spaceId,
			tags: s.tags,
			start: {
				id: nextId(this.db, 'trg'),
				type: s.source,
				label: labels[s.source],
				address: s.valueAction === 'copy' || s.source === 'schedule' ? s.value : null
			},
			steps: [],
			calls: null,
			writes: [],
			connectionIds: [],
			needsApp: s.source === 'app' ? s.value.split(' · ')[0] : null,
			lispSource: defaultSource,
			version: 1,
			created: now,
			updated: now
		};
		this.db.workflows.push(w);
		delete this.db.starts[id];
		this.idx = null;
		const run = this.startRun(w.id, { status: 'sample', payload: s.payload });
		run.startedBy = 'Sample received';
		run.startedByAt = `Sample received · ${clockIn(this.db, Date.now())}`;
		let pendingConn: Db['connections'][number] | null = null;
		if (
			s.source === 'app' &&
			w.needsApp &&
			!this.db.connections.some((c) => c.app === w.needsApp)
		) {
			pendingConn = {
				id: nextId(this.db, 'c'),
				title: w.needsApp,
				app: w.needsApp,
				spaceId: s.spaceId,
				tags: s.tags,
				status: 'PENDING_CONFIRMATION',
				health: { tone: 'waiting', text: 'Not connected yet' },
				validUntil: null,
				createdAt: now
			};
			this.db.connections.push(pendingConn);
		}
		this.changed();
		if (pendingConn) {
			this.publishConnection(pendingConn);
			this.publishRollupsFor([pendingConn]);
		}
		return {
			workflow: this.workflowSummary(w, s.spaceId),
			runId: run.id,
			editorUrl: open ? `/workflows/${w.id}` : null
		};
	}

	/** Existing POST /workflows/create with a home space (1.5): no start, no steps yet. */
	createWorkflow(req: CreateWorkflowRequest): WorkflowSummary & WorkflowDetail {
		this.requirePerm('workflow:create');
		this.requireUnder('maxWorkflows', this.db.workflows.length);
		const spaceId = req.spaceId ?? this.db.workspace.topSpaceId;
		this.space(spaceId);
		const name = (req.name ?? '').trim();
		if (!name) throw new ApiFailure(422, 'invalid_name', 'Give the workflow a name.');
		const now = new Date().toISOString();
		const w: WorkflowRec = {
			id: nextId(this.db, 'wf'),
			name,
			description: req.description ?? '',
			spaceId,
			tags: req.tags ?? [],
			start: null,
			steps: [],
			calls: null,
			writes: [],
			connectionIds: [],
			needsApp: null,
			version: 1,
			created: now,
			updated: now,
			lispSource: req.lispSource ?? null,
			layoutSidecar: req.layoutSidecar ? normalizeLayoutSidecar(req.layoutSidecar) : null,
			memoryMb: req.memoryMb ?? 256,
			trackEvents: req.trackEvents ?? true
		};
		this.db.workflows.push(w);
		this.changed();
		this.publishWorkflow(w);
		this.publishRollupsFor([w]);
		return {
			...this.workflowSummary(w, spaceId),
			...this.getWorkflowDetail(w.id)
		};
	}

	// ------------------------------------------------------------ DSL 4.0 Studio, Agents & REPL

	listAgents(): ListAgentsResponse {
		return {
			agents: AGENT_CATALOG_MOCK.map((a) => ({
				id: a.id,
				name: a.name,
				description: a.description,
				componentBacked: true,
				supportsConnections: a.supportsConnections,
				integrationIds: [...a.integrationIds]
			}))
		};
	}

	getAgent(name: string): AgentInfo {
		const needle = name.toLowerCase();
		const found = AGENT_CATALOG_MOCK.find(
			(a) => a.id.toLowerCase() === needle || a.name.toLowerCase() === needle
		);
		if (!found) throw new ApiFailure(404, 'not_found', `No such agent: ${name}`);
		return found;
	}

	private catalogQuery<T>(fn: () => T): T {
		try {
			return fn();
		} catch (e) {
			if (e instanceof CatalogQueryError) throw new ApiFailure(400, 'invalid_query', e.message);
			throw e;
		}
	}

	/** `GET /agents?q=&limit=&cursor=`: a page of agent summaries. */
	agentsPage(args: CatalogPageArgs): AgentsPage {
		return this.catalogQuery(() => listAgentsPage(AGENT_CATALOG_MOCK, args));
	}

	/** `GET /agents/{id}/capabilities`: a page of one agent's capability summaries. */
	agentCapabilities(agentId: string, args: CatalogPageArgs): AgentCapabilitiesPage {
		const agent = findAgent(AGENT_CATALOG_MOCK, agentId);
		if (!agent) throw new ApiFailure(404, 'not_found', `No such agent: ${agentId}`);
		return this.catalogQuery(() => agentCapabilitiesPage(agent, args));
	}

	/** `GET /capabilities/search`: grouped by agent, best match first. */
	searchCapabilities(
		args: CatalogPageArgs & { perAgent?: number | null }
	): CapabilitySearchResponse {
		return this.catalogQuery(() => searchCapabilities(AGENT_CATALOG_MOCK, args));
	}

	/** `POST /capabilities/schemas`: the capabilities asked for, with their schemas. */
	capabilitySchemas(refs: CapabilityRef[]): CapabilitySchemasResponse {
		if (!Array.isArray(refs)) {
			throw new ApiFailure(400, 'invalid_request', 'capabilities must be a list.');
		}
		return this.catalogQuery(() => capabilitySchemas(AGENT_CATALOG_MOCK, refs));
	}

	listWorkflowFolders(): {
		folders: string[];
		counts: Array<{ path: string; workflowCount: number }>;
	} {
		const countsByPath = new Map<string, number>();
		for (const w of this.db.workflows) {
			const folderPath = w.path ?? '/';
			countsByPath.set(folderPath, (countsByPath.get(folderPath) ?? 0) + 1);
		}
		if (countsByPath.size === 0) {
			countsByPath.set('/', 0);
		}
		const folders = [...countsByPath.keys()].sort();
		const counts = folders.map((path) => ({
			path,
			workflowCount: countsByPath.get(path) ?? 0
		}));
		return { folders, counts };
	}

	getWorkflowDetail(id: Id): WorkflowDetail {
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		const livePlan = this.db.plans?.[w.id]?.live;
		return {
			id: w.id,
			name: w.name,
			description: w.description ?? '',
			created: w.created,
			updated: w.updated,
			currentVersionNumber: liveVersionOf(w),
			lastVersionNumber: w.version,
			lispSource: w.lispSource ?? null,
			layoutSidecar: w.layoutSidecar ?? null,
			executionGraph: livePlan ?? null,
			inputSchema: livePlan?.inputSchema ?? {},
			outputSchema: {},
			stateSchema: w.stateSchema ?? {},
			variables: {},
			memoryMb: w.memoryMb ?? 256,
			path: w.path ?? '/',
			slug: null,
			supportsChat: w.steps.some((s) => s.type === 'WaitForSignal'),
			trackEvents: w.trackEvents ?? true,
			notes: livePlan?.notes ?? [],
			spaceId: w.spaceId,
			version: w.version
		};
	}

	async updateWorkflow(id: Id, req: UpdateWorkflowPayload): Promise<UpdateWorkflowResult> {
		this.requirePerm('workflow:update');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		keepVersionSource(w);
		await this.writeWorkflowSource(w, req);
		w.version += 1;
		keepVersionSource(w);
		w.updated = new Date().toISOString();
		this.changed();
		this.publishWorkflow(w);
		this.publishRollupsFor([w]);
		return {
			success: true,
			message: 'Workflow saved successfully',
			workflowId: w.id,
			version: w.version,
			timestamp: w.updated,
			warnings: [],
			compilation: { status: 'queued' }
		};
	}

	/** Write a source (and its steps, from the projection) onto the record; no version change. */
	private async writeWorkflowSource(w: WorkflowRec, req: UpdateWorkflowPayload): Promise<void> {
		if (req.lispSource !== undefined) {
			w.lispSource = req.lispSource;
			if (req.lispSource) {
				await ensureWasmLoaded();
				const proj = await projectLispFlowGraph(
					req.lispSource,
					req.layoutSidecar ?? w.layoutSidecar
				);
				if (proj.success) {
					w.name = proj.flowGraph.workflowName || w.name;
					w.description = proj.flowGraph.description ?? w.description;
					w.steps = proj.flowGraph.nodes
						.filter((n) => Boolean(n.runtimeStepId) && n.kind !== 'Start' && n.kind !== 'Finish')
						.map((n) => ({
							stepId: n.runtimeStepId!,
							name: stepName(n),
							type: n.kind,
							kindLabel: kindWords(n.kind)
						}));
				}
			}
		}
		if (req.layoutSidecar !== undefined) {
			w.layoutSidecar = req.layoutSidecar ? normalizeLayoutSidecar(req.layoutSidecar) : null;
		}
		if (typeof req.memoryMb === 'number') w.memoryMb = req.memoryMb;
		if (typeof req.trackEvents === 'boolean') w.trackEvents = req.trackEvents;
	}

	/** GET /workflows/{id}/source: a version's source and checksum (the latest by default). */
	readWorkflowSource(id: Id, version?: number | null): WorkflowSource {
		this.requirePerm('workflow:read');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (!w.lispSource) throw new ApiFailure(404, 'not_found', 'This workflow has no source yet.');
		const live = liveVersionOf(w);
		const wanted = version ?? w.version;
		let source = w.lispSource;
		let layoutSidecar = w.layoutSidecar ?? null;
		if (wanted !== w.version) {
			const kept = (w as VersionedWorkflowRec).sourceVersions?.[String(wanted)];
			if (!kept) throw new ApiFailure(404, 'not_found', `Version ${wanted} has no source.`);
			source = kept.source;
			layoutSidecar = kept.layoutSidecar;
		}
		return {
			workflowId: w.id,
			version: wanted,
			latestVersion: w.version,
			currentVersion: live,
			isLatest: wanted === w.version,
			isCurrent: wanted === live,
			checksum: sourceChecksum(source),
			compiled: false,
			layoutSidecar: layoutSidecar ? 'present' : 'absent',
			layoutSidecarJson: layoutSidecar,
			source
		};
	}

	/** POST /workflows/{id}/versions/{n}/set-current: version n is what new runs get. */
	setCurrentVersion(id: Id, version: number): WorkflowDetail {
		this.requirePerm('workflow:update');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (!Number.isInteger(version) || version < 1 || version > w.version) {
			throw new ApiFailure(404, 'not_found', `No version ${version}.`);
		}
		(w as VersionedWorkflowRec).currentVersion = version;
		w.updated = new Date().toISOString();
		this.changed();
		this.publishWorkflow(w);
		return this.getWorkflowDetail(id);
	}

	/** PUT /workflows/{id}/source: refused with 409 source_conflict when `base` is stale. */
	async saveWorkflowSource(id: Id, req: SaveSourceRequest): Promise<SaveSourceResult> {
		this.requirePerm('workflow:update');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (w.lispSource) {
			if (!req.base) {
				throw new ApiFailure(
					400,
					'validation_error',
					'base is required: pass the version and checksum read_source returned'
				);
			}
			const checksum = sourceChecksum(w.lispSource);
			if (req.base.version !== w.version || req.base.checksum !== checksum) {
				throw new ApiFailure(
					409,
					'source_conflict',
					`Version ${w.version} changed since it was read; redo the edit against the current source`,
					{ current: { version: w.version, checksum, source: w.lispSource } }
				);
			}
		}
		if (req.checkOnly) {
			return {
				version: w.version,
				createdVersion: false,
				checksum: sourceChecksum(req.source),
				warnings: [],
				saved: false
			};
		}
		// The draft rule: a new version when the latest is live, else the latest in place.
		const createdVersion = !w.lispSource || liveVersionOf(w) === w.version;
		// With no current version set the new one is live too (older workflows): until something
		// calls set-current, every save goes live.
		if (createdVersion) {
			keepVersionSource(w);
			w.version += 1;
		}
		await this.writeWorkflowSource(w, {
			lispSource: req.source,
			layoutSidecar: req.layoutSidecar
		});
		keepVersionSource(w);
		w.updated = new Date().toISOString();
		this.changed();
		this.publishWorkflow(w);
		this.publishRollupsFor([w]);
		return {
			version: w.version,
			createdVersion,
			checksum: sourceChecksum(req.source),
			warnings: [],
			saved: true
		};
	}

	deleteWorkflow(id: Id): void {
		this.requirePerm('workflow:delete');
		const idx = this.db.workflows.findIndex((x) => x.id === id);
		if (idx === -1) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		const [removed] = this.db.workflows.splice(idx, 1);
		for (const r of this.db.runs) {
			if (r.workflowId === id) {
				delete this.db.steps[r.id];
			}
		}
		this.db.runs = this.db.runs.filter((r) => r.workflowId !== id);
		this.db.decisions = this.db.decisions.filter((d) => d.workflowId !== id);
		if (this.db.plans) delete this.db.plans[id];
		this.changed();
		this.publishRollupsFor([removed]);
	}

	async compileWorkflow(id: Id, version: string | number): Promise<CompileWorkflowResult> {
		this.requirePerm('workflow:update');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (w.lispSource) {
			await ensureWasmLoaded();
			// The page and the mock server share one validator: it is given every mock agent, as a
			// partial catalog unless a whole one is loaded (so the Studio still loads what it needs).
			if (!isAgentCatalogComplete()) {
				await addAgentCapabilitiesToCatalog(AGENT_CATALOG_MOCK);
			}
			const val = await validateLispWorkflow(w.lispSource, w.layoutSidecar);
			if (!val.valid) {
				throw new ApiFailure(
					400,
					'invalid_workflow',
					val.errors[0] ?? 'Workflow compilation failed.'
				);
			}
		}
		return {
			success: true,
			message: 'Workflow compiled successfully',
			workflowId: w.id,
			version: String(version),
			recompiled: true,
			timestamp: new Date().toISOString(),
			imageId: `img_${w.id}_v${String(version)}`,
			registered: true,
			binarySize: 4096,
			binaryChecksum: 'mock-sha256'
		};
	}

	// ------------------------------------------------------------ records (16)

	/** GET /runs/state: each workflow and the state its runs save. */
	runStates(): WorkflowState[] {
		return this.db.workflows.map((w) => ({
			workflowId: w.id,
			slug: slugify(w.name),
			name: w.name,
			description: w.description ?? null,
			stateSchema: w.stateSchema ?? {}
		}));
	}

	/** POST /runs/query over one workflow's runs, by id or slug. */
	queryRuns(req: Partial<RunQueryRequest>): RunQueryResult {
		const key = String(req.workflow ?? '');
		const w = this.db.workflows.find((x) => x.id === key || slugify(x.name) === key);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		try {
			return queryRuns(
				this.db.runs.filter((r) => r.workflowId === w.id),
				req.query ?? {}
			);
		} catch (e) {
			if (e instanceof QueryError) throw new ApiFailure(400, 'invalid_request', e.message);
			throw e;
		}
	}

	executeWorkflow(id: Id, req: ExecuteWorkflowPayload): ExecuteWorkflowResult {
		this.requirePerm('workflow:execute');
		const r = this.startRun(id, {
			payload: req.inputs,
			runLabel: req.runLabel ?? undefined
		});
		if (!req.debug) {
			this.later(() => {
				if (this.db.runs.some((x) => x.id === r.id) && this.db.workflows.some((w) => w.id === id)) {
					this.finishRun(r.id);
				}
			}, 50);
		}
		return {
			instanceId: r.id,
			status: r.status
		};
	}

	/** Ephemeral stateless REPL evaluation: creates ZERO persisted runs, steps, or decisions. */
	async evalRepl(req: ReplEvalRequest): Promise<ReplEvalResponse> {
		return evaluateMockRepl(req);
	}

	/** PATCH /workflows/{id}/placement: where it lives and which other-dimension spaces it is in. */
	placeWorkflow(id: Id, req: { spaceId?: Id; tags?: Id[] }): WorkflowSummary {
		this.requirePerm('workflow:update');
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (req.spaceId === undefined && req.tags === undefined)
			throw new ApiFailure(400, 'validation_error', 'Give a spaceId or tags.');
		if (req.spaceId !== undefined) {
			if (!this.db.spaces.some((s) => s.id === req.spaceId))
				throw new ApiFailure(404, 'not_found', 'No such space.');
			w.spaceId = req.spaceId;
		}
		if (req.tags !== undefined) {
			for (const t of req.tags)
				if (!this.db.spaces.some((s) => s.id === t))
					throw new ApiFailure(404, 'not_found', 'No such space.');
			w.tags = [...req.tags];
		}
		w.updated = new Date().toISOString();
		this.changed();
		this.publishWorkflow(w);
		return this.workflowSummary(w);
	}

	/** Where a request start is sent: the server's own shape. */
	private startAddress(id: Id): string {
		const ws = this.db.workspace;
		return `${ws.host}/api/runtime/${ws.tenantId}/events/http/${id}/run`;
	}

	/** One start in the server's trigger shape, with what was saved for it. */
	private triggerOf(
		id: Id,
		type: InvocationTrigger['trigger_type'],
		workflowId: Id | null,
		name: string | null,
		config: Record<string, unknown> | null,
		created: string,
		updated: string,
		lastRun: string | null = null
	): InvocationTrigger {
		const meta = (this.db.startMeta ?? {})[id] ?? {};
		return {
			id,
			active: meta.active ?? true,
			trigger_type: type,
			workflow_id: workflowId,
			name: meta.name ?? name,
			configuration: (this.db.startConfig ?? {})[id] ?? config,
			single_instance: meta.single_instance ?? false,
			last_run: lastRun,
			created_at: created,
			updated_at: updated,
			...(type === 'HTTP' ? { address: this.startAddress(id) } : {})
		};
	}

	/** GET /triggers: every start, pending or a workflow's, in the server's trigger shape. */
	listTriggers(): InvocationTrigger[] {
		this.requirePerm('trigger:read');
		const typeOf = (t: string): InvocationTrigger['trigger_type'] =>
			t === 'schedule' ? 'CRON' : t === 'email' ? 'EMAIL' : t === 'app' ? 'APPLICATION' : 'HTTP';
		const now = new Date().toISOString();
		const lastRunOf = (wfId: Id) =>
			this.db.runs.find((r) => r.workflowId === wfId)?.startedAt ?? null;
		const own = this.db.workflows
			.filter((w) => w.start && w.start.type !== 'workflow')
			.map((w): InvocationTrigger => {
				const st = w.start!;
				return this.triggerOf(
					st.id,
					typeOf(st.type),
					w.id,
					st.label,
					st.type === 'schedule'
						? { expression: st.address ?? '0 6 * * *', timezone: this.db.workspace.timeZone }
						: null,
					w.created,
					w.updated,
					lastRunOf(w.id)
				);
			});
		const added = (this.db.addedStarts ?? []).map((a) =>
			this.triggerOf(a.id, a.type, a.workflowId, null, null, a.created, a.created)
		);
		const pending = Object.values(this.db.starts).map((s): InvocationTrigger => ({
			id: s.id,
			active: true,
			trigger_type: typeOf(s.source),
			workflow_id: null,
			name: s.name,
			configuration: (this.db.startConfig ?? {})[s.id] ?? null,
			single_instance: false,
			created_at: now,
			updated_at: now
		}));
		return [...own, ...added, ...pending];
	}

	private knownStart(id: Id): boolean {
		return Boolean(
			this.db.starts[id] ||
			this.db.workflows.some((w) => w.start?.id === id) ||
			(this.db.addedStarts ?? []).some((a) => a.id === id)
		);
	}

	/** PUT /triggers/{id}: a start's settings, name, and whether it is on. */
	updateTrigger(
		id: Id,
		req: {
			configuration?: object | null;
			active?: boolean | null;
			name?: string | null;
			single_instance?: boolean | null;
		}
	) {
		this.requirePerm('trigger:update');
		if (!this.knownStart(id)) throw new ApiFailure(404, 'not_found', 'No such start.');
		if (req.configuration) {
			const cfg = req.configuration as Record<string, unknown>;
			const expr = cfg.expression;
			if (expr !== undefined && (typeof expr !== 'string' || expr.trim().split(/\s+/).length < 5))
				throw new ApiFailure(
					400,
					'validation_error',
					"CRON trigger requires 'expression' in configuration"
				);
			this.db.startConfig ??= {};
			this.db.startConfig[id] = cfg;
		}
		this.db.startMeta ??= {};
		const meta = (this.db.startMeta[id] ??= {});
		if (typeof req.active === 'boolean') meta.active = req.active;
		if (typeof req.name === 'string') meta.name = req.name;
		if (typeof req.single_instance === 'boolean') meta.single_instance = req.single_instance;
		this.touchStartWorkflow(id);
		this.changed();
		return this.listTriggers().find((t) => t.id === id)!;
	}

	/** POST /triggers with a workflow: another start for an existing workflow. */
	addTrigger(req: {
		workflow_id: Id;
		trigger_type: InvocationTrigger['trigger_type'];
		active?: boolean;
		configuration?: object | null;
		single_instance?: boolean;
		name?: string | null;
	}): InvocationTrigger {
		this.requirePerm('trigger:create');
		const w = this.db.workflows.find((x) => x.id === req.workflow_id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		if (req.trigger_type === 'CRON') {
			const expr = (req.configuration as Record<string, unknown> | null)?.expression;
			if (typeof expr !== 'string')
				throw new ApiFailure(
					400,
					'validation_error',
					"CRON trigger requires 'expression' in configuration"
				);
		}
		const id = nextId(this.db, 'st');
		const created = new Date().toISOString();
		(this.db.addedStarts ??= []).push({
			id,
			workflowId: w.id,
			type: req.trigger_type,
			created
		});
		if (req.configuration)
			(this.db.startConfig ??= {})[id] = req.configuration as Record<string, unknown>;
		(this.db.startMeta ??= {})[id] = {
			active: req.active ?? true,
			single_instance: req.single_instance ?? false,
			...(req.name ? { name: req.name } : {})
		};
		this.touchStartWorkflow(id);
		this.changed();
		return this.listTriggers().find((t) => t.id === id)!;
	}

	/** POST /triggers/{id}/address: a request start's new id, and with it a new address. */
	newStartAddress(id: Id): InvocationTrigger {
		this.requirePerm('trigger:update');
		const t = this.listTriggers().find((x) => x.id === id);
		if (!t || t.trigger_type !== 'HTTP' || !t.workflow_id)
			throw new ApiFailure(404, 'not_found', 'No request start with this ID');
		const fresh = nextId(this.db, 'st');
		const move = <V>(rec: Record<Id, V> | undefined) => {
			if (rec && id in rec) {
				rec[fresh] = rec[id];
				delete rec[id];
			}
		};
		move(this.db.startConfig);
		move(this.db.startMeta);
		const w = this.db.workflows.find((x) => x.start?.id === id);
		if (w?.start) w.start = { ...w.start, id: fresh, address: this.startAddress(fresh) };
		const a = (this.db.addedStarts ?? []).find((x) => x.id === id);
		if (a) a.id = fresh;
		this.touchStartWorkflow(fresh);
		this.changed();
		return this.listTriggers().find((x) => x.id === fresh)!;
	}

	private touchStartWorkflow(id: Id) {
		const wfId =
			this.db.workflows.find((w) => w.start?.id === id)?.id ??
			(this.db.addedStarts ?? []).find((a) => a.id === id)?.workflowId;
		const w = wfId ? this.db.workflows.find((x) => x.id === wfId) : undefined;
		if (!w) return;
		w.updated = new Date().toISOString();
		this.publishWorkflow(w);
	}

	/** DELETE /triggers/{id} for a workflow's own start: the workflow keeps running by hand. */
	removeWorkflowStart(id: Id): boolean {
		const added = (this.db.addedStarts ?? []).findIndex((a) => a.id === id);
		if (added !== -1) {
			this.requirePerm('trigger:delete');
			const [a] = this.db.addedStarts!.splice(added, 1);
			const owner = this.db.workflows.find((x) => x.id === a.workflowId);
			if (owner) {
				owner.updated = new Date().toISOString();
				this.publishWorkflow(owner);
			}
			this.changed();
			return true;
		}
		const w = this.db.workflows.find((x) => x.start?.id === id);
		if (!w) return false;
		this.requirePerm('trigger:delete');
		w.start = null;
		w.updated = new Date().toISOString();
		this.changed();
		this.publishWorkflow(w);
		return true;
	}

	/** GET /workflows/{id}/versions: newest first, the live one marked. */
	listVersions(id: Id): WorkflowVersionInfo[] {
		const w = this.db.workflows.find((x) => x.id === id);
		if (!w) throw new ApiFailure(404, 'not_found', 'No such workflow.');
		const live = liveVersionOf(w);
		return Array.from({ length: w.version }, (_, i) => w.version - i).map((n) => ({
			versionId: `${w.id}_v${n}`,
			versionNumber: n,
			workflowId: w.id,
			isActive: n === live,
			compiled: true,
			compilationStatus: 'success',
			trackEvents: false,
			createdAt: n === w.version ? w.updated : w.created,
			updatedAt: n === w.version ? w.updated : w.created
		}));
	}

	cancelStart(id: Id) {
		if (this.removeWorkflowStart(id)) return;
		this.requirePerm('trigger:delete');
		this.pendingStart(id);
		delete this.db.starts[id];
		this.changed();
	}

	// ------------------------------------------------------------ workflow editor (15)

	// ------------------------------------------------------------ onboarding (Part 2)

	setup() {
		return this.db.onboarding.setup;
	}

	patchSetup(patch: SetupPatch): SetupState {
		const s = this.db.onboarding.setup;
		let companyNext: { name: string; description: string } | undefined;
		if (patch.company !== undefined) {
			this.requireManageWorkspace();
			const name = (patch.company.name ?? '').trim();
			if (!name || name.length > 60)
				throw new ApiFailure(422, 'invalid_name', 'Give your company a name.');
			const description = (patch.company.description ?? '').trim();
			companyNext = { name, description };
		}
		if (patch.page !== undefined) s.page = patch.page;
		if (patch.areas !== undefined) s.areas = [...patch.areas];
		if (patch.somethingElse !== undefined) s.somethingElse = patch.somethingElse;
		if (companyNext !== undefined) {
			this.updateWorkspace(companyNext);
			s.company = companyNext;
		}
		if (patch.structure !== undefined) s.structure = patch.structure;
		this.changed();
		return s;
	}

	finishSetup(): SetupState {
		const s = this.db.onboarding.setup;
		s.finished = true;
		this.changed();
		return { ...s };
	}

	organisationSuggestion(structure: Structure): OrganisationSuggestion {
		const team = {
			key: 'function',
			name: 'Function',
			noun: 'team',
			noneLabel: 'No function',
			label: 'Teams'
		};
		const region = {
			key: 'region',
			name: 'Region',
			noun: 'region',
			noneLabel: 'No region',
			label: 'Regions'
		};
		const client = {
			key: 'client',
			name: 'Client',
			noun: 'client',
			noneLabel: 'No client',
			label: 'Clients'
		};
		switch (structure) {
			case 'team':
				return {
					structure,
					dimensions: [
						{ ...team, values: ['Marketing', 'Sales', 'Operations', 'Finance', 'Support'] }
					],
					note: null
				};
			case 'region':
				return {
					structure,
					dimensions: [{ ...region, values: ['EMEA', 'DACH', 'Nordics', 'UK', 'Americas'] }],
					note: null
				};
			case 'team_region':
				return {
					structure,
					dimensions: [
						{ ...team, values: ['Marketing', 'Sales', 'Operations', 'Finance'] },
						{ ...region, values: ['DACH', 'Nordics', 'UK', 'Americas'] }
					],
					note: 'you can look at Finance in DACH, or all of DACH'
				};
			case 'client':
				return {
					structure,
					dimensions: [{ ...client, values: ['Client one', 'Client two', 'Internal'] }],
					note: null
				};
			default:
				throw new ApiFailure(404, 'not_found', 'Start clean has no suggestion.');
		}
	}

	createOrganisation(req: CreateOrganisationRequest) {
		if (this.db.dimensions.length)
			throw new ApiFailure(409, 'already_organised', 'This workspace already has spaces.');
		for (const d of req.dimensions) {
			const names = d.values.map((v) => v.trim());
			if (names.some((v) => !v))
				throw new ApiFailure(422, 'empty_value', 'Every space needs a name.');
			const lower = names.map((v) => v.toLowerCase());
			if (new Set(lower).size !== lower.length)
				throw new ApiFailure(422, 'duplicate_value', 'Two spaces have the same name.');
		}
		this.db.onboarding.structure = req.structure;
		this.patchSetup({ structure: req.structure });
		const dims: Dimension[] = [];
		const spaces: Space[] = [];
		for (const d of req.dimensions) dims.push(this.createDimension(d));
		if (dims.length) {
			const res = this.batchCreateSpaces({
				spaces: req.dimensions.flatMap((d, i) =>
					d.values.map((v, j) => ({ ref: `${i}.${j}`, name: v.trim(), dimensionId: dims[i].id }))
				)
			});
			spaces.push(...res.spaces);
		}
		return { dimensions: dims, spaces };
	}

	aiToolState(): AiToolState {
		const o = this.db.onboarding;
		return {
			tool: o.aiTool,
			mcpAddress: `${this.db.workspace.host}/mcp`,
			status: o.aiStatus,
			connectedAt: o.aiConnectedAt
		};
	}

	setAiTool(tool: AiTool): AiToolState {
		const o = this.db.onboarding;
		if (!(o.aiTool === tool && o.aiStatus === 'connected')) {
			o.aiTool = tool;
			o.aiStatus = 'waiting';
			o.aiConnectedAt = null;
		}
		this.changed();
		return this.aiToolState();
	}

	/** The tool's first MCP request arrives. */
	mcpRequest(): AiToolState {
		const o = this.db.onboarding;
		if (!o.aiTool) o.aiTool = 'other';
		if (o.aiStatus !== 'connected') {
			o.aiStatus = 'connected';
			o.aiConnectedAt = new Date().toISOString();
			this.changed();
			this.bus.publish(
				'onboarding.ai_tool.connected',
				{ state: this.aiToolState() },
				(t) => t === 'onboarding:ai-tool'
			);
		}
		return this.aiToolState();
	}

	gettingStarted(): GettingStarted {
		const o = this.db.onboarding;
		const first = this.db.workflows[0] ?? null;
		const toolNames: Record<AiTool, string> = {
			claude: 'Claude',
			chatgpt: 'ChatGPT',
			grok: 'Grok',
			mistral: 'Mistral',
			gemini: 'Gemini',
			other: 'your AI tool'
		};
		return {
			dismissed: o.gettingStartedDismissed,
			items: [
				{
					key: 'first_workflow',
					state: first ? 'done' : 'open',
					detail: null,
					workflowId: first?.id ?? null
				},
				{
					key: 'decide_next',
					state: !first ? 'locked' : first.steps.length ? 'done' : 'open',
					detail: null,
					workflowId: first?.id ?? null
				},
				{
					key: 'ai_tool',
					state: o.aiStatus === 'connected' ? 'done' : 'open',
					detail:
						o.aiStatus === 'connected' && o.aiTool ? `Connected to ${toolNames[o.aiTool]}` : null,
					workflowId: null
				},
				{
					key: 'invite',
					// Done once someone else is in, or invited (Settings › Your team).
					state: o.members > 1 || (this.db.people?.invitations.length ?? 0) > 0 ? 'done' : 'open',
					detail: (() => {
						const invs = this.db.people?.invitations ?? [];
						if (!invs.length) return null;
						const shown = invs.slice(0, 2).map((i) => i.email);
						const extra = invs.length - shown.length;
						const countLabel =
							invs.length === 1 ? '1 invitation sent' : `${invs.length} invitations sent`;
						return `${countLabel} · ${shown.join(', ')}${extra > 0 ? ` and ${extra} more` : ''}`;
					})(),
					workflowId: null
				}
			]
		};
	}

	dismissGettingStarted() {
		this.db.onboarding.gettingStartedDismissed = true;
		this.changed();
		return this.gettingStarted();
	}

	suggestions(): { suggestions: Suggestion[]; aiTool: AiTool | null } {
		const o = this.db.onboarding;
		const all: Record<
			Exclude<Db['onboarding']['setup']['areas'][number], 'other'>,
			Omit<Suggestion, 'id' | 'area'>
		> = {
			orders: {
				name: 'Release new orders to the warehouse',
				source: 'app',
				sourceLabel: 'Another app · Shopify',
				app: 'Shopify'
			},
			documents: {
				name: 'Read invoices that arrive by email',
				source: 'email',
				sourceLabel: 'An email',
				app: null
			},
			reconciliation: {
				name: "Match yesterday's payouts to the books",
				source: 'schedule',
				sourceLabel: 'A schedule · nightly',
				app: null
			},
			approvals: {
				name: 'Ask before paying large bills',
				source: 'request',
				sourceLabel: 'A request',
				app: null
			},
			support: {
				name: 'Sort support email and route it',
				source: 'email',
				sourceLabel: 'An email',
				app: null
			}
		};
		const order = ['orders', 'documents', 'reconciliation', 'approvals', 'support'] as const;
		return {
			suggestions: order
				.filter((a) => o.setup.areas.includes(a))
				.map((a) => ({ id: `sug_${a}`, area: a, ...all[a] })),
			aiTool: o.aiStatus === 'connected' ? o.aiTool : null
		};
	}
}

// ---------------------------------------------------------------- helpers

export interface ListParams {
	spaceId?: Id;
	cut?: Id;
	deep: boolean;
	q?: string;
	flag?: string;
	sort?: string;
	page: number;
	size: number;
}

export function paginate<T>(items: T[], page: number, size: number): Page<T> {
	const s = Math.min(200, Math.max(1, size || 50));
	const p = Math.max(0, page || 0);
	const content = items.slice(p * s, p * s + s);
	const totalPages = Math.max(1, Math.ceil(items.length / s));
	return {
		content,
		number: p,
		size: s,
		totalElements: items.length,
		totalPages,
		first: p === 0,
		last: p >= totalPages - 1,
		numberOfElements: content.length
	};
}

export function matchesFilter(status: RunStatus, show: RunFilter): boolean {
	switch (show) {
		case 'all':
			return true;
		case 'suspended':
			return status === 'suspended' || status === 'paused';
		case 'running':
			return status === 'running' || status === 'retrying';
		case 'completed':
			return status === 'completed' || status === 'sample';
		default:
			return status === show;
	}
}

const APP_EVENTS: Record<string, string> = {
	Stripe: 'payment_intent.payment_failed',
	Shopify: 'orders/create',
	HubSpot: 'contact.creation'
};

function clockIn(db: Db, ms: number) {
	return new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		timeZone: db.workspace.timeZone
	}).format(new Date(ms));
}

export function samplePayload(source: StartSource, name: string): unknown {
	switch (source) {
		case 'email':
			return {
				from: 'billing@nordlicht-leuchten.de',
				to: 'acme-orders@in.runtara.com',
				subject: 'Invoice NL-2026-1187',
				attachments: [{ name: 'NL-2026-1187.pdf', size: 184_220 }],
				receivedAt: new Date().toISOString()
			};
		case 'schedule':
			return { scheduledFor: new Date().toISOString(), cron: '0 6 * * *', timeZone: 'UTC' };
		case 'app':
			return {
				type: name.includes('order') ? 'orders/create' : 'payment_intent.payment_failed',
				id: 'evt_3QF7xk2eZvKYlo2C',
				data: { order: '#1043', customer: 'Jana Weber', total: '€189.00', items: 3 }
			};
		default:
			return {
				order: '#1043',
				customer: { name: 'Jana Weber', email: 'jana.weber@example.com' },
				items: [
					{ sku: 'LMP-ARC-01', name: 'Arc floor lamp', qty: 1, price: 149 },
					{ sku: 'BRK-02', name: 'Wall bracket', qty: 2, price: 20 }
				],
				total: 189
			};
	}
}

/** Steps for a run that has none stored yet, from its workflow and status. */
function synthesiseSteps(db: Db, r: RunRec): RunStep[] {
	const w = db.workflows.find((x) => x.id === r.workflowId)!;
	const plan = db.plans?.[w.id]?.live;
	const start = Date.parse(r.startedAt);
	const total = r.durationMs ?? 2_000;
	const reorder = w.id === 'wf_reorder';

	let entries: {
		id: Id;
		name: string;
		type: string;
		kindLabel: string;
		connectionId?: Id;
		tableId?: Id;
		/** Whether the author named the step; the projection says so from runtara 16. */
		named?: boolean;
		continuationOf?: Id | null;
	}[] = [];

	if (w.lispSource) {
		const proj = projectLispFlowGraphSync(w.lispSource, w.layoutSidecar);
		if (proj.success) {
			entries = proj.flowGraph.nodes
				.filter((n) => Boolean(n.runtimeStepId) && n.kind !== 'Start' && n.kind !== 'Finish')
				.map((n) => ({
					id: n.runtimeStepId!,
					name: stepName(n),
					type: n.kind,
					kindLabel: kindWords(n.kind),
					named: n.named ?? true,
					continuationOf: n.continuationOf ?? null
				}));
		}
	}

	if (entries.length === 0) {
		entries = plan?.entryPoint
			? walkPlanOperationalSteps(plan, db)
			: w.steps.map((def, i) => ({
					id: def.stepId ?? `step-${i + 1}`,
					name: def.name,
					type: def.type,
					kindLabel: def.kindLabel,
					connectionId: def.connectionId,
					tableId: def.tableId
				}));
	}

	const n = Math.max(1, entries.length);
	const per = Math.max(80, Math.floor(total / n));
	const humanAt = entries.findIndex((s) => s.type === 'WaitForSignal' || s.type === 'HumanInput');

	return entries.map((def, i) => {
		const number = i + 1;
		let status: RunStep['status'] = 'completed';
		if (r.status === 'sample') status = 'not_run';
		if (r.status === 'failed' && r.failedStep) {
			status = number < r.failedStep ? 'completed' : number === r.failedStep ? 'failed' : 'not_run';
		}
		if (r.status === 'suspended')
			status = i < humanAt ? 'completed' : i === humanAt ? 'suspended' : 'not_run';
		if (r.status === 'running') status = i === 0 ? 'running' : 'not_run';
		const ran = status !== 'not_run';
		const at = start + i * per;
		const conn = def.connectionId
			? db.connections.find((c) => c.id === def.connectionId)
			: undefined;
		const failed = status === 'failed';
		const isLoop = def.type === 'Split' || def.type === 'While';
		const iterationStats =
			isLoop && ran
				? status === 'completed'
					? { completed: 5, total: 5, failed: 0 }
					: status === 'failed'
						? { completed: 3, total: 5, failed: 1 }
						: { completed: 3, total: 5, failed: 0 }
				: undefined;
		return {
			stepId: def.id,
			number,
			stepName: def.name,
			stepType: def.type,
			kindLabel: def.kindLabel,
			named: def.named ?? true,
			continuationOf: def.continuationOf ?? null,
			status,
			startedAt: ran ? iso(at) : null,
			durationMs: status === 'completed' ? per : failed ? 30_000 : null,
			inputs: ran ? stepInput(reorder, number) : null,
			outputs: status === 'completed' ? stepOutput(reorder, number) : null,
			error: failed
				? {
						code: 'TIMEOUT',
						message: `${conn?.title ?? 'The app'} did not answer within 30 s.`,
						status: 504
					}
				: null,
			connection: conn ? { id: conn.id, title: conn.title } : null,
			attempts: failed
				? [
						{
							at: iso(at),
							outcome: 'timed_out',
							durationMs: 30_000,
							waitedMsBefore: null,
							manual: false,
							text: 'Timed out after 30s'
						},
						{
							at: iso(at + 32_000),
							outcome: 'timed_out',
							durationMs: 30_000,
							waitedMsBefore: 2_000,
							manual: false,
							text: 'Waited 2s, timed out after 30s'
						},
						{
							at: iso(at + 70_000),
							outcome: 'timed_out',
							durationMs: 30_000,
							waitedMsBefore: 8_000,
							manual: false,
							text: 'Waited 8s, timed out after 30s — gave up'
						}
					]
				: [],
			...(iterationStats ? { iterationStats } : {})
		};
	});
}

function stepInput(reorder: boolean, n: number): unknown {
	if (!reorder) return { item: n === 1 ? 'payload' : `step ${n - 1} output` };
	return [
		{ table: 'Inventory', where: { warehouse: 'Leipzig' } },
		{
			supplier: 'Lumen Supply',
			lines: [
				{ sku: 'LMP-ARC-01', qty: 40 },
				{ sku: 'BRK-02', qty: 120 }
			]
		},
		{ purchaseOrder: 'PO-55810' },
		{ channel: '#warehouse', text: 'Ordered 40 lamps and 120 brackets from Lumen Supply.' },
		{ skus: ['LMP-ARC-01', 'BRK-02'] }
	][n - 1];
}

function stepOutput(reorder: boolean, n: number): unknown {
	if (!reorder) return { ok: true, step: n };
	return [
		{ rows: 214, readAt: 'Leipzig' },
		{ purchaseOrder: 'PO-55810', status: 'accepted' },
		{ saved: 'PO-55810' },
		{ posted: true },
		{ updated: 2 }
	][n - 1];
}

const ALL_PERMISSIONS: Permission[] = [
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
];

/** Read-only roles see everything and change nothing. */
export const VIEWER_PERMISSIONS: Permission[] = ALL_PERMISSIONS.filter((p) => p.endsWith(':read'));

export function permissionMap(list: Permission[]): Me['permissions'] {
	const map: Me['permissions'] = {};
	for (const p of list) map[p] = 'allow';
	return map;
}

function defaultAccess(db: Db): NonNullable<Db['access']> {
	return {
		me: {
			org_id: db.workspace.tenantId,
			user_id: db.workspace.me.id,
			email: 'lena.fischer@acme.example',
			name: db.workspace.me.name,
			role: 'owner',
			scope: 'full',
			permissions: permissionMap(ALL_PERMISSIONS)
		},
		tenants: [{ id: db.workspace.tenantId, name: db.workspace.name, role: 'owner' }],
		limits: {},
		serverVersion: '12.0.0',
		maintenance: false
	};
}

const FIRST = [
	'Amira',
	'Ben',
	'Carla',
	'Daniel',
	'Elif',
	'Felix',
	'Greta',
	'Hugo',
	'Ines',
	'Jonas',
	'Kaja',
	'Luca',
	'Maya',
	'Noah',
	'Olga',
	'Pavel',
	'Rosa',
	'Sami',
	'Tomás',
	'Uma'
];
const LAST = [
	'Weber',
	'Novak',
	'Rossi',
	'Berg',
	'Kaya',
	'Lund',
	'Moreau',
	'Silva',
	'Haas',
	'Okafor'
];

/** The workspace's people: the signed-in person, then a deterministic team (onboarding.members). */
function defaultPeople(db: Db): People {
	const day = 86_400_000;
	const base = Date.parse('2026-03-02T09:00:00Z');
	const members: Member[] = [
		{
			id: db.workspace.me.id,
			name: db.workspace.me.name,
			email: 'lena.fischer@acme.example',
			role: 'owner',
			joinedAt: new Date(base).toISOString(),
			you: true
		}
	];
	const roles: MemberRole[] = ['admin', 'member', 'member', 'member', 'viewer'];
	for (let i = 1; i < db.onboarding.members; i++) {
		// Every first name meets a different last name on its second round: no name repeats.
		const first = FIRST[i % FIRST.length],
			last = LAST[(i * 3 + Math.floor(i / FIRST.length)) % LAST.length];
		members.push({
			id: `u_${i}`,
			name: `${first} ${last}`,
			email: `${first}.${last}@acme.example`
				.toLowerCase()
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, ''),
			role: roles[i % roles.length],
			joinedAt: new Date(base + i * 3 * day).toISOString(),
			you: false
		});
	}
	const invitations: Invitation[] =
		db.fixture === 'acme'
			? [
					{
						id: 'inv_1',
						email: 'priya.shah@acme.example',
						role: 'member',
						spaceId: 'sp_operations',
						invitedAt: new Date(Date.now() - 2 * day).toISOString(),
						invitedBy: db.workspace.me.name,
						expiresAt: new Date(Date.now() + 5 * day).toISOString()
					},
					{
						id: 'inv_2',
						email: 'm.kovac@partner-logistics.example',
						role: 'viewer',
						spaceId: null,
						invitedAt: new Date(Date.now() - 6 * day).toISOString(),
						invitedBy: 'Greta Rossi',
						expiresAt: new Date(Date.now() + 1 * day).toISOString()
					}
				]
			: [];
	return { members, invitations };
}

function defaultApiKeys(db: Db): ApiKey[] {
	if (db.fixture !== 'acme') return [];
	const day = 86_400_000;
	const key = (
		id: string,
		name: string,
		prefix: string,
		created: number,
		used: number | null,
		by: string
	): ApiKey => ({
		id,
		name,
		key_prefix: prefix,
		created_at: new Date(Date.now() - created * day).toISOString(),
		created_by: by,
		last_used_at: used === null ? null : new Date(Date.now() - used * 3_600_000).toISOString(),
		expires_at: null,
		is_revoked: false,
		org_id: db.workspace.tenantId
	});
	return [
		key(
			'9b1c6c2e-0000-4000-8000-000000000001',
			'Warehouse scanner',
			'rt_k7q2',
			120,
			1,
			'Lena Fischer'
		),
		key('9b1c6c2e-0000-4000-8000-000000000002', 'Shop backend', 'rt_m3xp', 64, 0.2, 'Jonas Kaya'),
		key(
			'9b1c6c2e-0000-4000-8000-000000000003',
			'Old reporting script',
			'rt_a9fd',
			300,
			null,
			'Hugo Berg'
		)
	];
}

const secret = (label: string, placeholder: string) => ({
	label,
	placeholder,
	required: true,
	secret: true
});
const plainField = (label: string, placeholder: string, description?: string) => ({
	label,
	placeholder,
	required: true,
	description
});
/** The apps the mock can connect: key-based types, and one connected by signing in (not designed). */
const CONNECTION_TYPES: ConnectionType[] = [
	{
		integrationId: 'shopify_access_token',
		displayName: 'Shopify',
		category: 'ecommerce',
		description: 'Orders, products and stock.',
		formDefinition: {
			fields: {
				shop_domain: plainField('Shop address', 'your-shop.myshopify.com'),
				access_token: secret('Admin API access token', 'shpat_…')
			}
		}
	},
	{
		integrationId: 'stripe_api_key',
		displayName: 'Stripe',
		category: 'payments',
		description: 'Payments, payouts and customers.',
		formDefinition: { fields: { api_key: secret('Secret key', 'sk_live_…') } }
	},
	{
		integrationId: 'hubspot_private_app',
		displayName: 'HubSpot',
		category: 'crm',
		description: 'Contacts, deals and forms.',
		formDefinition: { fields: { token: secret('Private app token', 'pat-…') } }
	},
	{
		integrationId: 'slack_bot',
		displayName: 'Slack',
		category: 'messaging',
		description: 'Post messages and ask in channels.',
		formDefinition: { fields: { bot_token: secret('Bot token', 'xoxb-…') } }
	},
	{
		integrationId: 'zendesk_api_token',
		displayName: 'Zendesk',
		category: 'support',
		description: 'Tickets and customers.',
		formDefinition: {
			fields: {
				subdomain: plainField('Subdomain', 'acme', 'The part before .zendesk.com.'),
				email: plainField('Agent email', 'agent@acme.example'),
				api_token: secret('API token', '')
			}
		}
	},
	{
		integrationId: 'dhl_api_key',
		displayName: 'DHL',
		category: 'shipping',
		description: 'Shipments and tracking.',
		formDefinition: { fields: { api_key: secret('API key', '') } }
	},
	{
		integrationId: 'http_bearer',
		displayName: 'Another API',
		category: 'http',
		description: 'Any HTTP API that takes a key.',
		formDefinition: {
			fields: {
				base_url: plainField('Address', 'https://api.example.com'),
				token: secret('Key', '')
			}
		}
	},
	{
		integrationId: 'google_ads_oauth',
		displayName: 'Google Ads',
		category: 'ads',
		description: 'Campaigns and budgets.',
		formDefinition: { fields: {} },
		oauthConfig: { provider: 'google' }
	}
];

function inferFactTypes(d: WaitRec): Record<string, FactType> {
	if (d.factTypes) return d.factTypes;
	const out: Record<string, FactType> = {};
	for (const [k, v] of d.context) {
		if (/^[€$£]\s*[\d,.]+/.test(v)) out[k] = 'money';
		else if (/^-?\d+(\.\d+)?$/.test(v.trim())) out[k] = 'number';
		else out[k] = 'text';
	}
	return out;
}

function inferFactValues(
	d: WaitRec,
	types: Record<string, FactType>
): Record<string, string | number | null> {
	if (d.factValues) return d.factValues;
	const out: Record<string, string | number | null> = {};
	for (const [k, v] of d.context) {
		const t = types[k] ?? 'text';
		if (t === 'money' || t === 'number') {
			const num = Number(v.replace(/[^0-9.-]+/g, ''));
			out[k] = Number.isNaN(num) ? v : num;
		} else {
			out[k] = v;
		}
	}
	return out;
}

function compareFact(value: string | number | null | undefined, rawBound: string | number): number {
	if (value === null || value === undefined) return -1;
	const numBound = typeof rawBound === 'number' ? rawBound : Number(rawBound);
	if (typeof value === 'number' && !Number.isNaN(numBound)) {
		return value - numBound;
	}
	const s = String(value);
	const b = String(rawBound);
	return s < b ? -1 : s > b ? 1 : 0;
}

function compareFactValues(
	a: string | number | null | undefined,
	b: string | number | null | undefined
): number {
	if (a === b) return 0;
	if (a === null || a === undefined) return 1;
	if (b === null || b === undefined) return -1;
	if (typeof a === 'number' && typeof b === 'number') return a - b;
	const sa = String(a);
	const sb = String(b);
	return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function stepKindLabel(step: ExecutionStep, db: Db): string {
	if (step.stepType === 'Table') {
		const tbl = step.tableId ? db.tables.find((t) => t.id === step.tableId) : undefined;
		return tbl ? `Table · ${tbl.name}` : 'Table';
	}
	if (step.connectionId) {
		const conn = db.connections.find((c) => c.id === step.connectionId);
		if (step.stepType === 'Http') return conn ? `HTTP · ${conn.title}` : 'HTTP';
		if (conn && step.stepType !== 'Slack' && step.stepType !== 'Gmail') {
			return `${humanise(step.stepType)} · ${conn.title}`;
		}
	}
	if (step.stepType === 'WaitForSignal') return 'Waiting on a person';
	if (step.stepType === 'EmbedWorkflow') return 'Workflow';
	return humanise(step.stepType);
}

function walkPlanOperationalSteps(plan: ExecutionPlan, db: Db) {
	const steps = plan.steps ?? {};
	const visited = new Set<Id>();
	const ordered: {
		id: Id;
		name: string;
		type: string;
		kindLabel: string;
		connectionId?: Id;
		tableId?: Id;
	}[] = [];

	const visit = (id: Id | null | undefined) => {
		if (!id || visited.has(id)) return;
		const st = steps[id];
		if (!st) return;
		visited.add(id);
		if (st.stepType !== 'Finish' && st.stepType !== 'Error') {
			ordered.push({
				id: st.id,
				name: st.name?.trim() || humanise(st.stepType),
				type: st.stepType,
				kindLabel: stepKindLabel(st, db),
				connectionId: st.connectionId,
				tableId: st.tableId
			});
		}
		if (st.stepType === 'Condition' || st.stepType === 'Conditional') {
			visit(st.onTrue);
			if (st.onFalse && steps[st.onFalse]?.stepType !== 'Finish') visit(st.onFalse);
		} else if (st.stepType === 'Switch') {
			const next = st.cases?.find((c) => c.next)?.next ?? st.defaultCase ?? st.next;
			visit(next);
		} else if (st.stepType === 'Parallel') {
			for (const b of st.branches ?? []) visit(b.entryPoint);
			visit(st.joinStepId);
		} else if (st.stepType === 'Split' || st.stepType === 'While') {
			visit(st.loopBody);
			visit(st.next);
		} else {
			visit(st.next);
		}
	};

	visit(plan.entryPoint);
	return ordered;
}
