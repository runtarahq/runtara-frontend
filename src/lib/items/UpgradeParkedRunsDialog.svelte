<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { UpgradeJob, UpgradeJobView } from '#lib/api/types.js';
	import { ago } from '#lib/domain/format.js';
	import type { UpgradeReport } from '#lib/studio/types.js';
	import {
		notableUpgradeFindings,
		upgradeCompatibilityMeta,
		upgradeFindingSummary
	} from '#lib/studio/upgrade-words.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';

	let {
		open = $bindable(false),
		workflowId,
		workflowName,
		liveVersion,
		upgradeReport = null,
		onupgraded
	}: {
		open: boolean;
		workflowId: string;
		workflowName: string;
		liveVersion: number;
		/** Optional static compatibility preview from the compiler for v{liveVersion}. */
		upgradeReport?: UpgradeReport | null;
		onupgraded?: () => void;
	} = $props();

	const staticCompat = $derived(
		upgradeReport
			? upgradeCompatibilityMeta(
					upgradeReport.compatibility,
					liveVersion > 1 ? liveVersion - 1 : null
				)
			: null
	);
	const staticFindings = $derived(upgradeReport ? notableUpgradeFindings(upgradeReport) : []);

	let loading = $state(false);
	let starting = $state(false);
	let cancelling = $state(false);
	let jobs = $state<UpgradeJob[]>([]);
	let activeView = $state<UpgradeJobView | null>(null);
	let error = $state<string | null>(null);
	let pollTimer: ReturnType<typeof setTimeout> | null = null;
	let loadSeq = 0;

	function stopPoll() {
		if (pollTimer !== null) {
			clearTimeout(pollTimer);
			pollTimer = null;
		}
	}

	onDestroy(stopPoll);

	const activeRunning = $derived(
		activeView?.state === 'pending' || activeView?.state === 'running'
	);

	function schedulePoll(jobId: string, seq: number) {
		stopPoll();
		pollTimer = setTimeout(() => {
			void refreshJob(jobId, seq, true);
		}, 900);
	}

	async function refreshJob(jobId: string, seq: number, notifyDone = false) {
		try {
			const view = await core.getUpgradeRunJob(workflowId, jobId, { limit: 50 });
			if (seq !== loadSeq || !open) return;
			activeView = view;
			jobs = jobs.some((j) => j.id === view.id)
				? jobs.map((j) => (j.id === view.id ? view : j))
				: [view, ...jobs];
			if (view.state === 'pending' || view.state === 'running') {
				schedulePoll(view.id, seq);
			} else if (notifyDone && view.state === 'done') {
				onupgraded?.();
			}
		} catch (err) {
			if (seq !== loadSeq) return;
			error =
				err instanceof ApiRequestError ? err.message : 'Upgrade job progress could not be loaded.';
		}
	}

	async function loadInitial() {
		const seq = ++loadSeq;
		stopPoll();
		loading = true;
		error = null;
		try {
			const list = await core.listUpgradeRuns(workflowId);
			if (seq !== loadSeq || !open) return;
			jobs = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
			const running = jobs.find((j) => j.state === 'pending' || j.state === 'running');
			const target = running ?? jobs[0];
			if (target) {
				await refreshJob(target.id, seq, false);
			} else {
				activeView = null;
			}
		} catch (err) {
			if (seq !== loadSeq) return;
			error =
				err instanceof ApiRequestError
					? err.message
					: 'Parked run upgrade history could not be loaded.';
		} finally {
			if (seq === loadSeq) loading = false;
		}
	}

	$effect(() => {
		if (!open) {
			stopPoll();
			return;
		}
		void workflowId;
		untrack(() => {
			void loadInitial();
		});
	});

	async function startJob() {
		if (starting || activeRunning) return;
		const seq = ++loadSeq;
		starting = true;
		error = null;
		try {
			const job = await core.startUpgradeRuns(workflowId, { version: liveVersion });
			if (seq !== loadSeq) return;
			jobs = [job, ...jobs.filter((j) => j.id !== job.id)];
			await refreshJob(job.id, seq, true);
		} catch (err) {
			error =
				err instanceof ApiRequestError
					? err.message
					: 'The parked run upgrade could not be started.';
		} finally {
			starting = false;
		}
	}

	async function cancelJob() {
		if (!activeView || !activeRunning || cancelling) return;
		cancelling = true;
		error = null;
		stopPoll();
		try {
			const view = await core.cancelUpgradeRunJob(workflowId, activeView.id);
			activeView = view;
			jobs = jobs.map((j) => (j.id === view.id ? view : j));
		} catch (err) {
			error =
				err instanceof ApiRequestError ? err.message : 'The upgrade job could not be cancelled.';
		} finally {
			cancelling = false;
		}
	}

	function jobStatusTone(state: UpgradeJob['state']): 'ok' | 'running' | 'muted' {
		if (state === 'done') return 'ok';
		if (state === 'pending' || state === 'running') return 'running';
		return 'muted';
	}

	function jobStatusText(state: UpgradeJob['state']): string {
		if (state === 'pending') return 'Queued';
		if (state === 'running') return 'Upgrading…';
		if (state === 'done') return 'Finished';
		return 'Cancelled';
	}
</script>

<Dialog
	bind:open
	title="Upgrade parked runs"
	width={560}
	onclose={() => {
		stopPoll();
		error = null;
	}}
