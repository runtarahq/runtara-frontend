<script lang="ts">
	import type { Scope } from '#lib/api/types.js';
	import { scopeHref } from '#lib/app/app.svelte.js';

	// Overview · Activity · Library, scoped to the current space or cut (03).
	let { scope, current }: { scope: Scope; current: 'overview' | 'activity' | 'library' } = $props();
	const tabs = $derived([
		{ key: 'overview', label: 'Overview', href: scopeHref(scope, 'overview') },
		{ key: 'activity', label: 'Activity', href: scopeHref(scope, 'activity') },
		{ key: 'library', label: 'Library', href: scopeHref(scope, 'library') }
	] as const);
</script>

<nav aria-label="Space" class="border-b border-hairline">
	<ul class="mx-auto flex max-w-page gap-5 px-4 sm:px-8">
		{#each tabs as t (t.key)}
			<li>
				<a
					href={t.href}
					class="-mb-px inline-block border-b-2 py-3 text-support {current === t.key
						? 'border-ink font-medium text-ink'
						: 'border-transparent text-secondary hover:text-ink'}"
					aria-current={current === t.key ? 'page' : undefined}
				>
					{t.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>
