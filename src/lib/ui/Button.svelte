<script lang="ts">
	import type { Snippet } from 'svelte';

	// Primary is a solid ink button; at most one per screen uses the brand blue (01).
	let {
		variant = 'secondary',
		href,
		type = 'button',
		disabled = false,
		onclick,
		children,
		class: cls = '',
		testid,
		...rest
	}: {
		variant?: 'primary' | 'brand' | 'secondary' | 'danger' | 'text';
		href?: string;
		type?: 'button' | 'submit';
		disabled?: boolean;
		onclick?: (e: MouseEvent) => void;
		children: Snippet;
		class?: string;
		testid?: string;
		[key: string]: unknown;
	} = $props();

	const styles = {
		primary: 'bg-ink text-white hover:bg-ink-hover disabled:bg-border-strong',
		brand: 'bg-brand text-white hover:bg-brand-hover disabled:bg-brand-disabled',
		secondary: 'border border-hairline bg-white text-ink hover:bg-tint disabled:text-muted',
		danger: 'border border-hairline bg-white text-failed-text hover:bg-tint disabled:text-muted',
		text: 'text-secondary hover:text-ink disabled:text-muted px-1.5'
	};
	const base =
		'inline-flex h-8 items-center justify-center gap-1.5 rounded-control px-3 text-support font-medium whitespace-nowrap transition-colors';
</script>

{#if href && !disabled}
	<a {href} class="{base} {styles[variant]} {cls}" data-testid={testid} {...rest}>
		{@render children()}
	</a>
{:else}
	<button
		{type}
		{disabled}
		{onclick}
		class="{base} {styles[variant]} {cls}"
		data-testid={testid}
		{...rest}
	>
		{@render children()}
	</button>
{/if}
