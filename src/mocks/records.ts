// Run queries over the mock's runs, as runtara answers POST /runs/query
// (runtara docs/workflow-records.md): latestPerLabel, conditions, paths into state, unnest,
// select, groupBy with aggregates, orderBy, limit/offset and count.
import type { RunQueryRequest, RunQueryResult, RunStatus } from '#lib/api/types.js';
import type { RunRec } from './db';

type Query = RunQueryRequest['query'];
interface Cond {
	op: string;
	arguments?: unknown[];
}
export type RunRow = Record<string, unknown>;

export class QueryError extends Error {}

const RUN_COLUMNS = [
	'runId',
	'label',
	'status',
	'version',
	'createdAt',
	'startedAt',
	'finishedAt',
	'updatedAt'
];
const text = (v: unknown): string =>
	typeof v === 'string'
		? v
		: typeof v === 'number' || typeof v === 'boolean'
			? String(v)
			: (JSON.stringify(v) ?? '');

const DEFAULT_COLUMNS = ['runId', 'label', 'status', 'version', 'createdAt', 'updatedAt', 'state'];

/** The engine's word for a console run status. */
export function engineStatus(s: RunStatus): string {
	switch (s) {
		case 'running':
		case 'retrying':
			return 'running';
		case 'suspended':
		case 'paused':
			return 'suspended';
		case 'failed':
			return 'failed';
		case 'completed':
			return 'completed';
		case 'cancelled':
			return 'cancelled';
		default:
			return 'pending';
	}
}

const ENDED: RunStatus[] = ['failed', 'completed', 'cancelled'];

export function runRow(r: RunRec): RunRow {
	const started = Date.parse(r.startedAt);
	const finishedAt =
		ENDED.includes(r.status) && r.durationMs !== null
			? new Date(started + r.durationMs).toISOString()
			: null;
	const hasState = r.state !== undefined && r.state !== null;
	return {
		runId: r.id,
		label: r.runLabel ?? null,
		status: engineStatus(r.status),
		version: r.version,
		createdAt: new Date(started - 120).toISOString(),
		startedAt: r.startedAt,
		finishedAt,
		updatedAt: hasState ? (r.stateUpdatedAt ?? finishedAt ?? r.startedAt) : null,
		state: hasState ? r.state : null
	};
}

/** One row per label: the run whose state was written last, then the newest. */
export function latestPerLabel(rows: RunRow[]): RunRow[] {
	const by = new Map<string, RunRow>();
	const key = (r: RunRow) => `${text(r.updatedAt ?? '')}|${text(r.createdAt)}`;
	for (const r of rows) {
		if (r.label === null || r.label === undefined) continue;
		const l = text(r.label);
		const cur = by.get(l);
		if (!cur || key(r) > key(cur)) by.set(l, r);
	}
	return [...by.values()];
}

function segments(path: string): string[] {
	if (!path) throw new QueryError("'' is not a path");
	const segs = path.split('.');
	if (segs.length > 16) throw new QueryError('a path has at most 16 segments');
	const root = segs[0];
	if (!RUN_COLUMNS.includes(root) && root !== 'state' && root !== 'item')
		throw new QueryError(
			`'${path}' is not a path: name a run column (runId, label, status, version, createdAt, startedAt, finishedAt, updatedAt) or state.<field>`
		);
	return segs;
}

/** The values at a path; `[*]` in a segment fans out over an array's elements. */
function valuesAt(row: RunRow, path: string): unknown[] {
	let cur: unknown[] = [row];
	for (const raw of segments(path)) {
		const star = raw.endsWith('[*]');
		const seg = star ? raw.slice(0, -3) : raw;
		const next: unknown[] = [];
		for (const v of cur) {
			let x: unknown;
			if (Array.isArray(v) && /^\d+$/.test(seg)) x = v[Number(seg)];
			else if (v && typeof v === 'object' && !Array.isArray(v))
				x = (v as Record<string, unknown>)[seg];
			else x = undefined;
			if (star) {
				if (Array.isArray(x)) next.push(...(x as unknown[]));
			} else next.push(x);
		}
		cur = next;
	}
	return cur;
}

