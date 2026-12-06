import '../../../routes/layout.css';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { BuildReplStepContextResult, UiEdit } from '../types';
import { ensureWasmLoaded, projectLispFlowGraph } from '../wasm';
import AiAgentForm from './AiAgentForm.svelte';

const wasmState = vi.hoisted(() => ({
	buildReplStepContextOverride: null as
		((source: string, nodeId: string) => Promise<BuildReplStepContextResult>) | null
}));

vi.mock('../wasm', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../wasm')>();
	return {
		...actual,
		buildReplStepContext: async (source: string, nodeId: string) => {
			if (wasmState.buildReplStepContextOverride) {
				return wasmState.buildReplStepContextOverride(source, nodeId);
			}
			return actual.buildReplStepContext(source, nodeId);
		}
	};
});

function createDeferred<T>() {
	let resolve!: (value: T | PromiseLike<T>) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

const SPLIT_THEN_AI_SOURCE = `(ns spec.ai-split-fallback
  (:require [runtara.core :as wf]))

(def config
  {:name "AI Split Fallback"
   :inputs {:items {:type :array :required true}}})

(defn run [data]
  (let [spRes ^{:id "sp"} (map-indexed (fn [idx item] (do (wf/log :info (str item ":" idx) {:id "log-split"}) item)) (:items data))
        ai1 (wf/ai-agent {:model "gpt-4o-mini"
                          :system "Assist"
                          :user "First"}
                         {:id "ai-after-split"})
        ai2 (wf/ai-agent {:model "gpt-4o-mini"
                          :system "Assist"
                          :user "Second"}
                         {:id "ai-second"})]
    ai2))
`;

const READY_CTX: BuildReplStepContextResult = {
	success: true,
	requires: [],
	helpers: [],
	expression: '',
	inScopeBindings: [],
	stateSchema: {},
	variables: {}
};

async function projectNode(id: string, opts?: Parameters<typeof projectLispFlowGraph>[2]) {
	const projected = await projectLispFlowGraph(SPLIT_THEN_AI_SOURCE, undefined, opts);
	expect(projected.success).toBe(true);
	if (!projected.success) throw new Error('projection failed');
	const n = projected.flowGraph.nodes.find((x) => x.id === id);
	if (!n) throw new Error(`no node ${id}`);
	return { node: n, flowGraph: projected.flowGraph };
}

describe('AiAgentForm.svelte (Chromium browser)', () => {
	beforeAll(async () => {
		await ensureWasmLoaded();
	});

	afterEach(() => {
		wasmState.buildReplStepContextOverride = null;
	});

	it('refuses a reference that is not a step id (D1), saying why, and applies a valid one', async () => {
		const { node, flowGraph } = await projectNode('ai-second');
		const edits: UiEdit[] = [];
		const screen = await render(AiAgentForm, {
			node,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit: (edit: UiEdit) => {
				edits.push(edit);
				return Promise.resolve(true);
			}
		});
		await userEvent.click(page.getByTestId('inspector-more').getByRole('button').first());
		const reference = page.getByLabelText(/^Reference$/);
		await expect.element(reference).toHaveValue('ai-second');

		await userEvent.fill(reference, 'AI_Second');
		await userEvent.tab();
		await expect
			.element(page.getByRole('alert'))
			.toMatchTextContent(/lowercase letters, digits and dashes, like .ai-second./);
		await expect.element(reference).toHaveAttribute('aria-invalid', 'true');
		expect(edits.some((e) => 'id' in e)).toBe(false);

		await userEvent.fill(reference, 'ask-the-model');
		await userEvent.tab();
		await expect.poll(() => edits.some((e) => 'id' in e && e.id === 'ask-the-model')).toBe(true);
		expect(screen.container.querySelector('[role="alert"]')).toBeNull();
	});

	it('shows the model and the prompts as text, without code quotes or Apply', async () => {
		const { node, flowGraph } = await projectNode('ai-after-split');
		const screen = await render(AiAgentForm, {
			node,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit: () => Promise.resolve(true)
		});
		await expect.element(page.getByLabelText(/^Model$/i)).toHaveValue('gpt-4o-mini');
		await expect.element(page.getByLabelText(/^Instructions$/i)).toHaveValue('Assist');
		await expect.element(page.getByLabelText(/^Message$/i)).toHaveValue('First');
		expect(screen.container.querySelector('button[type="submit"]')).toBeNull();
		expect(screen.container.textContent).not.toMatch(/Apply|System prompt|User prompt/);
	});

	it('fallback path (lispSource empty) after a split quotes item as "item" while keeping spRes unquoted, applied on blur', async () => {
		const { node, flowGraph } = await projectNode('ai-after-split', {
			includePureBindings: false,
			includeHelpers: true
		});
		const edits: UiEdit[] = [];
		await render(AiAgentForm, {
			node,
			flowGraph,
			lispSource: '',
			readonly: false,
			onApplyEdit: (edit: UiEdit) => {
				edits.push(edit);
				return Promise.resolve(true);
			}
		});

		const modelInput = page.getByLabelText(/^Model$/i);
		await userEvent.fill(modelInput, 'item');
		await userEvent.tab();
		await expect.poll(() => edits.length).toBe(1);
		expect(edits[0]).toEqual({
			op: 'updateAiAgentStep',
			nodeId: 'ai-after-split',
			model: '"item"'
		});

		await userEvent.fill(modelInput, 'spRes');
		await userEvent.tab();
		await expect.poll(() => edits.length).toBe(2);
		expect(edits[1]).toEqual({
			op: 'updateAiAgentStep',
			nodeId: 'ai-after-split',
			model: 'spRes'
		});
	});

	it('writes edited instructions back as a string, and does not re-apply the same edit', async () => {
		const { node, flowGraph } = await projectNode('ai-after-split');
		const onApplyEdit = vi.fn<(edit: UiEdit) => Promise<boolean>>(() => Promise.resolve(true));
		await render(AiAgentForm, {
			node,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit
		});
		const instructions = page.getByLabelText(/^Instructions$/i);
		await userEvent.fill(instructions, 'Say "hi"');
		await userEvent.tab();
		await expect.poll(() => onApplyEdit.mock.calls.length).toBe(1);
		expect(onApplyEdit.mock.calls[0][0]).toEqual({
			op: 'updateAiAgentStep',
			nodeId: 'ai-after-split',
			system: '"Say \\"hi\\""'
		});
		// Focus and leave again: the node did not change underneath, the same edit is not sent.
		await userEvent.click(instructions);
		await userEvent.tab();
		await new Promise((r) => setTimeout(r, 50));
		expect(onApplyEdit).toHaveBeenCalledTimes(1);
	});

	it('shows the error when applying rejects, and sends one edit while one is in flight', async () => {
		const { node, flowGraph } = await projectNode('ai-after-split');
		const deferred = createDeferred<boolean>();
		const onApplyEdit = vi.fn(() => deferred.promise);
		await render(AiAgentForm, {
			node,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit
		});

		const modelInput = page.getByLabelText(/^Model$/i);
		await userEvent.fill(modelInput, 'gpt-4o');
		await userEvent.tab();
		await expect.poll(() => onApplyEdit.mock.calls.length).toBe(1);

		// Leaving the field again while the first apply is in flight does not send it twice.
		await userEvent.click(modelInput);
		await userEvent.tab();
		expect(onApplyEdit).toHaveBeenCalledTimes(1);

		deferred.reject(new Error('Apply RPC failed'));
		await expect.element(page.getByRole('alert')).toHaveTextContent('Apply RPC failed');
	});

	it('aborts cleanly without calling onApplyEdit if node switches while resolveInScopeNames is pending', async () => {
		const { node: ai1, flowGraph } = await projectNode('ai-after-split');
		const ai2 = flowGraph.nodes.find((n) => n.id === 'ai-second');
		if (!ai2) throw new Error('no ai-second');

		const pendingCtx = createDeferred<BuildReplStepContextResult>();
		wasmState.buildReplStepContextOverride = () => pendingCtx.promise;
		const onApplyEdit = vi.fn(() => Promise.resolve(true));

		const screen = await render(AiAgentForm, {
			node: ai1,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit
		});

		await userEvent.fill(page.getByLabelText(/^Model$/i), 'gpt-4o');
		await userEvent.tab();

		await screen.rerender({
			node: ai2,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit
		});
		pendingCtx.resolve(READY_CTX);

		await expect.element(page.getByLabelText(/^Message$/i)).toHaveValue('Second');
		await new Promise((r) => setTimeout(r, 50));
		expect(onApplyEdit).not.toHaveBeenCalled();
	});

	it('aborts cleanly without calling onApplyEdit if readonly becomes true or component unmounts while resolveInScopeNames is pending', async () => {
		const { node: ai1, flowGraph } = await projectNode('ai-after-split');

		const pendingReadonly = createDeferred<BuildReplStepContextResult>();
		wasmState.buildReplStepContextOverride = () => pendingReadonly.promise;
		const onApplyReadonly = vi.fn(() => Promise.resolve(true));
		const screenReadonly = await render(AiAgentForm, {
			node: ai1,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit: onApplyReadonly
		});
		await userEvent.fill(page.getByLabelText(/^Model$/i), 'gpt-4o');
		await userEvent.tab();
		await screenReadonly.rerender({
			node: ai1,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: true,
			onApplyEdit: onApplyReadonly
		});
		pendingReadonly.resolve(READY_CTX);
		await expect.element(page.getByLabelText(/^Model$/i)).toBeDisabled();
		await new Promise((r) => setTimeout(r, 50));
		expect(onApplyReadonly).not.toHaveBeenCalled();
		await screenReadonly.unmount();

		const pendingUnmount = createDeferred<BuildReplStepContextResult>();
		wasmState.buildReplStepContextOverride = () => pendingUnmount.promise;
		const onApplyUnmount = vi.fn(() => Promise.resolve(true));
		const screenUnmount = await render(AiAgentForm, {
			node: ai1,
			flowGraph,
			lispSource: SPLIT_THEN_AI_SOURCE,
			readonly: false,
			onApplyEdit: onApplyUnmount
		});
		await userEvent.fill(page.getByLabelText(/^Model$/i), 'gpt-4o');
		await userEvent.tab();
		await screenUnmount.unmount();
		pendingUnmount.resolve(READY_CTX);
		await new Promise((r) => setTimeout(r, 50));
		expect(onApplyUnmount).not.toHaveBeenCalled();
	});
});
