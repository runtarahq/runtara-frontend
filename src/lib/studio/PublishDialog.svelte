<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { changeKindWords, type DraftChange } from './draft-diff';

	// Publish (spec 15, "Editing"): what changes for new runs, and that runs already going keep
	// the version they started with. Errors block it; warnings do not.
	let {
		open = $bindable(false),
		version,
		liveVersion,
		changes,
		errorCount = 0,
		error = null,
		publishing = false,
		onconfirm
	}: {
		open: boolean;
		/** The version that becomes live. */
		version: number;
		/** The version live now, when known. */
		liveVersion: number | null;
		/** Null when the changes cannot be worked out (the live version could not be read). */
		changes: DraftChange[] | null;
		errorCount?: number;
		/** Why the last attempt failed, shown in the dialog. */
		error?: string | null;
		publishing?: boolean;
		onconfirm: () => void;
	} = $props();
</script>

<Dialog bind:open title="Publish version {version}?" width={460}>
	<div class="mt-4 space-y-4 text-support" data-testid="studio-publish-dialog">
		{#if changes === null}
			<p class="text-secondary">New runs will use this draft.</p>
		{:else if changes.length === 0}
			<p class="text-secondary">
				Nothing changes for new runs: the draft is the same as the live version.
			</p>
		{:else}
			<p class="text-secondary">
				New runs will use {changes.length === 1 ? 'this change' : 'these changes'}:
			</p>
			<ul class="list-disc space-y-1 pl-5" data-testid="studio-publish-changes">
				{#each changes as change (`${change.target}:${change.id}`)}
					<li data-change-kind={change.kind}>
						<span class="font-medium text-ink">{change.name}</span>:
						<span class="text-secondary">{changeKindWords(change.kind)}</span>
					</li>
				{/each}
			</ul>
		{/if}
		<p class="rounded-control border border-hairline bg-tint px-3 py-2 text-secondary">
			Runs already going keep the version they started with{liveVersion !== null
				? ` (version ${liveVersion})`
				: ''}.
		</p>
		{#if errorCount > 0}
			<p role="alert" class="text-failed-text">
				Fix {errorCount === 1 ? 'the problem' : `the ${errorCount} problems`} before publishing.
			</p>
		{:else if error && !publishing}
			<p role="alert" class="text-failed-text" data-testid="studio-publish-error">{error}</p>
		{/if}
		<div class="flex items-center justify-end gap-2 pt-1">
			<Button type="button" variant="secondary" onclick={() => (open = false)}>Cancel</Button>
			<Button
				type="button"
				variant="brand"
				disabled={publishing || errorCount > 0}
				aria-busy={publishing}
				onclick={onconfirm}
			>
				{publishing ? 'Publishing…' : `Publish v${version}`}
			</Button>
		</div>
	</div>
</Dialog>