export function readPath(row: RunRow, path: string): unknown {
	return valuesAt(row, path)[0];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const typeOf = (v: unknown) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const empty = (v: unknown) =>
	v === undefined ||
	v === null ||
	v === '' ||
	(Array.isArray(v) && !v.length) ||
	(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);

function compare(op: string, v: unknown, x: unknown): boolean {
	if (v === undefined || v === null) return false;
	if (typeOf(v) !== typeOf(x) || (typeof x !== 'number' && typeof x !== 'string')) return false;
	const a = v as number | string;
	const b = x;
	if (op === 'GT') return a > b;
	if (op === 'GTE') return a >= b;
	if (op === 'LT') return a < b;
	return a <= b;
}

function leaf(row: RunRow, op: string, args: unknown[]): boolean {
	const path = args[0];
	if (typeof path !== 'string') throw new QueryError(`${op} takes a path first`);
	const operand = args[1];
	const vals = valuesAt(row, path);
	const any = (f: (v: unknown) => boolean) => vals.some(f);
	switch (op) {
		case 'EQ':
			return any((v) => v !== undefined && same(v, operand));
		case 'NE':
			return any((v) => v !== undefined && v !== null && !same(v, operand));
		case 'GT':
		case 'GTE':
		case 'LT':
		case 'LTE':
			return any((v) => compare(op, v, operand));
		case 'IN':
		case 'NOT_IN': {
			if (!Array.isArray(operand) || !operand.length || operand.length > 1000)
				throw new QueryError(`${op} takes a list of 1 to 1000 values`);
			const hit = any((v) => operand.some((o) => same(v, o)));
			return op === 'IN' ? hit : !hit && any((v) => v !== undefined && v !== null);
		}
		case 'CONTAINS':
			return any((v) =>
				Array.isArray(v)
					? v.some((e) => same(e, operand))
					: typeof v === 'string' && typeof operand === 'string' && v.includes(operand)
			);
		case 'STARTS_WITH':
		case 'ENDS_WITH':
			if (typeof operand !== 'string') throw new QueryError(`${op} takes a string`);
			return any(
				(v) =>
					typeof v === 'string' &&
					(op === 'STARTS_WITH' ? v.startsWith(operand) : v.endsWith(operand))
			);
		case 'IS_DEFINED':
		case 'IS_EMPTY':
		case 'IS_NOT_EMPTY': {
			if (operand !== undefined && typeof operand !== 'boolean')
				throw new QueryError(
					`${op}'s second argument must be a boolean, not ${JSON.stringify(operand)}`
				);
			const want = operand !== false;
			const v = vals[0];
			if (op === 'IS_DEFINED') return (v !== undefined && v !== null) === want;
			return (op === 'IS_EMPTY' ? empty(v) : !empty(v)) === want;
		}
		default:
			throw new QueryError(`'${op}' is not an operator`);
	}
}

export function matches(row: RunRow, c: Cond | undefined, depth = 0): boolean {
	if (!c) return true;
	if (depth > 16) throw new QueryError('a condition nests at most 16 deep');
	const args = c.arguments ?? [];
	switch (c.op) {
		case 'AND':
			return args.every((a) => matches(row, a as Cond, depth + 1));
		case 'OR':
			return args.some((a) => matches(row, a as Cond, depth + 1));
		case 'NOT':
			return !matches(row, args[0] as Cond, depth + 1);
		default:
			return leaf(row, c.op, args);
	}
}

function order(a: unknown, b: unknown): number {
	if (a === b) return 0;
	if (a === undefined || a === null) return 1;
	if (b === undefined || b === null) return -1;
	if (typeof a === 'number' && typeof b === 'number') return a - b;
	return text(a) < text(b) ? -1 : text(a) > text(b) ? 1 : 0;
}

function aggregate(fn: string, values: unknown[]): unknown {
	const nums = values.filter((v): v is number => typeof v === 'number');
	switch (fn) {
		case 'count':
			return values.length;
		case 'count_distinct':
			return new Set(
				values.filter((v) => v !== undefined && v !== null).map((v) => JSON.stringify(v))
			).size;
		case 'sum':
			return nums.length ? nums.reduce((a, n) => a + n, 0) : null;
		case 'avg':
			return nums.length ? nums.reduce((a, n) => a + n, 0) / nums.length : null;
		case 'min':
			return nums.length ? Math.min(...nums) : null;
		case 'max':
			return nums.length ? Math.max(...nums) : null;
		default:
			throw new QueryError(`'${fn}' is not an aggregate`);
	}
}

/** Answers a query over one workflow's runs (newest first). */
export function queryRuns(runs: RunRec[], q: Query = {}): RunQueryResult {
	const limit = q.limit ?? 100;
	const offset = q.offset ?? 0;
	if (!Number.isInteger(limit) || limit < 1 || limit > 1000)
		throw new QueryError('limit is 1 to 1000');
	if (!Number.isInteger(offset) || offset < 0 || offset > 100_000)
		throw new QueryError('offset is 0 to 100000');
	let rows = runs.filter((r) => r.status !== 'sample').map(runRow);
	if (q.latestPerLabel) rows = latestPerLabel(rows);
	else rows.sort((a, b) => order(b.createdAt, a.createdAt));
	if (q.unnest) {
		rows = rows.flatMap((r) => {
			const arr = readPath(r, q.unnest!);
			return Array.isArray(arr) ? (arr as unknown[]).map((item) => ({ ...r, item })) : [];
		});
	}
	rows = rows.filter((r) => matches(r, q.condition));

	let columns: string[];
	let out: unknown[][];
	if (q.groupBy?.length || q.aggregates?.length) {
		const groupBy = q.groupBy ?? [];
		const aggs = q.aggregates ?? [];
		const groups = new Map<string, RunRow[]>();
		for (const r of rows) {
			const key = JSON.stringify(groupBy.map((p) => readPath(r, p) ?? null));
			groups.set(key, [...(groups.get(key) ?? []), r]);
		}
		if (!groupBy.length && !groups.size) groups.set('[]', []);
		columns = [...groupBy, ...aggs.map((a) => a.as ?? a.fn)];
		out = [...groups.entries()].map(([key, members]) => [
			...(JSON.parse(key) as unknown[]),
			...aggs.map((a) =>
				aggregate(a.fn, a.path ? members.map((m) => readPath(m, a.path!)) : members.map(() => 1))
			)
		]);
		out.sort((a, b) => {
			for (let i = 0; i < groupBy.length; i++) {
				const c = order(a[i], b[i]);
				if (c) return c;
			}
			return 0;
		});
	} else {
		columns = q.select?.length ? q.select : DEFAULT_COLUMNS;
		for (const c of columns) if (c !== 'state') segments(c);
		if (!q.orderBy?.length && q.latestPerLabel) rows.sort((a, b) => order(a.label, b.label));
		out = rows.map((r) => columns.map((c) => (c === 'state' ? r.state : (readPath(r, c) ?? null))));
	}
	if (q.orderBy?.length) {
		const idx = q.orderBy.map((o) => {
			const i = columns.indexOf(o.path);
			return { i, o };
		});
		const source = q.groupBy?.length || q.aggregates?.length ? null : rows;
		const decorated = out.map((row, n) => ({ row, src: source?.[n] }));
		decorated.sort((a, b) => {
			for (const { i, o } of idx) {
				const av = i >= 0 ? a.row[i] : a.src ? readPath(a.src, o.path) : undefined;
				const bv = i >= 0 ? b.row[i] : b.src ? readPath(b.src, o.path) : undefined;
				const c = order(av, bv);
				if (c)
					return o.desc
						? av === null || av === undefined
							? 1
							: bv === null || bv === undefined
								? -1
								: -c
						: c;
			}
			return 0;
		});
		out = decorated.map((d) => d.row);
	}
	const total = out.length;
	const page = out.slice(offset, offset + limit);
	return {
		columns,
		rows: page,
		hasMore: offset + limit < total,
		...(q.count ? { total } : {})
	};
}
