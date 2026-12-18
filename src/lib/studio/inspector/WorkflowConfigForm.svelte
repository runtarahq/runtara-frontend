<script lang="ts">
	// Panel sections for Start (the workflow's settings) and Done (what it returns). Settings
	// apply as they are changed; code-level names live in More.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import Button from '#lib/ui/Button.svelte';
	import type {
		DataType,
		FlowGraphView,
		FlowNode,
		LabelConcurrency,
		SchemaTarget,
		UiEdit
	} from '../types';
	import DurationInput from './DurationInput.svelte';
	import PanelMore from './PanelMore.svelte';
	import PanelSection from './PanelSection.svelte';
	import PanelSwitch from './PanelSwitch.svelte';
	import {
		formatValueLiteralForClojure,
		parseValueFromDraft,
		toPatchNumber,
		toPatchString
	} from './inspector-helpers';
	import {
		ADD_CLASS,
		AREA_CLASS,
		CODE_AREA_CLASS,
		CODE_FIELD_CLASS,
		DATA_TYPE_WORDS,
		FIELD_CLASS,
		HINT_CLASS,
		LABEL_CLASS,
		createAutoApply,
		dataTypeWords,
		editHasChanges,
		lifetimeWords
	} from './panel-words';
	import {
		LABEL_CONCURRENCY_CHOICES,
		RECORD_SWITCHES,
		recordColumns,
		recordsSummary,
		usesRecords,
		type RecordSwitch
	} from './records-words';

	let {
		node,
		flowGraph,
		readonly = false,
		onApplyEdit,
		next,
		more
	}: {
		node: FlowNode;
		flowGraph: FlowGraphView;
		readonly?: boolean;
		onApplyEdit: (edit: UiEdit) => Promise<boolean>;
		next?: Snippet;
		more?: Snippet;
	} = $props();

	const isFinish = $derived(node.detail.kind === 'finish');
	const startDetail = $derived(node.detail.kind === 'start' ? node.detail : null);
	const finishDetail = $derived(node.detail.kind === 'finish' ? node.detail : null);
	const config = $derived(flowGraph.config);
	/** `:max-lifetime` in words; it is set in the code, there is no edit for it. */
	const maxLifetime = $derived(lifetimeWords(config.maxLifetime));

	let nameDraft = $state('');
	let namespaceDraft = $state('');
	let descriptionDraft = $state('');
	let durableDraft = $state(false);
	let carryStateDraft = $state(false);
	let keepLatestDraft = $state(false);
	let labelConcurrencyDraft = $state<LabelConcurrency>('allow');
	let labelRequiredDraft = $state(false);
	let execTimeoutDraft = $state('');
	let rateLimitDraft = $state('');
	let dataParamDraft = $state('');
	let ctxParamDraft = $state('');

	let returnExprDraft = $state('');
	let returnMode = $state<'fields' | 'expr'>('expr');
	let returnFieldsDraft = $state<Array<{ key: string; expr: string }>>([]);

	let varValueDrafts = $state<Record<string, string>>({});
	let addingVariable = $state(false);
	let newVarName = $state('');
	let newVarType = $state<DataType>('string');
	let newVarValue = $state('');

	let addingSchemaTarget = $state<SchemaTarget | null>(null);
	let newFieldName = $state('');
	let newFieldType = $state<DataType>('string');
	let newFieldRequired = $state(true);

	let editingSchema = $state<{
		target: SchemaTarget;
		previousName: string;
		name: string;
		type: DataType;
		required: boolean;
	} | null>(null);

	let errorMsg = $state<string | null>(null);
	let lastSyncKey = '';
	let lastNodeId = '';
	let dirty = false;
	let lastAppliedSig = '';

	const auto = createAutoApply(commit);
	onDestroy(() => auto.flushIfPending());

	function syncDrafts() {
		nameDraft = flowGraph.workflowName;
		namespaceDraft = flowGraph.namespace ?? '';
		descriptionDraft = flowGraph.description ?? '';
		durableDraft = Boolean(config.durable);
		carryStateDraft = Boolean(config.carryStateForward);
		keepLatestDraft = Boolean(config.keepLatestPerLabel);
		labelConcurrencyDraft = config.labelConcurrency ?? 'allow';
		labelRequiredDraft = Boolean(config.labelRequired);
		execTimeoutDraft =
			config.executionTimeoutMs !== undefined ? String(config.executionTimeoutMs) : '';
		rateLimitDraft = String(config.rateLimitBudgetMs ?? 50);
		dataParamDraft = startDetail?.dataParam ?? 'data';
		ctxParamDraft = startDetail?.ctxParam ?? '';
		returnExprDraft = finishDetail?.returnExpr ?? '';
		if (finishDetail?.returnSpec?.kind === 'fields') {
			returnMode = 'fields';
			returnFieldsDraft = finishDetail.returnSpec.fields.map((f) => ({
				key: f.key,
				expr: f.expr
			}));
		} else {
			returnMode = 'expr';
			returnFieldsDraft = [];
		}
		const nextVars: Record<string, string> = {};
		for (const [vKey, vMeta] of Object.entries(config.variables ?? {})) {
			nextVars[vKey] = formatValueLiteralForClojure(vMeta.value);
		}
		varValueDrafts = nextVars;
		errorMsg = null;
	}

	$effect.pre(() => {
		const key = [
			node.id,
			flowGraph.workflowName,
			flowGraph.namespace ?? '',
			flowGraph.description ?? '',
			JSON.stringify(config),
			finishDetail?.returnExpr ?? '',
			startDetail?.dataParam ?? '',
			startDetail?.ctxParam ?? ''
		].join('::');
		if (key === lastSyncKey) return;
		const nodeChanged = node.id !== lastNodeId;
		lastSyncKey = key;
		lastNodeId = node.id;
		lastAppliedSig = '';
		if (nodeChanged) {
			auto.cancel();
			dirty = false;
		}
		if (nodeChanged || !untrack(() => dirty)) untrack(syncDrafts);
	});

	function typed() {
		dirty = true;
		auto.schedule();
	}
	function settle() {
		void auto.flush();
	}
	function chosen() {
		dirty = true;
		void auto.flush();
	}

	function buildEdit(): UiEdit | null {
		if (isFinish) {
			return finishDetail && returnExprDraft !== finishDetail.returnExpr
				? { op: 'updateReturnExpr', exprSource: returnExprDraft }
				: null;
		}
		const descPatch = toPatchString(flowGraph.description, descriptionDraft);
		const execTimeoutPatch = toPatchNumber(config.executionTimeoutMs, execTimeoutDraft);
		const ctxPatch = toPatchString(startDetail?.ctxParam, ctxParamDraft);
		const rateRaw = rateLimitDraft.trim();
		const rateNum = rateRaw !== '' ? Number(rateRaw) : NaN;
		const rateChanged =
			rateRaw !== '' && Number.isFinite(rateNum) && rateNum !== config.rateLimitBudgetMs;
		return {
			op: 'updateWorkflowConfig',
			...(nameDraft.trim() && nameDraft !== flowGraph.workflowName ? { name: nameDraft } : {}),
			...(namespaceDraft.trim() && namespaceDraft !== (flowGraph.namespace ?? '')
				? { namespace: namespaceDraft }
				: {}),
			...(descPatch !== undefined ? { description: descPatch } : {}),
			...(durableDraft !== Boolean(config.durable) ? { durable: durableDraft } : {}),
			// A record setting turned back to its default leaves the source (null), not `false`.
			...(carryStateDraft !== Boolean(config.carryStateForward)
				? { carryStateForward: carryStateDraft || null }
				: {}),
			...(keepLatestDraft !== Boolean(config.keepLatestPerLabel)
				? { keepLatestPerLabel: keepLatestDraft || null }
				: {}),
			...(labelConcurrencyDraft !== (config.labelConcurrency ?? 'allow')
				? { labelConcurrency: labelConcurrencyDraft === 'allow' ? null : labelConcurrencyDraft }
				: {}),
			...(labelRequiredDraft !== Boolean(config.labelRequired)
				? { labelRequired: labelRequiredDraft || null }
				: {}),
			...(execTimeoutPatch !== undefined ? { executionTimeoutMs: execTimeoutPatch } : {}),
			...(rateChanged ? { rateLimitBudgetMs: rateNum } : {}),
			...(startDetail && dataParamDraft.trim() && dataParamDraft !== startDetail.dataParam
				? { dataParam: dataParamDraft }
				: {}),
			...(ctxPatch !== undefined ? { ctxParam: ctxPatch } : {})
		};
	}

	async function commit() {
		dirty = false;
		// The drafts belong to the step they were made for; a step switch may arrive first.
		if (node.id !== lastNodeId) return;
		if (readonly) return;
		const edit = buildEdit();
		if (!editHasChanges(edit)) return;
		const sig = JSON.stringify(edit);
		if (sig === lastAppliedSig) return;
		lastAppliedSig = sig;
		errorMsg = null;
		const ok = await onApplyEdit(edit);
		if (!ok) {
			errorMsg = isFinish
				? 'That return value could not be used. Check what was typed.'
				: 'That setting could not be changed.';
		}
	}

	async function applyReturnFields() {
		if (readonly || !isFinish) return;
		const cleaned = returnFieldsDraft
			.map((f) => ({ key: f.key.trim(), expr: f.expr.trim() || 'nil' }))
			.filter((f) => f.key.length > 0);
		errorMsg = null;
		const ok = await onApplyEdit({
			op: 'updateReturnExpr',
			returnSpec: { kind: 'fields', fields: cleaned }
		});
		if (!ok) errorMsg = 'That return map could not be saved. Check the field expressions.';
	}

	async function commitVariable(vKey: string) {
		if (readonly || node.id !== lastNodeId) return;
		const vMeta = config.variables?.[vKey];
		const draft = varValueDrafts[vKey];
		if (!vMeta || draft === undefined || draft === formatValueLiteralForClojure(vMeta.value)) {
			return;
		}
		const ok = await onApplyEdit({
			op: 'upsertVariable',
			name: vKey,
			previousName: vKey,
			variable: {
				type: vMeta.type,
				value: parseValueFromDraft(draft, vMeta.type),
				description: vMeta.description ?? null
			}
		});
		if (!ok) errorMsg = `Could not change ${vKey}.`;
	}

	async function handleAddVariable() {
		if (readonly) return;
		const trimmed = newVarName.trim();
		if (!trimmed) {
			errorMsg = 'Give the setting a name.';
			return;
		}
		errorMsg = null;
		const ok = await onApplyEdit({
			op: 'upsertVariable',
			name: trimmed,
			variable: {
				type: newVarType,
				value: parseValueFromDraft(newVarValue, newVarType),
				description: null
			}
		});
		if (ok) {
			addingVariable = false;
			newVarName = '';
			newVarValue = '';
		} else {
			errorMsg = `Could not add ${trimmed}.`;
		}
	}

	async function handleAddSchemaField() {
		if (readonly || !addingSchemaTarget) return;
		const trimmed = newFieldName.trim();
		if (!trimmed) {
			errorMsg = 'Give the field a name.';
			return;
		}
		errorMsg = null;
		const ok = await onApplyEdit({
			op: 'upsertSchemaField',
			target: addingSchemaTarget,
			fieldName: trimmed,
			field: { type: newFieldType, required: newFieldRequired }
		});
		if (ok) {
			addingSchemaTarget = null;
			newFieldName = '';
		} else {
			errorMsg = `Could not add ${trimmed}.`;
		}
	}

	async function handleSaveEditedSchemaField() {
		if (readonly || !editingSchema) return;
		const trimmed = editingSchema.name.trim();
		if (!trimmed) {
			errorMsg = 'Give the field a name.';
			return;
		}
		errorMsg = null;
		const ok = await onApplyEdit({
			op: 'upsertSchemaField',
			target: editingSchema.target,
			fieldName: trimmed,
			previousName: editingSchema.previousName,
			field: { type: editingSchema.type, required: editingSchema.required }
		});
		if (ok) {
			editingSchema = null;
		} else {
			errorMsg = `Could not update ${trimmed}.`;
		}
	}

	function schemaEntries(
		map?: Record<string, unknown>
	): Array<{ name: string; type: string; required: boolean }> {
		return Object.entries(map ?? {}).map(([name, raw]) => {
			const rec =
				raw && typeof raw === 'object' && !Array.isArray(raw)
					? (raw as Record<string, unknown>)
					: {};
			return {
				name,
				type: typeof rec.type === 'string' ? rec.type : '',
				required: Boolean(rec.required)
			};
		});
	}

	// Records (spec 16): open when the workflow uses them, else one quiet line.
	let recordsOpen = $state(untrack(() => usesRecords(config)));
	const columns = $derived(recordColumns(config.state));
	function switchValue(key: RecordSwitch): boolean {
		if (key === 'labelRequired') return labelRequiredDraft;
		if (key === 'carryStateForward') return carryStateDraft;
		return keepLatestDraft;
	}
	function setSwitch(key: RecordSwitch, on: boolean) {
		if (key === 'labelRequired') labelRequiredDraft = on;
		else if (key === 'carryStateForward') carryStateDraft = on;
		else keepLatestDraft = on;
		chosen();
	}

	const SCHEMA_WORDS: Record<SchemaTarget, { title: string; empty: string; add: string }> = {
		inputs: {
			title: 'Values in',
			empty: 'It starts without inputs.',
			add: '+ Add an input'
		},
		outputs: {
			title: 'What it returns',
			empty: 'No fields declared.',
			add: '+ Add a field'
		},
		state: {
			title: 'Values it remembers',
			empty: 'Nothing declared.',
			add: '+ Add a remembered value'
		}
	};
