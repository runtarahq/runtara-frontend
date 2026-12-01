<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { InvocationTrigger, WorkflowSummary, WorkflowVersionInfo } from '#lib/api/types.js';
	import { app } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { can, canOn } from '#lib/app/session.svelte.js';
	import { ago } from '#lib/domain/format.js';
	import { cronWords } from '#lib/domain/schedule.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import SectionHead from './SectionHead.svelte';

	// What starts a workflow and which version runs (08): each start can be removed, and an
	// earlier version made live again. Changes go through the server's own rules.
	let { workflow, onchange }: { workflow: WorkflowSummary; onchange?: () => void } = $props();

	let starts = $state<InvocationTrigger[] | null>(null);
	let versions = $state<WorkflowVersionInfo[] | null>(null);
	let error = $state<string | null>(null);

	async function load(id: string) {
		const [s, v] = await Promise.allSettled([core.workflowStarts(id), core.workflowVersions(id)]);
		starts = s.status === 'fulfilled' ? s.value.data : [];
		versions =
			v.status === 'fulfilled'
				? [...v.value.data].sort((a, b) => b.versionNumber - a.versionNumber)
				: [];
	}
	$effect(() => {
		void load(workflow.id);
	});

	const tz = $derived(app.workspace?.timeZone ?? 'UTC');
	const owner = $derived(workflow.owner?.kind === 'person' ? workflow.owner.id : null);

	function startWords(t: InvocationTrigger): { what: string; detail: string | null } {
		const cfg = (t.configuration ?? {}) as Record<string, unknown>;
		switch (t.trigger_type) {
			case 'CRON': {
				const expr = typeof cfg.expression === 'string' ? cfg.expression : null;
				const zone = typeof cfg.timezone === 'string' ? cfg.timezone : tz;
				return {
					what: (expr && cronWords(expr, zone)) || 'A schedule',
					detail: expr
				};
			}
			case 'EMAIL':
				return { what: 'An email', detail: t.name ?? null };
			case 'APPLICATION':
				return { what: t.app ? `An event from ${t.app}` : 'An event from an app', detail: null };
			default:
				return { what: 'A request', detail: t.name ?? null };
		}
	}

	let removing = $state<InvocationTrigger | null>(null);
	let busy = $state(false);
	async function removeStart() {
		const t = removing;
		if (!t || busy) return;
		busy = true;
		error = null;
		try {
			await core.removeStart(t.id);
			starts = (starts ?? []).filter((x) => x.id !== t.id);
			notify({
				tone: 'plain',
				title: 'Start removed',
				text: `${startWords(t).what} no longer starts ${workflow.name}.`
			});
			removing = null;
			onchange?.();
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The start could not be removed.';
		} finally {
			busy = false;
		}
	}

	async function makeLive(v: WorkflowVersionInfo) {
		if (busy) return;
		busy = true;
		error = null;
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
			error = e instanceof ApiRequestError ? e.message : 'That version could not be made live.';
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

<section aria-label="Starts" data-testid="workflow-starts">
	<SectionHead title="STARTS · {starts?.length ?? '…'}" />
	{#if starts && starts.length}
		<ul class="mt-2 rounded-container border border-hairline">
			{#each starts as t (t.id)}
				{@const words = startWords(t)}
				<li
					class="flex items-center gap-3 border-t border-row px-4 py-2 text-support first:border-t-0"
					data-testid="start-row"
				>
					<div class="min-w-0 flex-1">
						<div class="truncate font-medium">{words.what}</div>
						{#if words.detail}<div class="truncate mono text-meta text-muted">
								{words.detail}
							</div>{/if}
					</div>
					{#if !t.active}<span class="text-meta text-muted">Paused</span>{/if}
					{#if canOn('trigger:delete', owner)}
						<Button variant="text" onclick={() => (removing = t)} testid="remove-start">
							Remove
						</Button>
					{/if}
				</li>
			{/each}
		</ul>
	{:else if starts}
		<p class="mt-3 text-support text-muted">
			Nothing starts it on its own. It runs when someone runs it.
		</p>
	{/if}
</section>

<section aria-label="Versions" data-testid="workflow-versions">
	<SectionHead title="VERSIONS · {versions?.length ?? '…'}" />
	{#if versions && versions.length}
		<ul class="mt-2 max-h-80 overflow-y-auto rounded-container border border-hairline">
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
						<span class="text-meta font-medium text-ok-text" data-testid="live-version">Live</span>
					{:else if can('workflow:update') && v.compiled && v.compilationStatus !== 'failed'}
						<Button
							variant="text"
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
	{/if}
	{#if error}<p class="mt-2 text-support text-failed-text" role="alert">{error}</p>{/if}
</section>

{#if removing}
	<Dialog open={true} title="Remove this start?" onclose={() => (removing = null)}>
		<p class="mt-4 text-support text-secondary">
			{startWords(removing).what} will no longer start {workflow.name}. Runs already going carry on,
			and the workflow can still be run by hand.
		</p>
		{#if error}<p class="mt-2 text-support text-failed-text" role="alert">{error}</p>{/if}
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