>
	<div class="mt-4 space-y-4 text-support" data-testid="upgrade-parked-runs-dialog">
		<p class="text-secondary">
			Move paused and waiting runs of <span class="font-medium text-ink">{workflowName}</span>
			from earlier versions onto live <span class="font-medium text-ink">v{liveVersion}</span>.
			Compatible runs advance automatically; incompatible runs stay on their current version.
		</p>

		{#if staticCompat && upgradeReport}
			<div
				class="space-y-1.5 rounded-control border border-hairline bg-tint px-3.5 py-2.5 text-meta"
				data-testid="upgrade-static-preview"
				data-compatibility={upgradeReport.compatibility}
			>
				<div class="flex items-center justify-between gap-2">
					<Status tone={staticCompat.tone} text={staticCompat.badge} emphasis="medium" />
					<span class="text-2xs text-muted">Static check</span>
				</div>
				<p class="text-secondary">{staticCompat.headline}</p>
				{#if staticFindings.length > 0 && upgradeReport.compatibility !== 'fast-restore'}
					<ul class="space-y-0.5 pt-0.5 text-micro">
						{#each staticFindings.slice(0, 4) as finding, fi (`${finding.kind}-${finding.stepId ?? fi}`)}
							<li
								class={finding.severity === 'breaking'
									? 'text-failed-text'
									: finding.severity === 'warning'
										? 'text-waiting-strong'
										: 'text-secondary'}
							>
								· {upgradeFindingSummary(finding)}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}

		{#if loading && !activeView}
			<div class="rounded-control bg-tint px-3.5 py-3 text-secondary" role="status">
				Loading upgrade status…
			</div>
		{/if}

		{#if activeView}
			<div class="space-y-3 rounded-control bg-tint p-3.5" data-testid="upgrade-job-summary">
				<div class="flex flex-wrap items-center justify-between gap-2">
					<Status
						tone={jobStatusTone(activeView.state)}
						text="{jobStatusText(activeView.state)} · target v{activeView.toVersion}"
						emphasis="medium"
					/>
					<span class="text-meta text-muted">Started {ago(activeView.createdAt)}</span>
				</div>

				<dl class="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4">
					<div>
						<dt class="text-2xs font-semibold tracking-eyebrow text-muted">CHECKED</dt>
						<dd class="mt-0.5 text-body font-semibold text-ink tabular-nums">
							{activeView.checked}
						</dd>
					</div>
					<div>
						<dt class="text-2xs font-semibold tracking-eyebrow text-muted">UPGRADED</dt>
						<dd class="mt-0.5 text-body font-semibold text-ink tabular-nums">
							{activeView.moved}
						</dd>
					</div>
					<div>
						<dt class="text-2xs font-semibold tracking-eyebrow text-muted">WOKEN</dt>
						<dd class="mt-0.5 text-body font-semibold text-ink tabular-nums">
							{activeView.woken}
						</dd>
					</div>
					<div>
						<dt class="text-2xs font-semibold tracking-eyebrow text-muted">STAYED</dt>
						<dd class="mt-0.5 text-body font-semibold text-ink tabular-nums">
							{activeView.stayed}
						</dd>
					</div>
				</dl>
			</div>

			{#if activeView.runs.length > 0}
				<!-- Scrollable region must be keyboard-focusable (WCAG scrollable-region-focusable). -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
				<div
					tabindex="0"
					role="region"
					aria-label="Upgraded runs"
					class="max-h-60 overflow-y-auto rounded-container border border-hairline bg-white"
				>
					<ul class="divide-y divide-row">
						{#each activeView.runs as r (r.instanceId)}
							<li class="flex items-start justify-between gap-3 px-3.5 py-2 text-meta">
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2">
										<Status
											tone={r.moved
												? 'ok'
												: r.verdict === 'fail' || r.verdict === 'refused'
													? 'failed'
													: 'waiting'}
											text={r.moved ? 'Upgraded' : 'Stayed'}
										/>
										<a
											href="/runs/{encodeURIComponent(r.instanceId)}"
											class="truncate mono text-ink hover:underline"
										>
											{r.runLabel || r.instanceId}
										</a>
									</div>
									{#if r.reasons.length > 0}
										<p class="mt-1 text-muted">{r.reasons.join(' · ')}</p>
									{/if}
								</div>
								<span class="shrink-0 text-muted">{r.verdict}</span>
							</li>
						{/each}
					</ul>
				</div>
			{:else if activeView.state === 'done' && activeView.checked === 0}
				<p class="text-meta text-muted">No parked runs on older versions needed upgrading.</p>
			{/if}
		{/if}

		{#if error}
			<p class="text-support text-failed-text" role="alert" data-testid="upgrade-parked-error">
				{error}
			</p>
		{/if}

		<div class="flex flex-wrap items-center justify-end gap-2 border-t border-row pt-3">
			<Button variant="text" onclick={() => (open = false)}>Close</Button>
			{#if activeRunning}
				<Button
					variant="secondary"
					disabled={cancelling}
					onclick={() => void cancelJob()}
					testid="cancel-upgrade-job"
				>
					{cancelling ? 'Cancelling…' : 'Cancel job'}
				</Button>
			{:else}
				<Button
					variant="primary"
					disabled={starting || loading}
					onclick={() => void startJob()}
					testid="start-upgrade-job"
				>
					{starting ? 'Starting…' : `Upgrade parked runs to v${liveVersion}`}
				</Button>
			{/if}
		</div>
	</div>
</Dialog>
