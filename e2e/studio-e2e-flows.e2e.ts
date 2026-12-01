import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	assertNoNodeOverlap,
	attachErrorListeners,
	bootstrapAppOrigin,
	closeMockStreamsIfActive,
	CONTAINERS_LISP_SOURCE,
	createLispWorkflowViaApi,
	DATAFLOW_SHADOWING_LISP_SOURCE,
	deleteWorkflowViaApi,
	fillReplInput,
	getCodeMirrorText,
	hoverCanvasNode,
	INVALID_SYNTAX_LISP_SOURCE,
	isLiveServer,
	listExecutionsViaApi,
	MINIMAL_SINGLE_EXPR_LISP_SOURCE,
	openNodeContextMenu,
	openStudio,
	reloadStudio,
	replaceCodeMirrorText,
	selectCanvasNode,
	setViewMode,
	sim,
	SMOKE_LISP_SOURCE,
	toggleShowBindings,
	studioMoreAction,
	waitForStudioReady,
	closeStudioMoreMenu,
	expectDraftSaved,
	getWorkflowSourceViaApi,
	insertStepViaPicker,
	openStudioMoreMenu,
	openPanelSection,
	studioStateText
} from './studio-helpers';

function uniqueName(prefix: string): string {
	return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractReplPayload(json: unknown): Record<string, unknown> {
	if (isRecord(json) && isRecord(json.data)) {
		return json.data;
	}
	if (isRecord(json)) {
		return json;
	}
	return {};
}

function canvasNodes(page: Page): Locator {
	return page.getByTestId('studio-canvas').locator('[data-node-id]');
}

async function auditWcag(page: Page): Promise<void> {
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	const problems = result.violations.map(
		(v) =>
			`${v.id}: ${v.help} (${v.nodes
				.map((n) => n.target.join(' '))
				.slice(0, 3)
				.join(', ')})`
	);
	expect(problems).toEqual([]);
}

/** Inserts a step through the nth "+" on the canvas lines, picked by its words. */
async function insertStepViaEdgePlus(
	page: Page,
	edgeIndex: number,
	label: string,
	settings: Record<string, string> = {}
): Promise<void> {
	await insertStepViaPicker(page, label, settings, edgeIndex);
}

/** A log step: the only setting it needs is its message. */
const LOG_STEP: [string, Record<string, string>] = [
	'Write to the log',
	{ Message: 'Inserted by e2e' }
];

async function clickContextMenuItem(page: Page, label: string | RegExp): Promise<void> {
	const menu = page.getByTestId('studio-node-context-menu');
	await expect(menu).toBeVisible();
	const name = typeof label === 'string' ? label : label;
	await menu.getByRole('menuitem', { name, exact: typeof label === 'string' }).click();
}

async function runValidateAndExpectClean(page: Page): Promise<void> {
	await studioMoreAction(page, 'Validate');
	await expect(page.getByTestId('studio-syntax-paused-banner')).toBeHidden();
	await expect(page.getByTestId('studio-status-banner')).toContainText('Valid');
	await expect(page.getByTestId('studio-problems')).toHaveCount(0);
}

/** No Save button: the draft saves itself; when something is still unsaved, Cmd/Ctrl+S. */
async function saveWorkflowViaToolbar(page: Page): Promise<void> {
	const state = studioStateText(page);
	const text = (await state.textContent()) ?? '';
	if (/^\s*Live/.test(text) || /Saved/.test(text)) return;
	await page.keyboard.press('ControlOrMeta+s');
	await expectDraftSaved(page);
}

/** Compiling happens on Publish: publish the draft (when there is one) and check compile. */
async function compileWorkflowViaToolbar(page: Page): Promise<void> {
	const publishBtn = page.getByRole('button', { name: /^Publish$/ });
	if (await publishBtn.isDisabled()) return;
	const responsePromise = page.waitForResponse(
		(res) => res.url().includes('/compile') && res.request().method() === 'POST',
		{ timeout: 15000 }
	);
	await publishBtn.click();
	const dialog = page.getByRole('dialog', { name: /Publish version \d+\?/ });
	await dialog.getByRole('button', { name: /^Publish v\d+$/ }).click();
	const res = await responsePromise;
	expect(res.ok()).toBe(true);
	await expect(dialog).toBeHidden();
	await expect(page.getByTestId('studio-status-banner')).toContainText(/Published v\d+/);
}

/** "Try this step" sits under the panel's More section. */
async function tryThisStep(page: Page): Promise<void> {
	await openPanelSection(page, 'More');
	await page.getByTestId('studio-inspector').getByTestId('inspector-try-step').click();
}

async function expectShowBindings(page: Page, on: boolean): Promise<void> {
	const menu = await openStudioMoreMenu(page);
	await expect(menu.getByRole('menuitemcheckbox', { name: /Show bindings/i })).toHaveAttribute(
		'aria-checked',
		String(on)
	);
	await closeStudioMoreMenu(page);
}

function noteCards(page: Page): Locator {
	return page.getByTestId('studio-canvas').getByTestId('studio-note-card');
}

/** A step's note is written in the panel's Note field (a comment in the source). */
async function setStepNote(page: Page, nodeId: string, text: string): Promise<void> {
	await selectCanvasNode(page, nodeId);
	const field = page.getByTestId('studio-inspector').getByLabel('Note', { exact: true });
	await field.fill(text);
	await field.blur();
}

// ---------------------------------------------------------------------------
// Realistic Domain Workflows for Tier 4 Scenarios
// ---------------------------------------------------------------------------

const ORDER_REORDER_LISP_SOURCE = `(ns e2e.order-reorder
  (:require [runtara.core :as wf]))

(def config
  {:name "Order Re-Order & Inventory Approval"
   :description "Checks stock level against reorder threshold and requests approval when low"
   :durable true
   :inputs {:sku {:type :string :required true}
            :qty {:type :integer :required true}
            :unitPrice {:type :number :required true}}
   :variables {:reorderThreshold {:type :integer :value 25}}})

(defn run [data {:keys [variables]}]
  (let [order-total (* (:qty data) (:unitPrice data))
        low-stock (< (:qty data) (:reorderThreshold variables))
        _ (wf/log :info (str "SKU " (:sku data) " total=" order-total) {:id "log-stock-check"})]
    (if low-stock
      (let [approval (wf/wait-for-signal
                       {:id "inventory-approval"
                        :timeout-ms 60000
                        :response-schema {:approved {:type :boolean :required true}}})]
        {:sku (:sku data) :status "reorder-pending" :approved (:approved approval)})
      {:sku (:sku data) :status "ok" :total order-total})))
`;

const PARALLEL_VENDOR_QUOTE_LISP_SOURCE = `(ns e2e.parallel-vendor-quotes
  (:require [runtara.core :as wf]))

(def config
  {:name "Parallel Vendor Quote & Invoice Pipeline"
   :description "Fetches vendor quotes in parallel and compares totals"
   :durable true
   :inputs {:sku {:type :string :required true}
            :quantity {:type :integer :required true}}})

(defn run [data]
  (let [qty (:quantity data)
        quotes (let [vendorA (future (do (wf/log :info (str "Requesting Vendor A for " (:sku data)) {:id "quote-vendor-a"}) {:unitPrice 12.5 :vendor "A"})) vendorB (future (do (wf/log :info (str "Requesting Vendor B for " (:sku data)) {:id "quote-vendor-b"}) {:unitPrice 11.8 :vendor "B"}))] {:vendorA @vendorA :vendorB @vendorB})
        quote-a (:vendorA quotes)
        quote-b (:vendorB quotes)
        total-a (* qty (:unitPrice quote-a))
        total-b (* qty (:unitPrice quote-b))
        best-vendor (if (<= total-a total-b) "A" "B")
        _ (wf/log :info (str "Selected vendor " best-vendor) {:id "log-best-vendor"})]
    {:bestVendor best-vendor :totalA total-a :totalB total-b}))
`;

const DACH_TRANSLATION_LISP_SOURCE = `(ns e2e.dach-translation
  (:require [runtara.core :as wf]))

(def config
  {:name "DACH Article AI Translation"
   :description "Translates catalog articles for DE/AT/CH storefronts"
   :durable true
   :inputs {:articles {:type :array :required true}}})

(defn run [data]
  (let [translated ^{:id "split-articles" :parallelism 2 :batch-size 1} (map-indexed (fn [idx article] (let [ai-res (wf/ai-agent
                                      {:id "translate-dach"
                                       :name "Translate DACH Copy"
                                       :system "Translate retail product descriptions into DACH German."
                                       :user (str "Article #" idx ": " (:title article))
                                       :model "gpt-4o-mini"
                                       :temperature 0.2
                                       :max-tokens 512})]
                         {:idx idx :translated ai-res})) (:articles data))]
    {:count (count translated) :results translated}))
`;

const PAYMENT_ESCALATION_LISP_SOURCE = `(ns e2e.payment-escalation
  (:require [runtara.core :as wf]))

(def config
  {:name "Payment Retry & Signal Escalation"
   :description "Handles transient payment errors and escalates manual review via signal"
   :durable true
   :inputs {:paymentId {:type :string :required true}
            :amount {:type :number :required true}}})

(defn run [data]
  (let [attempt (wf/try
                  (fn []
                    (wf/log :info (str "Charging payment " (:paymentId data)) {:id "charge-payment"})
                    {:charged true})
                  (fn [err]
                    (cond
                      (= (:category err) "transient")
                      (do
                        (wf/delay 500 {:id "retry-backoff"})
                        {:charged false :retryable true})
                      :else
                      (wf/fail {:category :permanent
                                :code "PAYMENT_DECLINED"
                                :message (str "Declined: " (:message err))
                                :id "fail-payment"}))))
        decision (wf/wait-for-signal
                   {:id "escalate-payment"
                    :timeout-ms 60000
                    :response-schema {:action {:type :string :required true}}
                    :on-wait (fn [sig]
                               (wf/log :info (str "Escalation waiting: " sig) {:id "on-wait-escalate"}))})]
    {:paymentId (:paymentId data) :attempt attempt :decision decision}))
`;

const NIGHTLY_STOCK_STATE_LISP_SOURCE = `(ns e2e.nightly-stock-state
  (:require [runtara.core :as wf]))

(def config
  {:name "Nightly Stock State Machine"
   :description "Bounded stock reconciliation loop persisting state snapshots"
   :durable true
   :inputs {:initialStock {:type :integer :required true}
            :minThreshold {:type :integer :required true}}
   :state {:remaining {:type :integer}
           :status {:type :string}}})

(defn- deficit [stock threshold]
  (max 0 (- threshold stock)))

(defn run [data]
  (let [needed (deficit (:initialStock data) (:minThreshold data))
        loop-res ^{:id "stock-sync-loop" :timeout-ms 15000} (loop [_prev nil idx 0] (if (and (< idx 3) (< idx 2)) (recur (do (wf/delay 50 {:id "poll-warehouse"}) {:batch idx}) (inc idx)) _prev))
        _ (wf/set-state {:remaining (:initialStock data)
                         :status (if (> needed 0) "reorder" "healthy")}
                        {:id "persist-stock-state"})
        snapshot (wf/get-state {:id "read-stock-state"})]
    {:needed needed :loop loop-res :snapshot snapshot}))
`;

// ---------------------------------------------------------------------------
// Tier 3 — Cross-Feature Pairwise Combinations (T3-S01 through T3-S15)
// ---------------------------------------------------------------------------

test.describe('Tier 3 — Cross-Feature Pairwise Combinations', () => {
	test('T3-S01: Show bindings OFF + Data-Flow hover -> transitive DataFlowEdge & +N transforms popover', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s01'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await toggleShowBindings(page, true);
			const initialBindingCount = await page.getByTestId('studio-node-binding').count();
			expect(initialBindingCount).toBeGreaterThanOrEqual(2);

			await toggleShowBindings(page, false);
			await expect(page.getByTestId('studio-node-binding')).toHaveCount(0);

			const collapsedPill = page.getByTestId('studio-collapsed-bindings').first();
			await expect(collapsedPill).toBeVisible();
			await expect(collapsedPill).toContainText(/\+\d+\s+transforms?/i);

			await collapsedPill.click();
			const popover = page.getByTestId('studio-collapsed-bindings-popover');
			await expect(popover).toBeVisible();
			await expect(popover).toContainText(/tax|total|tag/);
			await page.keyboard.press('Escape');

			await hoverCanvasNode(page, 'log-total');
			const transitiveEdges = page.locator(
				'[data-testid="studio-edge-dataflow"][data-transitive="true"]'
			);
			await expect(transitiveEdges.first()).toBeVisible();
			expect(await transitiveEdges.count()).toBeGreaterThanOrEqual(1);
			await assertNoNodeOverlap(canvasNodes(page));
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S02: + StepPickerDialog (InsertAt) + CodeMirror 6 -> canvas insertion updates .clj span & highlights node', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s02'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');

			const beforeSteps = await page.getByTestId('studio-node-step').count();
			const beforeCode = await getCodeMirrorText(page);

			await insertStepViaEdgePlus(page, 0, ...LOG_STEP);

			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(beforeSteps + 1);
			const afterCode = await getCodeMirrorText(page);
			expect(afterCode).not.toBe(beforeCode);
			expect(afterCode).toMatch(/wf\/(delay|log)/);

			const lastStep = page.getByTestId('studio-node-step').last();
			await lastStep.click();
			await expect(page.getByTestId('studio-inspector')).toBeVisible();
			await expect(page.getByTestId('studio-code-pane').locator('.cm-editor')).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S03: BindingInspectorForm live pure-eval preview + Test step in REPL -> consistent stdlibMode linked result', async ({
		page
	}) => {
		// BUG (mock REPL): src/mocks/repl.ts buildValidationWrapper() wraps the expression in a
		// `(def config {:name "REPL Session"})` with no :variables, and the rebuilt validation WASM
		// (925fbb1) now rejects reads of undeclared variables, so trying `tax`
		// (`(* (:amount data) (:taxRate variables))`) fails with L043 "variable `taxRate` is not
		// declared in `:variables`" although the workflow declares it and the request sends it.
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s03'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			const runsBefore = await listExecutionsViaApi(page, wf.id);
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await toggleShowBindings(page, true);

			await selectCanvasNode(page, 'tax');
			const inspector = page.getByTestId('studio-inspector');
			await expect(inspector).toBeVisible();
			const purePreview = page.getByTestId('inspector-pure-eval-preview');
			await expect(purePreview).toBeVisible();
			const previewText = (await purePreview.innerText()).trim();
			expect(previewText.length).toBeGreaterThan(0);

			const evalResPromise = page.waitForResponse(
				(res) => res.url().includes('/api/runtime/repl/eval') && res.request().method() === 'POST'
			);
			await tryThisStep(page);
			const evalRes = await evalResPromise;
			expect(evalRes.ok()).toBe(true);
			const evalPayload = extractReplPayload(await evalRes.json());
			expect(evalPayload.stdlibMode).toBe('linked');

			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);
			await expect(page.getByTestId('repl-result')).toBeVisible();
			await expect(page.getByTestId('repl-error')).toBeHidden();

			const runsAfter = await listExecutionsViaApi(page, wf.id);
			expect(runsAfter.length).toBe(runsBefore.length);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S04: WrapInTry context refactor + DeleteNode downstream consumer warning -> cancel then confirm', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s04'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await toggleShowBindings(page, true);

			await openNodeContextMenu(page, 'log-total');
			await clickContextMenuItem(page, 'Put inside If it fails');
			await expect(
				page
					.getByTestId('studio-canvas')
					.locator('[data-testid="studio-node-container"][data-node-kind="Try"]')
					.filter({ hasText: /If it fails/i })
					.first()
			).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await openNodeContextMenu(page, 'tax');
			await clickContextMenuItem(page, 'Remove');

			const warningDialog = page
				.getByRole('alertdialog')
				.or(page.getByRole('dialog', { name: /Downstream|Confirm|Delete/i }))
				.first();
			await expect(warningDialog).toBeVisible();
			await expect(warningDialog).toContainText(/total/i);

			await warningDialog.getByRole('button', { name: /^Cancel$/i }).click();
			await expect(warningDialog).toBeHidden();
			await expect(page.getByTestId('studio-canvas').locator('[data-node-id="tax"]')).toBeVisible();

			await openNodeContextMenu(page, 'tax');
			await clickContextMenuItem(page, 'Remove');
			await expect(warningDialog).toBeVisible();
			await warningDialog.getByRole('button', { name: /^(Confirm|Delete)$/i }).click();
			await expect(warningDialog).toBeHidden();
			await expect(page.getByTestId('studio-canvas').locator('[data-node-id="tax"]')).toHaveCount(
				0
			);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S05: Syntax error canvas paused + Undo + Cmd+Shift+F Format -> resumes with zero overlaps', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s05'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			const initialCount = await canvasNodes(page).count();
			expect(initialCount).toBeGreaterThan(2);

			await replaceCodeMirrorText(page, INVALID_SYNTAX_LISP_SOURCE);
			const banner = page.getByTestId('studio-syntax-paused-banner');
			await expect(banner).toBeVisible();
			await expect(banner).toContainText('Syntax error — canvas paused');
			expect(await canvasNodes(page).count()).toBe(initialCount);

			const unformattedValid = SMOKE_LISP_SOURCE.replace(
				'(let [tag (format-tag (:orderId data))',
				'(let [tag   (format-tag (:orderId   data))\n\n'
			);
			await replaceCodeMirrorText(page, unformattedValid);
			await expect(banner).toBeHidden();

			await page.getByTestId('studio-code-pane').locator('.cm-content').first().click();
			await page.keyboard.press('ControlOrMeta+Shift+F');
			const formattedText = await getCodeMirrorText(page);
			expect(formattedText).not.toContain('(:orderId   data)');
			await expect(banner).toBeHidden();

			await page.getByRole('button', { name: /^Undo$/i }).click();
			await expect(page.getByTestId('studio-canvas')).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('an edit that cannot be saved asks before the page is left', async ({ page }) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('unsaved-leave'),
			lispSource: SMOKE_LISP_SOURCE
		});
		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			await replaceCodeMirrorText(page, INVALID_SYNTAX_LISP_SOURCE);
			await expect(page.getByTestId('studio-syntax-paused-banner')).toBeVisible();

			// Leaving through the app asks first; staying keeps the text.
			await page.getByTestId('breadcrumb').getByRole('link').first().click();
			await expect(page.getByTestId('unsaved-leave')).toBeVisible();
			await page.getByRole('button', { name: 'Keep editing' }).click();
			await expect(page).toHaveURL(new RegExp(`/workflows/${wf.id}/edit`));
			expect(await getCodeMirrorText(page)).toBe(INVALID_SYNTAX_LISP_SOURCE);

			// Leave anyway goes.
			await page.getByTestId('breadcrumb').getByRole('link').first().click();
			await page.getByTestId('leave-unsaved').click();
			await expect(page).not.toHaveURL(/\/edit$/);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S06: a split collapsed container + LayoutSidecar sticky note + Save + reload -> persists without mutating lispSource', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s06'),
			lispSource: CONTAINERS_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			const initialLisp = (await getWorkflowSourceViaApi(page, wf.id)).source;

			const splitContainer = page
				.getByTestId('studio-canvas')
				.locator('[data-testid="studio-node-container"][data-node-id="split-items"]')
				.first();
			await expect(splitContainer).toBeVisible();
			await splitContainer.getByRole('button', { name: /Collapse|Toggle/i }).click();
			await expect(splitContainer).toContainText(/\b1\s+step|\d+\s+steps/i);

			// Notes are comments in the source now: note the split, then save the draft.
			await setStepNote(page, 'split-items', 'Split batch review note');
			await expect(noteCards(page).first()).toBeVisible();

			await saveWorkflowViaToolbar(page);
			await reloadStudio(page);

			const reloadedSplit = page
				.getByTestId('studio-canvas')
				.locator('[data-testid="studio-node-container"][data-node-id="split-items"]')
				.first();
			await expect(reloadedSplit).toBeVisible();
			await expect(reloadedSplit).toContainText(/\b1\s+step|\d+\s+steps/i);
			await expect(noteCards(page).first()).toBeVisible();

			// The only change to the code is the note's comment; the collapse lives in the sidecar.
			const stored = await getWorkflowSourceViaApi(page, wf.id);
			expect(stored.source).toContain('Split batch review note');
			expect(stored.source.replace(/^\s*;+\s*Split batch review note\s*\n/m, '')).toBe(initialLisp);
			expect(JSON.stringify(stored.layoutSidecarJson)).toContain('split-items');
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S07: HelpersDrawer (defn- ...) upsert + BindingChipNode call + Test step in REPL -> helper available in REPL', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s07'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await toggleShowBindings(page, true);

			await studioMoreAction(page, 'Helpers');
			const drawer = page.getByTestId('studio-helpers-drawer');
			await expect(drawer).toBeVisible();
			await expect(drawer).toContainText('format-tag');

			// The drawer's form is for a new helper unless one is being edited.
			await drawer.getByLabel(/Name/i).first().fill('apply-discount');
			await drawer
				.getByLabel(/Params|Parameters/i)
				.first()
				.fill('[amount]');
			await drawer.getByLabel(/Body/i).first().fill('(* amount 0.9)');
			await drawer
				.getByRole('button', { name: /Save|Apply|Add/i })
				.last()
				.click();
			await expect(drawer).toContainText('apply-discount');
			await drawer.getByRole('button', { name: 'Close', exact: true }).click();
			await expect(drawer).toBeHidden();

			await selectCanvasNode(page, 'tax');
			const inspector = page.getByTestId('studio-inspector');
			const exprInput = inspector.getByLabel('How it is worked out');
			await exprInput.fill('(apply-discount 100)');
			await exprInput.blur();
			await expect
				.poll(async () => (await getWorkflowSourceViaApi(page, wf.id)).source)
				.toContain('(apply-discount 100)');

			const evalPromise = page.waitForResponse(
				(res) => res.url().includes('/api/runtime/repl/eval') && res.request().method() === 'POST'
			);
			await tryThisStep(page);
			const evalRes = await evalPromise;
			expect(evalRes.ok()).toBe(true);
			const evalPayload = extractReplPayload(await evalRes.json());
			expect(evalPayload.stdlibMode).toBe('linked');

			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);
			await expect(page.getByTestId('repl-result')).toContainText('90');
			await expect(page.getByTestId('repl-error')).toBeHidden();
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S08: WorkflowConfigForm :inputs/:variables edit + Validate + Compile -> compiles cleanly', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s08'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			await selectCanvasNode(page, 'start');

			const inspector = page.getByTestId('studio-inspector');
			await expect(inspector).toBeVisible();
			// Settings (:variables) are under More.
			await openPanelSection(page, 'More');
			await inspector.getByRole('button', { name: '+ Add a setting' }).click();
			await inspector.getByLabel('Setting name').fill('regionCode');
			await inspector.getByLabel('Value', { exact: true }).fill('"DACH"');
			await inspector.getByRole('button', { name: 'Add setting', exact: true }).click();

			await expect.poll(() => getCodeMirrorText(page)).toContain('regionCode');
			await runValidateAndExpectClean(page);
			await saveWorkflowViaToolbar(page);
			await compileWorkflowViaToolbar(page);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S09: Flow | Split | Code mode switching + CM6 cursor sync + Data-Flow toggle -> preserves selection & overlays', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s09'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			// Data flow is drawn for the selected step (there is no Data-Flow switch any more).
			await selectCanvasNode(page, 'log-total');
			await expect(page.getByTestId('studio-edge-dataflow').first()).toBeVisible();

			await setViewMode(page, 'Split');
			await expect(page.getByTestId('studio-canvas')).toBeVisible();
			await expect(page.getByTestId('studio-code-pane')).toBeVisible();
			await expect(page.getByTestId('studio-edge-dataflow').first()).toBeVisible();
			await expect(page.getByTestId('inspector-heading')).toContainText('Log total');

			await setViewMode(page, 'Code');
			await expect(page.getByTestId('studio-code-pane')).toBeVisible();
			await expect(page.getByTestId('studio-canvas')).toBeHidden();

			const targetLine = page
				.getByTestId('studio-code-pane')
				.locator('.cm-line')
				.filter({ hasText: 'mark-processed' })
				.first();
			const targetToken = targetLine.getByText('mark-processed').first();
			await targetToken.scrollIntoViewIfNeeded();
			await expect(targetToken).toBeVisible();
			await targetToken.click();
			await expect(page.getByTestId('inspector-heading')).toContainText('Mark processed');

			await setViewMode(page, 'Flow');
			await expect(page.getByTestId('studio-canvas')).toBeVisible();
			await expect(page.getByTestId('studio-edge-dataflow').first()).toBeVisible();
			await expect(page.getByTestId('inspector-heading')).toContainText('Mark processed');
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S10: futures branch attribution + inspector-lineage-chip navigation -> selects exact branch node', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s10'),
			lispSource: DATAFLOW_SHADOWING_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await toggleShowBindings(page, true);

			await selectCanvasNode(page, 'a-out');
			const inspector = page.getByTestId('studio-inspector');
			await expect(inspector).toBeVisible();

			const producerChip = inspector
				.locator('[data-testid="inspector-lineage-chip"][data-lineage-direction="producer"]')
				.first();
			await expect(producerChip).toBeVisible();
			const targetNodeId = await producerChip.getAttribute('data-target-node-id');
			expect(targetNodeId).toBeTruthy();

			await producerChip.click();
			// The panel now shows the producer (its heading is its name in words).
			await expect(
				page.getByTestId('studio-canvas').locator(`[data-node-id="${targetNodeId}"]`).first()
			).toHaveClass(/border-brand/);
			await expect(inspector.getByTestId('inspector-heading')).not.toContainText('A out');
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S11: Save -> Compile -> Run -> ?run= overlay + Replay from here in REPL', async ({
		page
	}) => {
		test.setTimeout(60_000);
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s11'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await saveWorkflowViaToolbar(page);
			await compileWorkflowViaToolbar(page);

			const executeResPromise = page.waitForResponse(
				(res) =>
					res.request().method() === 'POST' && res.url().includes(`/workflows/${wf.id}/execute`)
			);
			const runBtn = page.getByRole('button', { name: /^Test run$/i });
			await runBtn.click();
			const runDialog = page.getByRole('dialog', { name: /Test run/i }).first();
			if (await runDialog.isVisible().catch(() => false)) {
				const orderInput = runDialog.getByLabel(/orderId/i).first();
				if (await orderInput.isVisible().catch(() => false)) {
					await orderInput.fill('ord-101');
				}
				const amountInput = runDialog.getByLabel(/amount/i).first();
				if (await amountInput.isVisible().catch(() => false)) {
					await amountInput.fill('150');
				}
				await runDialog.getByRole('button', { name: /^Run$/ }).click();
			}

			const execRes = await executeResPromise;
			expect(execRes.ok()).toBe(true);
			const execJson = extractReplPayload(await execRes.json());
			const rawInstanceId = execJson.id ?? execJson.instanceId;
			const instanceId =
				typeof rawInstanceId === 'string'
					? rawInstanceId
					: typeof rawInstanceId === 'number'
						? String(rawInstanceId)
						: '';
			expect(instanceId.length).toBeGreaterThan(0);

			if (!/[?&]run=/.test(page.url())) {
				await openStudio(page, `/workflows/${wf.id}/edit?run=${encodeURIComponent(instanceId)}`);
			}
			const markNode = page
				.getByTestId('studio-canvas')
				.locator('[data-node-id="mark-processed"]')
				.first();
			await expect(markNode.getByTestId('studio-node-run-badge')).toBeVisible({ timeout: 20_000 });

			await selectCanvasNode(page, 'mark-processed');
			const replayBtn = page.getByTestId('studio-inspector').getByTestId('inspector-replay-step');
			await expect(replayBtn).toBeVisible();
			await replayBtn.click();
			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);
			await expect(page.getByTestId('repl-result')).toBeVisible();
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S12: MINIMAL_SINGLE_EXPR_LISP_SOURCE InsertAt (auto-let wrap) -> DeleteNode (empty let unwrap) -> minimal round-trip', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s12'),
			lispSource: MINIMAL_SINGLE_EXPR_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');

			const initialCode = await getCodeMirrorText(page);
			expect(initialCode).not.toContain('(let [');

			await insertStepViaEdgePlus(page, 0, ...LOG_STEP);
			await expect.poll(() => getCodeMirrorText(page)).toContain('(let [');

			const insertedStep = page
				.getByTestId('studio-canvas')
				.locator('[data-testid="studio-node-step"]:not([data-node-id="log-1"])')
				.first();
			const insertedId = await insertedStep.getAttribute('data-node-id');
			expect(insertedId).toBeTruthy();

			await openNodeContextMenu(page, insertedId!);
			await clickContextMenuItem(page, 'Remove');
			const confirmDialog = page
				.getByRole('alertdialog')
				.or(page.getByRole('dialog', { name: /Downstream|Confirm|Delete/i }))
				.first();
			if (await confirmDialog.isVisible().catch(() => false)) {
				await confirmDialog.getByRole('button', { name: /^(Confirm|Delete)$/i }).click();
			}

			await expect.poll(() => getCodeMirrorText(page)).not.toContain('(let [');
			await runValidateAndExpectClean(page);
			await assertNoNodeOverlap(canvasNodes(page));
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S13: wf/set-state insertion + wf/get-state consumer -> state DataFlowEdge + REPL state round-trip', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s13'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await selectCanvasNode(page, 'mark-processed');

			const stateEdges = page.locator(
				'[data-testid="studio-edge-dataflow"][data-from-node="mark-processed"]'
			);
			await expect(stateEdges.first()).toBeVisible();

			await page
				.getByTestId('studio-canvas')
				.locator('[data-node-kind="GetState"]')
				.first()
				.click();
			await tryThisStep(page);
			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);

			await fillReplInput(page, '(wf/set-state {:stage "ready"})');
			const setStateResPromise = page.waitForResponse(
				(res) => res.url().includes('/api/runtime/repl/eval') && res.request().method() === 'POST'
			);
			await page.getByTestId('repl-eval-btn').click();
			const setStateRes = await setStateResPromise;
			expect(setStateRes.ok()).toBe(true);
			await expect(page.getByTestId('repl-error')).toBeHidden();

			await fillReplInput(page, '(wf/get-state)');
			const getStateResPromise = page.waitForResponse(
				(res) => res.url().includes('/api/runtime/repl/eval') && res.request().method() === 'POST'
			);
			await page.getByTestId('repl-eval-btn').click();
			const getStateRes = await getStateResPromise;
			expect(getStateRes.ok()).toBe(true);
			await expect(page.getByTestId('repl-result')).toContainText(/ready/i);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S14: Add note + Show bindings toggle + Undo/Redo -> Undo reverts AST edits without losing UI toggles/notes', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t3-s14'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setStepNote(page, 'log-total', 'Kept through undo');
			await expect(noteCards(page).first()).toBeVisible();

			await toggleShowBindings(page, false);
			const stepsBefore = await page.getByTestId('studio-node-step').count();

			await insertStepViaEdgePlus(page, 0, ...LOG_STEP);
			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(stepsBefore + 1);

			await page.getByRole('button', { name: /^Undo$/i }).click();
			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(stepsBefore);
			await expect(noteCards(page).first()).toBeVisible();
			await expectShowBindings(page, false);

			await page.getByRole('button', { name: /^Redo$/i }).click();
			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(stepsBefore + 1);
			await expect(noteCards(page).first()).toBeVisible();
			await expectShowBindings(page, false);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T3-S15: /new workflow creation -> /workflows/[id]/edit Studio mount -> workflow page -> editor -> Validate', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		let createdId = '';

		try {
			const wfName = uniqueName('t3-s15-new');
			if (!isLiveServer()) {
				await page.goto('/new?fixture=acme');
				await page.waitForFunction(() =>
					Boolean((window as unknown as { __mock?: unknown }).__mock)
				);
			} else {
				await page.goto('/new');
			}

			const wizard = page.getByTestId('new-workflow-page');
			const workspace = page.getByTestId('studio-workspace');
			const nameInput = page.getByLabel(/Workflow name|Name/i).first();
			await wizard.or(workspace).or(nameInput).first().waitFor({ state: 'visible' });

			if (await wizard.isVisible()) {
				await page.getByTestId('source-request').click();
				await page.getByTestId('send-sample').click();
				const wizardNameInput = page.getByTestId('workflow-name');
				await wizardNameInput.waitFor({ state: 'visible' });
				await wizardNameInput.fill(wfName);
				await page.getByTestId('open-editor').click();
				await page.waitForURL(/\/workflows\/[^/?]+/);
			} else if (await nameInput.isVisible().catch(() => false)) {
				await nameInput.fill(wfName);
				const createBtn = page
					.getByRole('button', { name: /^(Create|Create workflow|Start|Save)$/i })
					.first();
				await createBtn.click();
			}

			await waitForStudioReady(page);
			if (!/\/workflows\/[^/?]+/.test(page.url())) {
				await saveWorkflowViaToolbar(page);
			}
			await expect(page).toHaveURL(/\/workflows\/[^/?]+/);
			const match = page.url().match(/\/workflows\/([^/?]+)/);
			createdId = match?.[1] ? decodeURIComponent(match[1]) : '';
			expect(createdId).not.toBe('');

			// The workflow's page comes first; its Edit opens the editor again.
			await closeMockStreamsIfActive(page);
			await page.goto(`/workflows/${encodeURIComponent(createdId)}`);
			if (!isLiveServer()) {
				await page.waitForFunction(() =>
					Boolean((window as unknown as { __mock?: unknown }).__mock)
				);
			}
			await page.getByTestId('workflow-page').waitFor({ state: 'visible' });
			await page.getByTestId('open-editor').click();
			await expect(page).toHaveURL(new RegExp(`/workflows/${encodeURIComponent(createdId)}/edit$`));
			await waitForStudioReady(page);
			await expect(page.getByTestId('studio-workspace')).toBeVisible();
			await expect(page.getByTestId('studio-canvas')).toBeVisible();
			await expect(page.getByTestId('placeholder')).toHaveCount(0);

			await runValidateAndExpectClean(page);
			await saveWorkflowViaToolbar(page);
		} finally {
			dispose();
			if (createdId) {
				await deleteWorkflowViaApi(page, createdId);
			}
		}
		expect(errors).toEqual([]);
	});
});

