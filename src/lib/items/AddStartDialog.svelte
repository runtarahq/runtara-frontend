<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { InvocationTrigger } from '#lib/api/types.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import ScheduleFields from './ScheduleFields.svelte';
	import { curlLine, validCron } from './starts.js';

	// Another way for a workflow to begin (08): a request, with its address at once, or a
	// schedule. Its other starts keep working.
	let {
		open = $bindable(false),
		workflowId,
		workflowName,
		zone,
		onadded
	}: {
		open: boolean;
		workflowId: string;
		workflowName: string;
		zone: string;
		onadded: (t: InvocationTrigger) => void;
	} = $props();

	type Step = 'pick' | 'schedule' | 'address';
	let step = $state<Step>('pick');
	let expression = $state('0 6 * * *');
	let timezone = $state('UTC');
	let added = $state<InvocationTrigger | null>(null);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let copied = $state(false);

	$effect(() => {
		if (!open) return;
		step = 'pick';
		expression = '0 6 * * *';
		timezone = zone;
		added = null;
		error = null;
		copied = false;
	});

	async function create(trigger_type: 'HTTP' | 'CRON') {
		if (busy) return;
		const expr = expression.trim().replace(/\s+/g, ' ');
		if (trigger_type === 'CRON' && !validCron(expr)) {
			error = 'Enter a 5-part cron schedule, e.g. 0 6 * * *.';
			return;
		}
		busy = true;
		error = null;
		try {
			const r = await core.addStart({
				workflow_id: workflowId,
				trigger_type,
				active: true,
				single_instance: false,
				configuration: trigger_type === 'CRON' ? { expression: expr, timezone } : null
			});
			onadded(r.data);
			if (trigger_type === 'HTTP') {
				added = r.data;
				step = 'address';
			} else {
				open = false;
			}
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The start could not be added.';
		} finally {
			busy = false;
		}
	}

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}

	function onkey(e: KeyboardEvent) {
		if (step !== 'pick' || busy || e.metaKey || e.ctrlKey || e.altKey) return;
		const tag = (e.target as HTMLElement | null)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
		if (e.key === '1') void create('HTTP');
		if (e.key === '2') step = 'schedule';
	}

	const tile =
		'flex flex-col items-start gap-1 rounded-container border border-hairline px-3.5 py-3 text-left hover:border-border-strong disabled:opacity-60';
	const key =
		'inline-flex size-5 items-center justify-center rounded-control border border-hairline mono text-micro text-muted';
</script>

<svelte:window onkeydown={open ? onkey : undefined} />

<Dialog
	bind:open
	title={step === 'address'
		? 'Here is its address.'
		: step === 'schedule'
			? 'Add a schedule'
			: 'Add a start'}
	width={step === 'pick' ? 520 : 560}
>
	{#if step === 'pick'}
		<p class="mt-2 text-support text-secondary">
			Another way for {workflowName} to begin. Its other starts keep working.
		</p>
		<div class="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
			<button
				type="button"
				class={tile}
				disabled={busy}
				onclick={() => void create('HTTP')}
				data-testid="add-source-request"
			>
				<span class="flex items-center gap-2">
					<kbd class={key}>1</kbd><span class="text-support font-medium">A request</span>
				</span>
				<span class="text-meta text-muted">An address other systems call</span>
			</button>
			<button
				type="button"
				class={tile}
				disabled={busy}
				onclick={() => (step = 'schedule')}
				data-testid="add-source-schedule"
			>
				<span class="flex items-center gap-2">
					<kbd class={key}>2</kbd><span class="text-support font-medium">A schedule</span>
				</span>
				<span class="text-meta text-muted">Every day at 06:00, every hour…</span>
			</button>
		</div>
		<p class="mt-4 text-meta text-muted">
			Every start hands its run what arrived. If this one sends something different from the others,
			check the workflow’s first step in the editor.
		</p>
		{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
		<div class="mt-6 flex justify-end">
			<Button variant="text" onclick={() => (open = false)}>Cancel</Button>
		</div>
	{:else if step === 'schedule'}
		<form
			onsubmit={(e) => {
				e.preventDefault();
				void create('CRON');
			}}
		>
			<p class="mt-2 text-support text-secondary">Starts {workflowName} on a schedule.</p>
			<ScheduleFields bind:expression bind:timezone />
			{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
			<div class="mt-6 flex justify-end gap-2">
				<Button
					variant="text"
					onclick={() => {
						error = null;
						step = 'pick';
					}}
				>
					Back
				</Button>
				<Button variant="primary" type="submit" disabled={busy} testid="add-schedule">
					Add schedule
				</Button>
			</div>
		</form>
	{:else if added}
		<p class="mt-2 text-support text-secondary">
			Send a request here and {workflowName} runs.
		</p>
		<div class="mt-5 flex items-center gap-2">
			<code
				class="min-w-0 flex-1 truncate rounded-control bg-tint px-3 py-2 mono"
				title={added.address ?? ''}
				data-testid="added-address"
			>
				{added.address ?? '…'}
			</code>
			<Button onclick={() => void copy(added?.address ?? '')} testid="copy-added-address">
				{copied ? 'Copied' : 'Copy'}
			</Button>
		</div>
		{#if added.address}
			<pre
				class="mt-3 overflow-x-auto rounded-control bg-tint px-3 py-2 mono text-meta whitespace-pre-wrap text-secondary"
				data-testid="added-curl">{curlLine(added.address)}</pre>
		{/if}
		<div class="mt-6 flex justify-end">
			<Button variant="primary" onclick={() => (open = false)} testid="added-done">Done</Button>
		</div>
	{/if}
</Dialog>
