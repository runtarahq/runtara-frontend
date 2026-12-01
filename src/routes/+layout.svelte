<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/runtara-logo.svg';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { app, hasTree, loadApp } from '#lib/app/app.svelte.js';
	import { session, sessionConfig } from '#lib/app/session.svelte.js';
	import { liveClient } from '#lib/live/use-live.svelte.js';
	import Notices from '#lib/shell/Notices.svelte';
	import SessionGate from '#lib/shell/SessionGate.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	let loaded = $state(false);

	// Stop the SSE stream cleanly on route unmount or document navigation/unload.
	$effect(() => {
		const stopLive = () => {
			try {
				liveClient().stop();
			} catch {
				// Live client is not installed if auth init failed.
			}
		};
		window.addEventListener('beforeunload', stopLive);
		window.addEventListener('pagehide', stopLive);
		return () => {
			window.removeEventListener('beforeunload', stopLive);
			window.removeEventListener('pagehide', stopLive);
			stopLive();
		};
	});

	// Data loads, and live updates start, once the workspace is known (13, Part 0).
	$effect(() => {
		if (session.phase !== 'ready' || loaded) return;
		if (!sessionConfig()?.headless) {
			liveClient().start();
		}
		void loadApp().then(() => {
			// Live updates need the server's spaces; a headless server may still have them.
			try {
				if (app.noSpaces) liveClient().stop();
				else if (sessionConfig()?.headless) liveClient().start();
			} catch {
				// Ignore if not installed
			}
			loaded = true;
		});
	});

	// A workspace whose setup is not finished opens at setup (04).
	$effect(() => {
		if (!loaded || !app.setup) return;
		if (!app.setup.finished && !page.url.pathname.startsWith('/welcome'))
			void goto('/welcome', { replace: true });
	});
</script>

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<link rel="icon" type="image/png" href="/logo-icon.png" />
	<link rel="apple-touch-icon" href="/logo-icon.png" />
	<!-- Once the app is on screen, its top bar names each page. -->
	{#if session.phase !== 'ready' || (!page.route.id?.startsWith('/(app)') && !page.error)}
		<title>Runtara</title>
	{/if}
</svelte:head>

{#if session.phase !== 'ready' && session.phase !== 'starting'}
	<SessionGate />
{:else if app.error}
	<div class="mx-auto max-w-145 px-6 pt-12">
		<h1 class="page-heading">Runtara cannot be reached right now.</h1>
		<p class="mt-2.5 text-secondary">Check your connection, then reload the page.</p>
	</div>
{:else if loaded && hasTree() && app.setup && (app.setup.finished || page.url.pathname.startsWith('/welcome'))}
	{@render children()}
{/if}
<Notices />
