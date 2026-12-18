<script lang="ts">
	import Button from '#lib/ui/Button.svelte';
	import type { FlowGraphView } from '../types';
	import { formatReplResult } from './repl-helpers';
	import { duration } from '#lib/domain/format.js';
	import type { ReplSessionState } from './repl.svelte';

	let {
		session,
		flowGraph = null,
		onClose
	}: {
		session: ReplSessionState;
		flowGraph?: FlowGraphView | null;
		onClose?: () => void;
	} = $props();

	const localNames = $derived(Object.keys(session.locals));
	const stateKeys = $derived(Object.keys(session.state));

	function handleInputKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			e.preventDefault();
			void session.evaluate();
		}
	}
</script>

<div
	role="region"
	aria-label="REPL"
	data-testid="studio-repl-drawer"
	class="flex flex-col gap-2 border-t border-hairline bg-white p-3"
>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<div class="flex flex-wrap items-center gap-2">
			<span class="text-micro font-semibold tracking-label text-ink uppercase">REPL</span>
			<span class="text-2xs text-muted">Test expressions with sample values</span>
			{#if session.stdlibMode}
				<span
					data-testid="repl-stdlib-badge"
					class="rounded-full border border-ok-border bg-ok-surface px-2 py-0.5 mono text-2xs font-medium text-ok-text"
				>
					{session.stdlibMode}
				</span>
			{/if}
			{#if session.lastResponse}
				<span data-testid="repl-timing" class="mono text-2xs text-muted">
					compiled in {duration(session.lastResponse.compileMs)} · ran in {duration(
						session.lastResponse.execMs
					)}
				</span>
			{/if}
			{#if localNames.length > 0}
				<span class="mono text-2xs text-secondary">
					locals: {localNames.join(', ')}
				</span>
			{/if}
			{#if stateKeys.length > 0}
				<span class="mono text-2xs text-secondary">
					state: {stateKeys.join(', ')}
				</span>
			{/if}
		</div>

		<div class="flex flex-wrap items-center gap-2">
			<div class="flex items-center gap-1.5 text-micro text-secondary">
				<button
					type="button"
					role="switch"
					aria-label="Trace"
					aria-checked={session.traceEnabled}
					onclick={() => (session.traceEnabled = !session.traceEnabled)}
					class="relative h-4 w-7 rounded-full transition-colors {session.traceEnabled
						? 'bg-ink'
						: 'bg-border-strong'}"
				>
					<span
						class="absolute top-0.5 size-3 rounded-full bg-white transition-all {session.traceEnabled
							? 'left-3.5'
							: 'left-0.5'}"
					></span>
				</button>
				<span>Trace</span>
			</div>

			<Button
				type="button"
				variant="secondary"
				testid="repl-reset-btn"
				onclick={() => session.reset(flowGraph)}
			>
				Reset
			</Button>

			{#if onClose}
				<Button type="button" variant="text" aria-label="Close REPL" onclick={onClose}>
					Close
				</Button>
			{/if}
		</div>
	</div>

	<div class="flex items-start gap-2">
		<textarea
			data-testid="repl-input"
			aria-label="REPL expression"
			bind:value={session.input}
			onkeydown={handleInputKeydown}
			rows={2}
			placeholder="(+ 10 32)"
			class="min-h-14 flex-1 resize-y rounded-control border border-line bg-tint px-2.5 py-2 mono text-meta text-ink"
		></textarea>

		<Button
			type="button"
			variant="brand"
			testid="repl-eval-btn"
			disabled={session.evaluating}
			aria-busy={session.evaluating}
			onclick={() => void session.evaluate()}
		>
			{session.evaluating ? 'Evaluating…' : 'Evaluate'}
		</Button>
	</div>

	{#if session.errorMessage}
		<div
			role="alert"
			data-testid="repl-error"
			class="rounded-control border border-failed bg-failed-surface px-3 py-2 mono text-micro text-failed-text"
		>
			{session.errorMessage}
		</div>
	{/if}

	{#if session.lastResponse?.success}
		<pre
			data-testid="repl-result"
			class="max-h-36 overflow-auto rounded-control border border-hairline bg-tint px-3 py-2 mono text-micro text-ink">{formatReplResult(
				session.lastResponse.value
			)}</pre>
	{/if}

	{#if session.lastResponse?.trace && session.lastResponse.trace.length > 0}
		<ul
			data-testid="repl-trace"
			class="max-h-32 space-y-1 overflow-y-auto rounded-control border border-hairline bg-white p-2 mono text-2xs text-secondary"
		>
			{#each session.lastResponse.trace as ev, idx (`${ev.kind}-${ev.stepId ?? ''}-${idx}`)}
				<li>
					<span class="font-semibold text-ink">{ev.kind}</span>
					{#if ev.stepId}<span class="text-muted"> #{ev.stepId}</span>{/if}
					{#if ev.message}<span> · {ev.message}</span>{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
