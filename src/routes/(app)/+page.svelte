<script lang="ts">
	import { page } from '$app/state';
	import { cutFromSearch, spaceTree } from '#lib/app/app.svelte.js';
	import SpacePage from '#lib/space/SpacePage.svelte';

	// / — the top space's Overview (05).
	const top = $derived(spaceTree().top.id);
</script>

<SpacePage
	spaceId={top}
	tab="overview"
	cut={cutFromSearch(page.url.searchParams)}
	grouped={page.url.searchParams.get('view') === 'grouped'}
/>
