<script lang="ts">
	import { core } from '#lib/api/client.js';
	import type { Decision } from '#lib/api/types.js';
	import { can } from '#lib/app/session.svelte.js';
	import { buildFormPayload, validateFormValues } from '#lib/domain/decisions.js';
	import Button from '#lib/ui/Button.svelte';
	import DecisionForm from '#lib/waiting/DecisionForm.svelte';

	// Waiting for your answer (16, "A record"): the question as the workflow asks it, its answers
	// as buttons, and once answered, what was said.
	let { decision, onanswered }: { decision: Decision; onanswered?: (label: string) => void } =
		$props();

	let sending = $state(false);
	let error = $state<string | null>(null);
	let answered = $state<string | null>(null);
	let values = $state<Record<string, unknown>>({});
	let showErrors = $state(false);
	const mayAnswer = $derived(can('workflow:execute'));

	async function send(payload: Record<string, unknown>, label: string) {
		if (sending) return;
		sending = true;
		error = null;
		try {
			await core.answer(decision, payload);
			answered = label;
			onanswered?.(label);
		} catch {
			error = 'The answer could not be sent right now. Try again in a moment.';
		} finally {
			sending = false;
		}
	}
	const formErrors = $derived(
		decision.answer.kind === 'form' ? validateFormValues(decision.answer.schema, values) : {}
	);
	function sendForm() {
		if (decision.answer.kind !== 'form') return;
		showErrors = true;
		const payload = buildFormPayload(decision.answer.schema, values);
		if (payload) void send(payload, 'the form');
	}
</script>

{#if answered || decision.status === 'answered'}
	<div
		class="rounded-container border border-ok-border bg-ok-surface px-5 py-4 text-ok-text"
		role="status"
		data-testid="answered"
	>
		<span aria-hidden="true" class="mr-1 text-ok">✓</span>
		You answered “{answered ?? decision.answered?.label ?? ''}”. The run carries on from here.
	</div>
{:else}
	<section
		class="rounded-container border border-waiting-border bg-waiting-surface px-5 py-4"
		aria-label="Waiting for your answer"
		data-testid="answer-card"
	>
		<p class="text-micro font-semibold tracking-eyebrow text-waiting-text">
			WAITING FOR YOUR ANSWER
		</p>
		<h2 class="mt-1.5 text-title font-semibold tracking-subhead" data-testid="question">
			{decision.question}
		</h2>
		{#if decision.why}<p class="mt-1 text-support text-secondary">{decision.why}</p>{/if}
		{#if decision.facts.length}
			<dl class="mt-3 grid grid-cols-kv-sm gap-x-4 gap-y-1 text-support sm:grid-cols-kv-md">
				{#each decision.facts as f, i (i)}
					<dt class="text-muted">{f.label}</dt>
					<dd>{f.value}</dd>
				{/each}
			</dl>
		{/if}
		{#if !mayAnswer}
			<p class="mt-4 text-support text-secondary">You can see this question but not answer it.</p>
		{:else if decision.answer.kind === 'choice'}
			{@const ans = decision.answer}
			<div class="mt-4 flex flex-wrap gap-2.5" role="group" aria-label="Answers">
				{#each ans.options as o, i (i)}
					<button
						type="button"
						class="flex max-w-72 min-w-40 flex-col items-start rounded-container border border-waiting-border bg-white px-3.5 py-2.5 text-left hover:border-waiting disabled:opacity-60"
						disabled={sending}
						onclick={() => void send({ [ans.field]: o.value }, o.label)}
						data-testid="answer-option"
					>
						<span class="text-support font-semibold">{o.label}</span>
						{#if o.effect}<span class="mt-0.5 text-meta text-secondary">{o.effect}</span>{/if}
					</button>
				{/each}
			</div>
		{:else}
			<DecisionForm
				schema={decision.answer.schema}
				bind:values
				errors={formErrors}
				{showErrors}
				disabled={sending}
			/>
			<div class="mt-4">
				<Button variant="primary" disabled={sending} onclick={sendForm}>Send the answer</Button>
			</div>
		{/if}
		{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
	</section>
{/if}
