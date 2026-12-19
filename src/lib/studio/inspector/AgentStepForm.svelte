<script lang="ts">
	// Panel sections for an app step: which app and action, the connection it uses, its values
	// in, and what to do if it fails. Edits apply as they are made.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { core } from '#lib/api/client.js';
	import { stepIdProblem } from '#lib/domain/step-id.js';
	import type {
		CapabilitySummary,
		CatalogAgentSummary,
		ConnectionSummary,
		ConnectionType
	} from '#lib/api/types.js';
	import { capabilityInfo, loadCapabilities } from '../catalog';
	import type { FlowGraphView, FlowNode, UiEdit, WasmCapabilityInfo } from '../types';
	import { getCapabilitySchemaFromWasm } from '../wasm';
	import ConnectionPicker from './ConnectionPicker.svelte';
	import { stepConnectionChoice } from './connection-match';
	import IfItFails from './IfItFails.svelte';
	import KeyValueEditor from './KeyValueEditor.svelte';
	import PanelMore from './PanelMore.svelte';
	import PanelSection from './PanelSection.svelte';
	import {
		type KvEntry,
		buildExpressionSuggestions,
		normalizeStringInputExpr,
		toPatchNumber,
		toPatchString
	} from './inspector-helpers';
	import {
		CODE_FIELD_CLASS,
		DURABLE_CHOICES,
		FIELD_CLASS,
		HINT_CLASS,
		LABEL_CLASS,
		actionWords,
		connectionTypesWords,
		createAutoApply,
		dataTypeWords,
		editHasChanges,
		fieldWords,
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

	/** Apps and the chosen app's actions: the catalog's summaries, a page at a time. */
	let apps = $state.raw<CatalogAgentSummary[]>([]);
	let appsCursor = $state<string | null>(null);
	let actions = $state.raw<CapabilitySummary[]>([]);
	let actionsFor = $state('');
	let actionsCursor = $state<string | null>(null);
	/** The chosen action's schema, loaded into the validator when first needed. */
	let selectedCapability = $state.raw<WasmCapabilityInfo | null>(null);
	/** `agent/capability` the loaded schema is of. */
	let selectedKey = $state('');
	let connections = $state<ConnectionSummary[]>([]);
	let knownConnectionTypes = $state.raw<ConnectionType[]>([]);

	let idDraft = $state('');
	/** A changed reference that can't be a step id: said under the field, never applied. */
	const idProblem = $derived(
		idDraft.trim() && idDraft.trim() !== node.id ? stepIdProblem(idDraft.trim()) : null
	);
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

	/** The loaded schema when it is the chosen action's. */
	const currentCapability = $derived(
		selectedKey === `${agentIdDraft}/${capabilityIdDraft}` ? selectedCapability : null
	);
	/** The chosen action as the catalog lists it: its summary and the connections it takes. */
	const chosenAction = $derived(
		actionsFor === agentIdDraft ? (actions.find((c) => c.id === capabilityIdDraft) ?? null) : null
	);
	/** The chosen action as the server described it: its words for people (`summary`). */
	const answered = $derived(capabilityInfo(agentIdDraft, capabilityIdDraft));
	/** What the action does, for a person: its summary, else what AI agents read. */
	const actionHelp = $derived(
		chosenAction?.summary?.trim() ||
			answered?.summary?.trim() ||
			chosenAction?.description?.trim() ||
			currentCapability?.description?.trim() ||
			''
	);
	/** A field's help, for a person: its summary, else what AI agents read. */
	function fieldHelp(field: { name: string; summary?: string | null; description?: string }) {
		const summary = answered?.inputs.find((f) => f.name === field.name)?.summary;
		return summary?.trim() || field.summary?.trim() || field.description?.trim() || '';
	}
	/** The kinds of connection the action takes, by runtara's own names for them. */
	const connectionTypes = $derived(connectionTypesWords(chosenAction?.connectionTypes));
	/** The chosen app, when the loaded catalog pages have it. */
	const chosenApp = $derived(apps.find((a) => a.id === agentIdDraft) ?? null);
	/** Only the chosen app's connections: by its integrations, or its action's `connection:` tags. */
	const connectionChoice = $derived(
		stepConnectionChoice(connections, {
			integrationIds: chosenApp?.integrationIds,
			connectionTypes: chosenAction?.connectionTypes,
			types: knownConnectionTypes,
			appName: chosenApp?.name
		})
	);
	const schemaFieldTypes = $derived(
		new Map((currentCapability?.inputs ?? []).map((f) => [f.name, f.type]))
	);
	const schemaFieldNames = $derived(new Set(schemaFieldTypes.keys()));
	/** The apps to choose from, the step's own first when the loaded pages do not have it. */
	const appChoices = $derived.by(() => {
		if (!agentIdDraft || apps.some((a) => a.id === agentIdDraft)) return apps;
		return [{ id: agentIdDraft, name: agentIdDraft } as CatalogAgentSummary, ...apps];
	});
	const actionChoices = $derived.by(() => {
		const list = actionsFor === agentIdDraft ? actions : [];
		if (!capabilityIdDraft || list.some((c) => c.id === capabilityIdDraft)) return list;
		return [{ id: capabilityIdDraft, name: capabilityIdDraft } as CapabilitySummary, ...list];
	});

	const PAGE = 100;
	const MORE = '\u0000more';

	async function loadApps(cursor: string | null = null) {
		const res = await core.agentsPage({ limit: PAGE, cursor }).catch(() => null);
		if (!res) return;
		apps = cursor ? [...apps, ...res.agents] : res.agents;
		appsCursor = res.nextCursor ?? null;
	}

	async function loadActions(agentId: string, cursor: string | null = null) {
		if (!agentId) return null;
		const res = await core.agentCapabilities(agentId, { limit: PAGE, cursor }).catch(() => null);
		if (!res || agentId !== agentIdDraft) return null;
		actions =
			cursor && actionsFor === agentId ? [...actions, ...res.capabilities] : res.capabilities;
		actionsFor = agentId;
		actionsCursor = res.nextCursor ?? null;
		return res;
	}

	/** A capability's schema: loaded into the validator if it is not there yet. */
	async function schemaOf(agentId: string, capabilityId: string) {
		if (!agentId || !capabilityId) return null;
		await loadCapabilities([{ agentId, capabilityId }]).catch(() => false);
		return getCapabilitySchemaFromWasm(agentId, capabilityId).catch(() => null);
	}

	$effect(() => {
		void loadApps();
	});

	$effect(() => {
		const agentId = agentIdDraft;
		if (agentId && agentId !== untrack(() => actionsFor)) void loadActions(agentId);
	});

	$effect(() => {
		const agentId = agentIdDraft;
		const capabilityId = capabilityIdDraft;
		void schemaOf(agentId, capabilityId).then((cap) => {
			if (agentId === agentIdDraft && capabilityId === capabilityIdDraft) {
				selectedCapability = cap;
				selectedKey = `${agentId}/${capabilityId}`;
			}
		});
	});

	function loadConnections() {
		core
			.connections({})
			.then((res) => {
				connections = res.data.content ?? [];
			})
			.catch(() => undefined);
	}

	$effect(() => {
		loadConnections();
		core
			.connectionTypes()
			.then((res) => {
				knownConnectionTypes = res.connectionTypes ?? [];
			})
			.catch(() => undefined);
		// A connection made in another tab (from "Connect …" below) shows up on coming back.
		const onVisible = () => {
			if (document.visibilityState === 'visible') loadConnections();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => document.removeEventListener('visibilitychange', onVisible);
	});

	const auto = createAutoApply(commit);
	onDestroy(() => auto.flushIfPending());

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
		const loaded = selectedCapability;
		const loadedKey = selectedKey;
		const catalogReady =
			loaded !== null && loadedKey === `${detail.agentId}/${detail.capabilityId}`;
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
			const cap = catalogReady ? loaded : null;
			const { nextSchema, nextExtra } = splitInputs(detail.inputs ?? {}, cap?.inputs);
			schemaInputsDraft = nextSchema;
			extraInputsDraft = nextExtra;
		} else if (!lastCatalogLoaded && catalogReady) {
			lastCatalogLoaded = true;
			const curAgentId = untrack(() => agentIdDraft);
			const curCapId = untrack(() => capabilityIdDraft);
			const curSchema = untrack(() => schemaInputsDraft);
			const curExtra = untrack(() => extraInputsDraft);
			const cap = loaded && loadedKey === `${curAgentId}/${curCapId}` ? loaded : null;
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

	async function handleAgentChange(nextAgentId: string) {
		if (nextAgentId === MORE) {
			await loadApps(appsCursor);
			return;
		}
		agentIdDraft = nextAgentId;
		capabilityIdDraft = '';
		dirty = true;
		const page = await loadActions(nextAgentId);
		if (agentIdDraft !== nextAgentId) return;
		await handleCapabilityChange(page?.capabilities[0]?.id ?? '');
	}

	async function handleCapabilityChange(nextCapId: string) {
		if (nextCapId === MORE) {
			await loadActions(agentIdDraft, actionsCursor);
			return;
		}
		capabilityIdDraft = nextCapId;
		dirty = true;
		const agentId = agentIdDraft;
		const nextCap = await schemaOf(agentId, nextCapId);
		if (agentId !== agentIdDraft || nextCapId !== capabilityIdDraft) return;
		selectedCapability = nextCap;
		selectedKey = `${agentId}/${nextCapId}`;
		const nextSchema: Record<string, string> = {};
		for (const f of nextCap?.inputs ?? []) nextSchema[f.name] = schemaInputsDraft[f.name] ?? '';
		schemaInputsDraft = nextSchema;
		chosen();
	}

	function buildEdit(): UiEdit | null {
		if (!detail) return null;
		const mergedInputs: Record<string, string> = {};
		for (const [k, v] of Object.entries(schemaInputsDraft)) {
			if (v.trim() !== '') {
				mergedInputs[k] = schemaFieldTypes.get(k) === 'string' ? normalizeStringInputExpr(v) : v;
			}
		}
		for (const entry of extraInputsDraft) {
			const k = entry.key.trim();
			if (k && entry.value.trim() !== '' && !schemaFieldNames.has(k)) mergedInputs[k] = entry.value;
		}

		const idPatch = idProblem ? undefined : toPatchString(node.id, idDraft.trim());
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
				{#if apps.length > 0}
					<select
						id="agent-select"
						disabled={readonly}
						value={agentIdDraft}
						onchange={(e) => {
							const picked = e.currentTarget.value;
							if (picked === MORE) e.currentTarget.value = agentIdDraft;
							void handleAgentChange(picked);
						}}
						class={FIELD_CLASS}
					>
						{#each appChoices as a (a.id)}
							<option value={a.id}>{a.name}</option>
						{/each}
						{#if appsCursor}
							<option value={MORE}>More apps…</option>
						{/if}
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
				{#if actionsFor === agentIdDraft && actions.length > 0}
					<select
						id="capability-select"
						disabled={readonly}
						value={capabilityIdDraft}
						onchange={(e) => {
							const picked = e.currentTarget.value;
							if (picked === MORE) e.currentTarget.value = capabilityIdDraft;
							void handleCapabilityChange(picked);
						}}
						class={FIELD_CLASS}
					>
						{#each actionChoices as cap (cap.id)}
							<option value={cap.id}>{actionWords(cap)}</option>
						{/each}
						{#if actionsCursor}
							<option value={MORE}>More actions…</option>
						{/if}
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
				{#if actionHelp}
					<p class={HINT_CLASS} data-testid="agent-action-help">{actionHelp}</p>
				{/if}
			</div>
		</PanelSection>

		<PanelSection title="What it uses">
			<ConnectionPicker
				id="agent-connection"
				bind:value={connectionDraft}
				connections={connectionChoice.connections}
				all={connections}
				connect={connectionChoice.connect}
				{readonly}
				oninput={typed}
				oncommit={chosen}
			/>
			{#if connectionTypes}
				<p class={HINT_CLASS}>{connectionTypes}</p>
			{/if}
		</PanelSection>

		<PanelSection title="Values in">
			{#if currentCapability && currentCapability.inputs.length > 0}
				{#each currentCapability.inputs as field (field.name)}
					{@const missingRequired =
						!readonly && field.required && !(schemaInputsDraft[field.name] ?? '').trim()}
					{@const help = fieldHelp(field)}
					<div>
						<label
							for={`cap-input-${field.name}`}
							class="mb-1 flex items-center justify-between text-meta text-secondary"
						>
							<span>
								{fieldWords(field)}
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
							aria-describedby={help ? `cap-input-hint-${field.name}` : undefined}
							aria-invalid={missingRequired ? true : undefined}
							value={schemaInputsDraft[field.name] ?? ''}
							oninput={(e) => {
								schemaInputsDraft = { ...schemaInputsDraft, [field.name]: e.currentTarget.value };
								typed();
							}}
							onblur={settle}
							class={missingRequired
								? `${CODE_FIELD_CLASS} border-failed focus:border-failed`
								: CODE_FIELD_CLASS}
						/>
						<!-- What the field is for, in full: a placeholder would be cut off at the field's width. -->
						{#if help}
							<p id={`cap-input-hint-${field.name}`} class={HINT_CLASS}>{help}</p>
						{/if}
						{#if missingRequired}
							<p
								class="mt-1 text-meta text-failed-text"
								data-testid={`cap-input-required-${field.name}`}
							>
								Required
							</p>
						{/if}
					</div>
				{/each}
				<datalist id="agent-expr-suggestions">
					{#each suggestions as sym (sym)}
						<option value={sym}></option>
					{/each}
				</datalist>
			{/if}
			<KeyValueEditor
				label={currentCapability && currentCapability.inputs.length > 0 ? 'Other values' : 'Values'}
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
					aria-invalid={idProblem ? true : undefined}
				/>
				{#if idProblem}
					<p role="alert" class="mt-1 text-meta text-failed-text">{idProblem}</p>
				{:else}
					<p class={HINT_CLASS}>How the code and other steps refer to this step.</p>
				{/if}
			</div>
		</PanelMore>
	</div>
{/if}
