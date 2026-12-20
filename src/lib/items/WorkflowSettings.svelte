<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { InvocationTrigger, WorkflowSummary, WorkflowVersionInfo } from '#lib/api/types.js';
	import { app } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { can, canOn } from '#lib/app/session.svelte.js';
	import { ago } from '#lib/domain/format.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import AddStartDialog from './AddStartDialog.svelte';
	import Status from '#lib/ui/Status.svelte';
	import SectionHead from './SectionHead.svelte';
	import StartDialog from './StartDialog.svelte';
	import StartRow from './StartRow.svelte';
	import UpgradeParkedRunsDialog from './UpgradeParkedRunsDialog.svelte';
	import WorkflowAgentCard from './WorkflowAgentCard.svelte';
	import { startTitle } from './starts.js';

	// What starts a workflow and which version runs (08): each start shows what it listens on
	// and can be edited, paused or removed, and another added; an earlier version can be made
	// live again. Changes go through the server's own rules.
	let { workflow, onchange }: { workflow: WorkflowSummary; onchange?: () => void } = $props();

	let starts = $state<InvocationTrigger[] | null>(null);
	let versions = $state<WorkflowVersionInfo[] | null>(null);
	let startsError = $state(false);
	let versionsError = $state(false);
	let startError = $state<string | null>(null);
	let removeError = $state<string | null>(null);
	let versionError = $state<string | null>(null);
	let loadSeq = 0;

	async function load(id: string) {
		const seq = ++loadSeq;
		startsError = false;
		versionsError = false;
		const [s, v] = await Promise.allSettled([core.workflowStarts(id), core.workflowVersions(id)]);
		if (seq !== loadSeq) return;
		if (s.status === 'fulfilled') {
			starts = s.value.data;
		} else {
			starts = null;
			startsError = true;
		}
		if (v.status === 'fulfilled') {
			versions = [...v.value.data].sort((a, b) => b.versionNumber - a.versionNumber);
		} else {
			versions = null;
			versionsError = true;
		}
	}
	$effect(() => {
		void load(workflow.id);
	});

	const tz = $derived(app.workspace?.timeZone ?? 'UTC');
	const owner = $derived(workflow.owner?.kind === 'person' ? workflow.owner.id : null);
	const canChange = $derived(canOn('trigger:update', owner));
	const canRemove = $derived(canOn('trigger:delete', owner));
	const canAdd = $derived(can('trigger:create'));
	const canUpdateWorkflow = $derived(canOn('workflow:update', owner));
	const liveVersionInfo = $derived(versions?.find((v) => v.isActive) ?? null);
	const liveVersion = $derived(liveVersionInfo?.versionNumber);
	const liveBuildFailed = $derived(liveVersionInfo?.compilationStatus === 'failed');

	function replace(old: string, t: InvocationTrigger) {
		starts = (starts ?? []).map((x) => (x.id === old ? t : x));
		onchange?.();
	}

	let editing = $state<InvocationTrigger | null>(null);
	let editOpen = $state(false);
	function saved(t: InvocationTrigger, note?: string) {
		if (editing) replace(editing.id, t);
		editing = t;
		notify({ tone: 'plain', title: 'Start saved', text: note ?? null });
	}
	let adding = $state(false);

	// Pausing is one click; the notice offers it back.
	let toggling = $state<string | null>(null);
	async function setActive(t: InvocationTrigger, active: boolean, undo = true) {
		if (toggling) return;
		toggling = t.id;
		startError = null;
		try {
			const r = await core.updateStart(t.id, { active });
			replace(t.id, r.data);
			if (undo) {
				const title = startTitle(r.data, tz);
				notify({
					tone: 'plain',
					key: `start-active-${t.id}-${active}`,
					title: active ? 'Start resumed' : 'Start paused',
					text: active
						? `${title} starts ${workflow.name} again.`
						: `${title} no longer starts ${workflow.name} until you resume it. Runs already going carry on.`,
					action: { label: 'Undo', run: () => void setActive(r.data, !active, false) }
				});
			}
		} catch (e) {
			startError = e instanceof ApiRequestError ? e.message : 'The start could not be changed.';
		} finally {
			toggling = null;
		}
	}

	let removing = $state<InvocationTrigger | null>(null);
	let upgradeParkedOpen = $state(false);
	let busy = $state(false);
	async function removeStart() {
		const t = removing;
		if (!t || busy) return;
		busy = true;
		removeError = null;
		try {
			await core.removeStart(t.id);
			starts = (starts ?? []).filter((x) => x.id !== t.id);
			notify({
				tone: 'plain',
				title: 'Start removed',
				text: `${startTitle(t, tz)} no longer starts ${workflow.name}.`
			});
			removing = null;
			onchange?.();
		} catch (e) {
			removeError = e instanceof ApiRequestError ? e.message : 'The start could not be removed.';
		} finally {
			busy = false;
		}
	}

	async function makeLive(v: WorkflowVersionInfo) {
		if (busy) return;
		busy = true;
		versionError = null;
		try {
			await core.setCurrentVersion(workflow.id, v.versionNumber);
			versions = (versions ?? []).map((x) => ({
				...x,
				isActive: x.versionNumber === v.versionNumber
			}));
			notify({
				tone: 'plain',
				title: `Version ${v.versionNumber} is live`,
				text: 'New runs use it; runs already going keep theirs.'
			});
			onchange?.();
		} catch (e) {
			versionError =
				e instanceof ApiRequestError ? e.message : 'That version could not be made live.';
		} finally {
			busy = false;
		}
	}

	function versionState(v: WorkflowVersionInfo): string {
		if (v.compilationStatus === 'failed') return 'Did not build';
		if (!v.compiled) return 'Not built yet';
		return '';
	}
