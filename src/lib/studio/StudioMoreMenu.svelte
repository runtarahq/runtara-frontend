<script lang="ts">
	import type { StudioViewMode } from './studio.svelte';

	// The editor's ⋯ menu (audit item 7): the tools that are not the main path. The canvas
	// toggles only show where there is a canvas. Discard draft is here, not in the header: it is
	// rare and cannot be undone, so it should not sit one slip away from Undo.
	let {
		viewMode,
		showBindings,
		showNotes,
		readonly = false,
		onViewChange,
		onToggleBindings,
		onToggleNotes,
		onFormat,
		onValidate,
		onHelpers,
		onDiscard,
		discardDisabled = false
	}: {
		viewMode: StudioViewMode;
		showBindings: boolean;
		showNotes: boolean;
		readonly?: boolean;
		onViewChange: (mode: StudioViewMode) => void;
		onToggleBindings: () => void;
		onToggleNotes: () => void;
		onFormat: () => void;
		onValidate: () => void;
		onHelpers: () => void;
		/** Given while a draft is open: Discard draft sits last, apart, in the failed tone. */
		onDiscard?: () => void;
		discardDisabled?: boolean;
	} = $props();

	let open = $state(false);
	let triggerEl: HTMLButtonElement | undefined = $state();
	let menuEl: HTMLDivElement | undefined = $state();

	const VIEWS: Array<{ value: StudioViewMode; label: string }> = [
		{ value: 'flow', label: 'Flow' },
		{ value: 'split', label: 'Split' },
		{ value: 'code', label: 'Code' }
	];
	const ITEMS = '[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]';

	function close(restore = true) {
		open = false;
		if (restore) triggerEl?.focus();
	}

	function pick(action: () => void, keepOpen = false) {
		action();
		if (!keepOpen) close();
	}

	function onWindowKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && open) {
			e.preventDefault();
			e.stopPropagation();
			close();
		}
	}

	function onMenuKey(e: KeyboardEvent) {
		const items = [...(menuEl?.querySelectorAll<HTMLElement>(ITEMS) ?? [])].filter(
			(el) => !(el as HTMLButtonElement).disabled
		);
		if (!items.length) return;
		const idx = items.indexOf(document.activeElement as HTMLElement);
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			items[(idx + 1) % items.length]?.focus();
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			items[(idx - 1 + items.length) % items.length]?.focus();
		} else if (e.key === 'Home') {
			e.preventDefault();
			items[0]?.focus();
		} else if (e.key === 'End') {
			e.preventDefault();
			items[items.length - 1]?.focus();
		}
	}

	$effect(() => {
		if (!open) return;
		queueMicrotask(() => {
			menuEl
				?.querySelector<HTMLElement>(
					'[role="menuitem"]:not(:disabled),[role="menuitemradio"],[role="menuitemcheckbox"]'
				)
				?.focus();
		});
	});

	const itemClass =
		'flex min-h-8 w-full items-center justify-between gap-3 rounded-control px-2.5 py-1.5 text-left hover:bg-tint disabled:text-muted disabled:hover:bg-transparent';
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="relative">
	<button
		bind:this={triggerEl}
		type="button"
		class="inline-flex h-8 w-8 items-center justify-center rounded-control text-secondary hover:bg-tint hover:text-ink"
		aria-label="More"
		aria-haspopup="menu"
		aria-expanded={open}
		data-testid="studio-more"
		onclick={() => (open = !open)}
	>
		<svg viewBox="0 0 16 16" class="size-4" aria-hidden="true" fill="currentColor">
			<circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle
				cx="13"
				cy="8"
				r="1.4"
			/>
		</svg>
	</button>
	{#if open}
		<button
			type="button"
			tabindex="-1"
			class="fixed inset-0 z-40 cursor-default"
			aria-label="Close the menu"
			onclick={() => close(false)}
		></button>
		<div
			bind:this={menuEl}
			class="absolute top-9 right-0 z-50 w-56 rounded-container border border-hairline bg-white p-1.5 text-support shadow-popover"
			role="menu"
			aria-label="More"
			tabindex="-1"
			onkeydown={onMenuKey}
			data-testid="studio-more-menu"
		>
			<button
				type="button"
				role="menuitem"
				class={itemClass}
				disabled={readonly}
				onclick={() => pick(onFormat)}
			>
				Format
			</button>
			<button type="button" role="menuitem" class={itemClass} onclick={() => pick(onValidate)}>
				Validate
			</button>
			<button type="button" role="menuitem" class={itemClass} onclick={() => pick(onHelpers)}>
				Helpers
			</button>

			<div class="my-1 border-t border-hairline" role="separator"></div>
			<p class="px-2.5 pt-1 pb-0.5 text-micro text-muted" id="studio-more-view">View</p>
			<div role="group" aria-labelledby="studio-more-view">
				{#each VIEWS as v (v.value)}
					<button
						type="button"
						role="menuitemradio"
						aria-checked={viewMode === v.value}
						class={itemClass}
						onclick={() => pick(() => onViewChange(v.value))}
					>
						{v.label}
						{#if viewMode === v.value}<span aria-hidden="true">✓</span>{/if}
					</button>
				{/each}
			</div>

			{#if viewMode !== 'code'}
				<div class="my-1 border-t border-hairline" role="separator"></div>
				<button
					type="button"
					role="menuitemcheckbox"
					aria-checked={showBindings}
					class={itemClass}
					onclick={() => pick(onToggleBindings, true)}
				>
					Show bindings
					{#if showBindings}<span aria-hidden="true">✓</span>{/if}
				</button>
				<button
					type="button"
					role="menuitemcheckbox"
					aria-checked={showNotes}
					class={itemClass}
					onclick={() => pick(onToggleNotes, true)}
				>
					Notes
					{#if showNotes}<span aria-hidden="true">✓</span>{/if}
				</button>
			{/if}

			{#if onDiscard}
				<div class="my-1 border-t border-hairline" role="separator"></div>
				<button
					type="button"
					role="menuitem"
					class="{itemClass} text-failed-text"
					disabled={readonly || discardDisabled}
					data-testid="studio-discard-draft"
					onclick={() => pick(onDiscard, false)}
				>
					Discard draft…
				</button>
			{/if}
		</div>
	{/if}
</div>
