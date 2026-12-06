import '../../routes/layout.css';
import { EditorView } from '@codemirror/view';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import {
	agentCapabilitiesPage,
	findAgent,
	listAgentsPage,
	searchCapabilities
} from '../../mocks/catalog';
import { evaluateOnMockEngine } from '../../mocks/evaluate-spy';
import { ApiRequestError, core } from '#lib/api/client.js';
import type { Page, ReplEvalRequest, RunDetail, RunStep, RunSummary } from '#lib/api/types.js';
import HelpersDrawer from './inspector/HelpersDrawer.svelte';
import NodeContextMenu from './inspector/NodeContextMenu.svelte';
import { LispStudioState } from './studio.svelte';
import StudioWorkspace from './StudioWorkspace.svelte';
import type { UiEdit, WasmAgentInfo } from './types';
import {
	ensureWasmLoaded,
	projectLispFlowGraph,
	setAgentCatalog,
	validateLispWorkflow
} from './wasm';

const TEST_AGENTS: WasmAgentInfo[] = [
	{
		id: 'http',
		name: 'HTTP',
		description: 'HTTP requests',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: [],
		capabilities: [
			{
				id: 'http-request',
				name: 'HTTP Request',
				description: 'Send HTTP request',
				inputType: 'HttpRequestInput',
				inputs: [{ name: 'url', type: 'string', required: true }],
				output: { type: 'object' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: false,
				trusted: false
			}
		]
	}
];

const SMOKE_SOURCE = `(ns spec.workspace-smoke
  (:require [runtara.core :as wf]
            [runtara.string :as str]))

(def config
  {:name "Workspace Smoke"
   :durable true
   :inputs {:orderId {:type :string :required true}
            :amount {:type :number :required true}}
   :variables {:taxRate {:type :number :value 0.1}}})

(defn- format-tag [order-id]
  (str/upper-case (str/trim order-id)))

(defn run [data {:keys [variables]}]
  (let [tag (format-tag (:orderId data))
        tax (* (:amount data) (:taxRate variables))
        total (+ (:amount data) tax)
        _ (wf/log :info (str "Order " tag " total=" total) {:id "log-total"})]
    {:tag tag :total total}))
`;

const PURE_EVAL_SOURCE = `(ns spec.workspace-pure-eval
  (:require [runtara.core :as wf]))

(def config
  {:name "Pure Eval"})

(defn run [data]
  (let [base 10
        doubled (* base 2)]
    (wf/log :info (str doubled) {:id "log-1"})))
`;

const SINGLE_EXPR_NO_WF = `(ns spec.single-expr
  (:require [runtara.string :as str]))

(def config
  {:name "Single Expr"})

(defn run [data]
  (str/trim (:name data "world")))
`;

const DATAFLOW_SOURCE = `(ns spec.dataflow-refactors
  (:require [runtara.core :as wf]))

(def config
  {:name "Dataflow Refactors"})

(defn run [data]
  (let [a 10
        b 20
        x (+ a b)
        y (* x 2)
        _ (wf/log :info (str y) {:id "log-y"})
        _ (wf/delay 50 {:id "delay-z"})]
    {:y y}))
`;

async function mountWorkspace(
	source: string,
	opts?: {
		readonly?: boolean;
		viewMode?: 'flow' | 'split' | 'code';
		/** Autosave delay; by default long enough not to fire during a test. */
		autosaveDelayMs?: number;
	}
) {
	const store = new LispStudioState();
	await store.initFromSource(source, null, {
		workflowId: 'wf_spec',
		workflowName: 'Spec Workflow',
		version: 1
	});
	store.autosaveDelayMs = opts?.autosaveDelayMs ?? 60_000;
	// Version 1 is live: the first save pins it and makes the draft (version 2).
	store.publishedVersion = 1;
	const screen = await render(StudioWorkspace, {
		store,
		readonly: opts?.readonly ?? false,
		...(opts?.viewMode ? { initialViewMode: opts.viewMode } : {})
	});
	screen.container.style.height = '820px';
	screen.container.style.width = '1280px';
	return { store, screen };
}

/** Open the header's ⋯ menu. */
async function openMore() {
	await userEvent.click(page.getByTestId('studio-more'));
	await expect.element(page.getByTestId('studio-more-menu')).toBeVisible();
	return page.getByTestId('studio-more-menu');
}

/** Pick a view from the ⋯ menu. */
async function pickView(name: 'Flow' | 'Split' | 'Code') {
	const menu = await openMore();
	await userEvent.click(menu.getByRole('menuitemradio', { name }));
}

/** The panel's heading: the selected step's name in words. */
function panelHeading(): string {
	return document.querySelector('[data-testid="inspector-heading"] h2')?.textContent ?? '';
}

/** The on-screen box of the first occurrence of `text` inside `el`. */
function textRect(el: HTMLElement, text: string): DOMRect {
	const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const at = node.textContent?.indexOf(text) ?? -1;
		if (at >= 0) {
			const range = document.createRange();
			range.setStart(node, at);
			range.setEnd(node, at + text.length);
			return range.getBoundingClientRect();
		}
	}
	throw new Error(`"${text}" not found`);
}

/** Open the panel's collapsed "More" section. */
async function openPanelMore() {
	const inspector = page.getByTestId('studio-inspector');
	await userEvent.click(inspector.getByTestId('inspector-more').getByRole('button').first());
	return inspector;
}

function runsPage(content: RunSummary[]): Page<RunSummary> {
	return {
		content,
		number: 0,
		size: 20,
		totalElements: content.length,
		totalPages: 1,
		first: true,
		last: true,
		numberOfElements: content.length
	};
}

/** The test runner's default viewport (vitest browser mode). */
const DEFAULT_VIEWPORT = { width: 414, height: 896 };

/** Open the step picker from the first edge "+" (shown on hover, always clickable). */
async function openPicker(container: HTMLElement) {
	await expect
		.poll(() =>
			container.querySelector('[data-testid="studio-edge-plus"] button[aria-label="Insert step"]')
		)
		.not.toBeNull();
	const btn = container.querySelector(
		'[data-testid="studio-edge-plus"] button[aria-label="Insert step"]'
	) as HTMLButtonElement;
	btn.click();
	const dialog = page.getByRole('dialog', { name: 'Add step' });
	await expect.element(dialog).toBeVisible();
	return dialog;
}

/** Open the header's problems list. */
async function openProblems() {
	await userEvent.click(page.getByTestId('studio-problems'));
	await expect.element(page.getByTestId('studio-validation-errors')).toBeVisible();
}

