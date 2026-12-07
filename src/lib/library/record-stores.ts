// The Library's Records (16): workflows that keep records — they have runs that carried a
// label, with or without declared state (as the workflow's own Records tab counts them). A
// workflow with no labelled runs keeps no records and is not listed. Built from the server's own facts: GET /runs/state (which
// workflows declare state, and which fields) and one count query per workflow (POST /runs/query).
import { core, type LibraryQuery } from '#lib/api/client.js';
import type { Page, WorkflowState, WorkflowSummary } from '#lib/api/types.js';
import { sentenceCase } from '#lib/studio/words.js';

export interface RecordStore {
	workflow: WorkflowSummary;
	/** The declared state fields, by label, in the schema's order. */
	fields: string[];
	/** Labels with a latest run: the record count; null when it could not be counted. */
	records: number | null;
	/** When a record last changed. */
	updatedAt: string | null;
}

export type RecordSort = 'default' | 'name' | 'records';

/** At most this many workflows are scanned for a scope: the Library lists, it doesn't page here. */
const SCAN = 500;

function fieldLabels(state: WorkflowState): string[] {
	return Object.entries(state.stateSchema ?? {}).map(([key, field]) => {
		const label = (field as { label?: unknown } | undefined)?.label;
		return typeof label === 'string' && label.trim() ? label : sentenceCase(key);
	});
}

/** Workflows in the scope (and search) that could keep records: they declare state or have run. */
async function storesInScope(q: LibraryQuery) {
	const [states, workflows] = await Promise.all([
		core.runStates(),
		core.workflows({ ...q, flag: undefined, sort: undefined, page: 0, size: SCAN })
	]);
	const declared = new Map(
		states.data
			.filter((s) => Object.keys(s.stateSchema ?? {}).length > 0)
			.map((s) => [s.workflowId, s])
	);
	const inScope = workflows.data.content.filter((w) => declared.has(w.id) || w.lastRun !== null);
	return { inScope, declared, cursor: workflows.cursor };
}

/** How many workflows in the scope keep records (for the tab's count). */
export async function countRecordStores(
	q: LibraryQuery
): Promise<{ data: number; cursor: string }> {
	const r = await loadRecordStores({ ...q, size: SCAN }, 'default');
	return { data: r.data.totalElements, cursor: r.cursor };
}

async function recordCount(
	workflowId: string
): Promise<{ records: number; updatedAt: string | null }> {
	const r = await core.queryRuns({
		workflow: workflowId,
		query: {
			latestPerLabel: true,
			count: true,
			select: ['updatedAt'],
			orderBy: [{ path: 'updatedAt', desc: true }],
			limit: 1
		}
	});
	const updated = r.data.rows[0]?.[0];
	return {
		records: r.data.total ?? r.data.rows.length,
		updatedAt: typeof updated === 'string' ? updated : null
	};
}

const inflightStores = new Map<string, Promise<{ content: RecordStore[]; cursor: string }>>();

async function loadAllRecordStores(
	q: LibraryQuery
): Promise<{ content: RecordStore[]; cursor: string }> {
	const key = `${q.spaceId ?? ''}|${q.cut ?? ''}|${q.deep ? '1' : '0'}|${q.q ?? ''}`;
	const existing = inflightStores.get(key);
	if (existing) return existing;
	const run = (async () => {
		const { inScope, declared, cursor } = await storesInScope(q);
		const counted: RecordStore[] = await Promise.all(
			inScope.map(async (workflow) => {
				// A count that fails keeps the workflow listed (records unknown) rather than hiding it.
				const counted = await recordCount(workflow.id).catch(() => ({
					records: null,
					updatedAt: null
				}));
				const state = declared.get(workflow.id);
				return { workflow, fields: state ? fieldLabels(state) : [], ...counted };
			})
		);
		// An uncounted workflow stays listed only when it declares state: one that merely ran
		// may well keep no records.
		const content = counted.filter((r) =>
			r.records === null ? r.fields.length > 0 : r.records > 0
		);
		return { content, cursor };
	})();
	inflightStores.set(key, run);
	try {
		return await run;
	} finally {
		if (inflightStores.get(key) === run) inflightStores.delete(key);
	}
}

export async function loadRecordStores(
	q: LibraryQuery,
	sort: RecordSort
): Promise<{ data: Page<RecordStore>; cursor: string }> {
	const { content: all, cursor } = await loadAllRecordStores(q);
	const content = [...all];
	content.sort((a, b) => {
		if (sort === 'name') return a.workflow.name.localeCompare(b.workflow.name);
		if (sort === 'records')
			return (
				(b.records ?? -1) - (a.records ?? -1) || a.workflow.name.localeCompare(b.workflow.name)
			);
		return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
	});
	const size = q.size ?? 50;
	const shown = content.slice(0, size);
	return {
		data: {
			content: shown,
			number: 0,
			size,
			totalElements: content.length,
			totalPages: Math.max(1, Math.ceil(content.length / size)),
			first: true,
			last: shown.length === content.length,
			numberOfElements: shown.length
		},
		cursor
	};
}

/** "Customer, Status, Total +1". */
export function fieldsWords(fields: readonly string[], shown = 3): string {
	if (fields.length <= shown) return fields.join(', ');
	return `${fields.slice(0, shown).join(', ')} +${fields.length - shown}`;
}
