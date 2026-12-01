<script lang="ts">
	// Panel sections for an app step: which app and action, the connection it uses, its values
	// in, and what to do if it fails. Edits apply as they are made.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { core } from '#lib/api/client.js';
	import type { ConnectionSummary } from '#lib/api/types.js';
	import type { FlowGraphView, FlowNode, UiEdit, WasmAgentInfo } from '../types';
	import { ensureAgentCatalogLoaded, getAgentsFromWasm, isWasmLoaded } from '../wasm';
	import ConnectionPicker from './ConnectionPicker.svelte';
	import IfItFails from './IfItFails.svelte';
	import KeyValueEditor from './KeyValueEditor.svelte';
	import PanelMore from './PanelMore.svelte';
	import PanelSection from './PanelSection.svelte';
	import {
		type KvEntry,
		buildExpressionSuggestions,
		toPatchNumber,
		toPatchString
	} from './inspector-helpers';
	import {
		CODE_FIELD_CLASS,
		DURABLE_CHOICES,
		FIELD_CLASS,
		HINT_CLASS,
		LABEL_CLASS,
		createAutoApply,
		dataTypeWords,
		editHasChanges,
		sameRecord
	} from './panel-words';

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

	const detail = $derived(node.detail.kind === 'agent' ? node.detail : null);

	let agents = $state<WasmAgentInfo[]>([]);
	let connections = $state<ConnectionSummary[]>([]);

	let idDraft = $state('');
	let agentIdDraft = $state('');
	let capabilityIdDraft = $state('');
	let connectionDraft = $state('');
	let schemaInputsDraft = $state<Record<string, string>>({});
	let extraInputsDraft = $state<KvEntry[]>([]);
	let timeoutMsDraft = $state('');
	let maxRetriesDraft = $state('');
	let retryDelayMsDraft = $state('');
	let durableDraft = $state<'inherit' | 'true' | 'false'>('inherit');
	let breakpointDraft = $state(false);
	let errorMsg = $state<string | null>(null);
	let lastNodeId = '';
	let lastNodeKey = '';
	let lastCatalogLoaded = false;
	let dirty = false;
	let lastAppliedSig = '';

	const suggestions = $derived(buildExpressionSuggestions(flowGraph, node));

	const selectedAgent = $derived(agents.find((a) => a.id === agentIdDraft) ?? null);
	const selectedCapability = $derived(
		selectedAgent?.capabilities.find((c) => c.id === capabilityIdDraft) ?? null
	);
	const schemaFieldNames = $derived(new Set((selectedCapability?.inputs ?? []).map((f) => f.name)));

	$effect(() => {
		if (isWasmLoaded()) {
			ensureAgentCatalogLoaded()
				.catch(() => undefined)
				.then(() => getAgentsFromWasm())
				.then((list) => {
					agents = list;
				})
				.catch(() => undefined);
		}
		core
			.connections({})
			.then((res) => {
				connections = res.data.content ?? [];
			})
			.catch(() => undefined);
	});

	const auto = createAutoApply(commit);
	onDestroy(() => auto.cancel());

	function splitInputs(
		rawInputs: Record<string, string>,
		capInputs: Array<{ name: string }> | undefined
	) {
		const nextSchema: Record<string, string> = {};
		const nextExtra: KvEntry[] = [];
		const capKeys = new Set((capInputs ?? []).map((f) => f.name));
		for (const f of capInputs ?? []) nextSchema[f.name] = rawInputs[f.name] ?? '';
		for (const [k, v] of Object.entries(rawInputs)) {
			if (capKeys.has(k)) nextSchema[k] = v;
			else nextExtra.push({ key: k, value: v });
		}
		return { nextSchema, nextExtra };
	}

	$effect.pre(() => {
		if (!detail) return;
		const key = `${node.id}::${JSON.stringify(detail)}`;
		const catalogReady = agents.length > 0;
		if (key !== lastNodeKey) {
			const nodeChanged = node.id !== lastNodeId;
			lastNodeKey = key;
			lastNodeId = node.id;
			lastAppliedSig = '';
			if (nodeChanged) {
				auto.cancel();
				dirty = false;
			}
			if (!nodeChanged && untrack(() => dirty)) return;
			lastCatalogLoaded = catalogReady;
			idDraft = node.id;
			agentIdDraft = detail.agentId;
			capabilityIdDraft = detail.capabilityId;
			connectionDraft = detail.connection ?? '';
			timeoutMsDraft = detail.timeoutMs ?? '';
			maxRetriesDraft = detail.maxRetries !== undefined ? String(detail.maxRetries) : '';
			retryDelayMsDraft = detail.retryDelayMs !== undefined ? String(detail.retryDelayMs) : '';
			durableDraft =
				detail.durable === true ? 'true' : detail.durable === false ? 'false' : 'inherit';
			breakpointDraft = detail.breakpoint;
			errorMsg = null;
			const cap = agents
				.find((a) => a.id === detail.agentId)
				?.capabilities.find((c) => c.id === detail.capabilityId);
			const { nextSchema, nextExtra } = splitInputs(detail.inputs ?? {}, cap?.inputs);
			schemaInputsDraft = nextSchema;
			extraInputsDraft = nextExtra;
		} else if (!lastCatalogLoaded && catalogReady) {
			lastCatalogLoaded = true;
			const curAgentId = untrack(() => agentIdDraft);
			const curCapId = untrack(() => capabilityIdDraft);
			const curSchema = untrack(() => schemaInputsDraft);
			const curExtra = untrack(() => extraInputsDraft);
			const cap = agents
				.find((a) => a.id === curAgentId)
				?.capabilities.find((c) => c.id === curCapId);
			if (cap) {
				const capKeys = new Set((cap.inputs ?? []).map((f) => f.name));
				const nextSchema: Record<string, string> = {};
				for (const f of cap.inputs ?? []) nextSchema[f.name] = curSchema[f.name] ?? '';
				const nextExtra: KvEntry[] = [];
				for (const entry of curExtra) {
					const k = entry.key.trim();
					if (k && capKeys.has(k)) {
						if (!nextSchema[k]) nextSchema[k] = entry.value;
					} else {
						nextExtra.push(entry);
					}
				}
				schemaInputsDraft = nextSchema;
				extraInputsDraft = nextExtra;
			}
		}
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

	function handleAgentChange(nextAgentId: string) {
		agentIdDraft = nextAgentId;
		const nextAgent = agents.find((a) => a.id === nextAgentId);
		const firstCap = nextAgent?.capabilities[0];
		capabilityIdDraft = firstCap?.id ?? '';
		const nextSchema: Record<string, string> = {};
		for (const f of firstCap?.inputs ?? []) nextSchema[f.name] = schemaInputsDraft[f.name] ?? '';
		schemaInputsDraft = nextSchema;
		chosen();
	}

	function handleCapabilityChange(nextCapId: string) {
		capabilityIdDraft = nextCapId;
		const nextCap = selectedAgent?.capabilities.find((c) => c.id === nextCapId);
		const nextSchema: Record<string, string> = {};
		for (const f of nextCap?.inputs ?? []) nextSchema[f.name] = schemaInputsDraft[f.name] ?? '';
		schemaInputsDraft = nextSchema;
		chosen();
	}

	function buildEdit(): UiEdit | null {
		if (!detail) return null;
		const mergedInputs: Record<string, string> = {};
		for (const [k, v] of Object.entries(schemaInputsDraft)) {
			if (v.trim() !== '') mergedInputs[k] = v;
		}
		for (const entry of extraInputsDraft) {
			const k = entry.key.trim();
			if (k && entry.value.trim() !== '' && !schemaFieldNames.has(k)) mergedInputs[k] = entry.value;
		}

		const idPatch = toPatchString(node.id, idDraft.trim());
		const connPatch = toPatchString(detail.connection, connectionDraft);
		const timeoutPatch = toPatchString(detail.timeoutMs, timeoutMsDraft);
		const retriesPatch = toPatchNumber(detail.maxRetries, maxRetriesDraft);
		const retryDelayPatch = toPatchNumber(detail.retryDelayMs, retryDelayMsDraft);
		const nextDurable =
			durableDraft === 'true' ? true : durableDraft === 'false' ? false : undefined;

		return {
			op: 'updateAgentStep',
			nodeId: node.id,
			...(idPatch ? { id: idPatch } : {}),
			...(agentIdDraft !== detail.agentId ? { agentId: agentIdDraft } : {}),
			...(capabilityIdDraft !== detail.capabilityId ? { capabilityId: capabilityIdDraft } : {}),
			...(connPatch !== undefined ? { connection: connPatch } : {}),
			...(sameRecord(detail.inputs, mergedInputs) ? {} : { inputs: mergedInputs }),
			...(timeoutPatch !== undefined ? { timeoutMs: timeoutPatch } : {}),
			...(retriesPatch !== undefined ? { maxRetries: retriesPatch } : {}),
			...(retryDelayPatch !== undefined ? { retryDelayMs: retryDelayPatch } : {}),
			...(durableDraft === 'inherit'
				? detail.durable !== undefined
					? { durable: null }
					: {}
				: nextDurable !== detail.durable
					? { durable: nextDurable }
					: {}),
			...(breakpointDraft !== detail.breakpoint ? { breakpoint: breakpointDraft } : {})
		};
	}

	async function commit() {
		dirty = false;
		// The drafts belong to the step they were made for; a step switch may arrive first.
		if (node.id !== lastNodeId) return;
		if (readonly || !detail) return;
		const edit = buildEdit();
		if (!editHasChanges(edit)) return;
		const sig = JSON.stringify(edit);
		if (sig === lastAppliedSig) return;
		lastAppliedSig = sig;
		errorMsg = null;
		const ok = await onApplyEdit(edit);
		if (!ok) errorMsg = 'That change could not be made. Check what was typed.';
	}
</script>

{#if detail}
	<div data-testid="inspector-agent-form">
		<PanelSection title="What it does">
			<div>
				<label for="agent-select" class={LABEL_CLASS}>App</label>
				{#if agents.length > 0}
					<select
						id="agent-select"
						disabled={readonly}
						value={agentIdDraft}
						onchange={(e) => handleAgentChange(e.currentTarget.value)}
						class={FIELD_CLASS}
					>
						{#each agents as a (a.id)}
							<option value={a.id}>{a.name}</option>
						{/each}
					</select>
				{:else}
					<input
						id="agent-select"
						type="text"
						disabled={readonly}
						bind:value={agentIdDraft}
						oninput={typed}
						onblur={settle}
						class={FIELD_CLASS}
					/>
				{/if}
			</div>
			<div>
				<label for="capability-select" class={LABEL_CLASS}>Action</label>
				{#if selectedAgent && selectedAgent.capabilities.length > 0}
					<select
						id="capability-select"
						disabled={readonly}
						value={capabilityIdDraft}
						onchange={(e) => handleCapabilityChange(e.currentTarget.value)}
						class={FIELD_CLASS}
					>
						{#each selectedAgent.capabilities as cap (cap.id)}
							<option value={cap.id}>{cap.name || cap.id}</option>
						{/each}
					</select>
				{:else}
					<input
						id="capability-select"
						type="text"
						disabled={readonly}
						bind:value={capabilityIdDraft}
						oninput={typed}
						onblur={settle}
						class={FIELD_CLASS}
					/>
				{/if}
				{#if selectedCapability?.description}
					<p class={HINT_CLASS}>{selectedCapability.description}</p>
				{/if}
			</div>
		</PanelSection>

		<PanelSection title="What it uses">
			<ConnectionPicker
				id="agent-connection"
				bind:value={connectionDraft}
				{connections}
				{readonly}
				oninput={typed}
				oncommit={chosen}
			/>
		</PanelSection>

		<PanelSection title="Values in">
			{#if selectedCapability && selectedCapability.inputs.length > 0}
				{#each selectedCapability.inputs as field (field.name)}
					<div>
						<label
							for={`cap-input-${field.name}`}
							class="mb-1 flex items-center justify-between text-meta text-secondary"
						>
							<span>
								{field.displayName || field.name}
								{#if field.required}
									<span class="text-failed-text" aria-label="required">*</span>
								{/if}
							</span>
							<span class="text-muted">{dataTypeWords(field.type)}</span>
						</label>
						<input
							id={`cap-input-${field.name}`}
							type="text"
							list="agent-expr-suggestions"
							disabled={readonly}
							placeholder={field.description ?? ''}
							value={schemaInputsDraft[field.name] ?? ''}
							oninput={(e) => {
								schemaInputsDraft = { ...schemaInputsDraft, [field.name]: e.currentTarget.value };
								typed();
							}}
							onblur={settle}
							class={CODE_FIELD_CLASS}
						/>
					</div>
				{/each}
				<datalist id="agent-expr-suggestions">
					{#each suggestions as sym (sym)}
						<option value={sym}></option>
					{/each}
				</datalist>
			{/if}
			<KeyValueEditor
				label={selectedCapability && selectedCapability.inputs.length > 0
					? 'Other values'
					: 'Values'}
				bind:entries={extraInputsDraft}
				{readonly}
				keyPlaceholder="name"
				valuePlaceholder="value"
				{suggestions}
				onchange={typed}
				oncommit={settle}
			/>
		</PanelSection>

		{@render next?.()}

		<IfItFails
			idPrefix="agent"
			bind:retries={maxRetriesDraft}
			bind:retryDelay={retryDelayMsDraft}
			bind:timeLimit={timeoutMsDraft}
			defaultRetries="3"
			{readonly}
			oninput={typed}
			oncommit={settle}
		/>

		{#if errorMsg}
			<p
				role="alert"
				class="mx-4 my-2 rounded-control bg-failed-surface px-2.5 py-1.5 text-meta text-failed-text"
			>
				{errorMsg}
			</p>
		{/if}

		<PanelMore
			breakpoint={breakpointDraft}
			{readonly}
			onBreakpoint={(v: boolean) => {
				breakpointDraft = v;
				chosen();
			}}
			{more}
		>
			<div>
				<label for="agent-durable" class={LABEL_CLASS}>Keep progress if the server restarts</label>
				<select
					id="agent-durable"
					disabled={readonly}
					bind:value={durableDraft}
					onchange={chosen}
					class={FIELD_CLASS}
				>
					{#each DURABLE_CHOICES as c (c.value)}
						<option value={c.value}>{c.label}</option>
					{/each}
				</select>
			</div>
			<div>
				<label for="agent-step-id" class={LABEL_CLASS}>Reference</label>
				<input
					id="agent-step-id"
					type="text"
					disabled={readonly}
					bind:value={idDraft}
					onblur={settle}
					class={CODE_FIELD_CLASS}
				/>
				<p class={HINT_CLASS}>How the code and other steps refer to this step.</p>
			</div>
		</PanelMore>
	</div>
{/if}