// ---------------------------------------------------------------------------
// Tier 4 — Real-World Application Scenarios (T4-S01 through T4-S08)
// ---------------------------------------------------------------------------

test.describe('Tier 4 — Real-World Application Scenarios', () => {
	test('T4-S01: Order Re-Order & Inventory Approval Flow -> edit variable, insert wf/log, Format, Validate, Save, Compile, Run', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s01-reorder'),
			lispSource: ORDER_REORDER_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			await assertNoNodeOverlap(canvasNodes(page));

			await selectCanvasNode(page, 'start');
			const inspector = page.getByTestId('studio-inspector');
			await expect(inspector).toBeVisible();
			// Settings (:variables) are under More; a value applies when the field is left.
			await openPanelSection(page, 'More');
			const thresholdInput = inspector.getByLabel(/reorderThreshold/i).first();
			await expect(thresholdInput).toBeVisible();
			await thresholdInput.fill('50');
			await thresholdInput.blur();
			await expect.poll(() => getCodeMirrorText(page)).toMatch(/reorderThreshold[\s\S]*50/);

			const stepsBefore = await page.getByTestId('studio-node-step').count();
			await insertStepViaEdgePlus(page, 0, ...LOG_STEP);
			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(stepsBefore + 1);

			await studioMoreAction(page, 'Format');
			await runValidateAndExpectClean(page);
			await saveWorkflowViaToolbar(page);
			await compileWorkflowViaToolbar(page);

			const executeResPromise = page.waitForResponse(
				(res) =>
					res.request().method() === 'POST' && res.url().includes(`/workflows/${wf.id}/execute`)
			);
			await page.getByRole('button', { name: /^Test run$/i }).click();
			const runDialog = page.getByRole('dialog', { name: /Test run/i }).first();
			if (await runDialog.isVisible().catch(() => false)) {
				const skuInput = runDialog.getByLabel(/sku/i).first();
				if (await skuInput.isVisible().catch(() => false)) {
					await skuInput.fill('SKU-900');
				}
				const qtyInput = runDialog.getByLabel(/qty/i).first();
				if (await qtyInput.isVisible().catch(() => false)) {
					await qtyInput.fill('10');
				}
				const priceInput = runDialog.getByLabel(/unitPrice/i).first();
				if (await priceInput.isVisible().catch(() => false)) {
					await priceInput.fill('19.5');
				}
				await runDialog.getByRole('button', { name: /^Run$/ }).click();
			}

			const execRes = await executeResPromise;
			expect(execRes.ok()).toBe(true);
			const execJson = extractReplPayload(await execRes.json());
			const rawInstanceId = execJson.id ?? execJson.instanceId;
			const instanceId =
				typeof rawInstanceId === 'string'
					? rawInstanceId
					: typeof rawInstanceId === 'number'
						? String(rawInstanceId)
						: '';
			expect(instanceId.length).toBeGreaterThan(0);

			if (!/[?&]run=/.test(page.url())) {
				await openStudio(page, `/workflows/${wf.id}/edit?run=${encodeURIComponent(instanceId)}`);
			}
			await expect(page.getByTestId('studio-node-run-badge').first()).toBeVisible({
				timeout: 20_000
			});
			await assertNoNodeOverlap(canvasNodes(page));
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S02: Parallel Vendor Quote & Invoice Pipeline -> futures as branches, Show bindings ON/OFF, Data-Flow & lineage', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s02-parallel-quotes'),
			lispSource: PARALLEL_VENDOR_QUOTE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await expect(
				page
					.getByTestId('studio-canvas')
					.locator('[data-testid="studio-node-container"]')
					.filter({ hasText: /At the same time/i })
					.first()
			).toBeVisible();

			await toggleShowBindings(page, true);
			expect(await page.getByTestId('studio-node-binding').count()).toBeGreaterThanOrEqual(4);
			await assertNoNodeOverlap(canvasNodes(page));

			await toggleShowBindings(page, false);
			await expect(page.getByTestId('studio-node-binding')).toHaveCount(0);
			await expect(page.getByTestId('studio-collapsed-bindings').first()).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await toggleShowBindings(page, true);
			await hoverCanvasNode(page, 'log-best-vendor');
			await expect(page.getByTestId('studio-edge-dataflow').first()).toBeVisible();

			await selectCanvasNode(page, 'quote-a');
			const producerChip = page
				.getByTestId('studio-inspector')
				.locator('[data-testid="inspector-lineage-chip"][data-lineage-direction="producer"]')
				.first();
			await expect(producerChip).toBeVisible();
			const targetId = await producerChip.getAttribute('data-target-node-id');
			await producerChip.click();
			if (targetId) {
				await expect(
					page.getByTestId('studio-canvas').locator(`[data-node-id="${targetId}"]`).first()
				).toHaveClass(/border-brand/);
			}
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S03: DACH Article AI Translation -> split collapse/expand, wf/ai-agent config, sticky note, Save & reload', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s03-dach-ai'),
			lispSource: DACH_TRANSLATION_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await assertNoNodeOverlap(canvasNodes(page));

			await selectCanvasNode(page, 'translate-dach');
			const inspector = page.getByTestId('studio-inspector');
			await expect(inspector).toBeVisible();
			const modelInput = inspector.getByLabel('Model', { exact: true });
			await expect(modelInput).toBeVisible();
			await modelInput.fill('gpt-4o');
			await modelInput.blur();

			const splitContainer = page
				.getByTestId('studio-canvas')
				.locator('[data-testid="studio-node-container"][data-node-id="split-articles"]')
				.first();
			await splitContainer.getByRole('button', { name: /Collapse|Toggle/i }).click();
			await expect(splitContainer).toContainText(/\d+\s+steps?/i);
			await assertNoNodeOverlap(canvasNodes(page));

			await splitContainer.getByRole('button', { name: /Expand|Toggle/i }).click();
			await expect(
				page.getByTestId('studio-canvas').locator('[data-node-id="translate-dach"]')
			).toBeVisible();
			await expect(
				page.getByTestId('studio-canvas').locator('[data-node-id="translate-dach"]')
			).toContainText('gpt-4o');

			await splitContainer.getByRole('button', { name: /Collapse|Toggle/i }).click();
			await setStepNote(page, 'split-articles', 'Check the German copy');
			await expect(noteCards(page).first()).toBeVisible();

			await saveWorkflowViaToolbar(page);
			await reloadStudio(page);

			const saved = await getWorkflowSourceViaApi(page, wf.id);
			expect(saved.source).toContain('gpt-4o');

			const reloadedSplit = page
				.getByTestId('studio-canvas')
				.locator('[data-testid="studio-node-container"][data-node-id="split-articles"]')
				.first();
			await expect(reloadedSplit).toContainText(/\d+\s+steps?/i);
			await expect(noteCards(page).first()).toBeVisible();
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S04: Payment Retry & Signal Escalation -> wf/try catch rail, wf/wait-for-signal :on-wait, WrapInIf, Undo/Redo, Validate', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s04-payment-try'),
			lispSource: PAYMENT_ESCALATION_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await expect(
				page
					.getByTestId('studio-canvas')
					.locator('[data-testid="studio-node-container"]')
					.filter({ hasText: /If it fails/i })
					.first()
			).toBeVisible();
			await expect(
				page.getByTestId('studio-canvas').locator('[data-node-id="on-wait-escalate"]')
			).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await openNodeContextMenu(page, 'charge-payment');
			await clickContextMenuItem(page, 'Put inside Yes / no');
			await expect(page.getByTestId('studio-node-branch-header').first()).toBeVisible();
			await expect(page.getByTestId('studio-node-merge').first()).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await page.getByRole('button', { name: /^Undo$/i }).click();
			await expect(page.getByTestId('studio-node-branch-header')).toHaveCount(0);

			await page.getByRole('button', { name: /^Redo$/i }).click();
			await expect(page.getByTestId('studio-node-branch-header').first()).toBeVisible();

			await runValidateAndExpectClean(page);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S05: Nightly Stock State Machine -> loop, wf/set-state->wf/get-state, defn- helper, pure-eval preview & CM6 sync', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s05-stock-state'),
			lispSource: NIGHTLY_STOCK_STATE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			await toggleShowBindings(page, true);
			// Data flow is drawn for the selected step.
			await selectCanvasNode(page, 'persist-stock-state');

			await expect(
				page
					.getByTestId('studio-canvas')
					.locator('[data-testid="studio-node-container"][data-node-id="stock-sync-loop"]')
			).toBeVisible();
			await expect(
				page
					.getByTestId('studio-canvas')
					.locator('[data-testid="studio-edge-dataflow"][data-from-node="persist-stock-state"]')
					.first()
			).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await selectCanvasNode(page, 'needed');
			await expect(page.getByTestId('inspector-pure-eval-preview')).toBeVisible();

			const stateLine = page
				.getByTestId('studio-code-pane')
				.locator('.cm-line')
				.filter({ hasText: 'read-stock-state' })
				.first();
			await stateLine.getByText('read-stock-state').first().click();
			await expect(page.getByTestId('inspector-heading')).toContainText('Read stock state');
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S06: Live Server End-to-End Authoring & Linked REPL Verification -> stdlibMode linked & zero persisted instances', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s06-live-e2e'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			const beforeRuns = await listExecutionsViaApi(page, wf.id);
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');

			await toggleShowBindings(page, false);
			await expect(page.getByTestId('studio-collapsed-bindings').first()).toBeVisible();
			await toggleShowBindings(page, true);
			await expect(page.getByTestId('studio-node-binding').first()).toBeVisible();
			await assertNoNodeOverlap(canvasNodes(page));

			await hoverCanvasNode(page, 'log-total');
			await expect(page.getByTestId('studio-edge-dataflow').first()).toBeVisible();

			const stepsBefore = await page.getByTestId('studio-node-step').count();
			await insertStepViaEdgePlus(page, 0, ...LOG_STEP);
			await expect.poll(() => page.getByTestId('studio-node-step').count()).toBe(stepsBefore + 1);

			const cmText = await getCodeMirrorText(page);
			expect(cmText).toContain('wf/log');
			await runValidateAndExpectClean(page);

			await selectCanvasNode(page, 'total');
			const evalPromise = page.waitForResponse(
				(res) => res.url().includes('/api/runtime/repl/eval') && res.request().method() === 'POST'
			);
			await tryThisStep(page);
			const evalRes = await evalPromise;
			expect(evalRes.ok()).toBe(true);
			const evalPayload = extractReplPayload(await evalRes.json());
			expect(evalPayload.success).toBe(true);
			expect(evalPayload.value).toBe(11);
			expect(evalPayload.stdlibMode).toBe('linked');

			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);
			await expect(page.getByTestId('repl-result')).toBeVisible();
			await expect(page.getByTestId('repl-result')).toContainText('11');
			await expect(page.getByTestId('repl-error')).toBeHidden();

			const afterRuns = await listExecutionsViaApi(page, wf.id);
			expect(afterRuns.length).toBe(beforeRuns.length);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S07: Failed Run Triage & Replay @mock-only -> ?run= runtimeStepId badges, Replay from here in REPL, fix, Validate & Compile', async ({
		page
	}) => {
		test.skip(
			isLiveServer(),
			'T4-S07 uses mock simulator failStep() for deterministic failure triage'
		);

		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s07-failed-triage'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			const runId = await sim(page, 'newRun', wf.id);
			await sim(page, 'failStep', runId);

			await openStudio(page, `/workflows/${wf.id}/edit?run=${encodeURIComponent(runId)}`);
			await expect(page.getByTestId('studio-node-run-badge').first()).toBeVisible();
			await expect(
				page.getByTestId('studio-canvas').locator('[data-runtime-step-id]').first()
			).toBeVisible();

			await selectCanvasNode(page, 'log-total');
			await page.getByTestId('studio-inspector').getByTestId('inspector-replay-step').click();
			await expect(page.getByTestId('studio-repl-drawer')).toBeVisible();
			await expect(page.getByTestId('repl-stdlib-badge')).toContainText(/linked/i);

			await setViewMode(page, 'Split');
			const fixedSource = SMOKE_LISP_SOURCE.replace(
				'(wf/log :info (str "Order " tag " total=" total) {:id "log-total"})',
				'(wf/log :info (str "Recovered order " tag " total=" total) {:id "log-total"})'
			);
			await replaceCodeMirrorText(page, fixedSource);
			await runValidateAndExpectClean(page);
			await compileWorkflowViaToolbar(page);
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});

	test('T4-S08: Studio Accessibility, Narrow Viewport & Viewer RBAC Audit -> WCAG 2.1 AA, 390x844 overflow & viewer guard', async ({
		page
	}) => {
		const { errors, dispose } = attachErrorListeners(page);
		await bootstrapAppOrigin(page);
		const wf = await createLispWorkflowViaApi(page, {
			name: uniqueName('t4-s08-a11y-rbac'),
			lispSource: SMOKE_LISP_SOURCE
		});

		try {
			await openStudio(page, `/workflows/${wf.id}/edit`);
			await setViewMode(page, 'Split');
			await auditWcag(page);

			await studioMoreAction(page, 'Helpers');
			await expect(page.getByTestId('studio-helpers-drawer')).toBeVisible();
			await auditWcag(page);
			await page.keyboard.press('Escape');

			// A phone gets the read-only steps and runs view instead of the editor.
			await page.setViewportSize({ width: 390, height: 844 });
			await expect(page.getByTestId('studio-phone')).toBeVisible();
			await expect(page.getByTestId('studio-workspace')).toHaveCount(0);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - window.innerWidth
			);
			expect(overflow).toBeLessThanOrEqual(0);

			if (!isLiveServer()) {
				await page.setViewportSize({ width: 1360, height: 900 });
				await sim(page, 'setPermissions', 'viewer');
				await openStudio(page, `/workflows/${wf.id}/edit`);

				await expect(page.getByTestId('studio-workspace')).toBeVisible();
				await expect(page.getByTestId('studio-canvas')).toBeVisible();
				await expect(
					page.getByTestId('studio-canvas').getByTestId('studio-node-start')
				).toBeVisible();

				const publishBtn = page.getByRole('button', { name: /^Publish$/ }).first();
				const redoBtn = page.getByRole('button', { name: /^Redo$/i }).first();
				const undoBtn = page.getByRole('button', { name: /^Undo$/i }).first();
				let disabledChecked = 0;
				for (const btn of [publishBtn, redoBtn, undoBtn]) {
					if ((await btn.count()) > 0 && (await btn.isVisible())) {
						await expect(btn).toBeDisabled();
						disabledChecked++;
					}
				}
				expect(disabledChecked).toBeGreaterThanOrEqual(2);

				const insertButtons = page.getByRole('button', { name: /Insert step/i });
				const insertCount = await insertButtons.count();
				for (let i = 0; i < insertCount; i++) {
					const insertBtn = insertButtons.nth(i);
					if (await insertBtn.isVisible()) {
						await expect(insertBtn).toBeDisabled();
					}
				}
			}
		} finally {
			dispose();
			await deleteWorkflowViaApi(page, wf.id);
		}
		expect(errors).toEqual([]);
	});
});
