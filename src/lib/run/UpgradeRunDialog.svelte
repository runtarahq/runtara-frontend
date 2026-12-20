<script lang="ts">
	import { untrack } from 'svelte';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { UpgradeApplied, UpgradeCheck, UpgradeDecision } from '#lib/api/types.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import Status from '#lib/ui/Status.svelte';

	let {
		open = $bindable(false),
		runId,
		currentVersion = null,
		targetVersion,
		workflowName,
		onupgraded
	}: {
		open: boolean;
		runId: string;
		currentVersion?: number | null;
		targetVersion: number;
		workflowName?: string;
		onupgraded?: (applied: UpgradeApplied) => void;
	} = $props();

	let checking = $state(false);
	let upgrading = $state(false);
	let check = $state<UpgradeCheck | null>(null);
	let error = $state<string | null>(null);
	let decisions = $state<Record<string, UpgradeDecision>>({});
	let mapSelection = $state<Record<string, string>>({});
	let checkSeq = 0;

	const canUpgrade = $derived(
		Boolean(
			check && (check.verdict === 'pass' || check.verdict === 'warn') && !checking && !upgrading
		)
	);

	async function runCheck(withDecisions: Record<string, UpgradeDecision> = {}) {
		const seq = ++checkSeq;
		checking = true;
		error = null;
		try {
			const res = await core.checkInstanceUpgrade(runId, {
				version: targetVersion,
				...(Object.keys(withDecisions).length > 0 ? { decisions: withDecisions } : {})
			});
			if (seq !== checkSeq) return;
			check = res;
			// Initialize default map selections for any needed decision
			const nextMaps = { ...mapSelection };
			for (const d of res.decisions ?? []) {
				if (!nextMaps[d.key] && d.mapFrom?.length) {
					nextMaps[d.key] = d.mapFrom[0].key;
				}
			}
			mapSelection = nextMaps;
		} catch (err) {
			if (seq !== checkSeq) return;
			check = null;
			error =
				err instanceof ApiRequestError
					? err.message
					: 'Compatibility could not be checked right now.';
		} finally {
			if (seq === checkSeq) checking = false;
		}
	}

	$effect(() => {
		if (!open) {
			check = null;
			error = null;
			decisions = {};
			mapSelection = {};
			return;
		}
		void runId;
		void targetVersion;
		untrack(() => {
			decisions = {};
			mapSelection = {};
			void runCheck();
		});
	});

	function setDecision(key: string, action: 'run' | 'skip' | 'map' | 'stay') {
		if (action === 'stay') {
			const next = { ...decisions };
			delete next[key];
			decisions = next;
			return;
		}
		if (action === 'map') {
			const from =
				mapSelection[key] ?? check?.decisions.find((d) => d.key === key)?.mapFrom?.[0]?.key ?? '';
			if (from) {
				decisions = { ...decisions, [key]: { action: 'map', from } };
			}
			return;
		}
		decisions = { ...decisions, [key]: { action } };
	}

	async function applyUpgrade() {
		if (!check || !canUpgrade) return;
		upgrading = true;
		error = null;
		try {
			const applied = await core.upgradeInstance(runId, {
				fingerprint: check.fingerprint,
				version: targetVersion,
				...(Object.keys(decisions).length > 0 ? { decisions } : {})
			});
			open = false;
			onupgraded?.(applied);
		} catch (err) {
			error =
				err instanceof ApiRequestError
					? err.message
					: 'The run could not be upgraded. Re-check compatibility and try again.';
		} finally {
			upgrading = false;
		}
	}
</script>

<Dialog
	bind:open
	title="Upgrade run to v{targetVersion}"
	width={520}
	onclose={() => {
		if (!upgrading) {
			error = null;
		}
	}}
