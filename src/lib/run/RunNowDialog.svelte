<script lang="ts">
	import { goto } from '$app/navigation';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { SchemaField } from '#lib/api/types.js';
	import { spaceTree } from '#lib/app/app.svelte.js';
	import { runLabelFromDraft } from '#lib/studio/inspector/records-words.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import {
		checkInputs,
		initialDrafts,
		isNeeded,
		isShown,
		orderedFields,
		payloadOf,
		type Drafts
	} from './run-inputs';
	import type { RunPlan } from './run-plan';
	import RunInputField, { type ConnectionOption } from './RunInputField.svelte';

	// Run now, for a workflow that takes inputs (audit H1): a form from what it says it takes,
	// checked before anything is sent. What it must have comes first; the rest waits under
	// "More options", left to the workflow's own defaults unless someone fills it in.
	let {
		open = $bindable(false),
		workflowId,
		workflowName,
		plan
	}: {
		open: boolean;
		workflowId: string;
		workflowName: string;
		plan: RunPlan;
	} = $props();

	let drafts = $state<Drafts>({});
	let errors = $state<Record<string, string>>({});
	let labelDraft = $state('');
	let labelError = $state<string | null>(null);
	let serverError = $state<string | null>(null);
	let sending = $state(false);
	let moreOpen = $state(false);
	let connections = $state<ConnectionOption[]>([]);

	// A fresh form each time it opens: the defaults the workflow gives, nothing left over.
	let lastPlan: RunPlan | null = null;
	$effect.pre(() => {
		if (!open || lastPlan === plan) return;
		lastPlan = plan;
		drafts = initialDrafts(plan.inputs);
		errors = {};
		labelDraft = '';
		labelError = null;
		serverError = null;
		moreOpen = false;
	});
	$effect(() => {
		if (!open) lastPlan = null;
	});

	function usesConnections(schema: Record<string, SchemaField>): boolean {
		return Object.values(schema).some(
			(f) =>
				f.type === 'connection' ||
				(!!f.properties && usesConnections(f.properties)) ||
				(!!f.items && usesConnections({ item: f.items }))
		);
	}

	// The connections a `connection` input can take: every one in the workspace.
	$effect(() => {
		if (!open || !usesConnections(plan.inputs)) return;
		const top = spaceTree().top.id;
		void Promise.all([
			core.connections({ spaceId: top, deep: true, size: 200 }),
			core.connectionTypes().catch(() => null)
		]).then(
			([c, t]) => {
				const ids = new Map(
					(t?.connectionTypes ?? []).map((x) => [x.displayName, x.integrationId] as const)
				);
				connections = c.data.content.map((x) => ({
					id: x.id,
					title: x.title,
					app: x.app,
					integrationId: ids.get(x.app)
				}));
			},
			() => (connections = [])
		);
	});

	const fields = $derived(
		orderedFields(plan.inputs).filter(([, f]) => isShown(f, plan.inputs, drafts))
	);
	const needed = $derived(fields.filter(([, f]) => isNeeded(f, plan.inputs, drafts)));
	const optional = $derived(fields.filter(([, f]) => !isNeeded(f, plan.inputs, drafts)));
	// With nothing it must have, the options are the form: shown, not folded away.
	const showOptional = $derived(moreOpen || needed.length === 0);

	function onedit(path: string) {
		serverError = null;
		if (!Object.keys(errors).some((k) => k === path || k.startsWith(`${path}.`))) return;
		errors = Object.fromEntries(
			Object.entries(errors).filter(([k]) => k !== path && !k.startsWith(`${path}.`))
		);
	}

	/** The server's words, without its prefixes: "text is required" → "Text is required." */
	function serverWords(message: string): string {
		const s = message
			.replace(/^validation error:\s*/i, '')
			.replace(/^input validation failed:\s*/i, '')
			.trim();
		if (!s) return '';
		const out = s.charAt(0).toUpperCase() + s.slice(1);
		return /[.!?]$/.test(out) ? out : `${out}.`;
	}

	async function start(e: SubmitEvent) {
		e.preventDefault();
		if (sending) return;
		const label = runLabelFromDraft(labelDraft, plan.label.required);
		labelError = plan.label.asks ? (label.error ?? null) : null;
		errors = checkInputs(plan.inputs, drafts);
		const firstBad = Object.keys(errors)[0];
		if (firstBad) {
			// An error inside the folded options opens them, so it can be seen.
			if (optional.some(([k]) => firstBad === k || firstBad.startsWith(`${k}.`))) moreOpen = true;
			queueMicrotask(() =>
				document
					.querySelector<HTMLElement>(
						`[data-path="${CSS.escape(firstBad)}"] :is(input, select, textarea, button)`
					)
					?.focus()
			);
			return;
		}
		if (labelError) {
			document.getElementById('run-now-label')?.focus();
			return;
		}
		sending = true;
		serverError = null;
		try {
			const res = await core.executeWorkflow(
				workflowId,
				{
					inputs: { data: payloadOf(plan.inputs, drafts), variables: {} },
					...(plan.label.asks && label.runLabel ? { runLabel: label.runLabel } : {})
				},
				plan.version
			);
			open = false;
			void goto(`/runs/${encodeURIComponent(res.instanceId)}`);
		} catch (err) {
			serverError =
				err instanceof ApiRequestError && err.status === 403
					? `You can see ${workflowName} but not start it.`
					: err instanceof ApiRequestError && err.status === 400
						? `${workflowName} did not accept these inputs. ${serverWords(err.message)}`.trim()
						: 'The run could not be started right now. Try again in a moment.';
		} finally {
			sending = false;
		}
	}
