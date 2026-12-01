<script lang="ts">
	import type { Tone } from '#lib/api/types.js';
	import { num } from '#lib/domain/format.js';

	// A headline number. Zero is never coloured (01).
	let {
		label,
		value,
		tone = 'muted',
		testid,
		href,
		hint
	}: {
		label: string;
		value: number;
		tone?: Tone;
		testid?: string;
		/** Where the number leads: the list it counts. */
		href?: string;
		/** What the number counts, when the label alone doesn't say. */
		hint?: string;
	} = $props();

	const colour: Record<Tone, string> = {
		ok: 'text-ink',
		waiting: 'text-waiting-text',
		failed: 'text-failed-text',
		running: 'text-running-text',
		muted: 'text-ink'
	};
</script>

{#snippet body()}
	<div
		class="text-figure leading-none font-semibold tracking-heading {value > 0
			? colour[tone]
			: 'text-ink'}"
		data-value={value}
	>
		{num(value)}
	</div>
	<div class="mt-1.5 text-meta text-muted">{label}</div>
{/snippet}

{#if href}
	<a
		{href}
		class="block min-w-23 rounded-control hover:[&>div:last-child]:text-ink hover:[&>div:last-child]:underline"
		title={hint}
		data-testid={testid}
	>
		{@render body()}
	</a>
{:else}
	<div class="min-w-23" title={hint} data-testid={testid}>{@render body()}</div>
{/if}
