import '../../../routes/layout.css';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { FlowGraphView, FlowNode, UiEdit } from '../types';
import { ensureWasmLoaded, projectLispFlowGraph } from '../wasm';
import WorkflowConfigForm from './WorkflowConfigForm.svelte';

const RECORDS = `(ns spec.records
  (:require [runtara.core :as wf]))

(def config
  {:name "Order lifecycle"
   :label-concurrency :queue
   :carry-state-forward true
   :keep-latest-per-label true
   :state {:stage {:type :string :label "Stage"}
           :customer {:type :object :properties {:name {:type :string} :country {:type :string}}}
           :tags {:type :array :items {:type :string}}
           :lineItems {:type :array :items {:type :object :properties {:sku {:type :string}}}}}})

(defn run [data]
  {:ok true})
`;

const PLAIN = `(ns spec.plain
  (:require [runtara.core :as wf]))

(def config
  {:name "Plain"})

(defn run [data]
  {:ok true})
`;

async function graph(source: string): Promise<FlowGraphView> {
	const res = await projectLispFlowGraph(source);
	if (!res.success) throw new Error(res.error);
	return res.flowGraph;
}

function startNode(g: FlowGraphView): FlowNode {
	const n = g.nodes.find((x) => x.detail.kind === 'start');
	if (!n) throw new Error('no start node');
	return n;
}

describe('Workflow settings › Records (spec 16)', () => {
	beforeAll(async () => {
		await ensureWasmLoaded();
	});

	it('shows the four choices as cards with the chosen one marked, the switches and the publish note', async () => {
		const g = await graph(RECORDS);
		const onApplyEdit = vi.fn<(edit: UiEdit) => Promise<boolean>>(() => Promise.resolve(true));
		const screen = await render(WorkflowConfigForm, {
			node: startNode(g),
			flowGraph: g,
			onApplyEdit
		});
		const section = screen.getByTestId('inspector-records');
		await expect.element(section).toBeVisible();
		await expect
			.element(screen.getByTestId('records-publish-note'))
			.toHaveTextContent('Changes apply when you publish.');

		const cards = screen.container.querySelectorAll('[data-choice]');
		expect([...cards].map((c) => c.getAttribute('data-choice'))).toEqual([
			'allow',
			'queue',
			'refuse',
			'once'
		]);
		const picked = screen.container.querySelector('[data-picked="true"]')!;
		expect(picked.getAttribute('data-choice')).toBe('queue');
		expect(picked.textContent).toContain('Wait in line');
		expect(picked.textContent).toContain(
			'The new run waits until the one in progress ends, then starts, in the order they came.'
		);
		expect(picked.textContent).toContain('Typical: Records that runs change');

		await expect
			.element(screen.getByRole('switch', { name: "Start each run with the label's latest data" }))
			.toHaveAttribute('aria-checked', 'true');
		await expect
			.element(screen.getByRole('switch', { name: 'Every run needs a label' }))
			.toHaveAttribute('aria-checked', 'false');
		expect(section.element().textContent).toContain(
			'A start without a label is turned away, so no run is left outside the records.'
		);
	});

	it('applies a choice and a switch as edits to the draft, a default removing the setting', async () => {
		const g = await graph(RECORDS);
		const onApplyEdit = vi.fn<(edit: UiEdit) => Promise<boolean>>(() => Promise.resolve(true));
		const screen = await render(WorkflowConfigForm, {
			node: startNode(g),
			flowGraph: g,
			onApplyEdit
		});
		await screen.getByText('Only once').click();
		await expect
			.poll(() => onApplyEdit.mock.calls.at(-1)?.[0])
			.toEqual({ op: 'updateWorkflowConfig', labelConcurrency: 'once' });

		await screen.getByRole('switch', { name: 'Every run needs a label' }).click();
		await expect
			.poll(() => onApplyEdit.mock.calls.at(-1)?.[0])
			.toMatchObject({ op: 'updateWorkflowConfig', labelRequired: true });

		await screen.getByRole('switch', { name: "Keep each label's latest run" }).click();
		await expect
			.poll(() => onApplyEdit.mock.calls.at(-1)?.[0])
			.toMatchObject({ keepLatestPerLabel: null });

		await screen.getByText('Run anyway').click();
		await expect
			.poll(() => onApplyEdit.mock.calls.at(-1)?.[0])
			.toMatchObject({ labelConcurrency: null });
	});

	it('lists the columns of the Records table by label and how each shows, without paths or types', async () => {
		const g = await graph(RECORDS);
		const screen = await render(WorkflowConfigForm, {
			node: startNode(g),
			flowGraph: g,
			onApplyEdit: () => Promise.resolve(true)
		});
		const cols = screen.getByTestId('record-columns');
		const row = (name: string) =>
			screen.container.querySelector(`[data-column="${name}"]`)?.textContent?.replace(/\s+/g, ' ');
		expect(row('stage')).toContain('Stage');
		expect(row('stage')).toContain('its own column');
		expect(row('customer')).toContain('2 columns, one for each of its fields');
		expect(row('tags')).toContain('one cell, as chips');
		expect(row('lineItems')).toContain('Line items');
		expect(row('lineItems')).toContain('one cell, a count; opens the list');
		const text = cols.element().textContent ?? '';
		for (const word of ['state.', 'array', 'string', 'object', 'lineItems']) {
			expect(text).not.toContain(word);
		}
	});

	it('stays closed with one line on a workflow that does not use records', async () => {
		const g = await graph(PLAIN);
		const screen = await render(WorkflowConfigForm, {
			node: startNode(g),
			flowGraph: g,
			onApplyEdit: () => Promise.resolve(true)
		});
		const section = screen.getByTestId('inspector-records');
		expect(section.element().textContent).toContain('Run anyway');
		expect(screen.container.querySelector('[data-choice]')).toBeNull();
		await screen.getByRole('button', { name: /Records/ }).click();
		expect(screen.container.querySelectorAll('[data-choice]').length).toBe(4);
		expect(screen.getByTestId('record-columns').element().textContent).toContain(
			"This workflow hasn't said which fields its runs save"
		);
	});
});

describe('Workflow settings › how long a run may live', () => {
	beforeAll(async () => {
		await ensureWasmLoaded();
	});

	it('says :max-lifetime in words, and nothing when the workflow has none', async () => {
		const lived = await graph(
			PLAIN.replace('{:name "Plain"}', '{:name "Plain" :max-lifetime "30d"}')
		);
		const screen = await render(WorkflowConfigForm, {
			node: startNode(lived),
			flowGraph: lived,
			onApplyEdit: () => Promise.resolve(true)
		});
		const line = screen.getByTestId('wf-max-lifetime');
		await expect.element(line).toBeVisible();
		expect(line.element().textContent).toContain('30 days, waits included');
		await screen.unmount();

		const plain = await graph(PLAIN);
		const plainScreen = await render(WorkflowConfigForm, {
			node: startNode(plain),
			flowGraph: plain,
			onApplyEdit: () => Promise.resolve(true)
		});
		expect(plainScreen.container.querySelector('[data-testid="wf-max-lifetime"]')).toBeNull();
	});
});
