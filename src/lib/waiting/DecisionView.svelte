<script lang="ts">
	import { untrack } from 'svelte';
	import { can } from '#lib/app/session.svelte.js';
	import type { Decision } from '#lib/api/types.js';
	import { personName } from '#lib/app/people.svelte.js';
	import { answerWords, closedWords, factParts } from '#lib/domain/decision-words.js';
	import { ago } from '#lib/domain/format.js';
	import {
		buildFormPayload,
		deadlineLine,
		initialFormValues,
		validateFormValues,
		whenWords
	} from '#lib/domain/decisions.js';
	import BlobPreviewList from '#lib/blobs/BlobPreviewList.svelte';
	import { collectBlobRefs, formatBytes, tryParseBlobRefString } from '#lib/domain/blob-ref.js';
	import Button from '#lib/ui/Button.svelte';
	import DecisionForm from './DecisionForm.svelte';

	let {
		decision,
		spaceHref = null,
		timeZone,
		preview = false,
		sending = false,
		error = null,
		onsubmit
	}: {
		decision: Decision;
		spaceHref?: string | null;
		timeZone?: string;
		preview?: boolean;
		sending?: boolean;
		error?: string | null;
		onsubmit?: (payload: Record<string, unknown>, note: string) => void | Promise<void>;
	} = $props();

	let choice = $state<number | null>(null);
	let formValues = $state<Record<string, unknown>>({});
	let note = $state('');
	let showFormErrors = $state(false);
	let optionButtons = $state<(HTMLButtonElement | undefined)[]>([]);

	let lastId: string | null = null;
	let lastKind: 'choice' | 'form' | null = null;
	let lastDefault: unknown = undefined;
	let lastSchemaSig: string | null = null;

	$effect.pre(() => {
		const ans = decision.answer;
		const schemaSig = ans.kind === 'form' ? JSON.stringify(ans.schema) : null;
		if (lastId !== decision.id) {
			lastId = decision.id;
			lastKind = ans.kind;
			lastDefault = ans.kind === 'choice' ? ans.default : undefined;
			lastSchemaSig = schemaSig;
			if (ans.kind === 'choice') {
				const def = ans.default;
				const idx =
					def !== null && def !== undefined ? ans.options.findIndex((o) => o.value === def) : -1;
				choice = idx !== -1 ? idx : null;
				formValues = {};
			} else {
				choice = null;
				formValues = initialFormValues(ans.schema);
			}
			note = '';
			showFormErrors = false;
			return;
		}
		if (!preview) return;
		if (ans.kind === 'choice') {
			const defaultChanged = lastKind !== 'choice' || lastDefault !== ans.default;
			lastKind = 'choice';
			lastDefault = ans.default;
			lastSchemaSig = null;
			if (defaultChanged) {
				const def = ans.default;
				const idx =
					def !== null && def !== undefined ? ans.options.findIndex((o) => o.value === def) : -1;
				choice = idx !== -1 ? idx : null;
			} else {
				const currentChoice = untrack(() => choice);
				if (currentChoice !== null && currentChoice >= ans.options.length) {
					choice = null;
				}
			}
			formValues = {};
		} else {
			const schemaChanged = lastKind !== 'form' || lastSchemaSig !== schemaSig;
			lastKind = 'form';
			lastDefault = undefined;
			lastSchemaSig = schemaSig;
			if (schemaChanged) {
				choice = null;
				formValues = initialFormValues(ans.schema);
				showFormErrors = false;
			}
		}
	});

	const options = $derived(decision.answer.kind === 'choice' ? decision.answer.options : []);
	const picked = $derived(choice === null ? null : (options[choice] ?? null));
	const formErrors = $derived(
		decision.answer.kind === 'form' ? validateFormValues(decision.answer.schema, formValues) : {}
	);
	const payload = $derived.by((): Record<string, unknown> | null => {
		if (decision.answer.kind === 'choice') {
			return picked ? { [decision.answer.field]: picked.value } : null;
		}
		return buildFormPayload(decision.answer.schema, formValues);
	});
	// A deadline says its zone: "Friday 13:58 UTC".
	const deadline = $derived(
		deadlineLine(decision, (iso) => `${whenWords(iso, timeZone)}${timeZone ? ` ${timeZone}` : ''}`)
	);
	const mayAnswer = $derived(preview || can('workflow:execute'));
	const activeChoiceIndex = $derived(choice ?? 0);
	const factBlobs = $derived(collectBlobRefs(decision.facts.map((f) => f.value)));

	function onOptionKeyDown(e: KeyboardEvent, index: number) {
		if (!options.length) return;
		let next: number | null = null;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % options.length;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
			next = (index - 1 + options.length) % options.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = options.length - 1;
		if (next === null) return;
		e.preventDefault();
		choice = next;
		optionButtons[next]?.focus();
	}

	function handleSubmit() {
		if (preview) return;
		if (decision.answer.kind === 'form') {
			showFormErrors = true;
		}
		if (!payload || sending) {
			if (decision.answer.kind === 'form') {
				queueMicrotask(() => {
					document
						.querySelector<HTMLElement>('[data-testid="decision-form"] [aria-invalid="true"]')
						?.focus();
				});
			}
			return;
		}
		void onsubmit?.(payload, note);
	}
