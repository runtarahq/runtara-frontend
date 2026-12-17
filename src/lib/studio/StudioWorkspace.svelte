<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { core } from '#lib/api/client.js';
	import type { RunStep, RunSummary } from '#lib/api/types.js';
	import BlobUploadField from '#lib/blobs/BlobUploadField.svelte';
	import DryRunDialog from '#lib/blobs/DryRunDialog.svelte';
	import { isBlobRef } from '#lib/domain/blob-ref.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Status from '#lib/ui/Status.svelte';
	import StudioCanvas from './canvas/StudioCanvas.svelte';
	import LispCodePane from './code/LispCodePane.svelte';
	import HelpersDrawer from './inspector/HelpersDrawer.svelte';
	import NodeContextMenu from './inspector/NodeContextMenu.svelte';
	import StepPickerDialog from './inspector/StepPickerDialog.svelte';
	import StudioInspector from './inspector/StudioInspector.svelte';
	import {
		formatValueLiteralForClojure,
		parseValueFromDraft,
		seedWorkflowSampleData
	} from './inspector/inspector-helpers';
	import ReplDrawer from './repl/ReplDrawer.svelte';
	import { ReplSessionState } from './repl/repl.svelte';
	import { RunOverlayController } from './repl/run-overlay.svelte';
	import { can, session } from '#lib/app/session.svelte.js';
	import { changeCountWords } from './draft-diff';
	import PublishDialog from './PublishDialog.svelte';
	import { createStudioStore, LispStudioState, type StudioViewMode } from './studio.svelte';
	import StudioMoreMenu from './StudioMoreMenu.svelte';
	import { readStudioView, writeStudioView } from './view-pref';
	import { readRunStep, runName, runReach, runStatusWords, runTook } from './run-words';
	import { sentenceCase, stepName } from './words';
	import { runLabelFromDraft, testRunLabel } from './inspector/records-words';
	import './studio-workspace.css';
	import type {
		CollapsedBindingSummary,
		DiagnosticView,
		InsertAnchor,
		LayoutSidecar,
		SourceSpanView,
		UiEdit,
		Viewport
	} from './types';

	let {
		store,
		initialSource,
		initialSidecar = null,
		workflowId,
		initialViewMode,
		initialShowBindings = true,
		readonly = false,
		runId = null,
		runSteps = null,
		onExitRun,
		onSelectRun,
		onTestStepInRepl,
		onReplayFromStepInRepl,
		bottomDrawer,
		toolbarExtra
	}: {
		store?: LispStudioState;
		initialSource?: string;
		initialSidecar?: LayoutSidecar | null;
		workflowId?: string;
		/** Overrides the person's remembered view (default Flow). */
		initialViewMode?: StudioViewMode;
		initialShowBindings?: boolean;
		readonly?: boolean;
		runId?: string | null;
		runSteps?: Record<string, RunStep> | Map<string, RunStep> | null;
		/** Leaving A run for Steps. */
		onExitRun?: () => void;
		/** A run was picked in A run (the route keeps it in ?run=). */
		onSelectRun?: (runId: string) => void;
		onTestStepInRepl?: (nodeId: string) => void;
		onReplayFromStepInRepl?: (nodeId: string, runtimeStepId?: string) => void;
		bottomDrawer?: Snippet;
		toolbarExtra?: Snippet;
	} = $props();

	const ownedStore = untrack(() => store) ? null : new LispStudioState();
	if (ownedStore) {
		createStudioStore(ownedStore);
	}
	const activeStore: LispStudioState = $derived(store ?? ownedStore!);

	const replSession = new ReplSessionState();
	const runOverlay = new RunOverlayController();
	let lastPropRunId: string | null | undefined = undefined;
	let dismissedPropRunId = $state<string | null>(null);

	$effect(() => {
		return () => {
			runOverlay.destroy();
		};
	});

	// The draft saves itself after edits; a read-only view never writes.
	$effect(() => {
		activeStore.autosaveEnabled = !readonly;
	});
	// Leaving the editor saves what is still waiting to be saved.
	$effect(() => {
		const s = activeStore;
		return () => {
			if (s.autosavePending) void s.saveNow();
		};
	});

	let initSignature = '';
	$effect(() => {
		const sig = `${Boolean(store)}::${workflowId ?? ''}::${initialSource !== undefined ? 'src' : 'none'}`;
		if (sig === initSignature) return;
		initSignature = sig;

		activeStore.viewMode = initialViewMode ?? readStudioView(session.me?.user_id) ?? 'flow';
		if (activeStore.showBindings !== initialShowBindings) {
			activeStore.showBindings = initialShowBindings;
		}
		if (!store) {
			const restorePropRun = () => {
				const prop = runId?.trim() || null;
				if (prop && dismissedPropRunId !== prop) {
					activeStore.activeRunId = prop;
				}
			};
			if (initialSource !== undefined) {
				void activeStore.initFromSource(initialSource, initialSidecar).then(restorePropRun);
			} else if (workflowId) {
				void activeStore.load(workflowId).then(restorePropRun);
			}
		}
	});

	$effect(() => {
		const nextProp = runId?.trim() || null;
		if (nextProp !== lastPropRunId) {
			lastPropRunId = nextProp;
			dismissedPropRunId = null;
			// The route echoing a run just started keeps its "freshly started" grace.
			if (untrack(() => activeStore.freshlyStartedRunId) !== nextProp) {
				activeStore.freshlyStartedRunId = null;
			}
			if (nextProp !== null) {
				activeStore.activeRunId = nextProp;
			} else if (activeStore.activeRunId !== null) {
				activeStore.activeRunId = null;
			}
		}
	});

	const activeOverlayRunId = $derived(
		activeStore.activeRunId ?? (runId && runId !== dismissedPropRunId ? runId : null)
	);
	const isFreshlyStartedRun = $derived(
		activeOverlayRunId !== null && activeStore.freshlyStartedRunId === activeOverlayRunId
	);

	$effect(() => {
		runOverlay.setRunId(activeOverlayRunId, { freshlyStarted: isFreshlyStartedRun });
	});

	let splitPercent = $state(54);
	let splitContainerEl = $state<HTMLDivElement | undefined>(undefined);
	let draggingSplit = $state(false);

	let codePaneRef = $state<{
		focusSpan: (span: SourceSpanView, nodeId?: string) => void;
	} | null>(null);

	let helpersOpen = $state(false);
	let stepPickerOpen = $state(false);
	let stepPickerAnchor = $state<InsertAnchor | null>(null);
	/** Viewport point of the clicked "+": the picker opens beside it. */
	let stepPickerAt = $state<{ x: number; y: number } | null>(null);
	let publishOpen = $state(false);
	let discardOpen = $state(false);
	let problemsOpen = $state(false);

	let contextMenuOpen = $state(false);
	let contextMenuX = $state(0);
	let contextMenuY = $state(0);
	let contextMenuNodeId = $state<string | null>(null);

	let warningOpen = $state(false);
	let warningTitle = $state('');
	let warningMessage = $state('');
	let warningEdit = $state<UiEdit | null>(null);
	let warningDialogEl = $state<HTMLDialogElement | undefined>(undefined);

	let runDialogOpen = $state(false);
	let dryRunOpen = $state(false);
	let runInputDrafts = $state<Record<string, string>>({});
	let runFileInputs = $state<Record<string, unknown>>({});
	// Test run's label: the record's key (16). Kept between runs, as the person typed it.
	let runLabelDraft = $state('');
	let runLabelError = $state<string | null>(null);
	let runInputErrors = $state<Record<string, string>>({});
	let runError = $state<string | null>(null);
	const canRun = $derived(can('workflow:execute'));

	let statusBanner = $state<string | null>(null);

	// An edit that has not been saved yet (invalid, conflicted, or failed to save) lives only here:
	// leaving would lose it, so the person is asked first.
	const unsavable = $derived(
		!readonly &&
			activeStore.dirty &&
			(activeStore.hasErrorDiagnostics ||
				activeStore.hasSyntaxError ||
				activeStore.conflict !== null ||
				activeStore.lastError !== null)
	);
	let leaveTo = $state<URL | null>(null);
	let leaving = false;
	beforeNavigate((nav) => {
		if (leaving || !nav.to || nav.type === 'leave') return;
		if (unsavable) {
			nav.cancel();
			leaveTo = nav.to.url;
			return;
		}
		if (!readonly && activeStore.dirty) {
			void activeStore.saveNow();
		}
	});
	function onBeforeUnload(e: BeforeUnloadEvent) {
		if (!unsavable && !(activeStore.dirty && !readonly)) return;
		e.preventDefault();
	}
	function leaveAnyway() {
		const to = leaveTo;
		leaveTo = null;
		if (!to) return;
		leaving = true;
		void goto(to);
	}

	const activeFlowGraph = $derived(activeStore.flowGraph ?? activeStore.lastValidFlowGraph);
	const runLabelAsk = $derived(testRunLabel(activeFlowGraph?.config));

	// Header state (spec 15, "Editing"): live, or a draft with its changes and save state.
	const liveVersion = $derived(activeStore.publishedVersion ?? activeStore.version);
	const editing = $derived(
		!readonly && (activeStore.dirty || (activeStore.isDraft && activeStore.changeCount !== 0))
	);
	const problemCount = $derived(
		activeStore.diagnostics.length || (activeStore.hasSyntaxError ? 1 : 0)
	);
	const errorCount = $derived(
		activeStore.diagnostics.filter((d) => d.severity === 'error').length ||
			(activeStore.hasSyntaxError ? 1 : 0)
	);
	const saveState = $derived(
		activeStore.publishing
			? 'Publishing…'
			: activeStore.saving
				? 'Saving…'
				: activeStore.dirty && activeStore.hasErrorDiagnostics
					? 'Not saved'
					: activeStore.justSaved && !activeStore.dirty
						? 'Saved'
						: null
	);
	const publishVersion = $derived(
		activeStore.isDraft ? activeStore.version : activeStore.version + 1
	);
	// Steps · A run (spec 15, "A run on the canvas"). A run in ?run= or one just started is A run.
	let runModeOn = $state(false);
	const inRunMode = $derived(runModeOn || activeOverlayRunId !== null);
	const effectiveRunSteps = $derived(runSteps ?? (inRunMode ? runOverlay.stepsById : null));
	const runFinished = $derived(runOverlay.runDetail?.status === 'completed');
	const currentRunReach = $derived(
		inRunMode && activeFlowGraph && effectiveRunSteps
			? runReach(activeFlowGraph, (n) => readRunStep(effectiveRunSteps, n), runFinished).nodes
			: null
	);
	const editLocked = $derived(readonly || inRunMode);
	const publishBlocked = $derived(
		editLocked ||
			!editing ||
			activeStore.publishing ||
			activeStore.hasErrorDiagnostics ||
			activeStore.conflict !== null
	);

	// This workflow's recent runs, for the run picker.
	let recentRuns = $state.raw<RunSummary[] | null>(null);
	let runsLoading = $state(false);
	let runsSeq = 0;
	let runPickerOpen = $state(false);

	async function loadRecentRuns(): Promise<RunSummary[]> {
		const wfId = activeStore.workflowId;
		if (!wfId) {
			recentRuns = [];
			return [];
		}
		const seq = ++runsSeq;
		runsLoading = true;
		try {
			const res = await core.runs({ workflowId: wfId, size: 20 });
			if (seq !== runsSeq) return recentRuns ?? [];
			recentRuns = res.data.content;
			return recentRuns;
		} catch {
			if (seq === runsSeq) recentRuns = recentRuns ?? [];
			return recentRuns ?? [];
		} finally {
			if (seq === runsSeq) runsLoading = false;
		}
	}

	// Entering A run (or opening one from a link) lists the runs once.
	$effect(() => {
		if (inRunMode && untrack(() => recentRuns === null && !runsLoading)) {
			void loadRecentRuns();
		}
	});

	/** The run on the canvas, named by who started it and when (01). */
	const selectedRunSummary = $derived.by(() => {
		if (!activeOverlayRunId) return null;
		const fromList = recentRuns?.find((r) => r.id === activeOverlayRunId) ?? null;
		const detail = runOverlay.runDetail?.id === activeOverlayRunId ? runOverlay.runDetail : null;
		return detail ?? fromList;
	});

	async function enterRunMode() {
		runModeOn = true;
		statusBanner = null;
		const list = await loadRecentRuns();
		if (!activeOverlayRunId && list.length > 0 && runModeOn) {
			selectRun(list[0].id);
		}
	}

	function leaveRunMode() {
		runModeOn = false;
		runPickerOpen = false;
		handleExitRun();
	}

	function selectRun(id: string) {
		runPickerOpen = false;
		runModeOn = true;
		activeStore.freshlyStartedRunId = null;
		activeStore.activeRunId = id;
		onSelectRun?.(id);
	}

	$effect(() => {
		replSession.syncWorkflowContext(activeFlowGraph);
	});

	function handleExitRun() {
		runModeOn = false;
		dismissedPropRunId = runId?.trim() || null;
		activeStore.activeRunId = null;
		activeStore.freshlyStartedRunId = null;
		runOverlay.clear();
		onExitRun?.();
	}

	function defaultTestStepInRepl(nodeId: string) {
		void replSession.seedFromStep({
			lispSource: activeStore.lispSource,
			flowGraph: activeFlowGraph,
			nodeId
		});
	}

	function defaultReplayFromStepInRepl(nodeId: string) {
		void replSession.seedFromStep({
			lispSource: activeStore.lispSource,
			flowGraph: activeFlowGraph,
			nodeId,
			runDetail: runOverlay.runDetail,
			runSteps: effectiveRunSteps
		});
	}

	const effectiveTestStepInRepl = $derived(
		canRun ? (onTestStepInRepl ?? defaultTestStepInRepl) : undefined
	);
	const effectiveReplayFromStepInRepl = $derived(
		canRun ? (onReplayFromStepInRepl ?? defaultReplayFromStepInRepl) : undefined
	);
	const contextMenuNode = $derived(
		contextMenuNodeId && activeFlowGraph
			? (activeFlowGraph.nodes.find((n) => n.id === contextMenuNodeId) ?? null)
			: null
	);

	$effect(() => {
		if (!warningDialogEl) return;
		if (warningOpen && !warningDialogEl.open) warningDialogEl.showModal();
		if (!warningOpen && warningDialogEl.open) warningDialogEl.close();
	});

	function handleSelectNode(nodeId: string | null) {
		activeStore.selectedNodeId = nodeId;
	}

	function handleCursorNodeSelect(nodeId: string | null) {
		activeStore.selectedNodeId = nodeId;
	}

	function handleOpenStepPicker(anchor: InsertAnchor, at?: { x: number; y: number }) {
		if (editLocked) return;
		stepPickerAnchor = anchor;
		stepPickerAt = at ?? null;
		stepPickerOpen = true;
	}

	function handleNodeContextMenu(nodeId: string, event: MouseEvent) {
		// Read-only or A run on the canvas: no step menu.
		if (editLocked) return;
		contextMenuX = event.clientX;
		contextMenuY = event.clientY;
		contextMenuNodeId = nodeId;
		contextMenuOpen = true;
	}

	function handleRequestConfirmWarning(title: string, message: string, edit: UiEdit) {
		warningTitle = title;
		warningMessage = message;
		warningEdit = edit;
		warningOpen = true;
	}

	async function handleConfirmWarning() {
		const edit = warningEdit;
		warningOpen = false;
		warningEdit = null;
		if (edit && !readonly) {
			await activeStore.applyEdit(edit);
		}
	}

	async function jumpToDiagnostic(diag: DiagnosticView) {
		problemsOpen = false;
		if (diag.nodeId) {
			activeStore.selectedNodeId = diag.nodeId;
		}
		if (activeStore.viewMode === 'flow') {
			activeStore.viewMode = 'split';
			await tick();
		}
		codePaneRef?.focusSpan(diag.span, diag.nodeId);
	}

	async function handleOverwrite() {
		if (readonly) return;
		statusBanner = null;
		await activeStore.overwrite();
	}

	function setView(mode: StudioViewMode) {
		activeStore.viewMode = mode;
		writeStudioView(session.me?.user_id, mode);
	}

	function openPublish() {
		if (publishBlocked) return;
		statusBanner = null;
		activeStore.lastError = null;
		publishOpen = true;
	}

	async function handlePublish() {
		if (readonly) return;
		const ok = await activeStore.publish();
		if (ok) {
			publishOpen = false;
			statusBanner = `Published v${activeStore.publishedVersion}`;
		}
	}

	let prevSourceSeq = -1;
	$effect(() => {
		const seq = activeStore.sourceSeq;
		if (prevSourceSeq !== -1 && seq !== prevSourceSeq) {
			statusBanner = null;
		}
		prevSourceSeq = seq;
	});

	async function handleDiscard() {
		if (readonly || editLocked) return;
		statusBanner = null;
		const ok = await activeStore.discardDraft();
		if (ok) discardOpen = false;
	}

	async function handleValidate() {
		statusBanner = null;
		const clean = await activeStore.validate();
		if (clean) {
			statusBanner = 'Valid';
		}
	}

	function handleRunClick() {
		statusBanner = null;
		const inputSchema = activeFlowGraph?.config.inputs ?? {};
		const keys = Object.keys(inputSchema);
		runLabelError = null;
		if (keys.length === 0 && !runLabelAsk.asks) {
			void executeWorkflowWithData({});
			return;
		}
		const seeded = seedWorkflowSampleData(activeFlowGraph!.config);
		const drafts: Record<string, string> = {};
		const fileInputs: Record<string, unknown> = {};
		for (const k of keys) {
			const kind = inputKind(inputSchema[k]);
			if (kind === 'file') {
				fileInputs[k] = null;
				continue;
			}
			drafts[k] =
				kind === 'onoff' ? String(seeded[k] === true) : formatValueLiteralForClojure(seeded[k]);
		}
		runInputDrafts = drafts;
		runFileInputs = fileInputs;
		runInputErrors = {};
		runError = null;
		runDialogOpen = true;
	}

	async function executeWorkflowWithData(data: Record<string, unknown>, runLabel?: string) {
		const instanceId = await activeStore.run(
			runLabel !== undefined ? { data, runLabel } : { data }
		);
		if (instanceId) {
			// The new run is on the canvas (A run), named in the picker once it is listed.
			runModeOn = true;
			onSelectRun?.(instanceId);
			void loadRecentRuns();
		}
	}

	/** A Test run input's control, from its schema type (number, on/off, file, text, JSON). */
	function inputKind(rawField: unknown): 'number' | 'onoff' | 'json' | 'file' | 'text' {
		const rec =
			rawField && typeof rawField === 'object' && !Array.isArray(rawField)
				? (rawField as Record<string, unknown>)
				: {};
		if (rec.type === 'file' || rec.format === 'blob') return 'file';
		switch (rec.type) {
			case 'number':
			case 'integer':
				return 'number';
			case 'boolean':
				return 'onoff';
			case 'array':
			case 'object':
				return 'json';
			default:
				return 'text';
		}
	}

	/** A Test run input's label: what the author called it, else its name in words. */
	function inputLabel(key: string, rawField: unknown): string {
		const rec =
			rawField && typeof rawField === 'object' && !Array.isArray(rawField)
				? (rawField as Record<string, unknown>)
				: {};
		const label = typeof rec.label === 'string' ? rec.label.trim() : '';
		return label || sentenceCase(key);
	}

	function inputHint(rawField: unknown): string {
		const rec =
			rawField && typeof rawField === 'object' && !Array.isArray(rawField)
				? (rawField as Record<string, unknown>)
				: {};
		return typeof rec.description === 'string' ? rec.description : '';
	}

	async function handleRunDialogSubmit(e: SubmitEvent) {
		e.preventDefault();
		const labelled = runLabelFromDraft(runLabelDraft, runLabelAsk.required);
		if (labelled.error) {
			runLabelError = labelled.error;
			return;
		}
		runLabelError = null;
		runError = null;
		const inputSchema = activeFlowGraph?.config.inputs ?? {};
		// Each input is checked against what the workflow says it takes, before anything is sent.
		const errors: Record<string, string> = {};
		for (const [k, rawField] of Object.entries(inputSchema)) {
			if (inputKind(rawField) === 'file') {
				const f = fieldOf(rawField);
				const val = runFileInputs[k];
				if (val === undefined || val === null) {
					if (f.required) errors[k] = 'Upload a file.';
				} else if (!isBlobRef(val)) {
					errors[k] = 'Upload a valid file.';
				}
				continue;
			}
			const problem = runInputProblem(runInputDrafts[k] ?? '', rawField);
			if (problem) errors[k] = problem;
		}
		runInputErrors = errors;
		if (Object.keys(errors).length) {
			document.getElementById(`run-input-${Object.keys(errors)[0]}`)?.focus();
			return;
		}
		const data: Record<string, unknown> = {};
		for (const [k, rawField] of Object.entries(inputSchema)) {
			if (inputKind(rawField) === 'file') {
				if (isBlobRef(runFileInputs[k])) data[k] = runFileInputs[k];
				continue;
			}
			data[k] = parseValueFromDraft(runInputDrafts[k] ?? '', fieldOf(rawField).type ?? 'string');
		}
		// The dialog stays open, with what was typed, until the run has started.
		const instanceId = await activeStore.run({ data, runLabel: labelled.runLabel });
		if (!instanceId) {
			runError = activeStore.lastError ?? 'The run could not be started.';
			return;
		}
		runDialogOpen = false;
		runModeOn = true;
		onSelectRun?.(instanceId);
		void loadRecentRuns();
	}

	function fieldOf(rawField: unknown): {
		type?: string;
		required?: boolean;
		enum?: unknown[];
	} {
		return rawField && typeof rawField === 'object' && !Array.isArray(rawField) ? rawField : {};
	}

	/** What is wrong with a typed input for its field, or null. */
	function runInputProblem(raw: string, rawField: unknown): string | null {
		const f = fieldOf(rawField);
		const t = raw.trim();
		if (!t) return f.required && f.type !== 'boolean' ? 'Required.' : null;
		switch (f.type) {
			case 'number':
				return Number.isFinite(Number(t)) ? null : 'Enter a number.';
			case 'integer':
				return Number.isInteger(Number(t)) ? null : 'Enter a whole number.';
			case 'array':
			case 'object': {
				let v: unknown;
				try {
					v = JSON.parse(t);
				} catch {
					return f.type === 'array'
						? 'Enter a JSON list, e.g. [{"sku": "A-1", "qty": 2}].'
						: 'Enter a JSON object, e.g. {"key": "value"}.';
				}
				if (f.type === 'array' && !Array.isArray(v)) return 'Enter a list: [ … ].';
				if (f.type === 'object' && (v === null || typeof v !== 'object' || Array.isArray(v)))
					return 'Enter an object: { … }.';
				return null;
			}
			default:
				if (Array.isArray(f.enum) && f.enum.length && !f.enum.map(String).includes(t))
					return `Use one of: ${f.enum.map(String).join(', ')}.`;
				return null;
		}
	}

	function handleSplitterPointerDown(e: PointerEvent) {
		if (activeStore.viewMode !== 'split') return;
		e.preventDefault();
		draggingSplit = true;
	}

	function handleWindowPointerMove(e: PointerEvent) {
		if (!draggingSplit || !splitContainerEl) return;
		const rect = splitContainerEl.getBoundingClientRect();
		if (rect.width <= 0) return;
		const pct = ((e.clientX - rect.left) / rect.width) * 100;
		splitPercent = Math.max(25, Math.min(75, Math.round(pct)));
	}

	function handleWindowPointerUp() {
		draggingSplit = false;
	}
	function handleWindowKeyDown(e: KeyboardEvent) {
		if (
			editLocked ||
			contextMenuOpen ||
			stepPickerOpen ||
			publishOpen ||
			discardOpen ||
			runDialogOpen ||
			dryRunOpen ||
			warningOpen
		) {
			return;
		}
		const target = e.target as HTMLElement | null;
		if (
			target &&
			(target.tagName === 'INPUT' ||
				target.tagName === 'TEXTAREA' ||
				target.tagName === 'SELECT' ||
				target.isContentEditable ||
				target.closest('.cm-editor, dialog'))
		) {
			return;
		}
		// Global Studio Undo / Redo outside CodeMirror.
		if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			if (e.shiftKey) void activeStore.redo();
			else void activeStore.undo();
			return;
		}
		const node = activeStore.selectedNode;
		if (
			!node ||
			!activeFlowGraph ||
			node.detail.kind === 'start' ||
			node.detail.kind === 'finish' ||
			node.detail.kind === 'merge'
		) {
			return;
		}
		if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			const edit: UiEdit = { op: 'deleteNode', nodeId: node.id };
			const consumers = Array.from(
				new Set(
					(activeFlowGraph.dataFlowEdges ?? [])
						.filter((edge) => edge.fromNodeId === node.id)
						.map((edge) => edge.toNodeId)
				)
			);
			if (consumers.length > 0) {
				const names = consumers
					.map((cid) => {
						const found = activeFlowGraph.nodes.find((n) => n.id === cid);
						return found ? stepName(found) : cid;
					})
					.join(', ');
				handleRequestConfirmWarning(
					'Later steps use this step',
					`Removing “${stepName(node)}” may break the steps that use its result: ${names}.`,
					edit
				);
			} else {
				void activeStore.applyEdit(edit);
			}
		} else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			const direction = e.key === 'ArrowUp' ? 'up' : 'down';
			void activeStore.applyEdit({ op: 'moveBinding', nodeId: node.id, direction });
		}
	}
