<script lang="ts">
	import { ago } from '#lib/domain/format.js';
	import Status from '#lib/ui/Status.svelte';
	import { fullTime, str } from './cells';
	import RecordCell from './RecordCell.svelte';
	import type { Column } from './schema';
	import { valueAt } from './schema';
	import { recordStatus, recordStatusLabel } from './status';

	// The Records table (16): the label, one column per declared field, the latest run's status
	// with Retry or Answer where one applies, and when it last changed. No run ids, paths or types.
	let {
		workflowId,
		columns,
		rows,
		every = false,
		timeZone,
		mayAct = false,
		retrying = [],
		dim = false,
		onretry
	}: {
		workflowId: string;
		columns: Column[];
		rows: Record<string, unknown>[];
		every?: boolean;
		timeZone?: string;
		mayAct?: boolean;
		retrying?: string[];
		dim?: boolean;
		onretry?: (row: Record<string, unknown>) => void;
	} = $props();

	const recordHref = (label: unknown) =>
		`/workflows/${encodeURIComponent(workflowId)}/records/${encodeURIComponent(String(label))}`;
	const when = (r: Record<string, unknown>) =>
		str(every ? r.startedAt : r.updatedAt) || str(r.createdAt);
	const numeric = (c: Column) => c.kind === 'number';
	// A field named like a run column (a "Status" the workflow saves) keeps its name; the run's
	// own column says whose status it is.
	const taken = $derived(new Set(columns.map((c) => c.label.toLowerCase())));
	const statusHead = $derived(taken.has('status') ? 'Run status' : 'Status');
	const whenHead = $derived.by(() => {
		const w = every ? 'Started' : 'Updated';
		return taken.has(w.toLowerCase()) ? `Run ${w.toLowerCase()}` : w;
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="relative overflow-x-auto rounded-container border border-hairline transition-opacity {dim
		? 'opacity-55'
		: ''}"
	tabindex="0"
	role="region"
	aria-label="Records"
	aria-busy={dim}
>
	<table class="w-full text-support" data-testid="records-table">
		<thead class="bg-tint text-left text-meta text-muted">
			<tr>
				<th class="py-2 pr-6 pl-4 font-medium whitespace-nowrap" title="The record's key">Label</th>
				{#each columns as c (c.path)}
					<th
						class="pr-6 font-medium whitespace-nowrap {numeric(c) ? 'text-right' : ''}"
						title={c.description ?? undefined}
					>
						<span class={c.description ? 'underline decoration-dotted underline-offset-3' : ''}>
							{c.label}
						</span>
					</th>
				{/each}
				<th class="pr-6 font-medium whitespace-nowrap">{statusHead}</th>
				<th class="pr-4 font-medium whitespace-nowrap">{whenHead}</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as r, i (`${str(r.runId)}:${i}`)}
				{@const st = retrying.includes(String(r.runId)) ? 'running' : recordStatus(r.status)}
				{@const label = recordStatusLabel(st)}
				{@const at = when(r)}
				<tr class="border-t border-row align-middle hover:bg-tint" data-testid="record-row">
					<td class="py-2 pr-6 pl-4 whitespace-nowrap">
						<a
							href={recordHref(r.label)}
							class="inline-flex min-h-7 items-center mono font-medium text-ink hover:underline"
							data-testid="record-label"
						>
							{str(r.label)}
						</a>
					</td>
					{#each columns as c (c.path)}
						<td class="pr-6 whitespace-nowrap {numeric(c) ? 'text-right' : ''}">
							<RecordCell value={valueAt(r.state, c.keys)} column={c} {timeZone} />
						</td>
					{/each}
					<td class="pr-6 whitespace-nowrap">
						<span class="inline-flex items-center gap-2">
							<Status tone={label.tone} text={label.text} />
							{#if every && str(r.runId)}
								<a
									href="/runs/{encodeURIComponent(str(r.runId))}"
									class="text-meta font-medium text-link hover:text-link-hover"
									data-testid="open-run"
								>
									Open run
								</a>
							{:else if mayAct && st === 'failed' && !every}
								<button
									type="button"
									class="inline-flex h-6 items-center rounded-control border border-hairline bg-white px-2 text-meta font-medium text-ink hover:bg-tint"
									onclick={() => onretry?.(r)}
									data-testid="retry"
								>
									Retry
								</button>
							{:else if st === 'waiting' && !every}
								<a
									href={recordHref(r.label)}
									class="inline-flex h-6 items-center rounded-control border border-waiting-border bg-waiting-surface px-2 text-meta font-medium text-waiting-strong hover:bg-waiting-surface-strong"
									data-testid="answer"
								>
									Answer
								</a>
							{/if}
						</span>
					</td>
					<td
						class="pr-4 whitespace-nowrap text-secondary"
						title={at ? fullTime(at, timeZone) : ''}
					>
						{at ? ago(at) : '—'}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
