<script lang="ts">
	// The one onboarding card (04): 32 px icon box top-left, a check (or same-size space) top-right,
	// name 14 px semibold, one line 13 px muted; 15 px padding, 1.5 px border, 12 px radius.
	let {
		icon,
		name,
		line,
		selectable = false,
		selected = false,
		onclick,
		onkeydown,
		tabindex,
		buttonEl = $bindable<HTMLButtonElement | undefined>(undefined),
		testid,
		radio = false
	}: {
		icon: string;
		name: string;
		line: string;
		selectable?: boolean;
		selected?: boolean;
		onclick?: () => void;
		onkeydown?: (e: KeyboardEvent) => void;
		tabindex?: number;
		buttonEl?: HTMLButtonElement | undefined;
		testid?: string;
		radio?: boolean;
	} = $props();
</script>

{#snippet body()}
	<div class="flex items-start justify-between">
		<span
			class="inline-flex size-8 items-center justify-center rounded-control bg-row-2 text-lead text-secondary"
			aria-hidden="true"
		>
			{icon}
		</span>
		<span
			class="inline-flex size-4.5 items-center justify-center rounded-full text-micro {selectable
				? selected
					? 'bg-brand text-white'
					: 'border-tile border-border-strong'
				: ''}"
			aria-hidden="true"
		>
			{selected ? '✓' : ''}
		</span>
	</div>
	<div class="mt-3 text-body font-semibold">{name}</div>
	<div class="mt-0.5 text-support text-muted">{line}</div>
{/snippet}

{#if selectable}
	<button
		bind:this={buttonEl}
		type="button"
		role={radio ? 'radio' : 'checkbox'}
		aria-checked={selected}
		{tabindex}
		class="flex flex-col justify-start rounded-container border-tile p-4 text-left transition-colors {selected
			? 'border-brand bg-selected'
			: 'border-hairline hover:border-border-strong'}"
		{onclick}
		{onkeydown}
		data-testid={testid}
	>
		{@render body()}
	</button>
{:else}
	<div class="rounded-container border-tile border-hairline p-4" data-testid={testid}>
		{@render body()}
	</div>
{/if}
