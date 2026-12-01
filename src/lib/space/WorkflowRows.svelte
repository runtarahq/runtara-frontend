<script lang="ts">
	import type { WorkflowSummary } from '#lib/api/types.js';
	import { ago } from '#lib/domain/format.js';
	import Status from '#lib/ui/Status.svelte';

	// Workflow rows on an overview: name, what starts it, last run, status (06).
	let {
		workflows,
		showWhere = false,
		spaceName = '',
		class: cls = ''
	}: {
		workflows: WorkflowSummary[];
		showWhere?: boolean;
		spaceName?: string;
		class?: string;
	} = $props();
</script>

<ul class="rounded-container border border-hairline {cls}" data-testid="workflow-rows">
	{#each workflows as w (w.id)}
		<li
			class="flex items-center gap-4 border-t border-row px-4 py-2.5 text-support first:border-t-0"
			data-testid="workflow-row"
			data-name={w.name}
		>
			<div class="min-w-0 flex-1">
				<a
					class="inline-flex min-h-7 max-w-full items-center truncate font-medium text-ink hover:underline"
					href={w.latestFailedRunId ? `/runs/${w.latestFailedRunId}` : `/workflows/${w.id}`}
				>
					{w.name}
				</a>
				{#if showWhere}
					<div class="mt-0.5 truncate text-meta text-muted md:hidden">
						{w.spacePath || spaceName || '—'}
					</div>
				{/if}
			</div>
			{#if showWhere}<span class="hidden w-40 shrink-0 truncate text-muted md:block">
					{w.spacePath || spaceName || '—'}
				</span>{/if}
			<span class="hidden w-50 shrink-0 truncate text-secondary lg:block">
				{w.start?.label ?? '—'}
			</span>
			<span class="hidden w-22.5 shrink-0 text-muted sm:block">
				{w.lastRun ? ago(w.lastRun.at) : 'Never'}
			</span>
			<span class="shrink-0 whitespace-nowrap sm:w-52.5">
				<Status tone={w.status.tone} text={w.status.text} />
			</span>
		</li>
	{/each}
</ul>
