<script lang="ts">
	import { shortAge } from '#lib/domain/decisions.js';

	let {
		facts,
		askedAt,
		maxFacts = 3
	}: {
		facts: { label: string; value: string }[];
		askedAt?: string | null;
		maxFacts?: number;
	} = $props();

	const columns = $derived(facts.slice(0, maxFacts));
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class="overflow-x-auto rounded-container border border-hairline"
	tabindex="0"
	role="region"
	aria-label="By question preview"
	data-testid="question-preview-table"
>
	<table class="w-full border-collapse text-left text-support">
		<thead>
			<tr
				class="border-b border-hairline bg-tint text-micro font-semibold tracking-label text-muted uppercase"
			>
				{#each columns as col, i (i)}
					<th class="px-3 py-2 font-semibold">{col.label}</th>
				{/each}
				<th class="px-3 py-2 text-right font-semibold">Waiting</th>
			</tr>
		</thead>
		<tbody>
			<tr>
				{#each columns as col, i (i)}
					<td class="px-3 py-2.5 {i === 0 ? 'font-medium text-link' : 'text-ink'}">
						{col.value || '—'}
					</td>
				{/each}
				<td class="px-3 py-2.5 text-right text-muted">
					{askedAt ? shortAge(askedAt) : 'just now'}
				</td>
			</tr>
		</tbody>
	</table>
</div>