</script>

<div class="text-support text-muted">
	{#if decision.spacePath}{#if !preview && spaceHref}<a class="hover:text-ink" href={spaceHref}>
				{decision.spacePath}
			</a>{:else}{decision.spacePath}{/if}
		·
	{/if}{#if !preview}<a class="link" href="/workflows/{decision.workflowId}">
			{decision.workflowName}
		</a>{:else}{decision.workflowName}{/if}
	·
	{#if !preview}<a class="mono link" href="/runs/{decision.runId}">{decision.runId}</a>{:else}<span
			class="mono"
		>
			{decision.runId}
		</span>{/if}
</div>
<h2 class="mt-2 page-heading" data-testid="decision-question">{decision.question}</h2>
{#if decision.runLabel}<p class="mt-1 text-secondary" data-testid="decision-label">
		About {decision.runLabel}
	</p>{/if}
{#if decision.why}<p class="mt-3 text-secondary">{decision.why}</p>{/if}
{#if decision.assignee?.kind === 'team'}<p class="mt-1 text-support text-muted">
		Waiting on {decision.assignee.teamName}
	</p>{/if}
{#if decision.warning}
	<p
		class="mt-4 rounded-control border border-waiting-border bg-waiting-surface px-3 py-2 text-support text-waiting-text"
		data-testid="decision-warning"
	>
		{decision.warning}
	</p>
{/if}
{#if decision.facts.length}
	<h3 class="mt-6 text-micro font-semibold tracking-eyebrow text-muted">FACTS</h3>
	<dl class="mt-2 grid grid-cols-kv-sm gap-x-4 gap-y-1.5 text-support sm:grid-cols-kv-md">
		{#each decision.facts as f, i (i)}
			{@const blobFact = tryParseBlobRefString(f.value)}
			<dt class="text-muted">{f.label}</dt>
			<dd class="min-w-0 break-words">
				{#if blobFact}
					<span class="font-medium">{blobFact.filename || blobFact.$runtaraBlob}</span>
					<span class="mono text-meta text-muted">
						({blobFact.contentType} · {formatBytes(blobFact.sizeBytes)})
					</span>
				{:else}
					{#each factParts(f.value) as part, j (j)}{#if part.href}<a
								class="link"
								href={part.href}
								target="_blank"
								rel="noopener noreferrer"
							>
								{part.text}
							</a>{:else}{part.text}{/if}{/each}
				{/if}
			</dd>
		{/each}
	</dl>
	<BlobPreviewList blobs={factBlobs} heading="ATTACHMENTS" />
{/if}

{#if error}
	<p class="mt-6 text-support text-failed-text" role="alert" data-testid="decision-error">
		{error}
	</p>
{/if}

{#if decision.status === 'answered' && decision.answered}
	{@const said = answerWords(decision.answered)}
	<div
		class="mt-6 rounded-container border border-ok-border bg-ok-surface p-4"
		role="status"
		data-testid="answered"
	>
		<p class="text-ok-text">
			<strong class="font-semibold" data-testid="answered-label">{said.label}.</strong> The run carried
			on from where it was waiting.
		</p>
		{#if said.note}<p class="mt-1.5 text-support text-ink" data-testid="answered-note">
				“{said.note}”
			</p>{/if}
		<p class="mt-1.5 text-meta text-secondary" data-testid="answered-by">
			{personName(decision.answered.by) ?? 'Someone'} · {ago(decision.answered.at)}
		</p>
		{#if !preview}
			<div class="mt-3"><Button href="/runs/{decision.runId}">Open the run</Button></div>
		{/if}
	</div>
{:else if decision.status === 'closed'}
	<div
		class="mt-6 rounded-container border border-hairline bg-tint p-4"
		role="status"
		data-testid="closed"
	>
		<p class="text-ink">
			<strong class="font-semibold">Closed.</strong>
			<span data-testid="closed-reason">{closedWords(decision.closureReason)}</span>
		</p>
		{#if !preview}
			<div class="mt-3"><Button href="/runs/{decision.runId}">Open the run</Button></div>
		{/if}
	</div>
{:else if !mayAnswer}
	<p class="mt-8 text-support text-secondary" data-testid="read-only">
		You can see this question but not answer it.
	</p>
	{#each deadline as line (line)}<p class="mt-3 text-support text-muted">{line}</p>{/each}
{:else}
	<h3 class="mt-6 text-micro font-semibold tracking-eyebrow text-muted">
		{options.some((o) => o.effect) ? 'WHAT HAPPENS NEXT' : 'YOUR ANSWER'}
	</h3>
	{#if decision.answer.kind === 'choice'}
		<div
			class="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-dynamic"
			style:--cols={Math.min(3, Math.max(1, options.length))}
			role="radiogroup"
			aria-label="Answers"
		>
			{#each options as o, i (i)}
				{@const isDefault = decision.answer.default !== null && o.value === decision.answer.default}
				<button
					bind:this={optionButtons[i]}
					type="button"
					role="radio"
					aria-checked={choice === i}
					tabindex={i === activeChoiceIndex ? 0 : -1}
					class="flex flex-col items-start justify-start rounded-container p-4 text-left {isDefault
						? 'border-2'
						: 'border'} {choice === i
						? 'border-ink bg-tint'
						: 'border-hairline hover:border-border-strong'}"
					onclick={() => (choice = i)}
					onkeydown={(e) => onOptionKeyDown(e, i)}
					data-testid="option"
				>
					<span class="block font-semibold">{o.label}</span>
					{#if o.effect}<span class="mt-1 block text-support text-secondary">
							{o.effect}
						</span>{/if}
				</button>
			{/each}
		</div>
	{:else}
		<DecisionForm
			schema={decision.answer.schema}
			bind:values={formValues}
			errors={formErrors}
			showErrors={showFormErrors}
			disabled={sending}
		/>
	{/if}
	<label class="mt-5 flex flex-col gap-1.5">
		<span class="text-support font-medium">
			Note <span class="font-normal text-muted">(optional, kept with the run)</span>
		</span>
		<textarea
			maxlength={2000}
			disabled={sending}
			class="min-h-16 rounded-control border border-hairline px-3 py-2 text-support"
			bind:value={note}></textarea>
	</label>
	{#each deadline as line (line)}<p class="mt-3 text-support text-muted" data-testid="deadline">
			{line}
		</p>{/each}
	<div class="mt-5">
		<Button
			variant="primary"
			onclick={handleSubmit}
			disabled={sending || (decision.answer.kind === 'choice' && !payload)}
			testid="send-answer"
		>
			{decision.answer.kind === 'form' ? 'Send the answer' : (picked?.label ?? 'Pick an answer')}
		</Button>
	</div>
{/if}