</script>

{#snippet schemaList(target: SchemaTarget)}
	{@const words = SCHEMA_WORDS[target]}
	{@const fields = schemaEntries(config[target])}
	<div class="space-y-1.5" data-schema-target={target}>
		{#if fields.length === 0}
			<p class="text-meta text-muted">{words.empty}</p>
		{/if}
		{#each fields as field (field.name)}
			{#if editingSchema && editingSchema.target === target && editingSchema.previousName === field.name}
				<div
					class="space-y-1.5 rounded-control border border-hairline bg-tint p-2"
					data-testid="edit-schema-field-form"
				>
					<div class="flex gap-1.5">
						<input
							type="text"
							aria-label="Edit field name"
							bind:value={editingSchema.name}
							class="{FIELD_CLASS} flex-1"
							data-testid="edit-schema-field-name"
						/>
						<select
							aria-label="Edit field type"
							bind:value={editingSchema.type}
							class="h-8 w-36 rounded-control border border-line bg-white px-2 text-support"
							data-testid="edit-schema-field-type"
						>
							{#each Object.entries(DATA_TYPE_WORDS) as [value, w] (value)}
								<option {value}>{w}</option>
							{/each}
						</select>
					</div>
					<label class="inline-flex items-center gap-1.5 text-meta text-secondary">
						<input
							type="checkbox"
							bind:checked={editingSchema.required}
							data-testid="edit-schema-field-required"
						/>
						<span>Required</span>
					</label>
					<div class="flex gap-2">
						<Button
							type="button"
							variant="secondary"
							onclick={() => void handleSaveEditedSchemaField()}
							testid="save-schema-field"
						>
							Save
						</Button>
						<Button type="button" variant="text" onclick={() => (editingSchema = null)}>
							Cancel
						</Button>
					</div>
				</div>
			{:else}
				<div class="flex items-center justify-between gap-2 text-support">
					<span class="min-w-0 truncate text-ink">{field.name}</span>
					<span class="flex items-center gap-2 text-secondary">
						{dataTypeWords(field.type)}{field.required ? '' : ' · optional'}
						{#if !readonly}
							<button
								type="button"
								aria-label={`Edit ${field.name}`}
								class="text-meta text-muted hover:text-ink"
								data-testid={`edit-schema-field-${field.name}`}
								onclick={() => {
									addingSchemaTarget = null;
									editingSchema = {
										target,
										previousName: field.name,
										name: field.name,
										type: (field.type as DataType) || 'string',
										required: field.required
									};
								}}
							>
								Edit
							</button>
							<button
								type="button"
								aria-label={`Remove ${field.name}`}
								class="text-muted hover:text-failed-text"
								onclick={() =>
									void onApplyEdit({ op: 'deleteSchemaField', target, fieldName: field.name })}
							>
								×
							</button>
						{/if}
					</span>
				</div>
			{/if}
		{/each}
		{#if !readonly}
			{#if addingSchemaTarget === target}
				<div class="space-y-1.5 rounded-control border border-hairline bg-tint p-2">
					<div class="flex gap-1.5">
						<input
							type="text"
							aria-label="New field name"
							placeholder="name"
							bind:value={newFieldName}
							class="{FIELD_CLASS} flex-1"
						/>
						<select
							aria-label="New field type"
							bind:value={newFieldType}
							class="h-8 w-36 rounded-control border border-line bg-white px-2 text-support"
						>
							{#each Object.entries(DATA_TYPE_WORDS) as [value, w] (value)}
								<option {value}>{w}</option>
							{/each}
						</select>
					</div>
					<label class="inline-flex items-center gap-1.5 text-meta text-secondary">
						<input type="checkbox" bind:checked={newFieldRequired} />
						<span>Required</span>
					</label>
					<div class="flex gap-2">
						<Button type="button" variant="secondary" onclick={handleAddSchemaField}>Add</Button>
						<Button type="button" variant="text" onclick={() => (addingSchemaTarget = null)}>
							Cancel
						</Button>
					</div>
				</div>
			{:else}
				<button
					type="button"
					class={ADD_CLASS}
					onclick={() => {
						addingSchemaTarget = target;
						newFieldName = '';
					}}
				>
					{words.add}
				</button>
			{/if}
		{/if}
	</div>
{/snippet}

{#if isFinish && finishDetail}
	<div data-testid="inspector-finish-form">
		<PanelSection title="What it returns">
			<div class="flex items-center justify-between gap-2">
				<span class={LABEL_CLASS}>What the workflow returns</span>
				{#if !readonly}
					<button
						type="button"
						class="text-meta text-link hover:text-link-hover"
						data-testid="finish-toggle-mode"
						onclick={() => {
							if (returnMode === 'fields') {
								returnMode = 'expr';
							} else {
								if (returnFieldsDraft.length === 0) {
									returnFieldsDraft = [{ key: 'result', expr: returnExprDraft || 'nil' }];
								}
								returnMode = 'fields';
							}
						}}
					>
						{returnMode === 'fields' ? 'Edit as expression' : 'Edit as fields'}
					</button>
				{/if}
			</div>
			{#if returnMode === 'fields'}
				<div class="space-y-1.5" data-testid="finish-return-fields">
					{#each returnFieldsDraft as row, idx (idx)}
						<div class="flex items-center gap-1.5" data-testid="finish-return-field-row">
							<input
								type="text"
								aria-label="Return field name"
								placeholder="field"
								disabled={readonly}
								bind:value={row.key}
								onblur={() => void applyReturnFields()}
								data-testid="finish-return-key"
								class="{FIELD_CLASS} w-28"
							/>
							<input
								type="text"
								aria-label="Return field value"
								placeholder="value or expression"
								disabled={readonly}
								bind:value={row.expr}
								onblur={() => void applyReturnFields()}
								data-testid="finish-return-val"
								class="{CODE_FIELD_CLASS} flex-1"
							/>
							{#if !readonly}
								<button
									type="button"
									aria-label="Remove return field"
									class="text-muted hover:text-failed-text"
									onclick={() => {
										returnFieldsDraft = returnFieldsDraft.filter((_, i) => i !== idx);
										void applyReturnFields();
									}}
								>
									×
								</button>
							{/if}
						</div>
					{/each}
					{#if !readonly}
						<button
							type="button"
							class={ADD_CLASS}
							data-testid="finish-return-add"
							onclick={() => {
								returnFieldsDraft = [...returnFieldsDraft, { key: '', expr: '' }];
							}}
						>
							+ Add return field
						</button>
					{/if}
				</div>
			{:else}
				<div>
					<textarea
						id="finish-return-expr"
						aria-label="What the workflow returns"
						rows={4}
						disabled={readonly}
						bind:value={returnExprDraft}
						oninput={typed}
						onblur={settle}
						class={CODE_AREA_CLASS}></textarea>
				</div>
			{/if}
			{#if errorMsg}
				<p
					role="alert"
					class="rounded-control bg-failed-surface px-2.5 py-1.5 text-meta text-failed-text"
				>
					{errorMsg}
				</p>
			{/if}
		</PanelSection>
		<PanelMore {readonly} {more} />
	</div>
{:else}
	<div data-testid="inspector-workflow-settings">
		<PanelSection title="What it does">
			<div>
				<label for="wf-name" class={LABEL_CLASS}>Name</label>
				<input
					id="wf-name"
					type="text"
					disabled={readonly}
					bind:value={nameDraft}
					oninput={typed}
					onblur={settle}
					class={FIELD_CLASS}
				/>
			</div>
			<div>
				<label for="wf-description" class={LABEL_CLASS}>Description</label>
				<textarea
					id="wf-description"
					rows={2}
					disabled={readonly}
					bind:value={descriptionDraft}
					oninput={typed}
					onblur={settle}
					class={AREA_CLASS}></textarea>
			</div>
		</PanelSection>

		<PanelSection title={SCHEMA_WORDS.inputs.title}>
			{@render schemaList('inputs')}
		</PanelSection>

		<PanelSection title={SCHEMA_WORDS.outputs.title}>
			{@render schemaList('outputs')}
		</PanelSection>

		{@render next?.()}

		<PanelSection
			title="Records"
			collapsible
			bind:open={recordsOpen}
			summary={recordsSummary(config)}
			testid="inspector-records"
		>
			<p class="text-meta text-muted" data-testid="records-publish-note">
				Changes apply when you publish.
			</p>
			<fieldset class="space-y-1.5" data-testid="label-concurrency">
				<legend class="mb-1.5 text-meta text-secondary">
					When a run starts for a label that already has a run in progress
				</legend>
				{#each LABEL_CONCURRENCY_CHOICES as choice (choice.value)}
					{@const picked = labelConcurrencyDraft === choice.value}
					<label
						class="block cursor-pointer rounded-control border px-3 py-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-border-focus {picked
							? 'border-ink bg-white'
							: 'border-hairline bg-white hover:border-line'} {readonly
							? 'cursor-default opacity-70'
							: ''}"
						data-choice={choice.value}
						data-picked={picked}
					>
						<input
							type="radio"
							name="label-concurrency-{node.id}"
							value={choice.value}
							class="sr-only"
							checked={picked}
							disabled={readonly}
							onchange={() => {
								labelConcurrencyDraft = choice.value;
								chosen();
							}}
						/>
						<span class="flex items-center gap-2 text-support font-medium text-ink">
							<span
								class="flex size-3.5 shrink-0 items-center justify-center rounded-full border {picked
									? 'border-ink'
									: 'border-line'}"
								aria-hidden="true"
							>
								{#if picked}<span class="size-1.75 rounded-full bg-ink"></span>{/if}
							</span>
							{choice.name}
						</span>
						<span class="mt-0.5 block pl-5.5 text-meta text-secondary">{choice.says}</span>
						<span class="mt-0.5 block pl-5.5 text-meta text-muted">Typical: {choice.typical}</span>
					</label>
				{/each}
			</fieldset>
			{#each RECORD_SWITCHES as sw (sw.key)}
				<PanelSwitch
					checked={switchValue(sw.key)}
					label={sw.label}
					hint={sw.says}
					disabled={readonly}
					onchange={(v: boolean) => setSwitch(sw.key, v)}
				/>
			{/each}
			<div class="space-y-1 border-t border-hairline pt-2.5" data-testid="record-columns">
				<p class="text-meta text-secondary">Columns of the Records table</p>
				<div class="flex items-baseline justify-between gap-3 text-support">
					<span class="text-ink">Label</span>
					<span class="text-right text-meta text-muted">first; opens the record</span>
				</div>
				{#each columns as col (col.name)}
					<div
						class="flex items-baseline justify-between gap-3 text-support"
						data-column={col.name}
					>
						<span class="min-w-0 truncate text-ink">{col.label}</span>
						<span class="text-right text-meta text-muted">{col.shows}</span>
					</div>
				{/each}
				{#if columns.length === 0}
					<p class="text-meta text-muted">
						This workflow hasn't said which fields its runs save, so the table shows each label and
						its status. Name them under More, in Values it remembers.
					</p>
				{/if}
			</div>
		</PanelSection>

		<PanelSection title="If it fails">
			<DurationInput
				id="wf-exec-timeout"
				label="Time limit for a run"
				placeholder="none"
				bind:value={execTimeoutDraft}
				{readonly}
				oninput={typed}
				oncommit={settle}
			/>
			{#if maxLifetime}
				<div data-testid="wf-max-lifetime">
					<p class={LABEL_CLASS}>Longest a run may live</p>
					<p class="text-support text-ink">{maxLifetime}, waits included</p>
					<p class={HINT_CLASS}>A run still going after that stops. Change it in the code.</p>
				</div>
			{/if}
		</PanelSection>

		{#if errorMsg}
			<p
				role="alert"
				class="mx-4 my-2 rounded-control bg-failed-surface px-2.5 py-1.5 text-meta text-failed-text"
			>
				{errorMsg}
			</p>
		{/if}

		<PanelMore {readonly} {more}>
			<PanelSwitch
				checked={durableDraft}
				label="Keep progress if the server restarts"
				disabled={readonly}
				onchange={(v: boolean) => {
					durableDraft = v;
					chosen();
				}}
			/>

			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-meta text-secondary">Settings</span>
					{#if !readonly}
						<button
							type="button"
							class={ADD_CLASS}
							onclick={() => (addingVariable = !addingVariable)}
						>
							{addingVariable ? 'Cancel' : '+ Add a setting'}
						</button>
					{/if}
				</div>
				{#each Object.entries(config.variables ?? {}) as [varKey, varMeta] (varKey)}
					<div class="flex items-end gap-1.5">
						<div class="min-w-0 flex-1">
							<label
								for={`var-input-${varKey}`}
								class="mb-1 flex items-center justify-between text-meta text-secondary"
							>
								<span class="text-ink">{varKey}</span>
								<span class="text-muted">{dataTypeWords(varMeta.type)}</span>
							</label>
							<input
								id={`var-input-${varKey}`}
								type="text"
								disabled={readonly}
								value={varValueDrafts[varKey] ?? ''}
								oninput={(e) => {
									varValueDrafts = { ...varValueDrafts, [varKey]: e.currentTarget.value };
								}}
								onblur={() => void commitVariable(varKey)}
								class={FIELD_CLASS}
							/>
						</div>
						{#if !readonly}
							<button
								type="button"
								aria-label={`Remove setting ${varKey}`}
								class="flex size-8 shrink-0 items-center justify-center text-support text-muted hover:text-failed-text"
								onclick={() => void onApplyEdit({ op: 'deleteVariable', name: varKey })}
							>
								×
							</button>
						{/if}
					</div>
				{/each}
				{#if addingVariable}
					<div class="space-y-1.5 rounded-control border border-hairline bg-tint p-2">
						<div class="grid grid-cols-2 gap-1.5">
							<div>
								<label for="new-var-name" class={LABEL_CLASS}>Setting name</label>
								<input id="new-var-name" type="text" bind:value={newVarName} class={FIELD_CLASS} />
							</div>
							<div>
								<label for="new-var-type" class={LABEL_CLASS}>Kind of value</label>
								<select id="new-var-type" bind:value={newVarType} class={FIELD_CLASS}>
									{#each Object.entries(DATA_TYPE_WORDS) as [value, w] (value)}
										<option {value}>{w}</option>
									{/each}
								</select>
							</div>
						</div>
						<div>
							<label for="new-var-value" class={LABEL_CLASS}>Value</label>
							<input id="new-var-value" type="text" bind:value={newVarValue} class={FIELD_CLASS} />
						</div>
						<Button type="button" variant="secondary" onclick={handleAddVariable}>
							Add setting
						</Button>
					</div>
				{/if}
			</div>

			<div class="space-y-1.5">
				<span class="text-meta text-secondary">{SCHEMA_WORDS.state.title}</span>
				{@render schemaList('state')}
			</div>

			<DurationInput
				id="wf-rate-limit"
				label="Longest wait when an app is busy"
				bind:value={rateLimitDraft}
				{readonly}
				oninput={typed}
				oncommit={settle}
			/>

			<div class="space-y-2 border-t border-hairline pt-2">
				<p class="text-meta text-muted">In the code</p>
				<div>
					<label for="wf-namespace" class={LABEL_CLASS}>Name in the code</label>
					<input
						id="wf-namespace"
						type="text"
						disabled={readonly}
						bind:value={namespaceDraft}
						onblur={settle}
						class={CODE_FIELD_CLASS}
					/>
				</div>
				<div class="grid grid-cols-2 gap-2">
					<div>
						<label for="wf-data-param" class={LABEL_CLASS}>Inputs are called</label>
						<input
							id="wf-data-param"
							type="text"
							disabled={readonly}
							bind:value={dataParamDraft}
							onblur={settle}
							class={CODE_FIELD_CLASS}
						/>
					</div>
					<div>
						<label for="wf-ctx-param" class={LABEL_CLASS}>Run details are called</label>
						<input
							id="wf-ctx-param"
							type="text"
							disabled={readonly}
							placeholder="not used"
							bind:value={ctxParamDraft}
							onblur={settle}
							class={CODE_FIELD_CLASS}
						/>
					</div>
				</div>
				<p class={HINT_CLASS}>Renaming these changes the code that uses them.</p>
			</div>
		</PanelMore>
	</div>
{/if}
