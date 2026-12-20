<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { InvocationTrigger, RunPermissions } from '#lib/api/types.js';
	import { isNarrowedPermissions } from '#lib/domain/run-permissions.js';
	import RunPermissionsEditor from '#lib/run/RunPermissionsEditor.svelte';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import Switch from '#lib/ui/Switch.svelte';
	import ScheduleFields from './ScheduleFields.svelte';
	import {
		answersWithResult,
		checkedBy,
		KIND_LABEL,
		permissionsOf,
		runLabelTemplate,
		scheduleOf,
		startKind,
		startTitle,
		validCron
	} from './starts.js';

	// Editing one start (08): its name, how a request is answered, a schedule's times, and
	// whether runs may overlap. A request start can also be given a new address.
	let {
		open = $bindable(false),
		trigger: t,
		workflowName,
		zone,
		onsaved
	}: {
		open: boolean;
		trigger: InvocationTrigger;
		workflowName: string;
		zone: string;
		onsaved: (t: InvocationTrigger, note?: string) => void;
	} = $props();

	const kind = $derived(startKind(t));

	// The form starts from the start as it is, each time the dialog opens.
	let name = $state('');
	let answer = $state<'now' | 'result'>('now');
	let labelTemplate = $state('');
	let oneAtATime = $state(false);
	let expression = $state('');
	let timezone = $state('');
	let permissions = $state<RunPermissions | null>(null);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let copied = $state(false);
	let confirmingAddress = $state(false);
	async function copyAddress() {
		if (!t.address || !navigator.clipboard?.writeText) return;
		try {
			await navigator.clipboard.writeText(t.address);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}
	$effect(() => {
		if (!open) return;
		name = t.name ?? '';
		answer = answersWithResult(t) ? 'result' : 'now';
		labelTemplate = runLabelTemplate(t);
		oneAtATime = t.single_instance;
		const s = scheduleOf(t, zone);
		expression = s.expression || '0 6 * * *';
		timezone = s.timezone;
		const existingPerms = permissionsOf(t);
		permissions = existingPerms
			? (JSON.parse(JSON.stringify(existingPerms)) as RunPermissions)
			: null;
		error = null;
		confirmingAddress = false;
	});

	const checkedConnection = $derived(checkedBy(t));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (busy) return;
		const req: Record<string, unknown> = {};
		const trimmed = name.trim();
		if (trimmed !== (t.name ?? '')) req.name = trimmed;
		if (oneAtATime !== t.single_instance) req.single_instance = oneAtATime;
		const cfg = { ...((t.configuration ?? {}) as Record<string, unknown>) };
		let nextCfg: Record<string, unknown> | null = null;
		if (kind === 'request') {
			const answerChanged = answersWithResult(t) !== (answer === 'result');
			const trimmedLabel = labelTemplate.trim();
			const labelChanged = trimmedLabel !== runLabelTemplate(t);
			if (answerChanged || labelChanged) {
				nextCfg = { ...cfg };
				if (answerChanged) nextCfg.synchronous = answer === 'result';
				if (labelChanged) {
					if (trimmedLabel) nextCfg.run_label_template = trimmedLabel;
					else delete nextCfg.run_label_template;
				}
			}
		}
		if (kind === 'schedule') {
			const expr = expression.trim().replace(/\s+/g, ' ');
			if (!validCron(expr)) {
				error = 'Enter a 5-part cron schedule, e.g. 0 6 * * *.';
				return;
			}
			const was = scheduleOf(t, zone);
			if (expr !== was.expression || timezone !== was.timezone) {
				nextCfg = { ...(nextCfg ?? cfg), expression: expr, timezone };
			}
		}
		const prevPerms = permissionsOf(t);
		const nextPerms = permissions && isNarrowedPermissions(permissions) ? permissions : null;
		if (JSON.stringify(prevPerms) !== JSON.stringify(nextPerms)) {
			nextCfg = { ...(nextCfg ?? cfg) };
			if (nextPerms) nextCfg.permissions = nextPerms;
			else delete nextCfg.permissions;
		}
		if (nextCfg) req.configuration = nextCfg;
		if (!Object.keys(req).length) {
			open = false;
			return;
		}
		busy = true;
		error = null;
		try {
			const r = await core.updateStart(t.id, req);
			open = false;
			onsaved(r.data);
		} catch (err) {
			error = err instanceof ApiRequestError ? err.message : 'The start could not be saved.';
		} finally {
			busy = false;
		}
	}

	async function newAddress() {
		if (busy) return;
		busy = true;
		error = null;
		try {
			const r = await core.newStartAddress(t.id);
			confirmingAddress = false;
			open = false;
			onsaved(r.data, 'The old address no longer works. Update whatever sends to it.');
		} catch (err) {
			error =
				err instanceof ApiRequestError ? err.message : 'The start could not get a new address.';
			confirmingAddress = false;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog
	bind:open
	title={confirmingAddress
		? 'Make a new address?'
		: kind === 'schedule'
			? 'Edit schedule'
			: 'Edit start'}
	width={confirmingAddress ? 440 : 560}
>
	{#if confirmingAddress}
		<p class="mt-4 text-support text-secondary">
			{startTitle(t, zone)} gets a new address. The old one stops working now: anything still sending
			to it is refused. Update the systems that call it.
		</p>
		{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="text" onclick={() => (confirmingAddress = false)}>Keep this address</Button>
			<Button
				variant="danger"
				disabled={busy}
				onclick={() => void newAddress()}
				testid="confirm-new-address"
			>
				Make a new address
			</Button>
		</div>
	{:else}
		<form onsubmit={save} data-testid="start-dialog">
			<p class="mt-2 text-support text-secondary">
				{#if kind === 'request'}
					Starts {workflowName} when something sends a request to its address.
				{:else if kind === 'schedule'}
					Starts {workflowName} on a schedule.
				{:else if kind === 'email'}
					Starts {workflowName} when an email arrives.
				{:else}
					Starts {workflowName} when {t.app ?? 'the app'} reports an event.
				{/if}
			</p>

			<label class="mt-5 block">
				<span class="text-support font-medium">Name</span>
				<input
					class="mt-1.5 h-8 w-full rounded-control border border-hairline bg-white px-2.5 text-support focus:border-border-focus"
					bind:value={name}
					maxlength={100}
					placeholder={KIND_LABEL[kind]}
					data-testid="start-name"
				/>
				<span class="mt-1.5 block text-meta text-muted">Shown on the runs it starts.</span>
			</label>

			{#if kind === 'request'}
				<div class="mt-5">
					<div class="text-support font-medium">Address</div>
					<div class="mt-1.5 flex items-center gap-2">
						<code
							class="block min-w-0 flex-1 truncate rounded-control bg-tint px-2.5 py-1.5 mono text-meta"
							title={t.address ?? ''}
							data-testid="dialog-address"
						>
							{t.address ?? '…'}
						</code>
						{#if t.address}
							<Button variant="secondary" onclick={() => void copyAddress()} testid="copy-address">
								{copied ? 'Copied' : 'Copy'}
							</Button>
						{/if}
					</div>
					<p class="mt-1.5 text-meta text-muted">
						Takes POST, PUT, PATCH, GET and DELETE. What is sent becomes the run’s input.
					</p>
				</div>
				<div class="mt-5">
					<div class="text-support font-medium">Answer the sender</div>
					<div class="mt-1.5">
						<Segmented
							label="Answer the sender"
							options={[
								{ value: 'now', label: 'Right away' },
								{ value: 'result', label: 'With the run’s result' }
							]}
							bind:value={answer}
						/>
					</div>
					<p class="mt-1.5 text-meta text-muted">
						{answer === 'now'
							? 'The sender gets an answer at once, with the run’s id.'
							: 'The sender waits for the run to finish (up to 30 s) and gets what it returns.'}
					</p>
				</div>
				<label class="mt-5 block">
					<span class="text-support font-medium">Run label</span>
					<input
						class="mt-1.5 h-8 w-full rounded-control border border-hairline bg-white px-2.5 mono text-meta focus:border-border-focus"
						bind:value={labelTemplate}
						maxlength={512}
						placeholder={'order-{field:/id}'}
						data-testid="start-run-label-template"
					/>
					<span class="mt-1.5 block text-meta text-muted">
						Optional. Labels each run from the request using <code>{'{field:/path}'}</code> or
						<code>{'{header:name}'}</code>.
					</span>
				</label>
				{#if checkedConnection}
					<p class="mt-4 text-meta text-muted" data-testid="start-checked">
						Requests are checked against a connection’s signing secret; unsigned ones are refused.
					</p>
				{/if}
			{:else if kind === 'schedule'}
				<ScheduleFields bind:expression bind:timezone />
			{/if}

			<div class="mt-5 border-t border-row pt-5">
				<span data-testid="start-one-at-a-time">
					<Switch bind:checked={oneAtATime} label="One run at a time" />
				</span>
				<p class="mt-1 text-meta text-muted">
					{kind === 'schedule'
						? 'A run is skipped while the last one is still going.'
						: 'While a run is going, a new one is refused, not queued.'}
				</p>
			</div>

			<div class="mt-5">
				<RunPermissionsEditor bind:value={permissions} disabled={busy} />
			</div>

			{#if kind === 'request'}
				<div
					class="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-container border border-hairline px-4 py-3"
				>
					<div class="min-w-0">
						<div class="text-support font-medium">New address</div>
						<p class="mt-0.5 text-meta text-muted">
							If the address leaked. The old one stops working at once.
						</p>
					</div>
					<Button variant="danger" onclick={() => (confirmingAddress = true)} testid="new-address">
						New address…
					</Button>
				</div>
			{/if}

			{#if error}<p class="mt-4 text-support text-failed-text" role="alert">{error}</p>{/if}
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="text" onclick={() => (open = false)}>Cancel</Button>
				<Button variant="primary" type="submit" disabled={busy} testid="save-start">Save</Button>
			</div>
		</form>
	{/if}
</Dialog>
