<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import { STEPS_PENDING_MAX_RETRIES, STEPS_PENDING_RETRY_MS, stepsSoFar } from './steps-so-far.js';
	import type { RunDetail, RunStep, RunSummary } from '#lib/api/types.js';
	import { app, spaceTree } from '#lib/app/app.svelte.js';
	import { ago, clock, clockSeconds, duration } from '#lib/domain/format.js';
	import {
		defaultStep,
		endReason,
		statusHead,
		statusWords,
		structuredWords,
		isJsonText,
		stepTitle,
		errorEnvelope,
		envelopeWords,
		stopReason,
		explanation,
		runActions,
		timeline,
		waitReason
	} from '#lib/domain/run.js';
	import {
		describeRunPermissions,
		isNarrowedPermissions,
		permissionRefusal
	} from '#lib/domain/run-permissions.js';
	import { can } from '#lib/app/session.svelte.js';
	import { aiStepView, formatAiTokens } from '#lib/domain/ai-step.js';
	import { logStepView } from '#lib/studio/run-words.js';
	import BlobPreviewList from '#lib/blobs/BlobPreviewList.svelte';
	import { collectBlobRefs, formatBytes, isBlobRef } from '#lib/domain/blob-ref.js';
	import { humanise } from '#lib/domain/decisions.js';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { runStatusLabel } from '#lib/domain/status.js';
	import { topics } from '#lib/domain/topics.js';
	import { minCursor } from '#lib/live/resource.js';
	import { REFETCH, useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Placeholder from '#lib/ui/Placeholder.svelte';
	import Status from '#lib/ui/Status.svelte';
	import LabelStatus from './LabelStatus.svelte';
	import { runWhen, stepInputs, stepOutputs } from '#lib/studio/run-words.js';
	import {
		dayWords,
		holderWords,
		isWaitingTurn,
		recordHref,
		starterColumn,
		turnedAway,
		turnedAwayEnded,
		turnedAwayExplanation,
		waitingExplanation,
		whenWords
	} from './run-label';

	// One run, step by step (10). Live on run:<id>: each step changes in place.
	let { runId }: { runId: string } = $props();
	const tz = $derived(app.workspace?.timeZone);

	const live = useLive<{ run: RunDetail; steps: RunStep[]; stepsPending?: boolean }>(() => ({
		topics: [topics.run(runId)],
		load: async () => {
			const run = await core.run(runId);
			const steps = await stepsSoFar(run.data.workflowId, runId);
			return {
				data: { run: run.data, steps: steps.data.steps, stepsPending: steps.pending },
				cursor: minCursor(run.cursor, steps.cursor)
			};
		},
		apply: (d, e) => {
			if (e.type === 'run.changed' && e.data.run.id === runId) {
				// A new status brings detail-only fields with it (end reason, state): refetch.
				const r = e.data.run;
				// Waiting its turn ends without a new status: the phase comes with the detail.
				if (r.status !== d.run.status || d.run.executionPhase === 'waiting_for_label') {
					return REFETCH;
				}
				return {
					...d,
					run: {
						...d.run,
						...r,
						failedStep:
							r.status === 'failed'
								? (d.steps.find((s) => s.status === 'failed')?.number ?? d.run.failedStep)
								: null
					}
				};
			}
			if (e.type === 'run.step' && e.data.runId === runId) {
				const exists = d.steps.some((s) => s.stepId === e.data.step.stepId);
				const steps = exists
					? d.steps.map((s) => (s.stepId === e.data.step.stepId ? e.data.step : s))
					: [...d.steps, e.data.step];
				return { ...d, steps };
			}
			return d;
		}
	}));

	const run = $derived(live.data?.run);
	const steps = $derived(live.data?.steps ?? []);

	// A run that was just started can be a moment from being listed: look again a few times
	// before saying it does not exist.
	const NOT_FOUND_RETRIES = 6;
	let notFoundTries = $state(0);
	const notFound = $derived(
		!run && live.error instanceof ApiRequestError && live.error.status === 404
	);
	$effect(() => {
		void runId;
		notFoundTries = 0;
	});
	$effect(() => {
		if (!notFound || notFoundTries >= NOT_FOUND_RETRIES) return;
		const t = setTimeout(() => {
			notFoundTries += 1;
			void live.refresh();
		}, 500);
		return () => clearTimeout(t);
	});
	// A run whose steps are not listed yet (SYN-978): ask again shortly, a bounded number of times.
	let pendingTries = $state(0);
	$effect(() => {
		void runId;
		pendingTries = 0;
	});
	$effect(() => {
		if (!live.data?.stepsPending || pendingTries >= STEPS_PENDING_MAX_RETRIES) return;
		const t = setTimeout(() => {
			pendingTries += 1;
			void live.refresh();
		}, STEPS_PENDING_RETRY_MS);
		return () => clearTimeout(t);
	});
	let selectedId = $state<string | null>(null);
	let showNotRun = $state(false);
	$effect(() => {
		void runId;
		showNotRun = false;
	});
	// The failed step is selected by default, and stays selected while the run changes.
	$effect(() => {
		if (selectedId === null && steps.length) selectedId = defaultStep(steps)?.stepId ?? null;
	});
	const selected = $derived(steps.find((s) => s.stepId === selectedId) ?? defaultStep(steps));
	const selectedAi = $derived(selected ? aiStepView(selected) : null);
	const selectedInputBlobs = $derived(selected ? collectBlobRefs(stepInputs(selected)) : []);
	const selectedOutputBlobs = $derived(selected ? collectBlobRefs(stepOutputs(selected)) : []);
	const runInputBlobs = $derived(
		run?.inputs !== undefined && run?.inputs !== null ? collectBlobRefs(run.inputs) : []
	);
	const runOutputBlobs = $derived(
		run?.outputs !== undefined && run?.outputs !== null ? collectBlobRefs(run.outputs) : []
	);
	const notRunCount = $derived(steps.filter((s) => s.status === 'not_run').length);
	const canCollapseNotRun = $derived(
		run?.status === 'completed' && notRunCount > 0 && notRunCount < steps.length
	);
	const visibleSteps = $derived(
		canCollapseNotRun && !showNotRun
			? steps.filter((s) => s.status !== 'not_run' || s.stepId === selected?.stepId)
			: steps
	);
	const bars = $derived(timeline(steps));
	const label = $derived(run ? runStatusLabel(run.status) : null);
	// Records (16): a run waiting its turn for its label, or a start turned away for it.
	const away = $derived(run ? turnedAway(run) : null);
	const waitingTurn = $derived(run ? isWaitingTurn(run) : false);
	const recordLabel = $derived(run?.waitingFor?.label || run?.runLabel || away?.label || '');
	/** The run this one is about: the one it waits for, or the one that had its label. */
	let other = $state<RunSummary | null>(null);
	/** The runs waiting ahead of this one (waiting its turn). */
	let aheadFrom = $state<string | null>(null);
	// Looked up once per change of what the run waits for or was turned away by, not per event.
	const lookupKey = $derived(
		run && (waitingTurn || away)
			? [run.id, run.waitingFor?.holder, run.waitingFor?.ahead, away?.why, away?.holder].join('|')
			: ''
	);
	let lookupSeq = 0;
	$effect(() => {
		const key = lookupKey;
		const seq = ++lookupSeq;
		const current = () => seq === lookupSeq;
		other = null;
		aheadFrom = null;
		if (!key) return;
		const r = untrack(() => run);
		const a = untrack(() => away);
		const waits = untrack(() => waitingTurn);
		const forLabel = untrack(() => recordLabel);
		if (!r) return;
		const holder = waits ? (r.waitingFor?.holder ?? null) : (a?.holder ?? null);
		if (holder) {
			void core
				.run(holder)
				.then((res) => {
					if (current()) other = res.data;
				})
				.catch(() => {});
		} else if (a?.why === 'used' && a.label) {
			// Only once: the run that used the label is its latest finished one.
			void core
				.runs({
					workflowId: r.workflowId,
					runLabel: a.label,
					show: 'completed',
					range: 'custom',
					size: 1
				})
				.then((res) => {
					if (current()) other = res.data.content[0] ?? null;
				})
				.catch(() => {});
		}
		if (waits && (r.waitingFor?.ahead ?? 0) > 0 && forLabel) {
			void core
				.runs({
					workflowId: r.workflowId,
					runLabel: forLabel,
					show: 'running',
					range: 'custom',
					size: 50
				})
				.then((res) => {
					const before = res.data.content
						.filter((x) => x.id !== r.id && x.id !== holder && x.startedAt < r.startedAt)
						.sort((x, y) => x.startedAt.localeCompare(y.startedAt));
					if (current()) aheadFrom = before[0]?.startedAt ?? null;
				})
				.catch(() => {});
		}
	});
	const ahead = $derived(run?.waitingFor?.ahead ?? 0);
	const explain = $derived.by(() => {
		if (!run) return null;
		if (waitingTurn) {
			return {
				text: waitingExplanation(recordLabel, other, ahead, tz),
				tone: 'plain' as const
			};
		}
		if (away) return { text: turnedAwayExplanation(away, other, tz), tone: 'plain' as const };
		return explanation(run, steps, (iso) => clock(iso, tz));
	});
	let busy = $state(false);
	let error = $state<string | null>(null);

	$effect(() => {
		if (!run) return;
		const tree = spaceTree();
		const extra = [
			{ label: run.workflowName, href: `/workflows/${run.workflowId}` },
			{ label: run.id, mono: true }
		];
		setPage({ scope: tree.get(run.spaceId) ? { spaceId: run.spaceId } : null, extra });
	});

	async function retry() {
		if (!run?.failedStep) return;
		confirming = null;
		busy = true;
		error = null;
		try {
			await core.retry(run.id, run.failedStep);
			// Retried-at and from-which-step come with the detail; steps keep arriving live.
			await live.refresh();
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The run could not be retried.';
		} finally {
			busy = false;
		}
	}
	async function again() {
		if (!run) return;
		confirming = null;
		busy = true;
		try {
			const res = await core.replay(run.id);
			await goto(`/runs/${res.data.instanceId}`);
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The run could not be started again.';
		} finally {
			busy = false;
		}
	}

	// Controls by state (10), each behind workflow:execute (03).
	const actions = $derived(run ? runActions(run) : null);
	const mayRun = $derived(can('workflow:execute'));
	let confirming = $state<'pause' | 'stop' | 'again' | 'restart' | 'retry' | null>(null);
	let pausedNote = $state<string | null>(null);
	let copiedId = $state(false);
	let copiedTimer: ReturnType<typeof setTimeout> | null = null;
	let stepDetailEl = $state<HTMLElement | undefined>(undefined);

	function selectStep(stepId: string) {
		selectedId = stepId;
		if (typeof window !== 'undefined' && window.innerWidth < 1024) {
			queueMicrotask(() => {
				stepDetailEl?.scrollIntoView({ block: 'start', behavior: 'auto' });
			});
		}
	}

	async function copyRunId(id: string) {
		try {
			await navigator.clipboard?.writeText(id);
			copiedId = true;
			if (copiedTimer) clearTimeout(copiedTimer);
			copiedTimer = setTimeout(() => {
				copiedId = false;
			}, 1500);
		} catch {
			copiedId = false;
		}
	}

	async function act(kind: 'pause' | 'resume' | 'stop') {
		if (!run) return;
		confirming = null;
		busy = true;
		error = null;
		try {
			if (kind === 'pause') {
				const res = await core.pause(run.id);
				pausedNote = res.data.outcome === 'requested' ? 'It pauses before its next step.' : null;
			} else if (kind === 'resume') {
				pausedNote = null;
				await core.resume(run.id);
			} else {
				pausedNote = null;
				await core.stop(run.id);
			}
			await live.refresh();
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'That did not work. Try again.';
		} finally {
			busy = false;
		}
	}

	// Runs this run started (control:start), and the run that started it.
	let children = $state<RunSummary[]>([]);
	$effect(() => {
		const id = run?.id;
		const status = run?.status;
		if (!id) return;
		void status;
		void core
			.runs({ parentInstanceId: id, range: 'custom', size: 50 })
			.then((r) => (children = r.data.content))
			.catch(() => (children = []));
	});
	const stateEntries = $derived(run?.state ? Object.entries(run.state) : []);
	/** What the workflow returned, as fields when it returned a map. */
	const resultEntries = $derived(
		run?.outputs && typeof run.outputs === 'object' && !Array.isArray(run.outputs)
			? Object.entries(run.outputs as Record<string, unknown>)
			: []
	);
	const show = (v: unknown) =>
		v === null || v === undefined
			? '—'
			: isBlobRef(v)
				? `${v.filename || v.$runtaraBlob} (${formatBytes(v.sizeBytes)})`
				: typeof v === 'string'
					? v
					: JSON.stringify(v);
	const fieldLabel = (k: string) => (/^[a-z0-9_]+$/.test(k) ? humanise(k) : k);
	const memory = (mb: number | null) =>
		mb === null || !Number.isFinite(mb) ? '—' : `${Math.round(mb)} MB`;
	const seconds = (s: number | null) => (s === null ? '—' : duration(s * 1000));
	const json = (v: unknown) => JSON.stringify(v, null, 2);
	// A permanent error (including a permission refusal) fails the same way again:
	// Run again (with other input or permissions) is the way on.
	const runRefusal = $derived(
		run?.status === 'failed'
			? permissionRefusal(
					steps.find((s) => s.number === run.failedStep)?.error,
					run.error ?? run.statusText
				)
			: null
	);
	const permanentError = $derived(
		run
			? Boolean(runRefusal) || errorEnvelope(run.error ?? run.statusText)?.category === 'permanent'
			: false
	);
	const hasNarrowedPermissions = $derived(isNarrowedPermissions(run?.permissions));
	const permissionRows = $derived.by(() => {
		if (!run?.permissions || !hasNarrowedPermissions) return [];
		let resolveSpace: ((id: string) => string | undefined) | undefined;
		try {
			const tree = spaceTree();
			resolveSpace = (id) => tree.get(id)?.name;
		} catch {
			resolveSpace = undefined;
		}
		return describeRunPermissions(run.permissions, { spaceName: resolveSpace });
	});
	// A step cut short when the run was stopped did not fail: it was stopped.
	function shownStatus(step: RunStep): RunStep['status'] | 'stopped' {
		return run?.status === 'cancelled' && step.status === 'failed' && !step.error
			? 'stopped'
			: step.status;
	}
	// When it started, in the workspace's zone and saying so ("today 13:06 UTC").
	const startedWhen = $derived(
		run ? `${runWhen(run.startedAt, Date.now(), tz)}${tz ? ` ${tz}` : ''}` : ''
	);
	// The run's own error, or the workflow's error when the engine put it in the status line.
	const whyStopped = $derived(
		run ? stopReason(run.error ?? (errorEnvelope(run.statusText) ? run.statusText : null)) : null
	);
	// A step that stops the run with the workflow's own error says that error, not the engine's
	// "Output reported _error=true"; any other error is shown as the engine gave it.
	function stepErrorWords(step: RunStep): string {
		const own = errorEnvelope(typeof step.error === 'string' ? step.error : null);
		if (own) return envelopeWords(own);
		const runs = run ? errorEnvelope(run.error ?? run.statusText) : null;
		if (runs && (runs.stepId === step.stepId || /_error=true/.test(String(step.error))))
			return envelopeWords(runs);
		return typeof step.error === 'string' ? step.error : json(step.error);
	}
	function attemptText(a: RunStep['attempts'][number], step: RunStep): string {
		const raw = a.text ?? '';
		if (a.outcome === 'failed' && /_error=true/.test(raw)) return stepErrorWords(step);
		if (errorEnvelope(raw)) return statusWords(raw);
		const words = structuredWords(raw);
		if (words) return words;
		if (isJsonText(raw)) return 'Its result was recorded as data, not a message.';
		return raw;
	}
	// The raw JSON behind an attempt's summary, offered folded away: it is diagnostic detail, not
	// something to read at a glance, and its long unbroken tokens break a phone's layout.
	function attemptRaw(a: RunStep['attempts'][number]): string | null {
		const raw = a.text ?? '';
		if (a.outcome === 'failed' && /_error=true/.test(raw)) return null;
		if (errorEnvelope(raw)) return null;
		return isJsonText(raw) ? raw : null;
	}
	function stepPermissionRefusal(step: RunStep) {
		const runs = run ? errorEnvelope(run.error ?? run.statusText) : null;
		const fallback =
			runs && (runs.stepId === step.stepId || /_error=true/.test(String(step.error)))
				? (run?.error ?? run?.statusText)
				: null;
		return permissionRefusal(step.error, fallback);
	}
</script>

{#snippet stepErrorBlock(step: RunStep)}
	{@const refusal = stepPermissionRefusal(step)}
	{#if refusal}
		<div
			class="mt-5 rounded-control border border-waiting-border bg-waiting-surface p-3.5"
			role="region"
			aria-label="Permission refusal"
			data-testid="step-permission-refusal"
			data-refusal-kind={refusal.kind}
		>
			<div class="flex flex-wrap items-center justify-between gap-2">
				<h3 class="text-micro font-semibold tracking-eyebrow text-waiting-strong">
					BLOCKED BY RUN PERMISSIONS
				</h3>
				<span class="mono text-meta text-waiting-text" data-testid="step-permission-refusal-code">
					{refusal.code}
				</span>
			</div>
			<p
				class="mt-1.5 text-support font-medium text-ink"
				data-testid="step-permission-refusal-headline"
			>
				{refusal.headline}
			</p>
			{#if refusal.detail && refusal.detail !== refusal.code}
				<p
					class="mt-1 text-support break-words whitespace-pre-wrap text-secondary"
					data-testid="step-error"
				>
					{refusal.detail}
				</p>
			{/if}
		</div>
	{:else}
		<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-failed-text">ERROR</h3>
		<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<pre
			tabindex="0"
			role="region"
			aria-label="Error"
			class="mt-2 max-h-55 overflow-auto rounded-control bg-failed-surface p-3 mono break-words whitespace-pre-wrap text-failed-text"
			data-testid="step-error">{stepErrorWords(step)}</pre>
	{/if}
{/snippet}

{#if live.error && !run && !(live.error instanceof ApiRequestError && live.error.status === 404)}
	<div class="mx-auto max-w-page px-4 sm:px-8">
		<LoadError what="This run" onretry={() => void live.refresh()} />
	</div>
{:else if notFound && notFoundTries < NOT_FOUND_RETRIES}
	<!-- Looking again: a run just started may not be listed yet. -->
{:else if live.error && !run}
	<Placeholder
		title="This run does not exist."
		note="It may be older than what is kept, or the link is wrong."
	/>
{:else if run && label}
	<div
		class="mx-auto max-w-page px-4 pt-8 pb-16 sm:px-8"
		data-testid="run-detail"
		data-status={run.status}
	>
		<div class="flex flex-wrap items-start justify-between gap-6">
			<div class="min-w-0">
				<div class="flex flex-wrap items-center gap-3">
					<h1 class="page-heading">{run.workflowName}</h1>
					{#if away}
						<span class="text-support" data-testid="run-status">
							<LabelStatus kind="turned-away" />
						</span>
					{:else if waitingTurn}
						<span class="text-support" data-testid="run-status">
							<LabelStatus kind="waiting-turn" pill />
						</span>
					{:else}
						<span
							class="rounded-full border border-hairline px-2.5 py-1 text-support"
							data-testid="run-status"
						>
							<Status tone={label.tone} text={statusHead(run.statusText || label.text)} />
						</span>
					{/if}
					{#if hasNarrowedPermissions}
						<a
							href="#run-permissions"
							class="rounded-full border border-waiting-border bg-waiting-surface px-2.5 py-1 text-meta font-medium text-waiting-strong hover:bg-waiting-surface-strong"
							data-testid="run-permissions-badge"
						>
							Narrowed permissions
						</a>
					{/if}
				</div>
				<dl class="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-support">
					<div class="flex gap-2">
						<dt class="text-muted">Started by</dt>
						<dd data-testid="run-started-by">
							{starterColumn(run)} · {startedWhen}
						</dd>
					</div>
					<div class="flex gap-2">
						<dt class="text-muted">Duration</dt>
						<dd class="mono">{run.durationMs === null ? '—' : duration(run.durationMs)}</dd>
					</div>
					<div class="flex gap-2">
						<dt class="text-muted">Version</dt>
						<dd class="mono">v{run.version}</dd>
					</div>
				</dl>
			</div>
			{#if waitingTurn}
				<div class="flex flex-wrap gap-2" data-testid="run-actions">
					{#if run.waitingFor?.holder}
						<Button href="/runs/{run.waitingFor.holder}" testid="see-holder">
							See the run it waits for
						</Button>
					{/if}
					{#if recordLabel}
						<Button href={recordHref(run.workflowId, recordLabel)} testid="open-record">
							Open the record
						</Button>
					{/if}
					{#if mayRun}
						<Button onclick={() => (confirming = 'stop')} disabled={busy} testid="stop">
							Stop
						</Button>
					{/if}
				</div>
			{:else if away}
				<div class="flex flex-wrap gap-2" data-testid="run-actions">
					{#if other}
						<Button href="/runs/{other.id}" testid="see-holder">
							{away.why === 'used'
								? `See the run from ${dayWords(other.startedAt, tz)}`
								: 'See the run that was working on it'}
						</Button>
					{/if}
					{#if mayRun && away.why === 'held'}
						<Button onclick={() => (confirming = 'restart')} disabled={busy} testid="start-again">
							Start it again
						</Button>
					{/if}
				</div>
			{:else if actions}
				<div class="flex flex-wrap gap-2" data-testid="run-actions">
					{#if actions.answer && run.decisionId}
						<Button
							variant={mayRun ? 'primary' : 'secondary'}
							href="/waiting?d={run.decisionId}"
							testid={mayRun ? 'answer' : 'see-question'}
						>
							{mayRun ? 'Answer it' : 'See the question'}
						</Button>
					{/if}
					{#if mayRun}
						{#if actions.retry && !permanentError}
							<Button
								variant="primary"
								onclick={() => (confirming = 'retry')}
								disabled={busy}
								testid="retry"
							>
								Retry from step {run.failedStep}
							</Button>
						{/if}
						{#if actions.resume}
							<Button
								variant="primary"
								onclick={() => act('resume')}
								disabled={busy}
								testid="resume"
							>
								Resume
							</Button>
						{/if}
						{#if actions.pause}
							<Button onclick={() => (confirming = 'pause')} disabled={busy} testid="pause">
								Pause
							</Button>
						{/if}
						{#if actions.stop}
							<Button onclick={() => (confirming = 'stop')} disabled={busy} testid="stop">
								Stop
							</Button>
						{/if}
						{#if actions.runAgain}
							<Button onclick={() => (confirming = 'again')} disabled={busy} testid="run-again">
								Run again from the start
							</Button>
						{/if}
					{/if}
					{#if actions.openWorkflow}
						<Button href="/workflows/{run.workflowId}">Open the workflow</Button>
					{/if}
				</div>
			{/if}
		</div>
		{#if pausedNote && (run.status === 'running' || run.status === 'retrying' || run.status === 'suspended')}
			<p class="mt-3 text-support text-muted" role="status" data-testid="pause-requested">
				{pausedNote}
			</p>
		{/if}
		{#if explain}
			<p
				class="mt-5 text-body {explain.tone === 'ok' ? 'text-ok-text' : 'text-secondary'}"
				data-testid="run-explanation"
			>
				{#if explain.tone === 'ok'}<span
						class="mr-1.5 inline-block size-1.75 rounded-full bg-ok align-middle"
						aria-hidden="true"
					></span>{/if}{explain.text}
			</p>
		{/if}
		{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}

		<div class="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-split">
			<div class="min-w-0 self-start">
				<ol class="rounded-container border border-hairline" aria-label="Steps" data-testid="steps">
					{#each visibleSteps as s (s.stepId)}
						{@const bar = bars.get(s.stepId)}
						{@const st = shownStatus(s)}
						{@const refusal = st === 'failed' ? stepPermissionRefusal(s) : null}
						<li>
							<button
								type="button"
								class="grid w-full grid-cols-run-step items-center gap-3 border-t border-row px-4 py-2.5 text-left text-support first:border-t-0 sm:grid-cols-run-step-wide {selected?.stepId ===
								s.stepId
									? 'bg-selected'
									: 'hover:bg-tint'}"
								aria-current={selected?.stepId === s.stepId ? 'step' : undefined}
								onclick={() => selectStep(s.stepId)}
								data-testid="step"
								data-status={st}
								data-number={s.number}
								data-permission-refusal={refusal ? 'true' : undefined}
							>
								<span class="mono text-muted">{s.number}</span>
								<span
									class="flex min-w-0 items-center gap-2 {st === 'not_run' ? 'text-muted' : ''}"
								>
									<span
										class="size-1.75 shrink-0 rounded-full {st === 'completed'
											? 'bg-ok'
											: st === 'failed'
												? refusal
													? 'bg-waiting'
													: 'bg-failed'
												: st === 'running'
													? 'bg-running'
													: st === 'suspended'
														? 'bg-waiting'
														: st === 'stopped'
															? 'bg-muted'
															: 'border border-border-focus'}"
										aria-hidden="true"
									></span>
									<span class="truncate font-medium">{stepTitle(s)}</span>
									{#if refusal}
										<span
											class="shrink-0 rounded-full border border-waiting-border bg-waiting-surface px-1.5 py-0.5 text-2xs font-medium text-waiting-strong"
											data-testid="step-blocked-badge"
										>
											Blocked
										</span>
									{/if}
									<span class="hidden truncate text-muted sm:inline">{s.kindLabel}</span>
									<span class="sr-only">
										{st === 'not_run'
											? 'Not run yet'
											: st === 'completed'
												? 'Finished'
												: st === 'failed'
													? 'Failed'
													: st === 'running'
														? 'Running'
														: st === 'stopped'
															? 'Stopped'
															: 'Waiting'}
									</span>
								</span>
								<span class="relative hidden h-1.5 rounded-full bg-row-2 sm:block">
									{#if bar}<span
											class="absolute top-0 timeline-bar h-full rounded-full {st === 'failed'
												? 'bg-failed'
												: st === 'running'
													? 'bg-running'
													: 'bg-border-focus'}"
											style:--bar-left="{bar.left * 100}%"
											style:--bar-width="{bar.width * 100}%"
										></span>{/if}
								</span>
								<span class="text-right mono text-muted">
									{s.startedAt ? clockSeconds(s.startedAt, tz) : ''}
								</span>
							</button>
						</li>
					{/each}
				</ol>
				{#if canCollapseNotRun}
					<button
						type="button"
						class="mt-2 px-1 text-meta text-muted hover:text-ink"
						onclick={() => (showNotRun = !showNotRun)}
						data-testid="toggle-not-run-steps"
					>
						{showNotRun
							? `Hide ${notRunCount} ${notRunCount === 1 ? 'step' : 'steps'} not taken`
							: `Show ${notRunCount} ${notRunCount === 1 ? 'step' : 'steps'} not taken`}
					</button>
				{/if}
			</div>

			{#if selected}
				<section
					bind:this={stepDetailEl}
					class="min-w-0 scroll-mt-4 rounded-container border border-hairline p-5"
					aria-label="Selected step"
					data-testid="step-detail"
				>
					<div class="text-support text-muted">
						Step {selected.number} · {selected.kindLabel}{#if selectedAi?.capabilityLabel}
							· {selectedAi.capabilityLabel}{/if}
					</div>
					<h2 class="mt-1 text-title font-semibold">{stepTitle(selected)}</h2>
					{#if selectedAi && (selectedAi.model || selectedAi.usage)}
						<dl
							class="mt-4 flex flex-wrap gap-x-6 gap-y-1.5 rounded-control bg-tint px-3 py-2 text-support"
							data-testid="ai-step-summary"
						>
							{#if selectedAi.model}
								<div class="flex gap-2">
									<dt class="text-muted">Model</dt>
									<dd class="mono text-ink" data-testid="ai-step-model">{selectedAi.model}</dd>
								</div>
							{/if}
							{#if selectedAi.usage}
								<div class="flex gap-2">
									<dt class="text-muted">Tokens</dt>
									<dd class="mono text-ink" data-testid="ai-step-tokens">
										{formatAiTokens(selectedAi.usage)}
									</dd>
								</div>
							{/if}
						</dl>
					{/if}
					{#if selected.attempts.length}
						<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">ATTEMPTS</h3>
						<ol class="mt-2 text-support" data-testid="attempts">
							{#each selected.attempts as a, i (i)}
								<li class="flex gap-3 border-t border-row py-1.5 first:border-t-0">
									<span class="shrink-0 mono text-muted">{clockSeconds(a.at, tz)}</span>
									<div class="min-w-0 flex-1">
										<p
											class="break-words {a.outcome === 'completed'
												? 'text-ok-text'
												: a.outcome === 'failed' || a.outcome === 'timed_out'
													? 'text-failed-text'
													: 'text-waiting-text'}"
										>
											{attemptText(a, selected)}
										</p>
										{#if attemptRaw(a)}
											<details class="mt-1">
												<summary class="cursor-pointer text-meta text-muted">
													What it recorded
												</summary>
												<pre
													class="mt-1 max-h-40 overflow-auto rounded-control bg-tint p-2 mono text-meta break-all whitespace-pre-wrap">{a.text}</pre>
											</details>
										{/if}
									</div>
								</li>
							{/each}
						</ol>
					{/if}
					{#if selectedAi}
						{#if selectedAi.systemPrompt}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">
								SYSTEM PROMPT
							</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="System prompt"
								class="mt-2 max-h-40 overflow-auto rounded-control bg-tint p-3 text-support break-words whitespace-pre-wrap"
								data-testid="ai-step-system-prompt">{selectedAi.systemPrompt}</pre>
						{/if}
						{#if selectedAi.prompt}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">PROMPT</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Prompt"
								class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 text-support break-words whitespace-pre-wrap"
								data-testid="ai-step-prompt">{selectedAi.prompt}</pre>
						{:else if selectedAi.messages.length}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">MESSAGES</h3>
							<ol
								class="mt-2 max-h-55 space-y-2 overflow-auto rounded-control bg-tint p-3 text-support"
								data-testid="ai-step-messages"
							>
								{#each selectedAi.messages as msg, i (i)}
									<li class="border-t border-row pt-2 first:border-t-0 first:pt-0">
										<div class="text-micro font-semibold tracking-eyebrow text-muted uppercase">
											{msg.role}
										</div>
										<p class="mt-1 break-words whitespace-pre-wrap text-ink">{msg.content}</p>
									</li>
								{/each}
							</ol>
						{/if}
						{#if shownStatus(selected) === 'failed'}
							{@render stepErrorBlock(selected)}
						{:else if selectedAi.hasStructuredOutput}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">
								STRUCTURED OUTPUT
							</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Structured output"
								class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 mono"
								data-testid="ai-step-output">{json(selectedAi.structuredOutput)}</pre>
						{:else if selectedAi.outputText}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">ANSWER</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Answer"
								class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 text-support break-words whitespace-pre-wrap"
								data-testid="ai-step-output">{selectedAi.outputText}</pre>
						{:else}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">OUTPUT</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Output"
								class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 mono">{stepOutputs(
									selected
								) === null || stepOutputs(selected) === undefined
									? '—'
									: json(stepOutputs(selected))}</pre>
						{/if}
						{#if selectedAi.toolCalls.length}
							<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">TOOL CALLS</h3>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Tool calls"
								class="mt-2 max-h-40 overflow-auto rounded-control bg-tint p-3 mono">{json(
									selectedAi.toolCalls
								)}</pre>
						{/if}
						<details class="mt-4 text-support">
							<summary class="cursor-pointer text-meta text-muted hover:text-ink">
								Raw input &amp; output JSON
							</summary>
							<h4 class="mt-3 text-micro font-semibold tracking-eyebrow text-muted">INPUT</h4>
							<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
							<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
							<pre
								tabindex="0"
								role="region"
								aria-label="Input"
								class="mt-1.5 max-h-55 overflow-auto rounded-control bg-tint p-3 mono">{stepInputs(
									selected
								) === null || stepInputs(selected) === undefined
									? '—'
									: json(stepInputs(selected))}</pre>
							{#if shownStatus(selected) !== 'failed'}
								<h4 class="mt-3 text-micro font-semibold tracking-eyebrow text-muted">OUTPUT</h4>
								<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
								<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
								<pre
									tabindex="0"
									role="region"
									aria-label="Output"
									class="mt-1.5 max-h-55 overflow-auto rounded-control bg-tint p-3 mono">{stepOutputs(
										selected
									) === null || stepOutputs(selected) === undefined
										? '—'
										: json(stepOutputs(selected))}</pre>
							{/if}
						</details>
					{:else}
						{#if selected.decision}
							<div
								class="mt-5 rounded-control border border-hairline bg-tint p-3.5 text-support"
								data-testid="step-decision"
							>
								<div class="flex flex-wrap items-center justify-between gap-2">
									<h3 class="text-micro font-semibold tracking-eyebrow text-muted">DECISION</h3>
									<span class="text-meta text-muted capitalize">{selected.decision.status}</span>
								</div>
								{#if selected.decision.answeredByName || selected.decision.answeredBy || selected.decision.acceptedAt}
									<p class="mt-1.5 text-support text-secondary">
										Answered{#if selected.decision.answeredByName || selected.decision.answeredBy}
											by <strong class="font-medium text-ink">
												{selected.decision.answeredByName || selected.decision.answeredBy}
											</strong>{/if}{#if selected.decision.acceptedAt}
											· {ago(selected.decision.acceptedAt)}{/if}
									</p>
								{/if}
								{#if selected.decision.note}
									<p
										class="mt-2 rounded-control border border-hairline bg-white px-3 py-2 text-support whitespace-pre-wrap text-ink"
										data-testid="step-decision-note"
									>
										{selected.decision.note}
									</p>
								{/if}
							</div>
						{/if}
						{#if selected.stepType === 'Log' && logStepView(selected)}
							{@const logEntry = logStepView(selected)!}
							<div
								class="mt-5 rounded-control border border-hairline bg-tint p-3.5 text-support"
								data-testid="step-log-output"
							>
								<div class="flex items-center gap-2">
									<h3 class="text-micro font-semibold tracking-eyebrow text-muted">LOG</h3>
									<span
										class="rounded border border-hairline bg-white px-1.5 py-0.5 text-micro font-semibold text-secondary uppercase"
									>
										{logEntry.level}
									</span>
								</div>
								<p class="mt-2 break-words whitespace-pre-wrap text-ink">{logEntry.message}</p>
								{#if logEntry.context !== undefined}
									<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
									<pre
										tabindex="0"
										role="region"
										aria-label="Log context"
										class="mt-2 max-h-40 overflow-auto rounded-control bg-white p-2.5 mono text-meta">{json(
											logEntry.context
										)}</pre>
								{/if}
							</div>
						{:else}
							{#if !(selected.stepType === 'Error' && (stepInputs(selected) === null || stepInputs(selected) === undefined))}
								<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">INPUT</h3>
								<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
								<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
								<pre
									tabindex="0"
									role="region"
									aria-label="Input"
									class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 mono">{stepInputs(
										selected
									) === null || stepInputs(selected) === undefined
										? '—'
										: json(stepInputs(selected))}</pre>
							{/if}
							{#if shownStatus(selected) === 'failed'}
								{@render stepErrorBlock(selected)}
							{:else}
								<h3 class="mt-5 text-micro font-semibold tracking-eyebrow text-muted">OUTPUT</h3>
								<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
								<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
								<pre
									tabindex="0"
									role="region"
									aria-label="Output"
									class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 mono">{stepOutputs(
										selected
									) === null || stepOutputs(selected) === undefined
										? '—'
										: json(stepOutputs(selected))}</pre>
							{/if}
						{/if}
					{/if}
					{#if selected.connection}
						<p class="mt-4 text-support text-secondary">
							Called through <strong class="font-semibold text-ink">
								{selected.connection.title}
							</strong> · the key stayed sealed
						</p>
					{/if}
					<BlobPreviewList blobs={selectedInputBlobs} heading="INPUT FILES" />
					<BlobPreviewList blobs={selectedOutputBlobs} heading="OUTPUT FILES" />
				</section>
			{/if}
		</div>

		<div class="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-split">
			<section
				class="rounded-container border border-hairline p-5"
				aria-labelledby="run-details"
				data-testid="run-details"
			>
				<h2 id="run-details" class="text-micro font-semibold tracking-eyebrow text-muted">
					DETAILS
				</h2>
				<dl
					class="mt-3 grid grid-cols-kv gap-x-4 gap-y-1.5 text-support [&>dd]:min-w-0 [&>dd]:break-words"
				>
					<dt class="text-muted">Run</dt>
					<dd class="flex items-center gap-2">
						<span class="mono">{run.id}</span>
						<button
							type="button"
							class="inline-flex min-h-7 items-center px-1 text-meta text-link hover:text-link-hover"
							onclick={() => void copyRunId(run.id)}
							data-testid="copy-run-id"
						>
							{copiedId ? 'Copied' : 'Copy'}
						</button>
					</dd>
					{#if recordLabel}<dt class="text-muted" title="The record's key">Label</dt>
						<dd>
							<a
								class="inline-flex min-h-7 items-center mono link"
								href={recordHref(run.workflowId, recordLabel)}
								data-testid="run-label"
							>
								{recordLabel}
							</a>
						</dd>{/if}
					{#if waitingTurn}
						<dt class="text-muted">Waiting for</dt>
						<dd data-testid="waiting-for">
							{other ? holderWords(other, tz) : 'Another run with this label'}
						</dd>
						<dt class="text-muted">Ahead of it</dt>
						<dd data-testid="ahead-of-it">
							{ahead === 0
								? 'No one. It is next.'
								: `${ahead === 1 ? '1 run' : `${ahead} runs`}${aheadFrom ? `, from ${whenWords(aheadFrom, tz)}` : ''}`}
						</dd>
						<dt class="text-muted">Now</dt>
						<dd data-testid="wait-reason">Waiting its turn</dd>
					{/if}
					{#if away}<dt class="text-muted">Ended</dt>
						<dd data-testid="end-reason">{turnedAwayEnded(away)}</dd>{/if}
					{#if run.parentInstanceId}
						<dt class="text-muted">Started by run</dt>
						<dd>
							<a
								class="inline-flex min-h-7 items-center mono link"
								href="/runs/{run.parentInstanceId}"
								data-testid="parent-run"
							>
								{run.parentInstanceId}
							</a>
						</dd>
					{/if}
					{#if !away && endReason(run.terminationType, run.status)}<dt class="text-muted">Ended</dt>
						<dd data-testid="end-reason">{endReason(run.terminationType, run.status)}</dd>{/if}
					{#if !away && whyStopped}<dt class="text-muted">Why it stopped</dt>
						<dd data-testid="stop-reason">{whyStopped}</dd>{/if}
					{#if !away && !waitingTurn && waitReason(run.suspensionReason)}<dt class="text-muted">
							Now
						</dt>
						<dd data-testid="wait-reason">{waitReason(run.suspensionReason)}</dd>{/if}
					<dt class="text-muted">Waited to start</dt>
					<dd class="mono">{seconds(run.queueDurationSeconds)}</dd>
					<dt class="text-muted">Peak memory</dt>
					<dd class="mono">{memory(run.maxMemoryMb)}</dd>
				</dl>
				<BlobPreviewList blobs={runInputBlobs} heading="INPUT FILES" />
			</section>

			{#if hasNarrowedPermissions && run.permissions}
				<section
					id="run-permissions"
					class="rounded-container border border-hairline p-5"
					aria-labelledby="run-permissions-heading"
					data-testid="run-permissions"
				>
					<h2
						id="run-permissions-heading"
						class="text-micro font-semibold tracking-eyebrow text-muted"
					>
						PERMISSIONS
						<span class="ml-2 font-normal tracking-normal text-waiting-text normal-case">
							narrowed for this run
						</span>
					</h2>
					<dl
						class="mt-3 grid grid-cols-kv gap-x-4 gap-y-2 text-support [&>dd]:min-w-0 [&>dd]:break-words"
					>
						{#each permissionRows as row (row.key)}
							<dt class="text-muted">{row.label}</dt>
							<dd
								data-testid="run-permission-{row.key}"
								data-narrowed={row.narrowed ? 'true' : 'false'}
							>
								<span class={row.narrowed ? 'font-medium text-ink' : 'text-secondary'}>
									{row.summary}
								</span>
								{#if row.details?.length}
									<ul class="mt-1 space-y-0.5 text-meta text-secondary">
										{#each row.details as line, idx (idx)}
											<li>{line}</li>
										{/each}
									</ul>
								{/if}
							</dd>
						{/each}
					</dl>
					<details class="mt-4 text-support">
						<summary
							class="inline-flex min-h-7 cursor-pointer items-center text-meta text-muted hover:text-ink"
						>
							Raw permissions JSON
						</summary>
						<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<pre
							tabindex="0"
							role="region"
							aria-label="Raw permissions JSON"
							class="mt-2 max-h-55 overflow-auto rounded-control bg-tint p-3 mono"
							data-testid="run-permissions-json">{json(run.permissions)}</pre>
					</details>
				</section>
			{/if}

			{#if run.outputs !== undefined && run.outputs !== null}
				<section
					class="rounded-container border border-hairline p-5"
					aria-labelledby="run-result"
					data-testid="run-result"
				>
					<h2 id="run-result" class="text-micro font-semibold tracking-eyebrow text-muted">
						RESULT{#if run.usedVersion}<span class="ml-2 font-normal tracking-normal normal-case">
								version {run.usedVersion}
							</span>{/if}
					</h2>
					{#if resultEntries.length}
						<dl class="mt-3 grid grid-cols-kv gap-x-4 gap-y-1.5 text-support">
							{#each resultEntries as [k, v] (k)}<dt class="text-muted">{fieldLabel(k)}</dt>
								<dd class="break-words">{show(v)}</dd>{/each}
						</dl>
					{:else}
						<pre
							class="mt-3 max-h-55 overflow-auto rounded-control bg-tint p-3 mono text-support">{json(
								run.outputs
							)}</pre>
					{/if}
					<BlobPreviewList blobs={runOutputBlobs} heading="OUTPUT FILES" />
				</section>
			{/if}

			<section
				class="rounded-container border border-hairline p-5"
				aria-labelledby="run-state"
				data-testid="run-state"
			>
				<h2 id="run-state" class="text-micro font-semibold tracking-eyebrow text-muted">
					STATE{#if run.stateUpdatedAt}<span class="ml-2 font-normal tracking-normal normal-case">
							updated {ago(run.stateUpdatedAt)}
						</span>{/if}
				</h2>
				{#if stateEntries.length}
					<dl class="mt-3 grid grid-cols-kv gap-x-4 gap-y-1.5 text-support">
						{#each stateEntries as [k, v] (k)}<dt class="text-muted">{fieldLabel(k)}</dt>
							<dd class="break-words">{show(v)}</dd>{/each}
					</dl>
				{:else}
					<p class="mt-3 text-support text-muted">This run has published no state.</p>
				{/if}
			</section>

			{#if children.length}
				<section
					class="rounded-container border border-hairline p-5"
					aria-labelledby="run-children"
					data-testid="run-children"
				>
					<h2 id="run-children" class="text-micro font-semibold tracking-eyebrow text-muted">
						RUNS IT STARTED · {children.length}
					</h2>
					<ul class="mt-2 text-support">
						{#each children as c (c.id)}
							{@const l = runStatusLabel(c.status)}
							<li class="flex items-center gap-3 border-t border-row py-1.5 first:border-t-0">
								<a class="inline-flex min-h-7 items-center mono link" href="/runs/{c.id}">{c.id}</a>
								<span class="min-w-0 flex-1 truncate">{c.workflowName}</span>
								<Status tone={l.tone} text={statusHead(c.statusText || l.text)} />
							</li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if run.guestOutput}
				<section
					class="rounded-container border border-hairline p-5 lg:col-span-2"
					aria-labelledby="run-log"
				>
					<details data-testid="run-log">
						<summary
							id="run-log"
							class="inline-flex min-h-7 cursor-pointer items-center text-micro font-semibold tracking-eyebrow text-muted"
						>
							WHAT THE RUN PRINTED
						</summary>
						<!-- Scrollable content must be reachable by keyboard (WCAG scrollable-region-focusable). -->
						<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
						<pre
							tabindex="0"
							role="region"
							aria-label="What the run printed"
							class="mt-3 max-h-65 overflow-auto rounded-control bg-tint p-3 mono">{run.guestOutput}</pre>
					</details>
				</section>
			{/if}
		</div>
	</div>

	<Dialog
		open={confirming !== null}
		onclose={() => (confirming = null)}
		title={confirming === 'pause'
			? 'Pause this run?'
			: confirming === 'stop'
				? 'Stop this run?'
				: confirming === 'retry'
					? `Retry from step ${run.failedStep}?`
					: confirming === 'restart'
						? 'Start it again?'
						: 'Run again from the start?'}
	>
		<p class="mt-3 text-body text-secondary" data-testid="confirm-text">
			{#if confirming === 'pause'}
				It stops before its next step and keeps everything it has done. Resume carries on from
				there.
			{:else if confirming === 'stop' && waitingTurn}
				It leaves the line for {recordLabel} and never starts. The runs behind it move up.
			{:else if confirming === 'stop'}
				Steps that already ran are not undone, and a stopped run cannot be resumed.
			{:else if confirming === 'restart'}
				A new run starts with the same data, for {recordLabel}. If {recordLabel} is still in use, it is
				turned away again.
			{:else if confirming === 'retry'}
				Step {run.failedStep} and the steps after it run again, using the data the run already has. Steps
				before it are not run again. Anything those steps send, write or pay for can happen a second time.
			{:else}
				Every step runs again, including steps that send messages, write to other apps or move
				money. The new run starts with the same data.
			{/if}
		</p>
		<div class="mt-6 flex justify-end gap-2">
			<Button variant="text" onclick={() => (confirming = null)}>Cancel</Button>
			{#if confirming === 'pause'}
				<Button variant="primary" onclick={() => act('pause')} testid="confirm">Pause</Button>
			{:else if confirming === 'stop'}
				<Button variant="danger" onclick={() => act('stop')} testid="confirm">Stop the run</Button>
			{:else if confirming === 'restart'}
				<Button variant="primary" onclick={again} testid="confirm">Start it again</Button>
			{:else if confirming === 'retry'}
				<Button variant="primary" onclick={retry} testid="confirm">Retry it</Button>
			{:else}
				<Button variant="primary" onclick={again} testid="confirm">Run it again</Button>
			{/if}
		</div>
	</Dialog>
{/if}
