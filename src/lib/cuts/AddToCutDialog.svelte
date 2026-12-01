<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { Id, Scope, WorkflowSummary } from '#lib/api/types.js';
	import { spaceTree } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';

	// Put workflows that already exist into a cut ("Operations · North Grid"): the space's own
	// workflows, at any depth, that are not yet in the value, get it added to their tags.
	let { scope, onclose, ondone }: { scope: Scope; onclose: () => void; ondone?: () => void } =
		$props();
	const tree = $derived(spaceTree());
	const value = $derived(tree.get(scope.cut!)!);
	const space = $derived(tree.get(scope.spaceId)!);

	let candidates = $state<WorkflowSummary[] | null>(null);
	let picked = $state<Id[]>([]);
	let busy = $state(false);
	let error = $state<string | null>(null);
	$effect(() => {
		const cut = scope.cut!;
		void core
			.workflows({ spaceId: scope.spaceId, deep: true, size: 500 })
			.then((r) => (candidates = r.data.content.filter((w) => !w.tags.includes(cut))))
			.catch(() => (candidates = []));
	});

	async function add() {
		if (!picked.length || busy || !candidates) return;
		busy = true;
		error = null;
		try {
			for (const id of picked) {
				const w = candidates.find((x) => x.id === id)!;
				await core.placeWorkflow(id, { tags: [...w.tags, value.id] });
			}
			notify({
				tone: 'plain',
				title: `${picked.length === 1 ? '1 workflow' : `${picked.length} workflows`} added to ${value.name}`,
				text: null
			});
			ondone?.();
			onclose();
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'They could not be added.';
		} finally {
			busy = false;
		}
	}
</script>

<Dialog open={true} title="Add workflows to {space.name} · {value.name}" {onclose}>
	<div class="mt-4 flex flex-col gap-3" data-testid="add-to-cut">
		{#if candidates === null}
			<p class="text-support text-muted">…</p>
		{:else if candidates.length === 0}
			<p class="text-support text-secondary">
				Every workflow in {space.name} is already in {value.name}.
			</p>
		{:else}
			<p class="text-support text-secondary">
				They stay where they live, and also show up in {value.name}.
			</p>
			<div class="max-h-72 overflow-y-auto rounded-control border border-hairline p-1">
				{#each candidates as w (w.id)}
					<label class="flex min-h-8 items-center gap-2 rounded-control px-2 py-1 hover:bg-tint">
						<input
							type="checkbox"
							checked={picked.includes(w.id)}
							onchange={(e) =>
								(picked = e.currentTarget.checked
									? [...picked, w.id]
									: picked.filter((x) => x !== w.id))}
						/>
						<span class="min-w-0 flex-1 truncate">{w.name}</span>
						{#if w.spacePath}<span class="truncate text-meta text-muted">{w.spacePath}</span>{/if}
					</label>
				{/each}
			</div>
		{/if}
		{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
		<div class="flex justify-end gap-2">
			<Button variant="text" onclick={onclose}>Cancel</Button>
			<Button
				variant="primary"
				disabled={!picked.length || busy}
				onclick={() => void add()}
				testid="add-to-cut-save"
			>
				{picked.length > 1 ? `Add ${picked.length}` : 'Add'}
			</Button>
		</div>
	</div>
</Dialog>
