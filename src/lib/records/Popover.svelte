<script lang="ts">
	import type { Snippet } from 'svelte';

	// A small panel under its button (the filter builder, Group, Columns, a cell's list).
	// Closes on Escape or a click outside.
	let {
		open = $bindable(false),
		label,
		button,
		children,
		align = 'left',
		width = 320,
		pressed = false,
		testid,
		buttonClass = ''
	}: {
		open?: boolean;
		label: string;
		button: Snippet;
		children: Snippet;
		align?: 'left' | 'right';
		width?: number;
		pressed?: boolean;
		testid?: string;
		buttonClass?: string;
	} = $props();

	let root: HTMLDivElement | undefined = $state();
	let trigger: HTMLButtonElement | undefined = $state();

	$effect(() => {
		if (!open) return;
		const down = (e: PointerEvent) => {
			if (root && !root.contains(e.target as Node)) open = false;
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				open = false;
				trigger?.focus();
			}
		};
		document.addEventListener('pointerdown', down);
		document.addEventListener('keydown', key);
		return () => {
			document.removeEventListener('pointerdown', down);
			document.removeEventListener('keydown', key);
		};
	});
</script>

<div class="relative inline-block" bind:this={root}>
	<button
		bind:this={trigger}
		type="button"
		class={buttonClass ||
			`inline-flex h-8 items-center gap-1.5 rounded-control border bg-white px-3 text-support font-medium whitespace-nowrap hover:bg-tint ${pressed ? 'border-ink' : 'border-hairline'}`}
		aria-expanded={open}
		aria-haspopup="dialog"
		onclick={() => (open = !open)}
		data-testid={testid}
	>
		{@render button()}
	</button>
	{#if open}
		<div
			role="dialog"
			aria-label={label}
			class="absolute top-full z-30 mt-1.5 w-(--popover-width) max-w-viewport rounded-container border border-hairline bg-white p-3 text-support shadow-popover {align ===
			'right'
				? 'right-0'
				: 'left-0'}"
			style:--popover-width="{width}px"
		>
			{@render children()}
		</div>
	{/if}
</div>