describe('StudioWorkspace.svelte (Chromium browser)', () => {
	beforeAll(async () => {
		await ensureWasmLoaded();
		await setAgentCatalog(TEST_AGENTS);
	});

	beforeEach(async () => {
		// The workspace is laid out at 1280×820; give it a viewport that size so the panel, the
		// code pane and popovers placed next to the canvas "+" are on screen.
		await page.viewport(1280, 900);
		// The agent catalog's summaries, from the test agents, as the server answers them.
		vi.spyOn(core, 'searchCapabilities').mockImplementation((q = {}) =>
			Promise.resolve(searchCapabilities(TEST_AGENTS, q))
		);
		vi.spyOn(core, 'agentsPage').mockImplementation((q = {}) =>
			Promise.resolve(listAgentsPage(TEST_AGENTS, q))
		);
		vi.spyOn(core, 'agentCapabilities').mockImplementation((id, q = {}) => {
			const agent = findAgent(TEST_AGENTS, id);
			return agent
				? Promise.resolve(agentCapabilitiesPage(agent, q))
				: Promise.reject(new Error('no such agent'));
		});
		// The draft saves itself (and on unmount); keep those writes off the network.
		vi.spyOn(core, 'saveWorkflowSource').mockResolvedValue({
			version: 2,
			createdVersion: true,
			checksum: 'sum-2',
			warnings: [],
			saved: true
		});
		vi.spyOn(core, 'setCurrentVersion').mockResolvedValue(undefined);
		vi.spyOn(core, 'workflowSource').mockRejectedValue(
			new ApiRequestError(404, 'not_found', 'No source')
		);
		// The run picker lists this workflow's runs; none unless a test says otherwise.
		vi.spyOn(core, 'runs').mockResolvedValue({ data: runsPage([]), cursor: '1' });
		// Previews and REPL locals are evaluated on the engine: answer as the mock engine does.
		evaluateOnMockEngine();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		await page.viewport(DEFAULT_VIEWPORT.width, DEFAULT_VIEWPORT.height);
	});

	it('Test run asks for a label on a records workflow, required when every run needs one (16)', async () => {
		const source = `(ns spec.records-run
  (:require [runtara.core :as wf]))

(def config
  {:name "Records Run"
   :label-concurrency :queue
   :label-required true})

(defn run [data]
  {:ok true})
`;
		const exec = vi
			.spyOn(core, 'executeWorkflow')
			.mockResolvedValue({ instanceId: 'run_new', status: 'queued' });
		vi.spyOn(core, 'runs').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 20,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const { screen } = await mountWorkspace(source);
		await screen.getByRole('button', { name: 'Test run' }).click();
		const dialog = page.getByTestId('studio-run-dialog');
		await expect.element(dialog).toBeVisible();
		const field = dialog.getByLabelText(/^Label/);
		await expect.element(field).toHaveAttribute('required');
		await expect
			.element(dialog.getByTestId('run-label-field'))
			.toMatchTextContent('This workflow needs a label: a start without one is turned away.');

		await dialog.getByRole('button', { name: 'Run' }).click();
		await expect.element(dialog.getByRole('alert')).toHaveTextContent('Give the run a label.');
		expect(exec).not.toHaveBeenCalled();

		await field.fill('  order-4711 ');
		await dialog.getByRole('button', { name: 'Run' }).click();
		await expect.poll(() => exec.mock.calls.length).toBe(1);
		expect(exec.mock.calls[0][1]).toMatchObject({ runLabel: 'order-4711' });
		await screen.unmount();
	});

	it('defaults Show bindings to true and switches Flow | Split | Code modes cleanly', async () => {
		const { screen } = await mountWorkspace(SMOKE_SOURCE);

		const menu = await openMore();
		await expect
			.element(menu.getByRole('menuitemcheckbox', { name: /Show bindings/i }))
			.toHaveAttribute('aria-checked', 'true');
		await userEvent.keyboard('{Escape}');
		await expect
			.poll(() => screen.container.querySelectorAll('[data-testid="studio-node-binding"]').length)
			.toBeGreaterThanOrEqual(3);

		// Flow mode hides code pane
		await pickView('Flow');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-code-pane"]'))
			.toBeNull();
		expect(screen.container.querySelector('[data-testid="studio-canvas"]')).not.toBeNull();

		// Code mode hides canvas
		await pickView('Code');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-canvas"]'))
			.toBeNull();
		expect(screen.container.querySelector('[data-testid="studio-code-pane"]')).not.toBeNull();

		// Split mode shows both
		await pickView('Split');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-canvas"]'))
			.not.toBeNull();
		expect(screen.container.querySelector('[data-testid="studio-code-pane"]')).not.toBeNull();
	});

	it('syncs canvas <-> CodeMirror selection and shows paused banner on syntax error', async () => {
		const { store, screen } = await mountWorkspace(SMOKE_SOURCE, { viewMode: 'split' });

		// Click canvas node -> highlights span in CM6
		const logNode = screen.container.querySelector('[data-node-id="log-total"]') as HTMLElement;
		expect(logNode).not.toBeNull();
		logNode.click();

		await expect
			.poll(() => screen.container.querySelector('[data-active-span="true"]')?.textContent ?? '')
			.toContain('log-total');

		// Click different CM6 line -> updates Inspector selection
		const taxLine = [...screen.container.querySelectorAll<HTMLElement>('.cm-line')].find((l) =>
			l.textContent?.includes('(* (:amount data) (:taxRate variables))')
		);
		expect(taxLine).toBeDefined();
		const lineBox = taxLine!.getBoundingClientRect();
		const textBox = textRect(taxLine!, ':amount');
		await userEvent.click(taxLine!, {
			position: { x: textBox.left - lineBox.left + 2, y: lineBox.height / 2 }
		});
		await expect.poll(() => store.selectedNodeId).toBe('tax');
		await expect.poll(panelHeading).toBe('Tax');

		// Syntax error resilience -> paused banner + diagnostic bar
		await store.setSource('(ns broken\n(defn run [data] (wf/log :info "unclosed"');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-syntax-paused-banner"]'))
			.not.toBeNull();
		expect(screen.container.querySelector('[data-node-id="log-total"]')).not.toBeNull();
		await openProblems();
		expect(
			screen.container.querySelectorAll(
				'[data-testid="studio-validation-errors"] [data-diagnostic-code]'
			).length
		).toBeGreaterThan(0);

		// Recovery dismisses banner and the problems count
		await store.setSource(SMOKE_SOURCE);
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-syntax-paused-banner"]'))
			.toBeNull();
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-problems"]'))
			.toBeNull();
	});

	it('inserts steps via StepPickerDialog with auto-let wrap, ensureRequires, and invalid input guard', async () => {
		const { store, screen } = await mountWorkspace(SINGLE_EXPR_NO_WF);
		expect(store.lispSource).not.toContain('(let [');

		// Open StepPicker from first edge +
		const dialog = await openPicker(screen.container);

		// Invalid value name keeps dialog open with role="alert"
		await userEvent.click(dialog.getByRole('option', { name: 'Value', exact: true }));
		await userEvent.fill(dialog.getByLabelText('Value', { exact: true }), '1');
		await userEvent.fill(dialog.getByLabelText('Name (optional)'), '123 bad');
		await userEvent.click(dialog.getByRole('button', { name: 'Add step' }));
		await expect.element(dialog.getByRole('alert')).toBeVisible();
		await expect.element(dialog).toBeVisible();
		expect(store.lispSource).not.toContain('123 bad');

		// Now insert wf/delay -> auto-wraps single expr in (let [...]) and adds [runtara.core :as wf]
		await userEvent.click(dialog.getByRole('button', { name: 'Back', exact: true }));
		await userEvent.click(dialog.getByRole('option', { name: 'Wait for a while' }));
		await userEvent.fill(dialog.getByLabelText(/How long/i), '500');
		await userEvent.click(dialog.getByRole('button', { name: 'Add step' }));
		await expect.element(dialog).not.toBeInTheDocument();

		expect(store.lispSource).toContain('[runtara.core :as wf]');
		expect(store.lispSource).toContain('(let [');
		expect(store.lispSource).toContain('wf/delay');
	});

	it('supports Inspector edits (wf/log, pure-eval preview, Start config, HelpersDrawer, lineage)', async () => {
		const { store, screen } = await mountWorkspace(PURE_EVAL_SOURCE);

		// 1. BindingInspectorForm live pure-eval preview: 10 * 2 = 20 -> (+ base 5) = 15
		store.selectedNodeId = 'doubled';
		const preview = page.getByTestId('inspector-pure-eval-preview');
		await expect.element(preview).toHaveTextContent('20');

		// Edits apply on blur (Tab) — no Apply button.
		const exprInput = page.getByTestId('studio-inspector').getByLabelText('How it is worked out');
		await userEvent.fill(exprInput, '(+ base 5)');
		await userEvent.tab();

		await expect.element(preview).toHaveTextContent('15');
		expect(store.lispSource).toContain('(+ base 5)');

		// 2. Edit wf/log message + breakpoint (keep reference to doubled for lineage)
		store.selectedNodeId = 'log-1';
		const msgInput = page
			.getByTestId('studio-inspector')
			.getByLabelText('Message', { exact: true });
		await userEvent.fill(msgInput, '(str "Updated " doubled)');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain('(str "Updated " doubled)');
		await openPanelMore();
		await userEvent.click(
			page
				.getByTestId('studio-inspector')
				.getByRole('switch', { name: 'Pause here when debugging' })
		);
		await expect.poll(() => store.lispSource).toContain(':breakpoint true');

		// 3. Lineage chip click navigates selection
		await expect
			.poll(() =>
				screen.container.querySelector(
					'[data-testid="inspector-lineage-chip"][data-lineage-direction="producer"]'
				)
			)
			.not.toBeNull();
		const chip = screen.container.querySelector(
			'[data-testid="inspector-lineage-chip"][data-lineage-direction="producer"]'
		) as HTMLButtonElement;
		const targetNodeId = chip.getAttribute('data-target-node-id');
		chip.click();
		expect(store.selectedNodeId).toBe(targetNodeId);

		// 4. Start workflow config + variable + HelpersDrawer duplicate guard
		await store.initFromSource(SMOKE_SOURCE);
		store.selectedNodeId = 'start';
		await openPanelMore();
		const durableSwitch = page
			.getByTestId('studio-inspector')
			.getByRole('switch', { name: 'Keep progress if the server restarts' });
		await userEvent.click(durableSwitch);
		await expect.poll(() => store.lispSource).toMatch(/:durable\s+false/);
		const taxRateInput = page
			.getByTestId('studio-inspector')
			.getByRole('textbox', { name: /^taxRate\b/ });
		await userEvent.fill(taxRateInput, '0.25');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain('0.25');
		expect(store.lispSource).toMatch(/:durable\s+false/);

		// HelpersDrawer: duplicate name rejected, new helper accepted
		const moreMenu = await openMore();
		await userEvent.click(moreMenu.getByRole('menuitem', { name: 'Helpers' }));
		const drawer = page.getByTestId('studio-helpers-drawer');
		await expect.element(drawer).toBeVisible();

		await userEvent.fill(drawer.getByLabelText(/^Name$/i), 'format-tag');
		await userEvent.fill(drawer.getByLabelText(/Params/i), '[x]');
		await userEvent.fill(drawer.getByLabelText(/Body/i), 'x');
		await userEvent.click(drawer.getByRole('button', { name: /^Save$/i }));
		await expect.element(drawer.getByRole('alert')).toBeVisible();

		await userEvent.fill(drawer.getByLabelText(/^Name$/i), 'apply-discount');
		await userEvent.fill(drawer.getByLabelText(/Params/i), '[amount rate]');
		await userEvent.fill(drawer.getByLabelText(/Body/i), '(* amount (- 1 rate))');
		await userEvent.click(drawer.getByRole('button', { name: /^Save$/i }));
		await expect.poll(() => store.lispSource).toContain('(defn- apply-discount');
	});

	it('performs context menu refactors, downstream consumer alertdialog, and undo/redo', async () => {
		const { store, screen } = await mountWorkspace(DATAFLOW_SOURCE);

		// Open context menu on log-y and Wrap in parallel, then Add branch, then Unwrap
		const logNode = screen.container.querySelector('[data-node-id="log-y"]') as HTMLElement;
		logNode.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		const menu = page.getByTestId('studio-node-context-menu');
		await expect.element(menu).toBeVisible();
		await userEvent.click(menu.getByRole('menuitem', { name: 'Run at the same time' }));
		await expect.poll(() => store.lispSource).toContain('(future');

		// Add branch on parallel container, then Unwrap
		const parContainer = screen.container.querySelector(
			'[data-testid="studio-node-container"]'
		) as HTMLElement;
		expect(parContainer).not.toBeNull();
		parContainer.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		await userEvent.click(menu.getByRole('menuitem', { name: 'Add another branch' }));
		await expect.poll(() => store.lispSource).toContain(':branch-3');

		// Undo restores original
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		expect(store.lispSource).not.toContain('(future');

		// Wrap in if + Unwrap
		const logNode2 = screen.container.querySelector('[data-node-id="log-y"]') as HTMLElement;
		logNode2.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		await userEvent.click(menu.getByRole('menuitem', { name: 'Put inside Yes / no' }));
		await expect.poll(() => store.lispSource).toContain('(if ');
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		expect(store.lispSource).not.toContain('(if ');

		// Move up on independent delay-z above log-y
		const delayNode = screen.container.querySelector('[data-node-id="delay-z"]') as HTMLElement;
		delayNode.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		await userEvent.click(menu.getByRole('menuitem', { name: 'Move up' }));
		await expect
			.poll(() => store.lispSource.indexOf('delay-z') < store.lispSource.indexOf('log-y'))
			.toBe(true);
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));

		// Delete producer binding 'x' -> triggers alertdialog listing downstream consumer 'y'
		const xNode = screen.container.querySelector('[data-node-id="x"]') as HTMLElement;
		xNode.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		await userEvent.click(menu.getByRole('menuitem', { name: 'Remove', exact: true }));

		const alertDlg = page.getByRole('alertdialog');
		await expect.element(alertDlg).toBeVisible();
		expect(alertDlg.element().textContent).toMatch(/\by\b/);
		await userEvent.click(alertDlg.getByRole('button', { name: 'Cancel' }));
		expect(store.lispSource).toContain('(+ a b)');

		// Delete again and Confirm
		xNode.dispatchEvent(
			new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 120 })
		);
		await userEvent.click(menu.getByRole('menuitem', { name: 'Remove', exact: true }));
		await userEvent.click(page.getByRole('alertdialog').getByRole('button', { name: 'Confirm' }));
		await expect.poll(() => store.lispSource).not.toContain('x (+ a b)');
	});

	it('enforces readonly RBAC guard by disabling mutation actions', async () => {
		const { screen } = await mountWorkspace(SMOKE_SOURCE, { readonly: true });

		await expect.element(page.getByRole('button', { name: /^Publish$/i })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: /^Undo$/i })).toBeDisabled();
		await expect.element(page.getByRole('button', { name: /^Redo$/i })).toBeDisabled();
		expect(page.getByRole('button', { name: /Discard draft/i }).elements()).toHaveLength(0);
		const menu = await openMore();
		await expect.element(menu.getByRole('menuitem', { name: /^Format$/i })).toBeDisabled();
		await userEvent.keyboard('{Escape}');

		// The canvas is drawn, with no + to insert a step.
		await expect
			.poll(() => screen.container.querySelectorAll('[data-testid="studio-edge-plus"]').length)
			.toBeGreaterThan(0);
		expect(
			screen.container.querySelectorAll(
				'[data-testid="studio-edge-plus"] button[aria-label*="Insert step"]'
			)
		).toHaveLength(0);
	});

	it('regression: edits <input type="number"> fields in ControlStepForm & WorkflowConfigForm without crash', async () => {
		const whileSource = `(ns spec.while-num
  (:require [runtara.core :as wf]))

(def config {:name "While Num"})

(defn run [data]
  (let [loop-res ^{:id "loop-1"} (loop [prev nil idx 0] (if (and (< idx 3) (< idx 3)) (recur (wf/delay 50 {:id "loop-delay-1"}) (inc idx)) prev))]
    loop-res))
`;
		const { store } = await mountWorkspace(whileSource);

		// ControlStepForm: a loop's time limit (its bindings and recur are edited in the code)
		store.selectedNodeId = 'loop-1';
		const loopInspector = page.getByTestId('studio-inspector');
		await expect.element(loopInspector.getByTestId('loop-bindings')).toBeVisible();
		await userEvent.click(
			loopInspector.getByTestId('inspector-if-it-fails').getByRole('button').first()
		);
		const loopLimit = loopInspector.getByLabelText('Time limit', { exact: true });
		await userEvent.fill(loopLimit, '30');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toMatch(/:timeout-ms\s+30000/);

		// WorkflowConfigForm: run time limit (30 seconds = 30000 ms) & empty rate budget & default string variable type
		store.selectedNodeId = 'start';
		const inspector = page.getByTestId('studio-inspector');
		const execTimeoutInput = inspector.getByLabelText('Time limit for a run', { exact: true });
		await expect.element(execTimeoutInput).toBeVisible();
		await expect
			.element(inspector.getByLabelText('Time limit for a run unit'))
			.toHaveValue('seconds');
		await userEvent.fill(execTimeoutInput, '30');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(':execution-timeout-ms 30000');

		await openPanelMore();
		const rateLimitInput = inspector.getByLabelText('Longest wait when an app is busy', {
			exact: true
		});
		await userEvent.clear(rateLimitInput);
		await userEvent.tab();
		expect(store.lispSource).toContain(':execution-timeout-ms 30000');
		expect(store.lispSource).not.toContain(':rate-limit-budget-ms 0');

		// Default newVarType is 'string' so 'DACH' produces 0 diagnostics
		await userEvent.click(inspector.getByRole('button', { name: '+ Add a setting' }));
		await userEvent.fill(inspector.getByLabelText('Setting name'), 'regionCode');
		await userEvent.fill(inspector.getByLabelText('Value', { exact: true }), 'DACH');
		await userEvent.click(inspector.getByRole('button', { name: 'Add setting' }));
		await expect.poll(() => store.lispSource).toContain('regionCode');
		expect(store.hasErrorDiagnostics).toBe(false);
	});

	it('regression: AgentStepForm preserves capability :url across async catalog load and syncs all detail fields on Undo', async () => {
		const agentSource = `(ns spec.agent-preserve
  (:require [runtara.core :as wf]
            [http :as http]))

(def config {:name "Agent Preserve"})

(defn run [data]
  (let [res (http/http-request {:url "https://example.com"} {:id "req-1" :max-retries 2})]
    res))
`;
		const { store } = await mountWorkspace(agentSource);

		store.selectedNodeId = 'req-1';
		const inspector = page.getByTestId('studio-inspector');
		const urlInput = inspector.getByLabelText(/^url/i);
		await expect.element(urlInput).toHaveValue('"https://example.com"');

		await openPanelMore();
		await userEvent.click(inspector.getByRole('switch', { name: 'Pause here when debugging' }));

		await expect.poll(() => store.lispSource).toContain(':breakpoint true');
		expect(store.lispSource).toContain(':url "https://example.com"');
		await expect.element(urlInput).toHaveValue('"https://example.com"');

		// Edit retries ("Tries again" in "If it fails") and Undo verifies full lastNodeKey refresh
		await userEvent.click(
			inspector.getByTestId('inspector-if-it-fails').getByRole('button').first()
		);
		const retriesInput = inspector.getByLabelText('Tries again');
		await expect.element(retriesInput).toHaveValue('2');
		await userEvent.fill(retriesInput, '5');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(':max-retries 5');

		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		await expect.poll(() => store.lispSource).toContain(':max-retries 2');
		await expect.element(retriesInput).toHaveValue('2');
		expect(store.lispSource).toContain(':breakpoint true');
	});

	it('regression: StepPickerDialog inserts Embed workflow, Delay, and While cleanly with zero L015/L032 errors', async () => {
		const { store, screen } = await mountWorkspace(SINGLE_EXPR_NO_WF);

		// Required fields start empty: "Add step" stays disabled until they are filled.
		const addStep = async (option: string, field: string | RegExp, value: string) => {
			const dialog = await openPicker(screen.container);
			await userEvent.click(dialog.getByRole('option', { name: option, exact: true }));
			const input = dialog.getByLabelText(field);
			await expect.element(input).toHaveValue('');
			await expect.element(dialog.getByRole('button', { name: 'Add step' })).toBeDisabled();
			await userEvent.fill(input, value);
			await userEvent.click(dialog.getByRole('button', { name: 'Add step' }));
			await expect.element(dialog).not.toBeInTheDocument();
		};

		// 1. Run another workflow
		await addStep('Run another workflow', 'Workflow to run', 'child-workflow');
		expect(store.lispSource).toContain('[workflow.child-workflow :as child-workflow]');
		expect(store.lispSource).toContain('(child-workflow/run {})');
		expect(store.hasErrorDiagnostics).toBe(false);

		// 2. Wait for a while (auto-generates :id "delay-1")
		await addStep('Wait for a while', /How long/, '500');
		expect(store.lispSource).toContain(':id "delay-1"');
		expect(store.hasErrorDiagnostics).toBe(false);

		// 3. Repeat (auto-generates inner :id "loop-delay-1")
		await addStep('Repeat', 'Keep repeating while', '(< idx 3)');
		expect(store.lispSource).toContain(':id "loop-delay-1"');
		expect(store.hasErrorDiagnostics).toBe(false);
	});

	it('regression: AiAgentForm refreshes all fields on Undo, preserves tools/mcp/output-schema, and quotes bare :model IDs', async () => {
		const aiSource = `(ns spec.ai-undo
  (:require [runtara.core :as wf]))

(def config {:name "AI Undo"})

(defn run [data]
  (let [ai-res (wf/ai-agent {:model "gpt-4o-mini"
                             :system "Assist"
                             :user "Analyze"
                             :temperature 0.2
                             :mcp {:docs {:connection "conn-docs"}}
                             :tools {:lookup {:tool-type :agent
                                              :agent-id "http"
                                              :capability-id "http-request"}}
                             :output-schema {:summary {:type :string :required true}}}
                            {:id "ai-1"})]
    ai-res))
`;
		const { store } = await mountWorkspace(aiSource);
		store.selectedNodeId = 'ai-1';

		const inspector = page.getByTestId('studio-inspector');

		// The model shows without quotes; a bare model ID 'gpt-4o' is quoted cleanly without L031
		const modelInput = inspector.getByLabelText('Model', { exact: true });
		await expect.element(modelInput).toHaveValue('gpt-4o-mini');
		await userEvent.fill(modelInput, 'gpt-4o');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(':model "gpt-4o"');

		// Temperature lives in "More"
		await openPanelMore();
		const tempInput = inspector.getByLabelText('Temperature');
		await expect.element(tempInput).toHaveValue('0.2');
		await userEvent.fill(tempInput, '0.7');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(':temperature 0.7');
		expect(store.lispSource).toContain(':model "gpt-4o"');
		expect(store.lispSource).toContain(':tools');
		expect(store.lispSource).toContain(':mcp');
		expect(store.lispSource).toContain(':output-schema');
		expect(store.hasErrorDiagnostics).toBe(false);

		// Undo reverts temperature, then model, and AiAgentForm refreshes both inputs
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		await expect.poll(() => store.lispSource).toContain(':temperature 0.2');
		await expect.element(tempInput).toHaveValue('0.2');
		await userEvent.click(page.getByRole('button', { name: 'Undo' }));
		await expect.poll(() => store.lispSource).toContain(':model "gpt-4o-mini"');
		await expect.element(modelInput).toHaveValue('gpt-4o-mini');
		expect(store.lispSource).toContain(':tools');
		expect(store.lispSource).toContain(':mcp');
		expect(store.lispSource).toContain(':output-schema');
	});

	it('regression: ControlStepForm + Add branch avoids L012 collision on non-contiguous branches', async () => {
		const parSource = `(ns spec.par-branches
  (:require [runtara.core :as wf]))

(def config {:name "Par Branches"})

(defn run [data]
  (let [par (let [branch-1 (future (wf/log :info "1" {:id "log-1"})) branch-3 (future (wf/log :info "3" {:id "log-3"}))] {:branch-1 @branch-1 :branch-3 @branch-3})]
    par))
`;
		const { store } = await mountWorkspace(parSource);
		store.selectedNodeId = 'par';

		const addBranchBtn = page
			.getByTestId('studio-inspector')
			.getByRole('button', { name: /\+ Add branch/i });
		await expect.element(addBranchBtn).toBeVisible();
		await userEvent.click(addBranchBtn);

		await expect.poll(() => store.lispSource).toContain(':branch-4');
		expect(store.lastError).toBeNull();
		expect(store.hasErrorDiagnostics).toBe(false);
	});

	it('regression: clicking a diagnostic in Flow mode switches to Split and focuses CodeMirror span', async () => {
		const diagSource = `(ns spec.diag-jump
  (:require [runtara.core :as wf]))

(def config {:name "Diag Jump"})

(defn run [data]
  (let [bad-val (+ missing-var 1)]
    (wf/log :info (str bad-val) {:id "log-1"})))
`;
		const { store, screen } = await mountWorkspace(diagSource);
		await pickView('Flow');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-code-pane"]'))
			.toBeNull();
		await openProblems();
		// Wide enough to read: never squeezed to the width of the header's button.
		const popover = page.getByTestId('studio-validation-errors').element();
		expect(popover.getBoundingClientRect().width).toBeGreaterThan(280);

		const diagBtn = screen.container.querySelector(
			'[data-testid="studio-validation-errors"] [data-diagnostic-code]'
		) as HTMLButtonElement;
		expect(diagBtn).not.toBeNull();
		expect(diagBtn.textContent).toMatch(/Line \d+, column \d+/);
		diagBtn.click();

		await expect.poll(() => store.viewMode).toBe('split');
		await expect
			.poll(() => screen.container.querySelector('[data-testid="studio-code-pane"]'))
			.not.toBeNull();
		await expect
			.poll(() => screen.container.querySelector('[data-active-span="true"]')?.textContent ?? '')
			.toContain('missing-var');
	});

	it('regression: AiAgentForm preserves in-scope let binding symbol in :model when Show bindings is OFF', async () => {
		const aiCollapsedSource = `(ns spec.ai-collapsed-bindings
  (:require [runtara.core :as wf]))

(def config {:name "AI Collapsed Bindings"})

(defn run [data]
  (let [modelName "gpt-4o"
        ai-res (wf/ai-agent {:model "gpt-4o-mini"
                             :system "Assist"
                             :user "Analyze"}
                            {:id "ai-1"})]
    ai-res))
`;
		const { store } = await mountWorkspace(aiCollapsedSource);
		await store.toggleShowBindings(false);
		expect(store.flowGraph?.nodes.some((n) => n.id === 'modelName')).toBe(false);

		store.selectedNodeId = 'ai-1';
		const modelInput = page
			.getByTestId('studio-inspector')
			.getByLabelText('Model', { exact: true });
		await expect.element(modelInput).toBeVisible();
		await userEvent.fill(modelInput, 'modelName');
		await userEvent.tab();

		await expect.poll(() => store.lispSource).toContain(':model modelName');
		expect(store.lispSource).not.toContain(':model "modelName"');
		expect(store.hasErrorDiagnostics).toBe(false);

		// Unknown bare model IDs still get quoted even with Show bindings OFF
		await userEvent.fill(modelInput, 'gpt-4o');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(':model "gpt-4o"');
		expect(store.hasErrorDiagnostics).toBe(false);
	});

	it('regression: AiAgentForm does not leak sibling branch bindings into :model while preserving outer bindings', async () => {
		const branchSource = `(ns spec.ai-branch-scope
  (:require [runtara.core :as wf]))

(def config {:name "AI Branch Scope"})

(defn run [data]
  (let [outerModel "gpt-4.1"
        res (if (:flag data)
              (let [thenModel "gpt-4o"
                    _ (wf/log :info thenModel {:id "log-then"})]
                thenModel)
              (wf/ai-agent {:model "gpt-4o-mini"
                            :system "Assist"
                            :user "Analyze"}
                           {:id "ai-else"}))]
    res))
`;
		const { store } = await mountWorkspace(branchSource);
		await store.toggleShowBindings(false);
		store.selectedNodeId = 'ai-else';

		const modelInput = page
			.getByTestId('studio-inspector')
			.getByLabelText('Model', { exact: true });
		await expect.element(modelInput).toBeVisible();

		// Sibling :then branch binding `thenModel` is NOT in scope in :else -> must be quoted
		await userEvent.fill(modelInput, 'thenModel');
		await userEvent.tab();

		await expect.poll(() => store.lispSource).toContain(':model "thenModel"');
		expect(store.hasErrorDiagnostics).toBe(false);

		// Enclosing outer binding `outerModel` IS in scope in :else -> remains unquoted symbol
		await userEvent.fill(modelInput, 'outerModel');
		await userEvent.tab();

		await expect.poll(() => store.lispSource).toContain(':model outerModel');
		expect(store.lispSource).not.toContain(':model "outerModel"');
		expect(store.hasErrorDiagnostics).toBe(false);
	});

	it('opens REPL drawer, shows a runId in A run (read-only panel, Replay), Steps leaves it, and degrades on 404', async () => {
		const capturedRequests: ReplEvalRequest[] = [];
		vi.spyOn(core, 'replEval').mockImplementation((req) => {
			capturedRequests.push(req);
			return Promise.resolve({
				success: true,
				value: 42,
				state: req.state ?? {},
				trace: [{ kind: 'eval', stepId: 'repl', message: 'ok' }],
				compileMs: 2,
				execMs: 1,
				stdlibMode: 'linked'
			});
		});

		const runDetail: RunDetail = {
			id: 'run_ws_1',
			workflowId: 'wf_spec',
			workflowName: 'Workspace Smoke',
			spaceId: 'sp_1',
			spacePath: 'Ops',
			startedBy: 'Manual',
			startedByAt: 'Manual · 10:00',
			startedAt: '2026-11-28T00:00:00Z',
			durationMs: 25,
			status: 'completed',
			statusText: 'Finished',
			decisionId: null,
			runLabel: null,
			version: 1,
			inputs: {
				data: { orderId: 'ord-77', amount: 200 },
				variables: { taxRate: 0.1 }
			},
			state: { stage: 'processed' },
			stateUpdatedAt: null,
			failedStep: null,
			retriedAt: null,
			retriedFromStep: null,
			parentInstanceId: null,
			executionPhase: null,
			terminationType: null,
			suspensionReason: null,
			queueDurationSeconds: 0,
			processingOverheadSeconds: 0,
			maxMemoryMb: 32,
			guestOutput: null
		};
		const runSteps: RunStep[] = [
			{
				stepId: 'log-total',
				number: 1,
				stepName: 'log-total',
				stepType: 'Log',
				kindLabel: 'Log',
				named: true,
				continuationOf: null,
				status: 'completed',
				startedAt: '2026-11-28T00:00:00Z',
				durationMs: 15,
				inputs: { level: 'info', message: 'Order ORD-77 total=220' },
				outputs: { logged: true },
				error: null,
				connection: null,
				attempts: []
			}
		];

		vi.spyOn(core, 'run').mockResolvedValue({ data: runDetail, cursor: '1' });
		vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 1,
				instanceId: 'run_ws_1',
				workflowId: 'wf_spec',
				limit: 100,
				offset: 0,
				totalCount: 1,
				steps: runSteps
			},
			cursor: '1'
		});

		const store = new LispStudioState();
		await store.initFromSource(SMOKE_SOURCE, null, {
			workflowId: 'wf_spec',
			workflowName: 'Workspace Smoke',
			version: 1
		});
		const onExitRun = vi.fn();

		const screen = await render(StudioWorkspace, {
			store,
			runId: 'run_ws_1',
			onExitRun
		});
		screen.container.style.height = '820px';
		screen.container.style.width = '1280px';

		// Wait for run overlay badges
		await expect
			.poll(() => screen.container.querySelectorAll('[data-testid="studio-node-run-badge"]').length)
			.toBe(1);

		// A run on the canvas: the header names it by who started it, never by its id.
		await expect
			.poll(() => page.getByTestId('studio-run-picker-button').element().textContent ?? '')
			.toMatch(/Finished\s*·\s*.*started by hand/);
		expect(page.getByTestId('studio-toolbar').element().textContent).not.toContain('run_ws_1');
		expect(screen.container.textContent).not.toContain('Run overlay');

		// Select the badged node: the panel is read-only and shows what it got in this run.
		store.selectedNodeId = 'log-total';
		const inspector = page.getByTestId('studio-inspector');
		await expect.poll(panelHeading).toBe('Log total');
		await expect
			.poll(() => document.querySelector('[data-testid="inspector-run-line"]')?.textContent ?? '')
			.toMatch(/Finished · 15\s*ms · in this run/);
		const panelText = (testid: string) =>
			document.querySelector(`[data-testid="${testid}"]`)?.textContent ?? '';
		await expect.poll(() => panelText('inspector-run-got')).toContain('Order ORD-77 total=220');
		expect(panelText('inspector-run-returned')).toMatch(/logged\s*true/);
		await expect
			.element(inspector.getByTestId('inspector-open-run'))
			.toHaveAttribute('href', '/runs/run_ws_1');

		// Try again with this run's values (replay from here)
		await userEvent.click(inspector.getByTestId('inspector-replay-step'));
		await expect.poll(() => capturedRequests.length).toBe(1);
		expect(capturedRequests[0].state).toEqual({ stage: 'processed' });
		expect(capturedRequests[0].locals?.tag).toBe('ORD-77');
		expect(capturedRequests[0].locals?.total).toBe(220);
		await expect.element(page.getByTestId('studio-repl-drawer')).toBeVisible();

		// Steps leaves the run: badges go, the callback fires, the panel edits again.
		await userEvent.click(page.getByRole('radio', { name: 'Steps' }));
		expect(onExitRun).toHaveBeenCalledTimes(1);
		await expect
			.poll(() => screen.container.querySelectorAll('[data-testid="studio-node-run-badge"]').length)
			.toBe(0);

		// More → Try this step
		await openPanelMore();
		await userEvent.click(inspector.getByTestId('inspector-try-step'));
		await expect.poll(() => capturedRequests.length).toBe(2);
		await expect.element(page.getByTestId('repl-stdlib-badge')).toHaveTextContent('linked');
		expect(capturedRequests[1].helpers?.some((h) => h.includes('format-tag'))).toBe(true);
		await screen.unmount();

		// Non-existent runId degrades cleanly with 0 badges
		vi.spyOn(core, 'run').mockRejectedValueOnce(
			new ApiRequestError(404, 'not_found', 'Missing run')
		);
		const missingScreen = await render(StudioWorkspace, {
			store,
			runId: 'run_missing_999'
		});
		await expect.element(missingScreen.getByTestId('studio-canvas')).toBeVisible();
		await expect
			.element(missingScreen.getByTestId('studio-run-picker-button'))
			.toHaveTextContent('Run not found');
		expect(
			missingScreen.container.querySelectorAll('[data-testid="studio-node-run-badge"]')
		).toHaveLength(0);
		await missingScreen.unmount();
	});

	it('regression (Findings 1 & 2): NodeContextMenu Wrap in while / Wrap in split emit valid L031/L032-free workflows on both let-bound and bare root steps', async () => {
		const letBoundSource = `(ns spec.wrap-let
  (:require [runtara.core :as wf]))

(def config {:name "Wrap Let" :durable true})

(defn run [data]
  (let [log-a (wf/log :info "hello" {:id "log-a"})]
    log-a))`;

		const unboundRootSource = `(ns spec.wrap-root
  (:require [runtara.core :as wf]))

(def config {:name "Wrap Root" :durable true})

(defn run [data]
  (wf/log :info "only" {:id "log-only"}))`;

		// 1. let-bound step -> Wrap in while
		const letStore = new LispStudioState();
		await letStore.initFromSource(letBoundSource);
		const letNode = letStore.flowGraph!.nodes.find((n) => n.id === 'log-a')!;
		expect(letNode).toBeDefined();

		const letMenuScreen = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: letNode,
			flowGraph: letStore.flowGraph,
			onApplyEdit: (edit: UiEdit) => letStore.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(letMenuScreen.getByRole('menuitem', { name: 'Repeat while…' }));
		await expect.poll(() => letStore.lispSource).toContain('(loop [');
		expect(letStore.lispSource).toMatch(/\(loop \[prev nil\s+idx 0\]/);
		const letVal = await validateLispWorkflow(letStore.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(letVal.success && letVal.valid).toBe(true);
		expect(letVal.success ? letVal.diagnostics : []).toHaveLength(0);
		await letMenuScreen.unmount();

		// 2. Unbound bare root -> Wrap in while
		const rootWhileStore = new LispStudioState();
		await rootWhileStore.initFromSource(unboundRootSource);
		const rootWhileNode = rootWhileStore.flowGraph!.nodes.find((n) => n.id === 'log-only')!;
		expect(rootWhileNode).toBeDefined();

		const rootWhileScreen = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: rootWhileNode,
			flowGraph: rootWhileStore.flowGraph,
			onApplyEdit: (edit: UiEdit) => rootWhileStore.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(rootWhileScreen.getByRole('menuitem', { name: 'Repeat while…' }));
		await expect.poll(() => rootWhileStore.lispSource).toContain('(loop [');
		expect(rootWhileStore.lispSource).toContain(':id "while-1"');
		expect(rootWhileStore.lispSource).toMatch(/\(loop \[prev nil\s+idx 0\]/);
		const rootWhileVal = await validateLispWorkflow(rootWhileStore.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(rootWhileVal.success && rootWhileVal.valid).toBe(true);
		expect(rootWhileVal.success ? rootWhileVal.diagnostics : []).toHaveLength(0);
		await rootWhileScreen.unmount();

		// 3. Unbound bare root -> Wrap in split
		const rootSplitStore = new LispStudioState();
		await rootSplitStore.initFromSource(unboundRootSource);
		const rootSplitNode = rootSplitStore.flowGraph!.nodes.find((n) => n.id === 'log-only')!;
		expect(rootSplitNode).toBeDefined();

		const rootSplitScreen = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: rootSplitNode,
			flowGraph: rootSplitStore.flowGraph,
			onApplyEdit: (edit: UiEdit) => rootSplitStore.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(rootSplitScreen.getByRole('menuitem', { name: 'Repeat for each item' }));
		await expect.poll(() => rootSplitStore.lispSource).toMatch(/\((mapv|map-indexed) /);
		expect(rootSplitStore.lispSource).toContain(':id "split-1"');
		const rootSplitVal = await validateLispWorkflow(rootSplitStore.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(rootSplitVal.success && rootSplitVal.valid).toBe(true);
		expect(rootSplitVal.success ? rootSplitVal.diagnostics : []).toHaveLength(0);
		await rootSplitScreen.unmount();
	});

	it('regression (Finding 3): HelpersDrawer extracts body cleanly when docstring or comment contains ] and saves with zero diagnostics', async () => {
		const helperDocSource = `(ns spec.helper-doc
  (:require [runtara.core :as wf]))

(def config {:name "Helper Doc" :durable true})

(defn- fmt-item
  "Formats [item] safely with \\"brackets\\" and ]"
  ; leading comment with [ignored] bracket
  [x]
  (str "[" x "]"))

(defn run [data]
  (let [v (fmt-item (:x data))]
    (wf/log :info v {:id "log-v"})))`;

		const store = new LispStudioState();
		await store.initFromSource(helperDocSource);
		const proj = await projectLispFlowGraph(helperDocSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(proj.success).toBe(true);
		if (!proj.success) return;

		const drawerScreen = await render(HelpersDrawer, {
			open: true,
			flowGraph: proj.flowGraph,
			onApplyEdit: (edit: UiEdit) => store.applyEdit(edit)
		});

		const drawer = drawerScreen.getByTestId('studio-helpers-drawer');
		await expect.element(drawer).toBeVisible();
		await userEvent.click(drawer.getByRole('button', { name: /^Edit$/i }));

		const bodyInput = drawer.getByLabelText(/Body/i);
		await expect.element(bodyInput).toHaveValue('(str "[" x "]")');

		await userEvent.click(drawer.getByRole('button', { name: /^Save$/i }));
		await expect.poll(() => store.lastError).toBeNull();
		expect(store.hasErrorDiagnostics).toBe(false);
		expect(store.diagnostics).toHaveLength(0);
		expect(store.lispSource).toContain('(str "[" x "]")');
		await drawerScreen.unmount();
	});

	it('regression (Iteration 2 Challenger Finding 2): HelpersDrawer Edit -> Save round-trips multi-expression helper with zero diagnostics', async () => {
		const multiHelperSource = `(ns test.helper-multi
  (:require [runtara.core :as wf]))

(defn- multi-fn
  [x]
  (+ x 1)
  (+ x 2))

(defn run [data]
  (let [v (multi-fn (:x data))]
    (wf/log :info (str v) {:id "log-v"})))`;

		const store = new LispStudioState();
		await store.initFromSource(multiHelperSource);
		const proj = await projectLispFlowGraph(multiHelperSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(proj.success).toBe(true);
		if (!proj.success) return;

		const drawerScreen = await render(HelpersDrawer, {
			open: true,
			flowGraph: proj.flowGraph,
			onApplyEdit: (edit: UiEdit) => store.applyEdit(edit)
		});

		const drawer = drawerScreen.getByTestId('studio-helpers-drawer');
		await expect.element(drawer).toBeVisible();
		await userEvent.click(drawer.getByRole('button', { name: /^Edit$/i }));

		const bodyInput = drawer.getByLabelText(/Body/i);
		await expect.element(bodyInput).toHaveValue('(+ x 1)\n  (+ x 2)');

		await userEvent.click(drawer.getByRole('button', { name: /^Save$/i }));
		await expect.poll(() => store.lastError).toBeNull();
		expect(store.hasErrorDiagnostics).toBe(false);
		expect(store.diagnostics).toHaveLength(0);
		// Splice-based edits keep the helper's own layout (params on their own line here).
		expect(store.lispSource).toMatch(/\(defn- multi-fn\s+\[x\]/);
		expect(store.lispSource).toContain('(+ x 1)');
		expect(store.lispSource).toContain('(+ x 2)');

		const valRes = await validateLispWorkflow(store.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(valRes.success && valRes.valid).toBe(true);
		expect(valRes.success ? valRes.diagnostics : []).toHaveLength(0);
		await drawerScreen.unmount();
	});

	it('regression: live CodeMirror EditorView.dispatch cursor move updates StudioWorkspace selectedNodeId and Inspector', async () => {
		const { store, screen } = await mountWorkspace(SMOKE_SOURCE, { viewMode: 'split' });
		const cmEl = screen.container.querySelector<HTMLElement>('.cm-editor');
		expect(cmEl).not.toBeNull();
		const cmView = EditorView.findFromDOM(cmEl!);
		expect(cmView).not.toBeNull();

		const doc = cmView!.state.doc.toString();
		const taxIdx = doc.indexOf('(:taxRate variables)');
		expect(taxIdx).toBeGreaterThan(0);

		cmView!.dispatch({
			selection: { anchor: taxIdx + 2 }
		});

		await expect.poll(() => store.selectedNodeId).toBe('tax');
		await expect.poll(panelHeading).toBe('Tax');

		const logIdx = doc.indexOf('log-total');
		expect(logIdx).toBeGreaterThan(0);
		cmView!.dispatch({
			selection: { anchor: logIdx }
		});
		await expect.poll(() => store.selectedNodeId).toBe('log-total');
		await expect.poll(panelHeading).toBe('Log total');
	});

	it('regression (Iteration 5 Challenger Finding 2): NodeContextMenu Wrap in parallel invoked twice or with existing main/secondary emits zero diagnostics', async () => {
		const twoStepsSource = `(ns spec.wrap-parallel-twice
  (:require [runtara.core :as wf]))

(def config {:name "Wrap Parallel Twice" :durable true})

(defn run [data]
  (let [step-a (wf/delay 10)
        step-b (wf/delay 20)]
    [step-a step-b]))`;

		const store = new LispStudioState();
		await store.initFromSource(twoStepsSource);

		const stepANode = store.flowGraph!.nodes.find((n) => n.id === 'step-a')!;
		expect(stepANode).toBeDefined();
		const menu1 = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: stepANode,
			flowGraph: store.flowGraph,
			onApplyEdit: (edit: UiEdit) => store.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(menu1.getByRole('menuitem', { name: 'Run at the same time' }));
		await expect.poll(() => store.lispSource).toContain(':main');
		expect(store.lispSource).toContain(':secondary');
		expect(store.hasErrorDiagnostics).toBe(false);
		await menu1.unmount();

		// Invoke "Wrap in parallel" a second time on step-b -> must avoid main/secondary E152 collision
		const stepBNode = store.flowGraph!.nodes.find((n) => n.id === 'step-b')!;
		expect(stepBNode).toBeDefined();
		const menu2 = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: stepBNode,
			flowGraph: store.flowGraph,
			onApplyEdit: (edit: UiEdit) => store.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(menu2.getByRole('menuitem', { name: 'Run at the same time' }));
		await expect.poll(() => store.lispSource).toContain(':main-2');
		expect(store.lispSource).toContain(':secondary-2');
		expect(store.lastError).toBeNull();
		expect(store.hasErrorDiagnostics).toBe(false);
		const valTwo = await validateLispWorkflow(store.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(valTwo.success && valTwo.valid).toBe(true);
		expect(valTwo.success ? valTwo.diagnostics : []).toHaveLength(0);
		await menu2.unmount();

		// Workflow with pre-existing `main` and `secondary` steps
		const existingMainSecSource = `(ns spec.wrap-parallel-existing
  (:require [runtara.core :as wf]))

(def config {:name "Wrap Parallel Existing" :durable true})

(defn run [data]
  (let [main (wf/delay 10)
        secondary (wf/delay 20)
        target (wf/delay 30)]
    target))`;

		const existingStore = new LispStudioState();
		await existingStore.initFromSource(existingMainSecSource);
		const targetNode = existingStore.flowGraph!.nodes.find((n) => n.id === 'target')!;
		expect(targetNode).toBeDefined();
		const menu3 = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: targetNode,
			flowGraph: existingStore.flowGraph,
			onApplyEdit: (edit: UiEdit) => existingStore.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});
		await userEvent.click(menu3.getByRole('menuitem', { name: 'Run at the same time' }));
		await expect.poll(() => existingStore.lispSource).toContain(':main-2');
		expect(existingStore.lispSource).toContain(':secondary-2');
		expect(existingStore.lastError).toBeNull();
		expect(existingStore.hasErrorDiagnostics).toBe(false);
		const valExisting = await validateLispWorkflow(existingStore.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(valExisting.success && valExisting.valid).toBe(true);
		expect(valExisting.success ? valExisting.diagnostics : []).toHaveLength(0);
		await menu3.unmount();
	});

	it('regression (Iteration 7 Challenger Finding 3): NodeContextMenu Add branch avoids pre-existing workflow step IDs (branch-3)', async () => {
		const sourceWithBranch3 = `(ns spec.add-branch-collision
  (:require [runtara.core :as wf]))

(def config {:name "Add Branch Collision" :durable true})

(defn run [data]
  (let [branch-3 (wf/delay 10)
        par (let [branch-1 (future (wf/delay 20)) branch-2 (future (wf/delay 30))] {:branch-1 @branch-1 :branch-2 @branch-2})]
    [branch-3 par]))`;

		const store = new LispStudioState();
		await store.initFromSource(sourceWithBranch3);

		const parNode = store.flowGraph!.nodes.find((n) => n.id === 'par')!;
		expect(parNode).toBeDefined();

		const menuScreen = await render(NodeContextMenu, {
			open: true,
			x: 100,
			y: 100,
			node: parNode,
			flowGraph: store.flowGraph,
			onApplyEdit: (edit: UiEdit) => store.applyEdit(edit),
			onRequestConfirmWarning: vi.fn()
		});

		await userEvent.click(menuScreen.getByRole('menuitem', { name: 'Add another branch' }));
		await expect.poll(() => store.lispSource).toContain(':branch-4');
		expect(store.lastError).toBeNull();
		expect(store.hasErrorDiagnostics).toBe(false);

		const valRes = await validateLispWorkflow(store.lispSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(valRes.success && valRes.valid).toBe(true);
		expect(valRes.success ? valRes.diagnostics : []).toHaveLength(0);
		await menuScreen.unmount();
	});

	it('regression (T4-S01 live 404 race): clicking Run defers GET /instances/{id} and recovers from transient 404', async () => {
		const simpleSource = `(ns spec.run-race
  (:require [runtara.core :as wf]))

(def config {:name "Run Race"})

(defn run [data]
  (let [_ (wf/log :info "ok" {:id "log-ok"})]
    {:ok true}))`;

		vi.spyOn(core, 'executeWorkflow').mockResolvedValue({
			instanceId: 'run_fresh_ws',
			status: 'running'
		});
		const runSpy = vi
			.spyOn(core, 'run')
			.mockRejectedValueOnce(new ApiRequestError(404, 'not_found', 'Not yet visible'))
			.mockResolvedValueOnce({
				data: {
					id: 'run_fresh_ws',
					workflowId: 'wf_spec',
					workflowName: 'Run Race',
					spaceId: 'sp_1',
					spacePath: 'Ops',
					startedBy: 'Manual',
					startedByAt: 'Manual · 10:00',
					startedAt: '2026-11-29T00:00:00Z',
					durationMs: 12,
					status: 'completed',
					statusText: 'Finished',
					decisionId: null,
					runLabel: null,
					version: 1,
					inputs: {},
					state: {},
					stateUpdatedAt: null,
					failedStep: null,
					retriedAt: null,
					retriedFromStep: null,
					parentInstanceId: null,
					executionPhase: null,
					terminationType: null,
					suspensionReason: null,
					queueDurationSeconds: 0,
					processingOverheadSeconds: 0,
					maxMemoryMb: 32,
					guestOutput: null
				},
				cursor: '1'
			});
		vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 1,
				instanceId: 'run_fresh_ws',
				workflowId: 'wf_spec',
				limit: 100,
				offset: 0,
				totalCount: 1,
				steps: [
					{
						stepId: 'log-ok',
						number: 1,
						stepName: 'log-ok',
						stepType: 'Log',
						kindLabel: 'Log',
						named: true,
						continuationOf: null,
						status: 'completed',
						startedAt: '2026-11-29T00:00:00Z',
						durationMs: 8,
						inputs: { message: 'ok' },
						outputs: { logged: true },
						error: null,
						connection: null,
						attempts: []
					}
				]
			},
			cursor: '1'
		});

		const { store, screen } = await mountWorkspace(simpleSource);
		await userEvent.click(page.getByRole('button', { name: /^Test run$/i }));

		await vi.waitFor(() => {
			expect(store.activeRunId).toBe('run_fresh_ws');
			expect(store.freshlyStartedRunId).toBe('run_fresh_ws');
		});
		// Immediately after POST /execute resolves, core.run must not have been fired yet
		expect(runSpy).toHaveBeenCalledTimes(0);

		// Wait for settle delay + retry to deliver finished badge without locking "Run not found"
		await expect
			.poll(
				() => screen.container.querySelectorAll('[data-testid="studio-node-run-badge"]').length,
				{
					timeout: 5000
				}
			)
			.toBe(1);
		expect(runSpy).toHaveBeenCalledTimes(2);
		expect(screen.container.textContent).not.toContain('Run not found');
		// Test run switched to A run with the new run picked, named in words (not its id).
		await expect
			.element(page.getByRole('radio', { name: 'A run' }))
			.toHaveAttribute('aria-checked', 'true');
		await expect
			.element(page.getByTestId('studio-run-picker-button'))
			.toMatchTextContent(/Finished\s*·.*started by hand/);
		expect(screen.container.textContent).not.toContain('Started run');
		expect(page.getByTestId('studio-toolbar').element().textContent).not.toContain('run_fresh_ws');
		await screen.unmount();
	});

	it('shows source comments as note cards, edits them from the Inspector, and toggles them', async () => {
		const notedSource = `;; Order intake
(ns test.notes
  (:require [runtara.core :as wf]))

(defn run [data]
  (let [
        ;; Logs the order id
        a (wf/log :info (str (:id data)) {:id "log-a"})]
    (wf/log :info "done" {:id "log-b"})))
`;
		const { store, screen } = await mountWorkspace(notedSource);
		const cardFor = (id: string) =>
			document.querySelector(`[data-testid="studio-note-card"][data-note-for="${id}"]`);

		await expect.poll(() => cardFor('log-a'), { timeout: 5000 }).not.toBeNull();
		expect(cardFor('log-a')?.textContent).toContain('Logs the order id');
		expect(cardFor('start')?.textContent).toContain('Order intake');

		// Clicking a card selects the node it annotates.
		(cardFor('log-a') as HTMLElement).click();
		await expect.poll(() => store.selectedNodeId).toBe('log-a');

		// Edit the note in the Inspector: written as a comment above the step.
		// No Save button: the note is written when the field loses focus.
		const editor = page.getByTestId('studio-note-editor');
		await editor.getByRole('textbox').fill('Logs the order id for audit');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(';; Logs the order id for audit');

		// Add a note to a step that has none, then remove it again.
		store.selectedNodeId = 'log-b';
		await expect.element(editor.getByRole('textbox')).toHaveValue('');
		expect(editor.getByRole('button', { name: 'Remove note' }).elements()).toHaveLength(0);
		await editor.getByRole('textbox').fill('Final log');
		await userEvent.tab();
		await expect.poll(() => store.lispSource).toContain(';; Final log');
		await expect.poll(() => cardFor('log-b'), { timeout: 5000 }).not.toBeNull();
		await editor.getByRole('button', { name: 'Remove note' }).click();
		await expect.poll(() => store.lispSource).not.toContain('Final log');

		// Notes toggle: cards go away, a glyph marks the noted nodes.
		const menu = await openMore();
		await menu.getByRole('menuitemcheckbox', { name: 'Notes' }).click();
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => document.querySelector('[data-testid="studio-note-card"]')).toBeNull();
		expect(
			document.querySelectorAll('[data-testid="studio-note-glyph"]').length
		).toBeGreaterThanOrEqual(2);
		await screen.unmount();
	});

	it('opens in Flow and remembers the view each person picks', async () => {
		localStorage.removeItem('runtara.studio.view.anonymous');
		const first = await mountWorkspace(SMOKE_SOURCE);
		expect(first.store.viewMode).toBe('flow');
		expect(first.screen.container.querySelector('.cm-editor')).toBeNull();
		await pickView('Split');
		await expect.poll(() => first.store.viewMode).toBe('split');
		await first.screen.unmount();

		const second = await mountWorkspace(SMOKE_SOURCE);
		expect(second.store.viewMode).toBe('split');
		await second.screen.unmount();
		localStorage.removeItem('runtara.studio.view.anonymous');
	});

	it('keeps the note editor read-only when the workspace is readonly', async () => {
		const { store, screen } = await mountWorkspace(
			`(ns test.notes-ro
  (:require [runtara.core :as wf]))

(defn run [data]
  ;; Read-only note
  (wf/log :info "x" {:id "log-ro"}))
`,
			{ readonly: true }
		);
		store.selectedNodeId = 'log-ro';
		const editor = page.getByTestId('studio-note-editor');
		await expect.element(editor.getByRole('textbox')).toBeDisabled();
		await expect.element(editor.getByRole('textbox')).toHaveValue('Read-only note');
		expect(editor.getByRole('button').elements()).toHaveLength(0);
		await screen.unmount();
	});

	describe('header: draft, autosave, Publish and the ⋯ menu', () => {
		const stateText = () =>
			(document.querySelector('[data-testid="studio-state"]')?.textContent ?? '').replace(
				/\s+/g,
				' '
			);

		it('keeps one row: state · Undo · Redo · ⋯ · Test run · Publish, with brand blue only on Publish', async () => {
			const { screen } = await mountWorkspace(SMOKE_SOURCE);
			const toolbar = screen.container.querySelector('[data-testid="studio-toolbar"]')!;
			const labels = [...toolbar.querySelectorAll('button')]
				.map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim())
				.filter(Boolean);
			expect(labels).toEqual(['Steps', 'A run', 'Undo', 'Redo', 'More', 'Test run', 'Publish']);
			expect(toolbar.querySelectorAll('.bg-brand')).toHaveLength(1);
			expect(toolbar.querySelector('.bg-brand')?.textContent?.trim()).toBe('Publish');
			// No Save button, no Data-Flow toggle, no whole-row status.
			expect(page.getByRole('button', { name: /^Save$/ }).elements()).toHaveLength(0);
			expect(screen.container.textContent).not.toContain('Data-Flow');
			expect(screen.container.textContent).not.toContain('0 errors');
			// The canvas runs edge to edge: no padding around it.
			const canvas = screen.container.querySelector('[data-testid="studio-canvas"]')!;
			expect(canvas.parentElement?.className).not.toMatch(/\bp-2\b/);
			await screen.unmount();
		});

		it('lists Format, Validate, Helpers, the views and the toggles; Code view has no toggles', async () => {
			const { screen } = await mountWorkspace(SMOKE_SOURCE, { viewMode: 'flow' });
			let menu = await openMore();
			const items = () =>
				menu
					.getByRole('menuitem')
					.elements()
					.concat(menu.getByRole('menuitemradio').elements())
					.concat(menu.getByRole('menuitemcheckbox').elements())
					.map((el) => el.textContent?.replace('✓', '').trim());
			expect(items()).toEqual([
				'Format',
				'Validate',
				'Helpers',
				'Flow',
				'Split',
				'Code',
				'Show bindings',
				'Notes'
			]);
			await expect
				.element(menu.getByRole('menuitemradio', { name: 'Flow' }))
				.toHaveAttribute('aria-checked', 'true');

			await userEvent.click(menu.getByRole('menuitemradio', { name: 'Code' }));
			menu = await openMore();
			expect(items()).toEqual(['Format', 'Validate', 'Helpers', 'Flow', 'Split', 'Code']);
			await userEvent.keyboard('{Escape}');
			await expect
				.poll(() => document.querySelector('[data-testid="studio-more-menu"]'))
				.toBeNull();
			await screen.unmount();
		});

		it('reads Live, then Editing · draft with its changes, Saving…/Saved, and Not saved with problems', async () => {
			const saveSpy = vi.mocked(core.saveWorkflowSource);
			const { store, screen } = await mountWorkspace(SMOKE_SOURCE, { autosaveDelayMs: 30 });
			await expect.poll(stateText).toContain('Live · v1');
			expect(page.getByRole('button', { name: /Discard draft/i }).elements()).toHaveLength(0);
			await expect.element(page.getByRole('button', { name: /^Publish$/ })).toBeDisabled();

			await store.setSource(SMOKE_SOURCE.replace('" total="', '" sum="'));
			await expect.poll(stateText).toContain('Editing draft of v1 · 1 change');
			await expect.poll(() => saveSpy.mock.calls.length).toBe(1);
			await expect.poll(stateText).toContain('Saved');
			await expect.element(page.getByRole('button', { name: /Discard draft/i })).toBeVisible();
			await expect.element(page.getByRole('button', { name: /^Publish$/ })).toBeEnabled();

			await store.setSource('(ns broken\n(defn run [data] (wf/log :info "unclosed"');
			await expect.poll(stateText).toMatch(/Not saved · \d+ problems?/);
			await new Promise((r) => setTimeout(r, 120));
			expect(saveSpy).toHaveBeenCalledTimes(1);
			await expect.element(page.getByRole('button', { name: /^Publish$/ })).toBeDisabled();
			await screen.unmount();
		});

		it('Publish lists what changes for new runs, then compiles and makes the draft live', async () => {
			const compileSpy = vi
				.spyOn(core, 'compileWorkflow')
				.mockResolvedValue({ success: true, workflowId: 'wf_spec', version: '1' });
			const pinSpy = vi.mocked(core.setCurrentVersion);
			const { store, screen } = await mountWorkspace(SMOKE_SOURCE);
			await store.setSource(
				SMOKE_SOURCE.replace('" total="', '" sum="').replace(
					'(defn- format-tag [order-id]',
					'(defn- format-tag [order-id]\n  ;; tidy\n'
				)
			);
			await userEvent.click(page.getByRole('button', { name: /^Publish$/ }));
			const dialog = page.getByTestId('studio-publish-dialog');
			await expect.element(dialog).toBeVisible();
			await expect.element(page.getByRole('heading', { name: 'Publish version 2?' })).toBeVisible();
			await expect.element(dialog.getByText('Log total')).toBeVisible();
			await expect
				.element(
					dialog.getByText('Runs already going keep the version they started with', {
						exact: false
					})
				)
				.toBeVisible();

			await userEvent.click(dialog.getByRole('button', { name: 'Publish v2' }));
			await expect.poll(() => compileSpy.mock.calls.length).toBe(1);
			await expect.poll(() => pinSpy.mock.lastCall).toEqual(['wf_spec', 2]);
			expect(compileSpy).toHaveBeenCalledWith('wf_spec', 2);
			expect(compileSpy.mock.invocationCallOrder[0]).toBeLessThan(
				pinSpy.mock.invocationCallOrder.at(-1)!
			);
			await expect
				.poll(() => document.querySelector('[data-testid="studio-publish-dialog"]'))
				.toBeNull();
			await expect.poll(() => store.dirty).toBe(false);
			await expect.poll(stateText).toContain('Live · v2');
			await screen.unmount();
		});

		it('Discard draft asks first, then returns to the live version', async () => {
			const { store, screen } = await mountWorkspace(SMOKE_SOURCE);
			await store.setSource(SMOKE_SOURCE.replace('" total="', '" sum="'));
			await userEvent.click(page.getByRole('button', { name: /^Discard draft$/ }));
			await expect.element(page.getByRole('heading', { name: 'Discard the draft?' })).toBeVisible();
			const dialogs = page.getByRole('dialog', { name: 'Discard the draft?' });
			await userEvent.click(dialogs.getByRole('button', { name: /^Discard draft$/ }));
			await expect.poll(() => store.lispSource).toBe(SMOKE_SOURCE);
			expect(store.canUndo).toBe(false);
			await expect.poll(stateText).toContain('Live · v1');
			await screen.unmount();
		});

		it('the problems count opens the list; the test-run dialog uses an ink Run button', async () => {
			const diagSource = `(ns spec.problems
  (:require [runtara.core :as wf]))

(def config {:name "Problems" :inputs {:id {:type :string}}})

(defn run [data]
  (let [bad-val (+ missing-var 1)]
    (wf/log :info (str bad-val) {:id "log-1"})))
`;
			const { screen } = await mountWorkspace(diagSource);
			await expect
				.poll(() => document.querySelector('[data-testid="studio-problems"]')?.textContent ?? '')
				.toMatch(/\d+ problems?/);
			await openProblems();
			expect(
				screen.container.querySelectorAll(
					'[data-testid="studio-validation-errors"] [data-diagnostic-code]'
				).length
			).toBeGreaterThan(0);
			await screen.unmount();

			const ok = await mountWorkspace(
				`(ns spec.run-ink
  (:require [runtara.core :as wf]))

(def config {:name "Run Ink" :inputs {:id {:type :string}}})

(defn run [data]
  (wf/log :info (str (:id data)) {:id "log-1"}))
`
			);
			await userEvent.click(page.getByRole('button', { name: /^Test run$/ }));
			const run = page
				.getByRole('dialog', { name: 'Test run' })
				.getByRole('button', { name: /^Run$/ });
			await expect.element(run).toBeVisible();
			expect(run.element().className).toContain('bg-ink');
			expect(run.element().className).not.toContain('bg-brand');
			await ok.screen.unmount();
		});
	});
	describe('A run: the picker, the way the run took, the read-only panel', () => {
		const BRANCH_SOURCE = `(ns spec.a-run
  (:require [runtara.core :as wf]))

(def config {:name "A Run"})

(defn run [data]
  (let [_ (wf/log :info "a" {:id "log-a"})
        low (> (:qty data) 3)]
    (if low
      (let [_ (wf/log :info "b" {:id "log-b"})]
        {:ok true})
      (let [_ (wf/log :info "c" {:id "log-c"})]
        {:ok false}))))
`;

		function summary(over: Partial<RunSummary>): RunSummary {
			return {
				id: 'run_x',
				workflowId: 'wf_spec',
				workflowName: 'A Run',
				spaceId: 'sp_1',
				spacePath: 'Ops',
				startedBy: 'Manual',
				startedAt: new Date().toISOString(),
				durationMs: 1200,
				status: 'completed',
				statusText: 'Finished',
				decisionId: null,
				runLabel: null,
				...over
			};
		}

		function detail(over: Partial<RunSummary>): RunDetail {
			return {
				...summary(over),
				version: 1,
				startedByAt: 'Manual',
				failedStep: null,
				retriedAt: null,
				retriedFromStep: null,
				executionPhase: null,
				terminationType: null,
				queueDurationSeconds: 0,
				maxMemoryMb: 32,
				inputs: { data: { qty: 5 } },
				outputs: { ok: true }
			};
		}

		function step(stepId: string, over: Partial<RunStep> = {}): RunStep {
			return {
				stepId,
				number: 1,
				stepName: stepId,
				stepType: 'Log',
				kindLabel: 'Log',
				named: true,
				continuationOf: null,
				status: 'completed',
				startedAt: '2026-11-30T10:00:00Z',
				durationMs: 240,
				inputs: { message: stepId },
				outputs: { ok: true },
				error: null,
				connection: null,
				attempts: [],
				...over
			};
		}

		function mockRuns(list: RunSummary[], stepsByRun: Record<string, RunStep[]>) {
			vi.spyOn(core, 'runs').mockResolvedValue({ data: runsPage(list), cursor: '1' });
			const runSpy = vi.spyOn(core, 'run').mockImplementation((id: string) => {
				const s = list.find((r) => r.id === id) ?? summary({ id });
				return Promise.resolve({ data: detail(s), cursor: '1' });
			});
			vi.spyOn(core, 'steps').mockImplementation((_wf: string, runId: string) => {
				const steps = stepsByRun[runId] ?? [];
				return Promise.resolve({
					data: {
						count: steps.length,
						instanceId: runId,
						workflowId: 'wf_spec',
						limit: 100,
						offset: 0,
						totalCount: steps.length,
						steps
					},
					cursor: '1'
				});
			});
			return runSpy;
		}

		// Scoped to this test's workspace: an earlier test's canvas may still be in the page.
		let root: HTMLElement = document.body;
		const nodeEl = (id: string) => root.querySelector<HTMLElement>(`[data-node-id="${id}"]`);

		it('lists runs by who started them and when, preselects the latest and fetches a picked one', async () => {
			const yesterday = new Date(Date.now() - 86_400_000);
			yesterday.setHours(9, 0, 0, 0);
			const runs = [
				summary({ id: 'run_new_8ed601', startedBy: 'Manual', durationMs: 240 }),
				summary({
					id: 'run_old_77aa01',
					startedBy: 'Lena',
					startedAt: yesterday.toISOString(),
					status: 'failed',
					statusText: 'Failed'
				})
			];
			const runSpy = mockRuns(runs, {
				run_new_8ed601: [step('log-a'), step('log-b')],
				run_old_77aa01: [step('log-a'), step('log-c', { status: 'failed', error: 'boom' })]
			});
			const { screen } = await mountWorkspace(BRANCH_SOURCE, { viewMode: 'flow' });
			root = screen.container;

			await userEvent.click(page.getByRole('radio', { name: 'A run' }));
			await expect.poll(() => runSpy.mock.calls.map((c) => c[0])).toContain('run_new_8ed601');
			const picker = page.getByTestId('studio-run-picker-button');
			await expect
				.element(picker)
				.toMatchTextContent(/Finished\s*·\s*Today \d\d:\d\d · started by hand/);

			await userEvent.click(picker);
			const options = page.getByTestId('studio-run-option');
			await expect.poll(() => options.elements().length).toBe(2);
			const texts = options.elements().map((e) => e.textContent ?? '');
			expect(texts[0]).toMatch(/Finished.*Today \d\d:\d\d · started by hand.*240 ms/);
			expect(texts[1]).toMatch(/Failed.*Yesterday 09:00 · started by Lena/);
			for (const t of texts) expect(t).not.toMatch(/run_/);
			expect(options.first().element().getAttribute('aria-selected')).toBe('true');

			await userEvent.click(options.nth(1));
			await expect.poll(() => runSpy.mock.calls.map((c) => c[0])).toContain('run_old_77aa01');
			await expect
				.element(picker)
				.toMatchTextContent(/Failed\s*·\s*Yesterday 09:00 · started by Lena/);
			await expect.poll(() => nodeEl('log-c')?.getAttribute('data-run-status')).toBe('failed');
			// The id is only a copyable detail in the panel, never a name.
			expect(page.getByTestId('studio-toolbar').element().textContent).not.toContain('run_');
			await expect
				.element(page.getByTestId('inspector-run-id'))
				.toMatchTextContent(/Run ID\s*run_old_77aa01\s*Copy/);
			await screen.unmount();
		});

		it('the run picker reads the runs again each time it opens, so a finished run says Finished', async () => {
			mockRuns(
				[
					summary({ id: 'run_a1' }),
					summary({ id: 'run_b2', status: 'running', statusText: 'Running' })
				],
				{ run_a1: [step('log-a')] }
			);
			const { screen } = await mountWorkspace(BRANCH_SOURCE, { viewMode: 'flow' });
			root = screen.container;
			await userEvent.click(page.getByRole('radio', { name: 'A run' }));
			const runsSpy = vi.spyOn(core, 'runs').mockResolvedValue({
				data: runsPage([summary({ id: 'run_a1' }), summary({ id: 'run_b2' })]),
				cursor: '2'
			});
			await userEvent.click(page.getByTestId('studio-run-picker-button'));
			await expect.poll(() => runsSpy.mock.calls.length).toBeGreaterThan(0);
			await expect
				.poll(() => page.getByTestId('studio-run-option').nth(1).element().textContent ?? '')
				.toMatch(/Finished/);
			await screen.unmount();
		});

		it('draws the way the run took in ink and fades what it did not reach; cards say what they returned', async () => {
			mockRuns([summary({ id: 'run_yes' })], {
				run_yes: [
					step('log-a', { durationMs: 240, outputs: { ok: true } }),
					step('log-b', { durationMs: 1500, outputs: { sent: 3, to: 'ops' } })
				]
			});
			const { screen } = await mountWorkspace(BRANCH_SOURCE, { viewMode: 'flow' });
			root = screen.container;
			await userEvent.click(page.getByRole('radio', { name: 'A run' }));

			await expect.poll(() => nodeEl('log-c')?.getAttribute('data-run-reach')).toBe('not-reached');
			expect(nodeEl('log-c')?.className).toContain('studio-node-run-faded');
			expect(nodeEl('log-a')?.getAttribute('data-run-reach')).toBe('reached');
			expect(nodeEl('log-b')?.getAttribute('data-run-reach')).toBe('reached');
			expect(nodeEl('log-a')?.className).not.toContain('studio-node-run-faded');

			// Lines: the taken ones in ink, the one into the step not reached faded.
			const paths = [...screen.container.querySelectorAll('.svelte-flow__edge-path')];
			expect(paths.some((p) => p.classList.contains('studio-edge-ink'))).toBe(true);
			expect(paths.some((p) => p.classList.contains('studio-edge-faded'))).toBe(true);
			// Nothing to insert in a run.
			expect(screen.container.querySelector('button[aria-label="Insert step"]')).toBeNull();

			// Each reached card: a status dot and its time, and what it returned in one line.
			const badgeA = nodeEl('log-a')!.querySelector('[data-testid="studio-node-run-badge"]')!;
			expect(badgeA.textContent?.trim()).toBe('240 ms');
			expect(badgeA.querySelector('.bg-ok')).not.toBeNull();
			expect(
				nodeEl('log-a')!.querySelector('[data-testid="studio-node-run-line"]')?.textContent?.trim()
			).toBe('Returned ok: true');
			expect(
				nodeEl('log-b')!.querySelector('[data-testid="studio-node-run-line"]')?.textContent?.trim()
			).toBe('Returned sent: 3, to: ops');
			expect(
				nodeEl('log-b')!.querySelector('[data-testid="studio-node-run-badge"]')?.textContent?.trim()
			).toBe('1.5 s');
			// The card not reached keeps its settings, no badge.
			expect(nodeEl('log-c')!.querySelector('[data-testid="studio-node-run-badge"]')).toBeNull();
			await screen.unmount();
		});

		it('says a failed step’s error in one line and "Nothing recorded" when a run kept nothing', async () => {
			mockRuns([summary({ id: 'run_fail', status: 'failed', statusText: 'Failed' })], {
				run_fail: [
					step('log-a', { outputs: null }),
					step('log-b', {
						status: 'failed',
						outputs: null,
						error: { message: 'Connection refused\n  at line 3' }
					})
				]
			});
			const { screen } = await mountWorkspace(BRANCH_SOURCE, { viewMode: 'flow' });
			root = screen.container;
			await userEvent.click(page.getByRole('radio', { name: 'A run' }));
			await expect.poll(() => nodeEl('log-b')?.getAttribute('data-run-status')).toBe('failed');
			expect(
				nodeEl('log-b')!.querySelector('[data-testid="studio-node-run-line"]')?.textContent?.trim()
			).toBe('Connection refused at line 3');
			expect(
				nodeEl('log-a')!.querySelector('[data-testid="studio-node-run-line"]')?.textContent?.trim()
			).toBe('Nothing recorded');
			expect(screen.container.textContent).not.toContain('{"item": "payload"}');
			await screen.unmount();
		});

		it('keeps the panel read-only in a run, with what the step got and returned and Open run', async () => {
			mockRuns([summary({ id: 'run_panel' })], {
				run_panel: [step('log-a', { inputs: { message: 'hello' }, outputs: { ok: true } })]
			});
			const { store, screen } = await mountWorkspace(BRANCH_SOURCE, { viewMode: 'flow' });
			root = screen.container;
			await userEvent.click(page.getByRole('radio', { name: 'A run' }));
			await expect.poll(() => nodeEl('log-a')?.getAttribute('data-run-status')).toBe('completed');

			store.selectedNodeId = 'log-a';
			const inspector = page.getByTestId('studio-inspector');
			await expect.element(inspector.getByTestId('inspector-run-panel')).toBeVisible();
			await expect
				.element(inspector.getByTestId('inspector-run-line'))
				.toMatchTextContent(/Finished · 240 ms · in this run/);
			const text = (id: string) =>
				document.querySelector(`[data-testid="${id}"]`)?.textContent ?? '';
			expect(text('inspector-run-got')).toMatch(/message\s*hello/);
			expect(text('inspector-run-returned')).toMatch(/ok\s*true/);
			await expect
				.element(inspector.getByTestId('inspector-open-run'))
				.toHaveAttribute('href', '/runs/run_panel');
			const panel = inspector.element();
			expect(
				panel.querySelectorAll('input, textarea, select, [contenteditable="true"]')
			).toHaveLength(0);
			expect(panel.textContent).toContain('Switch to Steps to edit this step.');

			// A step the run did not reach says so.
			store.selectedNodeId = 'log-c';
			await expect
				.element(inspector.getByTestId('inspector-run-not-reached'))
				.toHaveTextContent('This run did not reach this step.');

			// Nothing selected: the run, its id only as a copyable detail.
			store.selectedNodeId = null;
			await expect
				.element(inspector.getByTestId('inspector-run-id'))
				.toMatchTextContent(/Run ID\s*run_panel\s*Copy/);
			expect(panel.querySelector('h2')?.textContent).not.toContain('run_panel');

			// Steps: the forms are back.
			await userEvent.click(page.getByRole('radio', { name: 'Steps' }));
			store.selectedNodeId = 'log-a';
			await expect
				.poll(() => panel.querySelector('[data-testid="inspector-run-panel"]'))
				.toBeNull();
			await screen.unmount();
		});

		it('opens the runId it is given in A run and selects it in the picker', async () => {
			const runSpy = mockRuns(
				[summary({ id: 'run_latest' }), summary({ id: 'run_linked', startedBy: 'Lena' })],
				{ run_linked: [step('log-a')] }
			);
			const store = new LispStudioState();
			await store.initFromSource(BRANCH_SOURCE, null, {
				workflowId: 'wf_spec',
				workflowName: 'A Run',
				version: 1
			});
			const screen = await render(StudioWorkspace, {
				store,
				runId: 'run_linked',
				initialViewMode: 'flow'
			});
			await expect
				.element(page.getByRole('radio', { name: 'A run' }))
				.toHaveAttribute('aria-checked', 'true');
			await expect
				.element(page.getByTestId('studio-run-picker-button'))
				.toMatchTextContent(/started by Lena/);
			expect(runSpy.mock.calls.map((c) => c[0])).not.toContain('run_latest');
			await userEvent.click(page.getByTestId('studio-run-picker-button'));
			await expect
				.element(page.getByTestId('studio-run-option').nth(1))
				.toHaveAttribute('aria-selected', 'true');
			await screen.unmount();
		});

		it('Test run keeps the dialog and its inputs when the server refuses, and is not offered to whoever may not run', async () => {
			const executeSpy = vi
				.spyOn(core, 'executeWorkflow')
				.mockRejectedValue(
					new ApiRequestError(400, 'validation_error', 'Input validation failed: sku is required')
				);
			mockRuns([], {});
			const source = `(ns spec.run-refused
  (:require [runtara.core :as wf]))

(def config {:name "Run Refused"
             :inputs {:sku {:type :string}}})

(defn run [data]
  (wf/log :info (str (:sku data)) {:id "log-1"}))
`;
			const { screen } = await mountWorkspace(source);
			await userEvent.click(page.getByRole('button', { name: /^Test run$/ }));
			const dialog = page.getByRole('dialog', { name: 'Test run' });
			await userEvent.fill(dialog.getByLabelText('Sku'), 'SKU-9');
			await userEvent.click(dialog.getByRole('button', { name: /^Run$/ }));
			await expect.poll(() => executeSpy.mock.calls.length).toBe(1);
			await expect.element(dialog.getByTestId('run-error')).toBeVisible();
			await expect.element(dialog.getByLabelText('Sku')).toHaveValue('SKU-9');
			await screen.unmount();

			const { session } = await import('#lib/app/session.svelte.js');
			const before = session.me;
			session.me = {
				org_id: 'acme',
				user_id: 'u_view',
				email: null,
				name: null,
				role: 'viewer',
				scope: 'all',
				permissions: { 'workflow:read': 'allow' }
			};
			const viewer = await mountWorkspace(source, { readonly: true });
			await expect
				.element(page.getByRole('button', { name: /^Test run$/ }))
				.not.toBeInTheDocument();
			await viewer.screen.unmount();
			session.me = before;
		});

		it('Test run asks for inputs in words with a control per type, and starts with typed values', async () => {
			const executeSpy = vi
				.spyOn(core, 'executeWorkflow')
				.mockResolvedValue({ instanceId: 'run_typed', status: 'running' });
			mockRuns([], {});
			const { screen } = await mountWorkspace(`(ns spec.run-inputs
  (:require [runtara.core :as wf]))

(def config {:name "Run Inputs"
             :inputs {:qty {:type :integer :required true}
                      :unitPrice {:type :number}
                      :rush {:type :boolean}
                      :sku {:type :string}
                      :tags {:type :array}}})

(defn run [data]
  (wf/log :info (str (:sku data)) {:id "log-1"}))
`);
			await userEvent.click(page.getByRole('button', { name: /^Test run$/ }));
			const dialog = page.getByRole('dialog', { name: 'Test run' });
			await expect.element(dialog).toBeVisible();
			const el = dialog.element();
			expect(el.textContent).not.toMatch(/\((integer|number|boolean|string|array)\)/);
			expect(el.querySelector('.bg-brand')).toBeNull();

			const qty = dialog.getByLabelText('Qty');
			const price = dialog.getByLabelText('Unit price');
			const rush = dialog.getByLabelText('Rush');
			const sku = dialog.getByLabelText('Sku');
			const tags = dialog.getByLabelText('Tags');
			expect(qty.element().getAttribute('type')).toBe('number');
			expect(price.element().getAttribute('type')).toBe('number');
			expect(rush.element().getAttribute('type')).toBe('checkbox');
			expect(sku.element().getAttribute('type')).toBe('text');
			expect(tags.element().tagName).toBe('TEXTAREA');

			// Inputs are checked before anything is sent, and the dialog keeps what was typed.
			await userEvent.fill(qty, '');
			await userEvent.fill(tags, '[{sku: 1');
			await userEvent.click(dialog.getByRole('button', { name: /^Run$/ }));
			await expect.element(dialog).toBeVisible();
			await expect.element(dialog.getByText('Required.', { exact: true })).toBeVisible();
			await expect.element(dialog.getByText(/Enter a JSON list/)).toBeVisible();
			expect(executeSpy).not.toHaveBeenCalled();
			await userEvent.fill(tags, '{"a": 1}');
			await userEvent.click(dialog.getByRole('button', { name: /^Run$/ }));
			await expect.element(dialog.getByText('Enter a list: [ … ].')).toBeVisible();
			expect(executeSpy).not.toHaveBeenCalled();

			await userEvent.fill(qty, '7');
			await userEvent.fill(price, '2.5');
			await userEvent.click(rush);
			await userEvent.fill(sku, 'SKU-1');
			await userEvent.fill(tags, '["a","b"]');
			await userEvent.click(dialog.getByRole('button', { name: /^Run$/ }));

			await expect.poll(() => executeSpy.mock.calls.length).toBe(1);
			expect(executeSpy.mock.calls[0][1].inputs.data).toEqual({
				qty: 7,
				unitPrice: 2.5,
				rush: true,
				sku: 'SKU-1',
				tags: ['a', 'b']
			});
			await expect
				.element(page.getByRole('radio', { name: 'A run' }))
				.toHaveAttribute('aria-checked', 'true');
			await screen.unmount();
		});
	});
});