>
	<div class="mt-4 space-y-4 text-support" data-testid="upgrade-run-dialog">
		<p class="text-secondary">
			{#if workflowName}
				Move this paused run of <span class="font-medium text-ink">{workflowName}</span>
			{:else}
				Move this paused run
			{/if}
			{#if currentVersion !== null}
				from <span class="font-medium text-ink">v{currentVersion}</span>
			{/if}
			to <span class="font-medium text-ink">v{targetVersion}</span>.
		</p>

		{#if checking && !check}
			<div class="rounded-control bg-tint px-3.5 py-3 text-secondary" role="status">
				Checking compatibility with v{targetVersion}…
			</div>
		{:else if check}
			<div
				class="space-y-2 rounded-control bg-tint px-3.5 py-3"
				data-testid="upgrade-check-summary"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					{#if check.verdict === 'pass'}
						<Status tone="ok" text="Compatible with v{targetVersion}" emphasis="medium" />
					{:else if check.verdict === 'warn'}
						<Status tone="waiting" text="Compatible with warnings" emphasis="medium" />
					{:else if check.verdict === 'decision'}
						<Status tone="waiting" text="Needs a decision before upgrading" emphasis="medium" />
					{:else}
						<Status tone="failed" text="Incompatible with v{targetVersion}" emphasis="medium" />
					{/if}
					{#if check.paused}
						<span class="text-meta text-muted">Stays paused after upgrade</span>
					{/if}
				</div>

				{#if check.target?.steps?.length}
					<p class="text-meta text-secondary">
						Preserved checkpoints and steps on v{targetVersion}:
						<span class="text-ink">{check.target.steps.join(', ')}</span>
					</p>
				{/if}

				{#if check.reasons.length > 0}
					<ul
						class="list-disc space-y-1 pl-4 text-meta text-secondary"
						data-testid="upgrade-reasons"
					>
						{#each check.reasons as reason, i (i)}
							<li>{reason}</li>
						{/each}
					</ul>
				{/if}

				{#if check.orphaned.length > 0}
					<div class="pt-1 text-meta text-secondary" data-testid="upgrade-orphaned">
						<div class="font-medium text-ink">
							Steps from v{currentVersion ?? '?'} not in v{targetVersion}:
						</div>
						<ul class="mt-1 list-disc space-y-0.5 pl-4">
							{#each check.orphaned as rec (rec.key)}
								<li>{rec.stepName || rec.stepId || rec.key} (v{rec.version})</li>
							{/each}
						</ul>
					</div>
				{/if}
			</div>

			{#if check.verdict === 'decision' && check.decisions.length > 0}
				<div class="space-y-3" data-testid="upgrade-decisions">
					{#each check.decisions as d (d.key)}
						{@const chosenAction = decisions[d.key]?.action ?? 'stay'}
						<div class="space-y-2 rounded-container border border-hairline bg-white p-3">
							<div class="flex items-baseline justify-between gap-2">
								<span class="font-medium text-ink">{d.stepName || d.stepId}</span>
								<span class="mono text-2xs text-muted">{d.capability}</span>
							</div>
							<div class="flex flex-col gap-1.5 text-meta">
								{#each d.choices as choice (choice)}
									<label class="flex items-center gap-2">
										<input
											type="radio"
											name="upgrade-decision-{d.key}"
											value={choice}
											checked={chosenAction === choice}
											onchange={() => setDecision(d.key, choice)}
										/>
										<span>
											{choice === 'run'
												? 'Run this step'
												: choice === 'skip'
													? 'Skip this step'
													: choice === 'map'
														? 'Reuse result from an earlier step'
														: 'Stay on current version'}
										</span>
									</label>
								{/each}
							</div>
							{#if chosenAction === 'map' && d.mapFrom?.length}
								<select
									class="h-8 w-full rounded-control border border-hairline bg-white px-2.5 text-meta"
									value={mapSelection[d.key] ?? d.mapFrom[0].key}
									onchange={(e) => {
										const from = e.currentTarget.value;
										mapSelection = { ...mapSelection, [d.key]: from };
										decisions = { ...decisions, [d.key]: { action: 'map', from } };
									}}
								>
									{#each d.mapFrom as src (src.key)}
										<option value={src.key}>
											{src.stepName || src.stepId || src.key} (v{src.version})
										</option>
									{/each}
								</select>
							{/if}
						</div>
					{/each}
					<div class="flex justify-end">
						<Button
							variant="secondary"
							disabled={checking}
							onclick={() => void runCheck(decisions)}
							testid="upgrade-recheck"
						>
							{checking ? 'Checking…' : 'Re-check compatibility'}
						</Button>
					</div>
				</div>
			{/if}
		{/if}

		{#if error}
			<p class="text-support text-failed-text" role="alert" data-testid="upgrade-run-error">
				{error}
			</p>
		{/if}

		<div class="flex items-center justify-end gap-2 border-t border-row pt-3">
			<Button variant="text" disabled={upgrading} onclick={() => (open = false)}>Cancel</Button>
			{#if error && !check}
				<Button
					variant="secondary"
					disabled={checking}
					onclick={() => void runCheck(decisions)}
					testid="upgrade-retry-check"
				>
					Re-check
				</Button>
			{/if}
			<Button
				variant="primary"
				disabled={!canUpgrade}
				onclick={() => void applyUpgrade()}
				testid="confirm-upgrade-run"
			>
				{upgrading ? 'Upgrading…' : 'Upgrade run'}
			</Button>
		</div>
	</div>
</Dialog>
