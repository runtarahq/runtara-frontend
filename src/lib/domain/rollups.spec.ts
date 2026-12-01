import { beforeEach, describe, expect, it } from 'vitest';
import { createEngine } from '../../mocks/runtime';
import type { Engine } from '../../mocks/engine';

let e: Engine;
beforeEach(() => {
	e = createEngine('acme');
});

describe('roll-ups', () => {
	it('a parent is the sum of what is beneath it', () => {
		const finance = e.rollup({ spaceId: 'sp_finance' });
		const direct = e.db.workflows.filter((w) => w.spaceId === 'sp_finance');
		const children = e
			.tree()
			.childrenOf('sp_finance')
			.map((s) => e.rollup({ spaceId: s.id }));
		const directRuns = direct.reduce((n, w) => n + e.workflowSummary(w).runsToday, 0);
		expect(finance.runsToday).toBe(directRuns + children.reduce((n, r) => n + r.runsToday, 0));
		expect(finance.workflows).toBe(direct.length + children.reduce((n, r) => n + r.workflows, 0));
		expect(finance.waiting).toBe(children.reduce((n, r) => n + r.waiting, 0));
	});

	it('a run deep in a space counts on every ancestor once, and nowhere else', () => {
		const sales = e.rollup({ spaceId: 'sp_sales' }).runsToday;
		const ids = ['sp_vendor_bills', 'sp_payables', 'sp_finance', 'sp_top'];
		const before = ids.map((id) => e.rollup({ spaceId: id }).runsToday);
		e.startRun(e.db.workflows.find((w) => w.name === 'Read invoices that arrive by email')!.id);
		expect(ids.map((id) => e.rollup({ spaceId: id }).runsToday)).toEqual(before.map((n) => n + 1));
		expect(e.rollup({ spaceId: 'sp_sales' }).runsToday).toBe(sales);
	});

	it('tags follow nesting: work tagged DACH counts for EMEA', () => {
		const dach = e.rollup({ spaceId: 'sp_top', cut: 'sp_dach' });
		const emea = e.rollup({ spaceId: 'sp_top', cut: 'sp_emea' });
		expect(dach.workflows).toBeGreaterThan(0);
		expect(emea.workflows).toBeGreaterThanOrEqual(dach.workflows);
		const regionKids = ['sp_dach', 'sp_cee', 'sp_nordics', 'sp_uk'].map(
			(id) => e.rollup({ spaceId: 'sp_top', cut: id }).workflows
		);
		const taggedEmeaDirectly = e.db.workflows.filter((w) => w.tags.includes('sp_emea')).length;
		expect(emea.workflows).toBe(regionKids.reduce((a, b) => a + b, 0) + taggedEmeaDirectly);
	});

	it('Failing counts workflows whose latest run failed, until one succeeds', () => {
		const wf = e.db.workflows.find((w) => w.name === 'Weekly support report')!;
		const before = e.rollup({ spaceId: 'sp_support' }).failing;
		const run = e.startRun(wf.id);
		e.failRun(run.id);
		expect(e.rollup({ spaceId: 'sp_support' }).failing).toBe(before + 1);
		expect(e.rollup({ spaceId: 'sp_support' }).status).toEqual({
			tone: 'failed',
			text: '1 failing'
		});
		e.finishRun(e.startRun(wf.id).id);
		expect(e.rollup({ spaceId: 'sp_support' }).failing).toBe(before);
	});

	it('hand-offs are observed: Sales hands work to Finance · Create invoice', () => {
		const sales = e.rollup({ spaceId: 'sp_sales' });
		expect(sales.handoffsToday).toBeGreaterThan(0);
		expect(sales.handsWorkTo[0]).toMatchObject({
			toSpaceName: 'Finance',
			workflowName: 'Create invoice'
		});
		// Within Finance nothing is handed to itself.
		expect(
			e.rollup({ spaceId: 'sp_finance' }).handsWorkTo.some((h) => h.toSpaceId === 'sp_finance')
		).toBe(false);
	});

	it('the 24-hour series ends with the current hour and adds up to the last 24 hours', () => {
		const r = e.rollup({ spaceId: 'sp_operations' });
		expect(r.series24h).toHaveLength(24);
		e.startRun(e.db.workflows.find((w) => w.spaceId === 'sp_inventory')!.id);
		expect(e.rollup({ spaceId: 'sp_operations' }).series24h[23]).toBe(r.series24h[23] + 1);
	});
});
