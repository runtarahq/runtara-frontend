import { describe, expect, it } from 'vitest';
import type { RunRec } from './db';
import { ApiFailure } from './engine';
import { QueryError, engineStatus, latestPerLabel, matches, queryRuns, runRow } from './records';
import { createEngine } from './runtime';

const T = (m: number) => new Date(Date.UTC(2026, 10, 30, 10, m)).toISOString();
function run(
	id: string,
	label: string | null,
	m: number,
	state: unknown,
	status: RunRec['status'] = 'completed'
): RunRec {
	return {
		id,
		workflowId: 'wf',
		startedAt: T(m),
		durationMs: 1000,
		status,
		startedBy: 'Started by hand',
		startedByAt: '',
		failedStep: null,
		decisionId: null,
		retriedAt: null,
		retriedFromStep: null,
		handoff: false,
		payload: null,
		version: 1,
		runLabel: label,
		state: state as Record<string, unknown> | null,
		stateUpdatedAt: state ? T(m) : null
	};
}

const RUNS: RunRec[] = [
	run(
		'r5',
		'b',
		5,
		{ total: 300, stage: 'paid', tags: ['x', 'y'], customer: { country: 'DE' } },
		'failed'
	),
	run('r4', null, 4, null),
	run('r3', 'c', 3, { total: '12', stage: '' }),
	run('r2', 'a', 2, { total: 100, stage: 'paid', tags: [], customer: { country: 'AT' } }),
	run('r1', 'b', 1, { total: 50, stage: 'new' })
];

describe('mock run queries', () => {
	it('maps console statuses to the engine words', () => {
		expect(engineStatus('completed')).toBe('completed');
		expect(engineStatus('suspended')).toBe('suspended');
		expect(engineStatus('cancelled')).toBe('cancelled');
		expect(runRow(RUNS[0]).status).toBe('failed');
	});

	it('keeps one row per label, its latest run', () => {
		const rows = latestPerLabel(RUNS.map(runRow));
		expect(rows.map((r) => r.runId).sort()).toEqual(['r2', 'r3', 'r5']);
	});

	it('answers latestPerLabel with count, default columns, label order', () => {
		const r = queryRuns(RUNS, { latestPerLabel: true, count: true, limit: 2 });
		expect(r.columns).toEqual([
			'runId',
			'label',
			'status',
			'version',
			'createdAt',
			'updatedAt',
			'state'
		]);
		expect(r.rows.map((x) => x[1])).toEqual(['a', 'b']);
		expect(r.total).toBe(3);
		expect(r.hasMore).toBe(true);
	});

	it('filters with every operator, comparing values of the same type only', () => {
		const ids = (cond: unknown, latest = true) =>
			queryRuns(RUNS, {
				latestPerLabel: latest,
				condition: cond as never,
				select: ['runId']
			}).rows.map((x) => x[0]);
		expect(ids({ op: 'GTE', arguments: ['state.total', 100] })).toEqual(['r2', 'r5']);
		expect(ids({ op: 'EQ', arguments: ['state.total', 12] })).toEqual([]);
		expect(ids({ op: 'EQ', arguments: ['state.total', '12'] })).toEqual(['r3']);
		expect(ids({ op: 'NE', arguments: ['state.stage', 'paid'] })).toEqual(['r3']);
		expect(ids({ op: 'IN', arguments: ['status', ['failed', 'x']] })).toEqual(['r5']);
		expect(ids({ op: 'CONTAINS', arguments: ['state.tags', 'y'] })).toEqual(['r5']);
		expect(ids({ op: 'CONTAINS', arguments: ['label', 'b'] })).toEqual(['r5']);
		expect(ids({ op: 'STARTS_WITH', arguments: ['state.stage', 'pa'] })).toEqual(['r2', 'r5']);
		expect(ids({ op: 'IS_EMPTY', arguments: ['state.stage'] })).toEqual(['r3']);
		expect(ids({ op: 'IS_DEFINED', arguments: ['state.tags', false] })).toEqual(['r3']);
		expect(ids({ op: 'EQ', arguments: ['state.customer.country', 'AT'] })).toEqual(['r2']);
		expect(
			ids({
				op: 'NOT',
				arguments: [
					{
						op: 'OR',
						arguments: [
							{ op: 'EQ', arguments: ['label', 'a'] },
							{ op: 'EQ', arguments: ['label', 'b'] }
						]
					}
				]
			})
		).toEqual(['r3']);
		expect(ids({ op: 'IS_DEFINED', arguments: ['label', true] }, false)).toEqual([
			'r5',
			'r3',
			'r2',
			'r1'
		]);
	});

	it('groups with count and number aggregates, skipping values of another type', () => {
		const r = queryRuns(RUNS, {
			latestPerLabel: true,
			groupBy: ['state.stage'],
			aggregates: [
				{ fn: 'count', as: 'count' },
				{ fn: 'sum', path: 'state.total', as: 'value' }
			],
			orderBy: [{ path: 'count', desc: true }]
		});
		expect(r.columns).toEqual(['state.stage', 'count', 'value']);
		expect(r.rows).toEqual([
			['paid', 2, 400],
			['', 1, null]
		]);
	});

	it('orders, selects and pages', () => {
		const r = queryRuns(RUNS, {
			select: ['label', 'state.total'],
			orderBy: [{ path: 'createdAt', desc: true }],
			limit: 2,
			offset: 1,
			count: true
		});
		expect(r.rows).toEqual([
			[null, null],
			['c', '12']
		]);
		expect(r.total).toBe(5);
	});

	it('refuses an invalid query in words the console can map', () => {
		expect(() => queryRuns(RUNS, { limit: 5000 })).toThrow(QueryError);
		expect(() => matches(runRow(RUNS[0]), { op: 'FOO', arguments: ['label', 1] })).toThrow(
			/not an operator/
		);
		expect(() => queryRuns(RUNS, { select: ['nope'] })).toThrow(/not a path/);
	});

	it('the acme fixture keeps records on two order workflows', () => {
		const e = createEngine('acme');
		const orders = e.runStates().find((w) => w.name === 'Confirm new orders')!;
		expect(Object.keys(orders.stateSchema)).toContain('total');
		const statuses = e.queryRuns({
			workflow: orders.workflowId,
			query: { latestPerLabel: true, groupBy: ['status'], aggregates: [{ fn: 'count', as: 'n' }] }
		});
		const n = Object.fromEntries(statuses.rows.map(([s, c]) => [String(s), Number(c)]));
		expect(n.completed).toBeGreaterThan(20);
		// Which runs failed depends on the time of day the fixture is built; every labelled
		// failed run ends its record, so the failed records are exactly those runs.
		const failedRuns = e.db.runs.filter(
			(r) => r.workflowId === orders.workflowId && r.runLabel && r.status === 'failed'
		).length;
		expect(n.failed ?? 0).toBe(failedRuns);
		const split = e.runStates().find((w) => w.name === 'Split shipments when stock is short')!;
		const waiting = e.queryRuns({
			workflow: split.slug!,
			query: { latestPerLabel: true, condition: { op: 'EQ', arguments: ['status', 'suspended'] } }
		});
		expect(waiting.rows.map((r) => r[1])).toEqual(['order 1042']);
		expect(() => e.queryRuns({ workflow: 'nope', query: {} })).toThrow(ApiFailure);
		expect(() => e.queryRuns({ workflow: orders.workflowId, query: { limit: 0 } })).toThrow(
			/limit/
		);
	});
});
