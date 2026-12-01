<script lang="ts">
	import { page } from '$app/state';
	import { cutFromSearch, spaceTree } from '#lib/app/app.svelte.js';
	import SpacePage from '#lib/space/SpacePage.svelte';

	// /s/<space path>[/activity | /library/<kind>] (03).
	const parsed = $derived.by(() => {
		const parts = (page.params.rest ?? '').split('/').filter(Boolean);
		let tab: 'overview' | 'activity' | 'library' = 'overview';
		let kind = 'workflows';
		if (parts.at(-1) === 'activity') {
			tab = 'activity';
			parts.pop();
		} else if (parts.at(-2) === 'library') {
			tab = 'library';
			kind = parts.pop()!;
			parts.pop();
		} else if (parts.at(-1) === 'library') {
			tab = 'library';
			parts.pop();
		}
		return { space: spaceTree().bySlugPath(parts), tab, kind, lastSlug: parts.at(-1) ?? null };
	});
</script>

<SpacePage
	spaceId={parsed.space?.id ?? null}
	tab={parsed.tab}
	kind={parsed.kind}
	cut={cutFromSearch(page.url.searchParams)}
	grouped={page.url.searchParams.get('view') === 'grouped'}
	missingSlug={parsed.lastSlug}
/>
