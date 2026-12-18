<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { Page, RunSummary, WorkflowOverview } from '#lib/api/types.js';
	import { app, spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import { can, canOn } from '#lib/app/session.svelte.js';
	import { goto } from '$app/navigation';
	import { notify } from '#lib/app/notices.svelte.js';
	import Dialog from '#lib/ui/Dialog.svelte';
	import PlaceWorkflowDialog from './PlaceWorkflowDialog.svelte';
	import WorkflowSettings from './WorkflowSettings.svelte';
	import { runHref } from '#lib/domain/activity.js';
	import { ago, duration, num, plural } from '#lib/domain/format.js';
	import { runStatusLabel } from '#lib/domain/status.js';
	import { starterColumn } from '#lib/run/run-label.js';
	import { topics } from '#lib/domain/topics.js';
	import { REFETCH, useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import Attention from '#lib/space/Attention.svelte';
	import Button from '#lib/ui/Button.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { ask, stateSchemaOf } from '#lib/records/ask.js';
	import { recordCountQuery } from '#lib/records/query.js';
	import RecordsView from '#lib/records/RecordsView.svelte';
	import RunNowDialog from '#lib/run/RunNowDialog.svelte';
	import {
		asksFirst,
		isUnbuiltWorkflowError,
		loadRunPlan,
		type RunPlan
	} from '#lib/run/run-plan.js';
	import ItemHeader from './ItemHeader.svelte';
	import ItemMissing from './ItemMissing.svelte';
	import SectionHead from './SectionHead.svelte';

	// A workflow's page (08, "Item pages"): how it is doing, its recent runs, its steps,
	// and what it works with. Editing it is the editor's job.
	let { id, tab = 'overview' }: { id: string; tab?: 'overview' | 'records' } = $props();
	const top = $derived(spaceTree().top);

	const overview = useLive<WorkflowOverview>(() => {
		const wid = id;
		return {
			topics: [topics.contentsDeep({ spaceId: top.id }), topics.activity({ spaceId: top.id })],
			load: () => core.workflowOverview(wid),
			apply: (d, e) => {
				if (e.type === 'run.started' || e.type === 'run.changed')
					return e.data.run.workflowId === wid ? REFETCH : d;
				if (e.type === 'workflow.changed') {
					const w = e.data.workflow.id;
					return w === wid || d.handsWorkTo?.id === w || d.startedFrom.some((x) => x.id === w)
						? REFETCH
						: d;
				}
				if (e.type === 'connection.changed')
					return d.connections.some((c) => c.id === e.data.connection.id) ? REFETCH : d;
				return d;
			}
		};
	});

	const runs = useLive<Page<RunSummary>>(() => {
		const wid = id;
		return {
			topics: [topics.activity({ spaceId: top.id })],
			load: () =>
				core.runs({
					spaceId: top.id,
					workflowId: wid,
					range: '7d',
					show: 'all',
					page: 0,
					size: 10
				}),
			apply: (d, e) =>
				(e.type === 'run.started' || e.type === 'run.changed') && e.data.run.workflowId === wid
					? REFETCH
					: d
		};
	});

	const missing = $derived(
		overview.error instanceof ApiRequestError && overview.error.status === 404
	);
	const d = $derived(overview.data);
	const w = $derived(d?.workflow);

	$effect(() => {
		if (!w) return;
		setPage({
			scope: { spaceId: w.spaceId },
			extra:
				tab === 'records'
					? [{ label: w.name, href: `/workflows/${w.id}` }, { label: 'Records' }]
					: [{ label: w.name }]
		});
	});

	// Records (16): a tab when the workflow declares state or has labelled runs, with its count.
	let records = $state<{ fields: number; count: number | null } | null>(null);
	$effect(() => {
		const wid = id;
		records = null;
		void Promise.all([
			stateSchemaOf(wid).then((s) => Object.keys(s).length),
			ask(wid, recordCountQuery()).then(
				(r) => r.total ?? r.rows.length,
				() => null
			)
		])
			.then(([fields, count]) => (records = { fields, count }))
			.catch(() => (records = null));
	});
	const showRecords = $derived(
		tab === 'records' || (records !== null && (records.fields > 0 || (records.count ?? 0) > 0))
	);

	const facts = $derived(
		w && d
			? [
					w.start ? { text: w.start.label, href: '#starts' } : 'No start yet',
					plural(d.steps.length, 'step'),
					`version ${d.version}`,
					`${w.runsToday} ${w.runsToday === 1 ? 'run' : 'runs'} today`
				]
			: []
	);
	const uses = $derived(d ? d.connections.length : 0);

	let placing = $state(false);
	// Deleting: confirmed, then back to where it lived. Its runs and their history go with it.
	// Run now: a workflow that takes inputs (or a label) asks for them first; one that takes
	// nothing starts at once. Either way it is the live version that runs.
	let runningNow = $state(false);
	let runPlan = $state<RunPlan | null>(null);
	let runDialogOpen = $state(false);
	async function runNow() {
		if (!w || runningNow) return;
		runningNow = true;
		let plan: RunPlan;
		try {
			plan = await loadRunPlan(w.id);
		} catch {
			runningNow = false;
			notify({
				tone: 'error',
				title: `${w.name} could not be started`,
				text: 'Its inputs could not be read just now. Try again in a moment.'
			});
			return;
		}
		if (plan.compiled === false) {
			runningNow = false;
			notify({
				tone: 'error',
				title: `${w.name} hasn't been built yet`,
				text: 'Open it in the editor and save a version before running it.'
			});
			return;
		}
		if (asksFirst(plan)) {
			runPlan = plan;
			runDialogOpen = true;
			runningNow = false;
			return;
		}
		try {
			const res = await core.executeWorkflow(
				w.id,
				{ inputs: { data: {}, variables: {} } },
				plan.version
			);
			void goto(`/runs/${encodeURIComponent(res.instanceId)}`);
		} catch (e) {
			const unbuilt = e instanceof ApiRequestError && isUnbuiltWorkflowError(e.message, e.code);
			notify({
				tone: 'error',
				title: unbuilt ? `${w.name} hasn't been built yet` : `${w.name} could not be started`,
				text: unbuilt
					? 'Open it in the editor and save a version before running it.'
					: e instanceof ApiRequestError
						? e.message
						: 'Try again in a moment.'
			});
		} finally {
			runningNow = false;
		}
	}

	let duplicating = $state(false);
	let duplicateName = $state('');
	let duplicateBusy = $state(false);
	let duplicateError = $state<string | null>(null);
	async function duplicateWorkflow(e: SubmitEvent) {
		e.preventDefault();
		if (!w || duplicateBusy) return;
		const trimmed = duplicateName.trim();
		if (!trimmed) {
			duplicateError = 'Give the copy a name.';
			return;
		}
		duplicateBusy = true;
		duplicateError = null;
		try {
			const res = await core.cloneWorkflow(w.id, { name: trimmed, spaceId: w.spaceId });
			duplicating = false;
			notify({ tone: 'plain', title: `Duplicated as ${trimmed}`, text: null });
			void goto(`/workflows/${res.workflowId}/edit`);
		} catch (err) {
			duplicateError =
				err instanceof ApiRequestError ? err.message : 'It could not be duplicated.';
		} finally {
			duplicateBusy = false;
		}
	}

	let deleting = $state(false);
	let deleteBusy = $state(false);
	let deleteError = $state<string | null>(null);
	async function deleteWorkflow() {
		if (!w || deleteBusy) return;
		deleteBusy = true;
		deleteError = null;
		try {
			await core.deleteWorkflow(w.id);
			notify({ tone: 'plain', title: `${w.name} deleted`, text: null });
			deleting = false;
			void goto(spaceTree().get(w.spaceId) ? spaceHref(w.spaceId) : '/', { replaceState: true });
		} catch (e) {
			deleteError = e instanceof ApiRequestError ? e.message : 'It could not be deleted.';
		} finally {
			deleteBusy = false;
		}
	}
</script>

{#if missing}
	<ItemMissing noun="workflow" />
{:else}
	<div class="mx-auto max-w-page px-4 pt-8 pb-16 sm:px-8" data-testid="workflow-page">
		{#if overview.error && !d}
			<LoadError what="This workflow" onretry={() => void overview.refresh()} />
		{/if}
		{#if d && w}
			{@const ownerId = w.owner?.kind === 'person' ? w.owner.id : null}
			<ItemHeader name={w.name} status={w.status} {facts}>
				{#snippet actions()}
					{#if can('workflow:execute')}
						<Button
							variant="primary"
							disabled={runningNow}
							onclick={() => void runNow()}
							testid="run-now"
						>
							{runningNow ? 'Starting…' : 'Run now'}
						</Button>
					{/if}
					{#if canOn('workflow:update', ownerId)}
						<Button href="/workflows/{w.id}/edit" testid="open-editor">Edit</Button>
					{/if}
					{#if canOn('workflow:update', ownerId)}
						<Button variant="text" onclick={() => (placing = true)} testid="move-workflow">
							Move…
						</Button>
					{/if}
					{#if can('workflow:create')}
						<Button
							variant="text"
							onclick={() => {
								duplicateName = `${w.name} (copy)`;
								duplicateError = null;
								duplicating = true;
							}}
							testid="duplicate-workflow"
						>
							Duplicate…
						</Button>
					{/if}
					{#if canOn('workflow:delete', ownerId)}
						<Button
							variant="text"
							onclick={() => {
								deleteError = null;
								deleting = true;
							}}
							testid="delete-workflow"
						>
							Delete…
						</Button>
					{/if}
				{/snippet}
			</ItemHeader>

			{#if showRecords}
				<nav
					class="mt-6 flex gap-1 border-b border-hairline"
					aria-label="Workflow"
					data-testid="workflow-tabs"
				>
					{#each [['overview', 'Overview', `/workflows/${w.id}`], ['records', 'Records', `/workflows/${w.id}/records`]] as [key, text, href] (key)}
						<a
							{href}
							class="-mb-px inline-flex h-9 items-center gap-1.5 border-b-2 px-2.5 text-support {tab ===
							key
								? 'border-ink font-medium text-ink'
								: 'border-transparent text-secondary hover:text-ink'}"
							aria-current={tab === key ? 'page' : undefined}
							data-testid="tab-{key}"
						>
							{text}
							{#if key === 'records' && records?.count !== null && records?.count !== undefined}
								<span class="text-muted tabular-nums">{num(records.count)}</span>
							{/if}
						</a>
					{/each}
				</nav>
			{/if}

			{#if tab === 'records'}
				<RecordsView
					workflowId={w.id}
					workflowName={w.name}
					spaceId={top.id}
					timeZone={app.workspace?.timeZone}
				/>
			{:else}
				{#if d.attention.length}<Attention items={d.attention} own />{/if}

				<!-- The same two columns as run detail (10): what happened, then what it is. -->
				<div class="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-split">
					<section aria-label="Recent runs" data-testid="recent-runs">
						<SectionHead
							title="RUNS IN THE LAST 7 DAYS{runs.data ? ` · ${runs.data.totalElements}` : ''}"
							link={{ label: 'All in Activity →', href: `/activity?workflow=${w.id}&range=7d` }}
						/>
						{#if runs.data && runs.data.content.length}
							<ul class="mt-2 rounded-container border border-hairline">
								{#each runs.data.content as r (r.id)}
									{@const label = runStatusLabel(r.status)}
									<li class="relative border-t border-row first:border-t-0 hover:bg-tint">
										<a
											href={runHref(r)}
											class="flex items-center gap-4 px-4 py-2 text-support"
											data-testid="recent-run"
										>
											<span class="w-24 shrink-0 whitespace-nowrap">
												<Status
													tone={label.tone}
													text={r.status === 'failed' || !r.statusText ? label.text : r.statusText}
												/>
											</span>
											<span class="w-22 shrink-0 text-secondary">{ago(r.startedAt)}</span>
											<span class="min-w-0 flex-1 truncate text-muted">
												{r.runLabel ?? starterColumn(r)}
											</span>
											<span
												class="hidden shrink-0 text-right whitespace-nowrap text-secondary tabular-nums sm:block"
											>
												{r.status === 'running' ||
												r.status === 'suspended' ||
												r.status === 'retrying'
													? '—'
													: duration(r.durationMs)}
											</span>
										</a>
									</li>
								{/each}
							</ul>
						{:else if runs.data}
							<p class="mt-3 text-support text-muted">No runs in the last 7 days.</p>
						{/if}
					</section>

					<div class="flex min-w-0 flex-col gap-8">
						<section aria-label="Steps" data-testid="workflow-steps">
							<SectionHead title="STEPS · {d.steps.length}" />
							{#if d.steps.length}
								<ol class="mt-2 rounded-container border border-hairline">
									{#each d.steps as s (s.number)}
										<li
											class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
										>
											<span class="w-6 shrink-0 text-right text-muted tabular-nums">
												{s.number}
											</span>
											<span class="min-w-0 flex-1 truncate font-medium">{s.name}</span>
											<span class="shrink-0 text-muted">{s.kindLabel}</span>
										</li>
									{/each}
								</ol>
							{:else}
								<p class="mt-3 text-support text-muted">No steps yet. Add them in the editor.</p>
							{/if}
						</section>

						<section aria-label="Works with" data-testid="workflow-uses">
							<SectionHead title="WORKS WITH · {uses}" />
							{#if uses}
								<ul class="mt-2 rounded-container border border-hairline">
									{#each d.connections as c (c.id)}
										<li
											class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
										>
											<span class="w-16 shrink-0 text-meta text-muted">Calls</span>
											<a
												class="inline-flex min-h-7 min-w-0 flex-1 items-center truncate font-medium hover:underline"
												href="/connections/{c.id}"
											>
												{c.title}
											</a>
											<span class="shrink-0 whitespace-nowrap">
												<Status tone={c.health.tone} text={c.health.text} />
											</span>
										</li>
									{/each}
								</ul>
							{:else}
								<p class="mt-3 text-support text-muted">No connections yet.</p>
							{/if}
						</section>

						{#if d.handsWorkTo || d.startedFrom.length}
							<section aria-label="Hand-offs" data-testid="workflow-handoffs">
								<SectionHead title="HAND-OFFS" />
								<ul class="mt-2 rounded-container border border-hairline">
									{#if d.handsWorkTo}
										<li
											class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
										>
											<span class="w-16 shrink-0 text-meta text-muted">Hands to</span>
											<a
												class="inline-flex min-h-7 min-w-0 flex-1 items-center truncate font-medium hover:underline"
												href="/workflows/{d.handsWorkTo.id}"
											>
												{d.handsWorkTo.name}
											</a>
											<span class="shrink-0 whitespace-nowrap">
												<Status tone={d.handsWorkTo.status.tone} text={d.handsWorkTo.status.text} />
											</span>
										</li>
									{/if}
									{#each d.startedFrom as f (f.id)}
										<li
											class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
										>
											<span class="w-16 shrink-0 text-meta text-muted">From</span>
											<a
												class="inline-flex min-h-7 min-w-0 flex-1 items-center truncate font-medium hover:underline"
												href="/workflows/{f.id}"
											>
												{f.name}
											</a>
											<span class="shrink-0 whitespace-nowrap">
												<Status tone={f.status.tone} text={f.status.text} />
											</span>
										</li>
									{/each}
								</ul>
							</section>
						{/if}
					</div>
				</div>
				<div class="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-split">
					<WorkflowSettings workflow={w} onchange={() => void overview.refresh()} />
				</div>
			{/if}
		{/if}
	</div>
{/if}

{#if runPlan && w}
	<RunNowDialog bind:open={runDialogOpen} workflowId={w.id} workflowName={w.name} plan={runPlan} />
{/if}

{#if placing && w}
	<PlaceWorkflowDialog
		workflow={w}
		onclose={() => (placing = false)}
		ondone={() => void overview.refresh()}
	/>
{/if}

{#if duplicating && w}
	<Dialog open={true} title="Duplicate workflow" onclose={() => (duplicating = false)}>
		<form class="mt-3 flex flex-col gap-3" onsubmit={duplicateWorkflow}>
			<label class="flex flex-col gap-1.5">
				<span class="text-support font-medium">New workflow name</span>
				<input
					class="h-10 rounded-control border border-hairline px-3 text-body focus:border-border-focus"
					bind:value={duplicateName}
					maxlength={120}
					data-testid="duplicate-workflow-name"
				/>
			</label>
			{#if duplicateError}
				<p class="text-support text-failed-text" role="alert">{duplicateError}</p>
			{/if}
			<div class="mt-2 flex justify-end gap-2">
				<Button variant="text" onclick={() => (duplicating = false)} disabled={duplicateBusy}>
					Cancel
				</Button>
				<Button
					variant="primary"
					type="submit"
					disabled={duplicateBusy || !duplicateName.trim()}
					testid="confirm-duplicate-workflow"
				>
					{duplicateBusy ? 'Duplicating…' : 'Duplicate'}
				</Button>
			</div>
		</form>
	</Dialog>
{/if}

{#if deleting && w}
	<Dialog open={true} title="Delete {w.name}?" onclose={() => (deleting = false)}>
		<p class="mt-4 text-support text-secondary">
			It stops running, its starts stop listening, and its runs and their history are removed. This
			cannot be undone.
		</p>
		{#if deleteError}<p class="mt-2 text-support text-failed-text" role="alert">
				{deleteError}
			</p>{/if}
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="text" onclick={() => (deleting = false)}>Keep it</Button>
			<Button
				variant="danger"
				disabled={deleteBusy}
				onclick={() => void deleteWorkflow()}
				testid="confirm-delete-workflow"
			>
				Delete the workflow
			</Button>
		</div>
	</Dialog>
{/if}