</script>

<svelte:window
	onpointermove={handleWindowPointerMove}
	onpointerup={handleWindowPointerUp}
	onkeydown={handleWindowKeyDown}
	onbeforeunload={onBeforeUnload}
/>

<div
	data-testid="studio-workspace"
	class="flex h-full min-h-0 w-full flex-col overflow-hidden bg-tint"
>
	<!-- Header: state · Undo · Redo · Discard draft · ⋯ · Test run · Publish (spec 15, audit 3 + 7) -->
	<header
		data-testid="studio-toolbar"
		class="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-white px-3 py-2"
	>
		<div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
			<div
				class="flex min-w-0 flex-wrap items-center gap-x-1 text-support"
				data-testid="studio-state"
			>
				<span
					role="status"
					aria-live="polite"
					class="min-w-0 truncate"
					data-testid="studio-state-text"
				>
					{#if editing}
						<span class="font-semibold text-ink">Editing</span>
						<span class="text-secondary">
							draft of v{liveVersion}{activeStore.changeCount !== null
								? ` · ${changeCountWords(activeStore.changeCount)}`
								: ''}{saveState ? ` · ${saveState}` : ''}
						</span>
					{:else}
						<span class="font-semibold text-ink">Live</span>
						<span class="text-secondary">· v{liveVersion}{saveState ? ` · ${saveState}` : ''}</span>
					{/if}
				</span>
				{#if problemCount > 0}
					<div class="relative">
						<button
							type="button"
							data-testid="studio-problems"
							aria-expanded={problemsOpen}
							aria-haspopup="true"
							class="rounded-control px-1 font-medium {errorCount > 0
								? 'text-failed-text'
								: 'text-waiting-strong'} hover:bg-tint"
							onclick={() => (problemsOpen = !problemsOpen)}
						>
							<span class="text-secondary" aria-hidden="true">·</span>
							{`${problemCount} ${problemCount === 1 ? 'problem' : 'problems'}`}
						</button>
						{#if problemsOpen}
							<button
								type="button"
								tabindex="-1"
								class="fixed inset-0 z-40 cursor-default"
								aria-label="Close the problems"
								onclick={() => (problemsOpen = false)}
							></button>
							<div
								data-testid="studio-validation-errors"
								class="absolute top-8 left-0 z-50 flex w-96 max-w-screen flex-col gap-1 rounded-container border border-hairline bg-white p-1.5 text-support shadow-popover"
							>
								{#if activeStore.diagnostics.length === 0}
									<p class="px-2 py-1.5 text-failed-text">The code does not parse.</p>
								{/if}
								{#each activeStore.diagnostics as diag, i (`${diag.code}-${diag.span.start}-${i}`)}
									<button
										type="button"
										data-diagnostic-code={diag.code}
										onclick={() => void jumpToDiagnostic(diag)}
										class="flex flex-col gap-0.5 rounded-control px-2 py-1.5 text-left hover:bg-tint {diag.severity ===
										'error'
											? 'text-failed-text'
											: 'text-ink'}"
									>
										<!-- The message reads first, in full; where it is goes under it. -->
										<span class="break-words">{diag.message}</span>
										{#if diag.hint}<span class="break-words text-secondary">{diag.hint}</span>{/if}
										<span class="mono text-meta text-secondary">
											Line {diag.span.startLine}, column {diag.span.startCol}
										</span>
									</button>
								{/each}
							</div>
						{/if}
					</div>
				{/if}
				{#if statusBanner}
					<span class="px-1 text-micro text-secondary" data-testid="studio-status-banner">
						· {statusBanner}
					</span>
				{/if}
			</div>

			<Segmented
				label="Show"
				options={[
					{ value: 'steps', label: 'Steps' },
					{ value: 'run', label: 'A run' }
				]}
				value={inRunMode ? 'run' : 'steps'}
				onchange={(v) => (v === 'run' ? void enterRunMode() : leaveRunMode())}
			/>

			{#if inRunMode}
				<div class="relative" data-testid="studio-run-picker">
					<button
						type="button"
						class="flex h-8 max-w-120 min-w-0 items-center gap-2 rounded-control border border-hairline bg-white px-2.5 text-support text-ink hover:bg-tint"
						aria-haspopup="listbox"
						aria-expanded={runPickerOpen}
						data-testid="studio-run-picker-button"
						onclick={() => {
							runPickerOpen = !runPickerOpen;
							// Opening the list reads it again: runs finish while the picker is closed.
							if (runPickerOpen) void loadRecentRuns();
						}}
					>
						{#if selectedRunSummary}
							{@const label = runStatusWords(selectedRunSummary.status)}
							<Status tone={label.tone} text={label.text} emphasis="medium" />
							<span class="min-w-0 truncate text-secondary">· {runName(selectedRunSummary)}</span>
						{:else if activeOverlayRunId && runOverlay.notFound}
							<span class="text-secondary">Run not found</span>
						{:else if activeOverlayRunId && runOverlay.error}
							<span class="text-failed-text">Could not load run</span>
						{:else if activeOverlayRunId}
							<span class="text-secondary">Loading the run…</span>
						{:else if runsLoading}
							<span class="text-secondary">Loading runs…</span>
						{:else if recentRuns && recentRuns.length === 0}
							<span class="text-secondary">No runs yet</span>
						{:else}
							<span class="text-secondary">Pick a run</span>
						{/if}
						<svg viewBox="0 0 12 12" class="size-3 shrink-0 text-muted" aria-hidden="true">
							<path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.4" />
						</svg>
					</button>
					{#if runPickerOpen}
						<button
							type="button"
							tabindex="-1"
							class="fixed inset-0 z-40 cursor-default"
							aria-label="Close the run list"
							onclick={() => (runPickerOpen = false)}
						></button>
						<div
							class="absolute top-9 left-0 z-50 w-104 rounded-container border border-hairline bg-white p-1 shadow-popover"
						>
							{#if recentRuns && recentRuns.length > 0}
								<ul role="listbox" aria-label="Recent runs" class="max-h-90 overflow-y-auto">
									{#each recentRuns as r (r.id)}
										<!-- The run on the canvas has the latest word on its own status. -->
										{@const label = runStatusWords(
											runOverlay.runDetail?.id === r.id ? runOverlay.runDetail.status : r.status
										)}
										<li
											role="option"
											aria-selected={r.id === activeOverlayRunId}
											data-testid="studio-run-option"
											data-run-id={r.id}
											class="flex cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 text-support hover:bg-tint {r.id ===
											activeOverlayRunId
												? 'bg-selected'
												: ''}"
											tabindex="0"
											onclick={() => selectRun(r.id)}
											onkeydown={(e) => {
												if (e.key === 'Enter' || e.key === ' ') {
													e.preventDefault();
													selectRun(r.id);
												}
											}}
										>
											<span class="w-24 shrink-0">
												<Status tone={label.tone} text={label.text} />
											</span>
											<span class="min-w-0 flex-1 truncate text-ink">{runName(r)}</span>
											<span class="shrink-0 text-meta text-muted tabular-nums">{runTook(r)}</span>
										</li>
									{/each}
								</ul>
							{:else}
								<p class="px-2.5 py-2 text-support text-secondary">
									{runsLoading
										? 'Loading runs…'
										: 'No runs yet. Test run starts one and shows it here.'}
								</p>
							{/if}
						</div>
					{/if}
				</div>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-1.5">
			<Button
				variant="text"
				disabled={editLocked || !activeStore.canUndo}
				onclick={() => void activeStore.undo()}
			>
				Undo
			</Button>
			<Button
				variant="text"
				disabled={editLocked || !activeStore.canRedo}
				onclick={() => void activeStore.redo()}
			>
				Redo
			</Button>
			{#if editing}
				<Button
					variant="text"
					disabled={editLocked || activeStore.publishing}
					onclick={() => (discardOpen = true)}
				>
					Discard draft
				</Button>
			{/if}
			<StudioMoreMenu
				viewMode={activeStore.viewMode}
				showBindings={activeStore.showBindings}
				showNotes={activeStore.showNotes}
				readonly={editLocked}
				onViewChange={setView}
				onToggleBindings={() => void activeStore.toggleShowBindings()}
				onToggleNotes={() => activeStore.toggleNotes()}
				onFormat={() => void activeStore.format()}
				onValidate={() => void handleValidate()}
				onHelpers={() => (helpersOpen = !helpersOpen)}
			/>
			{#if canRun}<Button
					variant="secondary"
					disabled={activeStore.running ||
						activeStore.saving ||
						activeStore.publishing ||
						activeStore.hasErrorDiagnostics ||
						activeStore.conflict !== null}
					aria-busy={activeStore.running}
					onclick={handleRunClick}
					testid="test-run"
				>
					{activeStore.running ? 'Starting…' : 'Test run'}
				</Button>{/if}
			<Button
				variant="brand"
				disabled={publishBlocked}
				aria-busy={activeStore.publishing}
				title={activeStore.hasErrorDiagnostics && editing
					? 'Fix the problems before publishing'
					: undefined}
				onclick={openPublish}
			>
				Publish
			</Button>

			{@render toolbarExtra?.()}
		</div>
	</header>

	<!-- Validation, Conflict & Runtime Error Bar -->
	{#if activeStore.lastError || (activeStore.conflict && !readonly)}
		<div
			role="alert"
			class="flex items-center justify-between gap-2 border-b border-failed bg-failed-surface px-3 py-1.5 text-micro text-failed-text"
		>
			<span>
				{activeStore.lastError ??
					'Someone else saved a newer version of this workflow. Load that version (Undo brings yours back) or overwrite it with yours.'}
			</span>
			{#if activeStore.conflict && !readonly}
				<div class="flex shrink-0 items-center gap-3" data-testid="studio-save-conflict">
					<button
						type="button"
						class="text-2xs font-medium underline"
						onclick={() => void activeStore.takeTheirs()}
					>
						Load that version
					</button>
					<button
						type="button"
						class="text-2xs font-medium underline"
						onclick={() => void handleOverwrite()}
					>
						Overwrite with yours
					</button>
				</div>
			{:else}
				<button
					type="button"
					class="text-2xs font-medium underline"
					onclick={() => (activeStore.lastError = null)}
				>
					Dismiss
				</button>
			{/if}
		</div>
	{/if}

	<!-- Main Workspace Area: Canvas / Split / Code + Docked Inspector -->
	<div class="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
		<div bind:this={splitContainerEl} class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
			{#if activeStore.viewMode === 'flow'}
				<div class="min-h-0 min-w-0 flex-1 overflow-hidden">
					<StudioCanvas
						flowGraph={activeFlowGraph}
						selectedNodeId={activeStore.selectedNodeId}
						hoveredNodeId={activeStore.hoveredNodeId}
						showBindings={activeStore.showBindings}
						showNotes={activeStore.showNotes}
						hasSyntaxError={activeStore.hasSyntaxError}
						readonly={editLocked}
						initialViewport={activeStore.layoutSidecar.viewport}
						runSteps={effectiveRunSteps}
						runMode={inRunMode}
						{runFinished}
						onSelectNode={handleSelectNode}
						onHoverNode={(id: string | null) => (activeStore.hoveredNodeId = id)}
						onNodeContextMenu={handleNodeContextMenu}
						onInsertAt={handleOpenStepPicker}
						onToggleCollapse={(id: string) => void activeStore.toggleContainerCollapsed(id)}
						onInspectBinding={(b: CollapsedBindingSummary) => handleSelectNode(b.nodeId)}
						onViewportChange={(vp: Viewport) => activeStore.setViewport(vp)}
					/>
				</div>
			{:else if activeStore.viewMode === 'code'}
				<div class="min-h-0 min-w-0 flex-1 overflow-hidden">
					<LispCodePane
						bind:this={codePaneRef}
						source={activeStore.lispSource}
						diagnostics={activeStore.diagnostics}
						flowGraph={activeFlowGraph}
						selectedNodeId={activeStore.selectedNodeId}
						showBindings={activeStore.showBindings}
						readonly={editLocked}
						hasSyntaxError={activeStore.hasSyntaxError}
						onChange={(next: string) => void activeStore.setSource(next)}
						onCursorNodeSelect={handleCursorNodeSelect}
						onFormat={() => void activeStore.format()}
					/>
				</div>
			{:else}
				<!-- Split opens fitted to its narrower pane: a viewport saved in Flow would cut it off. -->
				<div class="studio-split-panes" style:--split-ratio={splitPercent}>
					<div class="min-h-48 min-w-0 flex-1 overflow-hidden lg:min-h-0">
						<StudioCanvas
							flowGraph={activeFlowGraph}
							selectedNodeId={activeStore.selectedNodeId}
							hoveredNodeId={activeStore.hoveredNodeId}
							showBindings={activeStore.showBindings}
							showNotes={activeStore.showNotes}
							hasSyntaxError={activeStore.hasSyntaxError}
							readonly={editLocked}
							initialViewport={undefined}
							runSteps={effectiveRunSteps}
							runMode={inRunMode}
							{runFinished}
							onSelectNode={handleSelectNode}
							onHoverNode={(id: string | null) => (activeStore.hoveredNodeId = id)}
							onNodeContextMenu={handleNodeContextMenu}
							onInsertAt={handleOpenStepPicker}
							onToggleCollapse={(id: string) => void activeStore.toggleContainerCollapsed(id)}
							onInspectBinding={(b: CollapsedBindingSummary) => handleSelectNode(b.nodeId)}
							onViewportChange={(vp: Viewport) => activeStore.setViewport(vp)}
						/>
					</div>

					<button
						type="button"
						aria-label="Resize canvas and code panes"
						class="studio-split-handle"
						onpointerdown={handleSplitterPointerDown}
						onkeydown={(e) => {
							if (e.key === 'ArrowLeft') {
								e.preventDefault();
								splitPercent = Math.max(25, splitPercent - 3);
							} else if (e.key === 'ArrowRight') {
								e.preventDefault();
								splitPercent = Math.min(75, splitPercent + 3);
							}
						}}
					></button>

					<div
						class="min-h-48 min-w-0 flex-1 overflow-hidden border-t border-hairline lg:min-h-0 lg:border-t-0 lg:border-l"
					>
						<LispCodePane
							bind:this={codePaneRef}
							source={activeStore.lispSource}
							diagnostics={activeStore.diagnostics}
							flowGraph={activeFlowGraph}
							selectedNodeId={activeStore.selectedNodeId}
							showBindings={activeStore.showBindings}
							readonly={editLocked}
							hasSyntaxError={activeStore.hasSyntaxError}
							onChange={(next: string) => void activeStore.setSource(next)}
							onCursorNodeSelect={handleCursorNodeSelect}
							onFormat={() => void activeStore.format()}
						/>
					</div>
				</div>
			{/if}

			{#if bottomDrawer}
				<div class="shrink-0 border-t border-hairline bg-white">
					{@render bottomDrawer()}
				</div>
			{:else if canRun}
				<div class="shrink-0 border-t border-hairline bg-white">
					<div class="flex items-center justify-between px-3 py-1.5">
						<div class="flex items-center gap-1.5">
							<button
								type="button"
								aria-expanded={replSession.open}
								onclick={() => (replSession.open = !replSession.open)}
								class="rounded-control border border-hairline px-2.5 py-1 text-micro font-medium transition-colors {replSession.open
									? 'bg-selected text-ink'
									: 'bg-tint text-secondary hover:text-ink'}"
							>
								REPL
							</button>
							<button
								type="button"
								disabled={activeStore.hasErrorDiagnostics || activeStore.hasSyntaxError}
								onclick={() => (dryRunOpen = true)}
								data-testid="dry-run"
								class="rounded-control border border-hairline bg-tint px-2.5 py-1 text-micro font-medium text-secondary transition-colors hover:text-ink disabled:opacity-50"
							>
								Dry run
							</button>
						</div>
						{#if replSession.stdlibMode && !replSession.open}
							<span class="mono text-2xs text-muted">{replSession.stdlibMode}</span>
						{/if}
					</div>
					{#if replSession.open}
						<ReplDrawer
							session={replSession}
							flowGraph={activeFlowGraph}
							onClose={() => (replSession.open = false)}
						/>
					{/if}
				</div>
			{/if}
		</div>

		<div class="studio-inspector-dock min-h-0 overflow-hidden">
			<StudioInspector
				flowGraph={activeFlowGraph}
				lispSource={activeStore.lispSource}
				selectedNode={activeStore.selectedNode}
				readonly={editLocked}
				runSteps={effectiveRunSteps}
				runId={inRunMode ? activeOverlayRunId : null}
				runDetail={runOverlay.runDetail}
				runReach={currentRunReach}
				onApplyEdit={(edit: UiEdit) => activeStore.applyEdit(edit)}
				onSelectNode={(id: string) => handleSelectNode(id)}
				onOpenHelpers={() => (helpersOpen = true)}
				onTestStepInRepl={effectiveTestStepInRepl}
				onReplayFromStepInRepl={effectiveReplayFromStepInRepl}
				onRequestConfirmWarning={handleRequestConfirmWarning}
			/>
		</div>
	</div>

	<HelpersDrawer
		bind:open={helpersOpen}
		flowGraph={activeFlowGraph}
		readonly={editLocked}
		onApplyEdit={(edit: UiEdit) => activeStore.applyEdit(edit)}
		onSelectNode={(id: string) => handleSelectNode(id)}
	/>

	<StepPickerDialog
		bind:open={stepPickerOpen}
		anchor={stepPickerAnchor}
		at={stepPickerAt}
		flowGraph={activeFlowGraph}
		readonly={editLocked}
		onApplyEdit={(edit: UiEdit) => activeStore.applyEdit(edit)}
	/>

	<NodeContextMenu
		bind:open={contextMenuOpen}
		x={contextMenuX}
		y={contextMenuY}
		node={contextMenuNode}
		flowGraph={activeFlowGraph}
		readonly={editLocked}
		onApplyEdit={(edit: UiEdit) => activeStore.applyEdit(edit)}
		onRequestConfirmWarning={handleRequestConfirmWarning}
	/>

	<!-- Downstream Consumer / Dependency Warning AlertDialog -->
	<dialog
		bind:this={warningDialogEl}
		role="alertdialog"
		aria-label={warningTitle || 'Downstream consumers warning'}
		aria-describedby="studio-warning-message"
		onclick={(e) => {
			if (e.target === warningDialogEl) warningDialogEl?.close();
		}}
		onclose={() => {
			warningOpen = false;
			warningEdit = null;
		}}
		class="m-auto w-dialog rounded-panel border border-hairline bg-white p-6 shadow-dialog backdrop:bg-ink/25"
		style:--dialog-width="440px"
	>
		{#if warningOpen}
			<h2 class="text-title font-semibold text-ink">{warningTitle}</h2>
			<p id="studio-warning-message" class="mt-2 text-support text-secondary">{warningMessage}</p>
			<div class="mt-5 flex items-center justify-end gap-2">
				<Button
					type="button"
					variant="text"
					onclick={() => {
						warningOpen = false;
						warningEdit = null;
					}}
				>
					Cancel
				</Button>
				<Button type="button" variant="danger" onclick={() => void handleConfirmWarning()}>
					Confirm
				</Button>
			</div>
		{/if}
	</dialog>

	<!-- Test run: the workflow's inputs, each with the control its type needs -->
	<Dialog bind:open={runDialogOpen} title="Test run" width={460}>
		<form
			class="mt-4 space-y-3"
			onsubmit={handleRunDialogSubmit}
			novalidate
			data-testid="studio-run-dialog"
		>
			<div data-testid="run-label-field">
				<label
					for="run-label"
					class="mb-1 block text-support font-medium text-ink"
					title="The record's key"
				>
					Label{#if !runLabelAsk.required}<span class="font-normal text-muted">
							· optional
						</span>{/if}
				</label>
				<input
					id="run-label"
					type="text"
					autocomplete="off"
					spellcheck="false"
					placeholder="order-4711"
					required={runLabelAsk.required}
					aria-invalid={runLabelError ? 'true' : undefined}
					aria-describedby="run-label-hint"
					bind:value={runLabelDraft}
					oninput={() => (runLabelError = null)}
					class="h-8 w-full rounded-control border bg-white px-2.5 mono text-support text-ink {runLabelError
						? 'border-failed'
						: 'border-line'}"
				/>
				<p
					id="run-label-hint"
					class="mt-1 text-meta {runLabelError ? 'text-failed-text' : 'text-muted'}"
					role={runLabelError ? 'alert' : undefined}
				>
					{runLabelError ?? runLabelAsk.hint}
				</p>
			</div>
			{#each Object.entries(activeFlowGraph?.config.inputs ?? {}) as [key, rawField] (key)}
				{@const kind = inputKind(rawField)}
				{@const hint = inputHint(rawField)}
				<div>
					{#if kind === 'onoff'}
						<label class="flex items-center gap-2 text-support text-ink">
							<input
								id={`run-input-${key}`}
								type="checkbox"
								role="switch"
								checked={runInputDrafts[key] === 'true'}
								onchange={(e) => {
									runInputDrafts = {
										...runInputDrafts,
										[key]: String(e.currentTarget.checked)
									};
								}}
								class="size-4 accent-ink"
							/>
							{inputLabel(key, rawField)}
						</label>
					{:else}
						<div class="mb-1 flex items-baseline gap-1 text-support">
							<label for={`run-input-${key}`} class="font-medium text-ink">
								{inputLabel(key, rawField)}
							</label>
							{#if !fieldOf(rawField).required}<span class="text-muted">· optional</span>{/if}
						</div>
						{#if kind === 'file'}
							<BlobUploadField
								id={`run-input-${key}`}
								bind:value={runFileInputs[key]}
								required={Boolean(fieldOf(rawField).required)}
								invalid={Boolean(runInputErrors[key])}
								describedBy={runInputErrors[key] ? `run-input-${key}-error` : undefined}
								onblur={() => {
									if (runInputErrors[key]) runInputErrors = { ...runInputErrors, [key]: '' };
								}}
							/>
						{:else if kind === 'json'}
							<textarea
								id={`run-input-${key}`}
								rows="3"
								value={runInputDrafts[key] ?? ''}
								aria-invalid={runInputErrors[key] ? 'true' : undefined}
								aria-describedby={runInputErrors[key] ? `run-input-${key}-error` : undefined}
								oninput={(e) => {
									runInputDrafts = { ...runInputDrafts, [key]: e.currentTarget.value };
									if (runInputErrors[key]) runInputErrors = { ...runInputErrors, [key]: '' };
								}}
								class="w-full rounded-control border bg-white px-2.5 py-1.5 mono text-meta text-ink {runInputErrors[
									key
								]
									? 'border-failed'
									: 'border-line'}"></textarea>
						{:else}
							<input
								id={`run-input-${key}`}
								type={kind === 'number' ? 'number' : 'text'}
								step={kind === 'number' ? 'any' : undefined}
								value={runInputDrafts[key] ?? ''}
								aria-invalid={runInputErrors[key] ? 'true' : undefined}
								aria-describedby={runInputErrors[key] ? `run-input-${key}-error` : undefined}
								oninput={(e) => {
									runInputDrafts = { ...runInputDrafts, [key]: e.currentTarget.value };
									if (runInputErrors[key]) runInputErrors = { ...runInputErrors, [key]: '' };
								}}
								class="h-8 w-full rounded-control border bg-white px-2.5 text-support text-ink {runInputErrors[
									key
								]
									? 'border-failed'
									: 'border-line'}"
							/>
						{/if}
					{/if}
					{#if runInputErrors[key]}
						<p
							id={`run-input-${key}-error`}
							class="mt-1 text-meta text-failed-text"
							data-testid="run-input-error"
						>
							{runInputErrors[key]}
						</p>
					{:else if hint}
						<p class="mt-1 text-meta text-muted">{hint}</p>
					{/if}
				</div>
			{/each}
			{#if runError}
				<p class="text-support text-failed-text" role="alert" data-testid="run-error">{runError}</p>
			{/if}
			<div class="flex items-center justify-end gap-2 pt-2">
				<Button type="button" variant="secondary" onclick={() => (runDialogOpen = false)}>
					Cancel
				</Button>
				<Button type="submit" variant="primary" disabled={activeStore.running}>
					{activeStore.running ? 'Starting…' : 'Run'}
				</Button>
			</div>
		</form>
	</Dialog>

	<DryRunDialog
		bind:open={dryRunOpen}
		workflowId={activeStore.workflowId}
		version={activeStore.version}
		source={activeStore.lispSource}
		initialData={activeFlowGraph ? seedWorkflowSampleData(activeFlowGraph.config) : {}}
	/>

	<PublishDialog
		bind:open={publishOpen}
		version={publishVersion}
		liveVersion={activeStore.publishedVersion}
		changes={activeStore.draftChanges}
		{errorCount}
		error={activeStore.lastError}
		publishing={activeStore.publishing}
		onconfirm={() => void handlePublish()}
	/>

	<Dialog
		open={leaveTo !== null}
		title="Leave without your changes?"
		width={420}
		onclose={() => (leaveTo = null)}
	>
		<p class="mt-2 text-support text-secondary" data-testid="unsaved-leave">
			Your last changes have a problem, so they are not saved yet. Leave now and they are lost.
		</p>
		<div class="mt-5 flex items-center justify-end gap-2">
			<Button type="button" variant="secondary" onclick={() => (leaveTo = null)}>
				Keep editing
			</Button>
			<Button type="button" variant="danger" onclick={leaveAnyway} testid="leave-unsaved">
				Leave
			</Button>
		</div>
	</Dialog>
	<Dialog bind:open={discardOpen} title="Discard the draft?" width={420}>
		<p class="mt-2 text-support text-secondary">
			The editor goes back to version {liveVersion}, the live one. Your changes since then are
			removed, and Undo cannot bring them back.
		</p>
		<div class="mt-5 flex items-center justify-end gap-2">
			<Button type="button" variant="secondary" onclick={() => (discardOpen = false)}>
				Keep editing
			</Button>
			<Button type="button" variant="danger" onclick={() => void handleDiscard()}>
				Discard draft
			</Button>
		</div>
	</Dialog>
</div>
