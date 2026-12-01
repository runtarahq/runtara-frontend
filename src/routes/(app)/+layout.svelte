<script lang="ts">
	import CommandMenu from '#lib/shell/CommandMenu.svelte';
	import CreateSpaceDialog from '#lib/shell/CreateSpaceDialog.svelte';
	import TopBar from '#lib/shell/TopBar.svelte';
	import type { LayoutProps } from './$types';

	// No sidebar: location is the breadcrumb; movement is the breadcrumb, tabs, cards and ⌘K (03).
	let { children }: LayoutProps = $props();
</script>

<div class="min-h-screen">
	<TopBar />
	<main>{@render children()}</main>
	<CommandMenu />
	<CreateSpaceDialog />
</div>