</script>

<Dialog bind:open title="Run {workflowName}" width={520}>
	<form class="mt-4 flex flex-col gap-4" onsubmit={start} novalidate data-testid="run-now-dialog">
		<p class="text-support text-secondary">
			{needed.length
				? `${workflowName} needs ${needed.length === 1 ? 'this' : 'these'} to start.`
				: `Everything here is optional: ${workflowName} uses its own defaults for what you leave empty.`}
		</p>

		{#if plan.label.asks}
			<div data-path="__label">
				<div class="mb-1 flex items-baseline gap-1 text-support">
					<label for="run-now-label" class="font-medium text-ink">Label</label>
					{#if !plan.label.required}<span class="text-muted">· optional</span>{/if}
				</div>
				<input
					id="run-now-label"
					class="h-9 w-full rounded-control border bg-white px-3 mono text-support text-ink {labelError
						? 'border-failed'
						: 'border-hairline focus:border-border-focus'}"
					placeholder="order-4711"
					autocomplete="off"
					spellcheck="false"
					aria-invalid={labelError ? 'true' : undefined}
					aria-describedby="run-now-label-hint"
					bind:value={labelDraft}
					oninput={() => (labelError = null)}
				/>
				<p
					id="run-now-label-hint"
					class="mt-1 text-meta {labelError ? 'text-failed-text' : 'text-muted'}"
				>
					{labelError ?? plan.label.hint}
				</p>
			</div>
		{/if}

		{#each needed as [key, f] (key)}
			<RunInputField
				name={key}
				field={f}
				value={drafts[key]}
				onset={(v) => {
					drafts[key] = v;
				}}
				path={key}
				needed={true}
				{errors}
				{connections}
				disabled={sending}
				{onedit}
			/>
		{/each}

		{#if optional.length}
			{#if needed.length}
				<button
					type="button"
					class="flex items-center gap-1.5 self-start text-support text-secondary hover:text-ink"
					aria-expanded={showOptional}
					onclick={() => (moreOpen = !moreOpen)}
					data-testid="run-now-more"
				>
					<span aria-hidden="true">{showOptional ? '▾' : '▸'}</span>
					More options · {optional.length}
				</button>
			{/if}
			{#if showOptional}
				<div
					class="flex flex-col gap-4 {needed.length ? 'border-l border-hairline pl-4' : ''}"
					data-testid="run-now-optional"
				>
					{#each optional as [key, f] (key)}
						<RunInputField
							name={key}
							field={f}
							value={drafts[key]}
							onset={(v) => {
								drafts[key] = v;
							}}
							path={key}
							needed={false}
							{errors}
							{connections}
							disabled={sending}
							{onedit}
						/>
					{/each}
				</div>
			{/if}
		{/if}

		{#if serverError}
			<p class="text-support text-failed-text" role="alert" data-testid="run-now-error">
				{serverError}
			</p>
		{/if}

		<div class="flex justify-end gap-2 border-t border-row pt-3">
			<Button variant="text" onclick={() => (open = false)}>Cancel</Button>
			<Button variant="primary" type="submit" disabled={sending} testid="run-now-start">
				{sending ? 'Starting…' : 'Start the run'}
			</Button>
		</div>
	</form>
</Dialog>