</script>

<section aria-label="Starts" data-testid="workflow-starts" id="starts" class="scroll-mt-20">
	<div class="flex min-h-7 items-center justify-between">
		<h2 class="text-micro font-semibold tracking-eyebrow text-muted">
			STARTS · {starts?.length ?? '…'}
		</h2>
		{#if canAdd}
			<Button
				variant="text"
				class="-my-0.5 -mr-1.5"
				onclick={() => (adding = true)}
				testid="add-start"
			>
				+ Add a start
			</Button>
		{/if}
	</div>
	{#if startsError}
		<LoadError what="Starts" onretry={() => void load(workflow.id)} />
	{:else if starts && starts.length}
		<ul class="mt-2 rounded-container border border-hairline">
			{#each starts as t (t.id)}
				<StartRow
					trigger={t}
					zone={tz}
					{canChange}
					{canRemove}
					busy={toggling === t.id}
					onedit={() => {
						editing = t;
						editOpen = true;
					}}
					ontoggle={() => void setActive(t, !t.active)}
					onremove={() => {
						removeError = null;
						removing = t;
					}}
				/>
			{/each}
		</ul>
	{:else if starts}
		<p class="mt-3 text-support text-muted">
			Nothing starts it on its own. It runs when someone runs it.
		</p>
	{/if}
	{#if startError}<p class="mt-2 text-support text-failed-text" role="alert">{startError}</p>{/if}
</section>

<section aria-label="Versions" data-testid="workflow-versions">
	<div class="flex min-h-7 items-center justify-between gap-2">
		<SectionHead title="VERSIONS · {versions?.length ?? '…'}" />
		{#if versions && versions.length > 1 && can('workflow:execute')}
			<Button
				variant="text"
				class="-my-0.5 -mr-1.5"
				onclick={() => (upgradeParkedOpen = true)}
				testid="upgrade-parked-runs-btn"
			>
				Upgrade paused runs…
			</Button>
		{/if}
	</div>
	{#if versionsError}
		<LoadError what="Versions" onretry={() => void load(workflow.id)} />
	{:else if versions && versions.length}
		<div
			role="region"
			aria-label="Workflow versions"
			class="mt-2 max-h-80 overflow-y-auto rounded-container border border-hairline"
		>
			<ul>
				{#each versions as v (v.versionNumber)}
					<li
						class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
						data-testid="version-row"
					>
						<span class="w-10 shrink-0 font-medium tabular-nums">v{v.versionNumber}</span>
						<span class="min-w-0 flex-1 truncate text-muted">
							Saved {ago(v.createdAt)}{versionState(v) ? ` · ${versionState(v)}` : ''}
						</span>
						{#if v.isActive}
							<span data-testid="live-version"><Status tone="ok" text="Live" /></span>
						{:else if canOn('workflow:update', owner) && v.compiled && v.compilationStatus !== 'failed'}
							<Button
								variant="text"
								class="-my-1.5 -mr-1.5"
								disabled={busy}
								onclick={() => void makeLive(v)}
								testid="make-live"
							>
								Make live
							</Button>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
	{#if versionError}<p class="mt-2 text-support text-failed-text" role="alert">
			{versionError}
		</p>{/if}
</section>

<WorkflowAgentCard
	{workflow}
	{liveVersion}
	{liveBuildFailed}
	canUpdate={canUpdateWorkflow}
	{onchange}
/>

{#if removing}
	<Dialog open={true} title="Remove this start?" onclose={() => (removing = null)}>
		<p class="mt-4 text-support text-secondary">
			{startTitle(removing, tz)} will no longer start {workflow.name}.{removing.trigger_type ===
			'HTTP'
				? ' Its address stops working.'
				: ''} Runs already going carry on, and the workflow can still be run by hand.
		</p>
		{#if removeError}<p class="mt-2 text-support text-failed-text" role="alert">
				{removeError}
			</p>{/if}
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="text" onclick={() => (removing = null)}>Keep it</Button>
			<Button
				variant="danger"
				disabled={busy}
				onclick={() => void removeStart()}
				testid="confirm-remove-start"
			>
				Remove the start
			</Button>
		</div>
	</Dialog>
{/if}

{#if editing}
	<StartDialog
		bind:open={editOpen}
		trigger={editing}
		workflowName={workflow.name}
		zone={tz}
		onsaved={saved}
	/>
{/if}

<AddStartDialog
	bind:open={adding}
	workflowId={workflow.id}
	workflowName={workflow.name}
	zone={tz}
	onadded={(t) => {
		starts = [...(starts ?? []), t];
		onchange?.();
	}}
/>

<UpgradeParkedRunsDialog
	bind:open={upgradeParkedOpen}
	workflowId={workflow.id}
	workflowName={workflow.name}
	liveVersion={liveVersion ?? versions?.[0]?.versionNumber ?? 1}
	onupgraded={() => {
		void load(workflow.id);
		onchange?.();
	}}
/>
