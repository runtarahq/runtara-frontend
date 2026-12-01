import { beforeAll, describe, expect, it } from 'vitest';
import {
	ensureWasmLoaded,
	projectLispFlowGraph,
	setAgentCatalog,
	validateLispWorkflow
} from '#lib/studio/wasm.js';
import { AGENT_CATALOG_MOCK } from '../repl';
import { createEngine } from '../runtime';
import type { FixtureName } from '../runtime';

const FIXTURES: FixtureName[] = ['acme', 'fresh'];

describe('fixture workflow sources (DSL 4.0)', () => {
	beforeAll(async () => {
		await ensureWasmLoaded();
		const res = await setAgentCatalog(AGENT_CATALOG_MOCK);
		expect(res.success).toBe(true);
	});

	for (const fixture of FIXTURES) {
		const engine = createEngine(fixture);
		const workflows = engine.db.workflows;

		it(`${fixture}: every workflow carries a source`, () => {
			expect(workflows.length).toBe(fixture === 'acme' ? 68 : 0);
			for (const wf of workflows) {
				expect(wf.lispSource?.trim(), wf.name).toBeTruthy();
			}
		});

		for (const wf of workflows) {
			it(`${fixture}: "${wf.name}" validates and projects its declared steps`, async () => {
				const source = wf.lispSource ?? '';
				const val = await validateLispWorkflow(source);
				const errors = (val.diagnostics ?? []).filter((d) => d.severity === 'error');
				expect(errors, JSON.stringify(errors)).toEqual([]);

				const proj = await projectLispFlowGraph(source);
				if (!proj.success) throw new Error(proj.error);
				expect(proj.flowGraph.workflowName).toBe(wf.name);

				const ids = new Set(
					proj.flowGraph.nodes.flatMap((n) => [n.id, n.runtimeStepId ?? ''].filter(Boolean))
				);
				expect(wf.steps.length).toBeGreaterThan(0);
				for (const st of wf.steps) {
					expect(st.stepId, `${st.name} has no id`).toBeTruthy();
					expect(ids.has(st.stepId!), `${wf.name}: no node for ${st.stepId} (${st.name})`).toBe(
						true
					);
				}
				// Every app step in the source is a step the workflow page lists.
				const declared = new Set(wf.steps.map((st) => st.stepId));
				for (const n of proj.flowGraph.nodes) {
					if (n.kind === 'Agent' || n.kind === 'WaitForSignal' || n.kind === 'EmbedWorkflow')
						expect(declared.has(n.id), `${wf.name}: ${n.id} is not declared`).toBe(true);
				}
			});
		}
	}

	it('acme: the re-order workflow opens as its real steps', async () => {
		const wf = createEngine('acme').db.workflows.find((x) => x.id === 'wf_reorder')!;
		const proj = await projectLispFlowGraph(wf.lispSource!);
		if (!proj.success) throw new Error(proj.error);
		const ops = proj.flowGraph.nodes.filter(
			(n) => n.runtimeStepId && n.kind !== 'Start' && n.kind !== 'Finish'
		);
		expect(ops.map((n) => n.label)).toEqual([
			'Read stock levels',
			'find-items-below-threshold',
			'Order from supplier',
			'Record the order',
			'Tell the warehouse',
			'Update the forecast'
		]);
		expect(ops[2].runtimeStepId).toBe('step_3');
	});
});
