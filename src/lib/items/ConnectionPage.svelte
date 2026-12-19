<script lang="ts">
	import { goto } from '$app/navigation';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { ConnectionDetail, ConnectionOverview, ConnectionStatus } from '#lib/api/types.js';
	import { app, spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { can } from '#lib/app/session.svelte.js';
	import EditConnectionDialog from '#lib/connect/EditConnectionDialog.svelte';
	import { editFields, settingsOf, type SettingLine } from '#lib/connect/update-connection.js';
	import { topics } from '#lib/domain/topics.js';
	import { REFETCH, useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import WorkflowRows from '#lib/space/WorkflowRows.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import ItemHeader from './ItemHeader.svelte';
	import ItemMissing from './ItemMissing.svelte';
	import SectionHead from './SectionHead.svelte';

	// A connection's page (08): how it is doing and which workflows use it.
	let { id }: { id: string } = $props();
	const top = $derived(spaceTree().top);

	const overview = useLive<ConnectionOverview>(() => {
		const cid = id;
		return {
			topics: [topics.contentsDeep({ spaceId: top.id })],
			load: () => core.connectionOverview(cid),
			apply: (d, e) =>
				(e.type === 'connection.changed' && e.data.connection.id === cid) ||
				(e.type === 'workflow.changed' && d.usedBy.some((w) => w.id === e.data.workflow.id))
					? REFETCH
					: d
		};
	});

	const missing = $derived(
		overview.error instanceof ApiRequestError && overview.error.status === 404
	);
	const d = $derived(overview.data);
	const c = $derived(d?.connection);

	// Removing is allowed while workflows use it: they are named, and their steps that use it
	// fail until another connection is chosen.
	let removing = $state(false);
	let removeBusy = $state(false);
	let removeError = $state<string | null>(null);
	async function removeConnection() {
		if (!c || removeBusy) return;
		removeBusy = true;
		removeError = null;
		try {
			await core.removeConnection(c.id);
			notify({ tone: 'plain', title: `${c.title} removed`, text: null });
			removing = false;
			void goto(spaceTree().get(c.spaceId) ? spaceHref(c.spaceId) : '/', { replaceState: true });
		} catch (e) {
			removeError = e instanceof ApiRequestError ? e.message : 'It could not be removed.';
		} finally {
			removeBusy = false;
		}
	}

	// Editing it in place: the same id, so every workflow bound to it keeps it (credentials brief).
	let editing = $state(false);
	let reconnecting = $state(false);
	const BROKEN: ConnectionStatus[] = ['INVALID_CREDENTIALS', 'REQUIRES_RECONNECTION'];
	function edit(reconnect: boolean) {
		reconnecting = reconnect;
		editing = true;
	}
	function saved(conn: ConnectionDetail, before: ConnectionStatus) {
		// A new key does not by itself clear a broken status: say how to confirm it works.
		const stillBroken = BROKEN.includes(conn.status) || BROKEN.includes(before);
		notify({
			tone: 'plain',
			title: `${conn.title} saved`,
			text: stillBroken
				? 'Run a workflow that uses it to confirm the new key works.'
				: 'Workflows that use it get the change from their next run.'
		});
		void overview.refresh();
	}

	// What it is set to (SYN-981): the base URL and the other settings that are not secrets, and
	// whether each secret is set. Read again whenever the connection changes (an edit, a reconnect).
	let settings = $state<SettingLine[] | null>(null);
	let settingsSeq = 0;
	async function loadSettings(cid: string) {
		const seq = ++settingsSeq;
		try {
			const [res, types] = await Promise.all([core.connection(cid), core.connectionTypes()]);
			const detail = res.connection;
			const type = types.connectionTypes.find((t) => t.integrationId === detail.integrationId);
			if (seq !== settingsSeq) return;
			settings =
				type && detail.editProjection ? settingsOf(editFields(type), detail.editProjection) : [];
		} catch {
			// Best effort: the page reads fine without them.
			if (seq === settingsSeq) settings = [];
		}
	}
	$effect(() => {
		// Keyed on the overview's copy of the connection, so a save or reconnect reloads them.
		if (c) void loadSettings(c.id);
	});

	$effect(() => {
		if (c) setPage({ scope: { spaceId: c.spaceId }, extra: [{ label: c.title }] });
	});

	const facts = $derived(
		c
			? [
					...(c.app === c.title ? [] : [c.app]),
					c.credentials,
					...(c.validUntil
						? [
								`valid until ${new Date(c.validUntil).toLocaleDateString('en-GB', {
									day: 'numeric',
									month: 'short',
									year: 'numeric',
									timeZone: app.workspace?.timeZone
								})}`
							]
						: [])
				]
			: []
	);
</script>

{#if missing}
	<ItemMissing noun="connection" />
{:else}
	<div class="mx-auto max-w-page px-4 pt-8 pb-16 sm:px-8" data-testid="connection-page">
		{#if overview.error && !d}
			<LoadError what="This connection" onretry={() => void overview.refresh()} />
		{/if}
		{#if d && c}
			<ItemHeader name={c.title} status={c.health} {facts}>
				{#snippet actions()}
					{#if BROKEN.includes(c.status) && can('connection:update')}
						<!-- Reconnect puts the new key into this connection, not into a new one. -->
						<Button variant="primary" onclick={() => edit(true)} testid="reconnect-connection">
							Reconnect
						</Button>
					{:else if c.status === 'PENDING_CONFIRMATION' && can('connection:create')}
						<Button
							variant="primary"
							href="/connect?app={encodeURIComponent(c.app)}&space={encodeURIComponent(c.spaceId)}"
						>
							Connect
						</Button>
					{/if}
					{#if can('connection:update')}
						<Button onclick={() => edit(false)} testid="edit-connection">Edit…</Button>
					{/if}
					{#if can('connection:delete')}
						<Button
							variant="text"
							onclick={() => {
								removeError = null;
								removing = true;
							}}
							testid="remove-connection"
						>
							Remove…
						</Button>
					{/if}
				{/snippet}
			</ItemHeader>

			{#if settings?.length}
				<section class="mt-8" aria-label="Settings" data-testid="connection-settings">
					<SectionHead title="SETTINGS" />
					<dl class="mt-2 grid grid-cols-kv-md gap-x-6 gap-y-1.5 text-support">
						{#each settings as line (line.name)}
							<dt class="text-secondary">{line.label}</dt>
							<dd
								class="min-w-0 break-words {line.secret ? 'text-muted' : 'mono text-ink'}"
								data-testid="connection-setting-{line.name}"
							>
								{line.value}
							</dd>
						{/each}
					</dl>
				</section>
			{/if}

			<section class="mt-8" aria-label="Used by" data-testid="used-by">
				<SectionHead title="USED BY · {d.usedBy.length}" />
				{#if d.usedBy.length}
					<WorkflowRows workflows={d.usedBy} showWhere spaceName={top.name} class="mt-2" />
				{:else}
					<p class="mt-3 text-support text-muted">No workflow uses {c.title} yet.</p>
				{/if}
			</section>
		{/if}
	</div>
{/if}

{#if c && can('connection:update')}
	<EditConnectionDialog
		bind:open={editing}
		connectionId={c.id}
		reconnect={reconnecting}
		onsaved={saved}
	/>
{/if}

{#if removing && c && d}
	<Dialog open={true} title="Remove {c.title}?" onclose={() => (removing = false)}>
		{#if d.usedBy.length}
			<p class="mt-4 text-support text-secondary">
				{d.usedBy.length === 1 ? '1 workflow uses' : `${d.usedBy.length} workflows use`} it. Their steps
				that use {c.title} will fail until you choose another connection.
			</p>
			<ul class="mt-2 list-disc pl-5 text-support text-secondary" data-testid="remove-used-by">
				{#each d.usedBy as w (w.id)}<li>{w.name}</li>{/each}
			</ul>
			<p class="mt-2 text-support text-secondary">This cannot be undone.</p>
		{:else}
			<p class="mt-4 text-support text-secondary">No workflow uses it. This cannot be undone.</p>
		{/if}
		{#if removeError}<p class="mt-2 text-support text-failed-text" role="alert">
				{removeError}
			</p>{/if}
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="text" onclick={() => (removing = false)}>Keep it</Button>
			<Button
				variant="danger"
				disabled={removeBusy}
				onclick={() => void removeConnection()}
				testid="confirm-remove-connection"
			>
				Remove the connection
			</Button>
		</div>
	</Dialog>
{/if}
