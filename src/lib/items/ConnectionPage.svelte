<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { ConnectionOverview } from '#lib/api/types.js';
	import { app, spaceTree } from '#lib/app/app.svelte.js';
	import { can } from '#lib/app/session.svelte.js';
	import { topics } from '#lib/domain/topics.js';
	import { REFETCH, useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import WorkflowRows from '#lib/space/WorkflowRows.svelte';
	import Button from '#lib/ui/Button.svelte';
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
					{#if (c.status === 'PENDING_CONFIRMATION' || c.status === 'INVALID_CREDENTIALS' || c.status === 'REQUIRES_RECONNECTION') && can('connection:create')}
						<Button
							variant="primary"
							href="/connect?app={encodeURIComponent(c.app)}&space={encodeURIComponent(c.spaceId)}"
						>
							{c.status === 'PENDING_CONFIRMATION' ? 'Connect' : 'Reconnect'}
						</Button>
					{/if}
				{/snippet}
			</ItemHeader>

			<section class="mt-8" aria-label="Used by" data-testid="used-by">
				<SectionHead title="USED BY · {d.usedBy.length}" />
				{#if d.usedBy.length}
					<WorkflowRows workflows={d.usedBy} showWhere class="mt-2" />
				{:else}
					<p class="mt-3 text-support text-muted">No workflow uses {c.title} yet.</p>
				{/if}
			</section>
		{/if}
	</div>
{/if}
