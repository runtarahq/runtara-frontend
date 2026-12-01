<script lang="ts">
	import type { Id, Scope } from '#lib/api/types.js';
	import { spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import ActivityView from '#lib/activity/ActivityView.svelte';
	import CutView from '#lib/cuts/CutView.svelte';
	import GroupedView from '#lib/cuts/GroupedView.svelte';
	import LibraryView from '#lib/library/LibraryView.svelte';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import SpaceTabs from '#lib/shell/SpaceTabs.svelte';
	import Placeholder from '#lib/ui/Placeholder.svelte';
	import SpaceOverview from './SpaceOverview.svelte';
	import WorkspaceOverview from './WorkspaceOverview.svelte';

	// Every space, including the top one, has Overview · Activity · Library (03).
	let {
		spaceId,
		cut,
		tab,
		kind = 'workflows',
		grouped = false
	}: {
		spaceId: Id | null;
		cut?: Id;
		tab: 'overview' | 'activity' | 'library';
		kind?: string;
		grouped?: boolean;
	} = $props();

	const tree = $derived(spaceTree());
	const space = $derived(spaceId ? tree.get(spaceId) : undefined);
	const scope = $derived<Scope | null>(space ? { spaceId: space.id, cut } : null);
	const twoDimensions = $derived(tree.dimensions.length >= 2);

	$effect(() => {
		setPage({
			scope,
			tab,
			kind: tab === 'library' ? kind : undefined,
			groupHref:
				scope && twoDimensions && !scope.cut && !grouped
					? `${spaceHref(scope.spaceId)}?view=grouped`
					: null
		});
	});
</script>

{#if !space || !scope}
	<Placeholder
		title="This space does not exist."
		note="It may have been renamed or moved. Jump to anything with ⌘K."
	/>
{:else}
	{#key `${scope.spaceId}~${scope.cut ?? ''}~${tab}`}
		<SpaceTabs {scope} current={tab} />
		{#if tab === 'activity'}
			<ActivityView {scope} />
		{:else if tab === 'library'}
			<LibraryView {scope} {kind} />
		{:else if scope.cut}
			<CutView {scope} />
		{:else if grouped && twoDimensions}
			<GroupedView spaceId={scope.spaceId} />
		{:else if scope.spaceId === tree.top.id}
			<WorkspaceOverview />
		{:else}
			<SpaceOverview spaceId={scope.spaceId} />
		{/if}
	{/key}
{/if}
