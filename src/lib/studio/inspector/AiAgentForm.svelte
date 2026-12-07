<script lang="ts">
	// Panel sections for an AI step (spec 15, "AI steps and their tools"): the instructions and
	// the message as text, the model and connection it uses, the answer fields it returns, its
	// limits. Edits apply as they are made.
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { core } from '#lib/api/client.js';
	import { stepIdProblem } from '#lib/domain/step-id.js';
	import type { ConnectionSummary } from '#lib/api/types.js';
	import type {
		AiMcpInput,
		AiMemoryInput,
		AiToolInput,
		DataType,
		FlowGraphView,
		FlowNode,
		SchemaFieldInput,
		UiEdit
	} from '../types';
	import { buildReplStepContext } from '../wasm';
	import ConnectionPicker from './ConnectionPicker.svelte';
	import DurationInput from './DurationInput.svelte';
	import IfItFails from './IfItFails.svelte';
	import PanelMore from './PanelMore.svelte';
	import PanelSection from './PanelSection.svelte';
	import { collectInScopeNamesFromGraph, toPatchNumber, toPatchString } from './inspector-helpers';
	import {
		ADD_CLASS,
		AREA_CLASS,
		CODE_AREA_CLASS,
		CODE_FIELD_CLASS,
		DATA_TYPE_WORDS,
		DURABLE_CHOICES,
		FIELD_CLASS,
		HINT_CLASS,
		LABEL_CLASS,
		createAutoApply,
		editHasChanges,
		literalText,
		textLiteral
	} from './panel-words';

	let {
		node,
		flowGraph = null,
		lispSource = '',
		readonly = false,
		onApplyEdit,
		next,
		more
	}: {
		node: FlowNode;
		flowGraph?: FlowGraphView | null;
		lispSource?: string;
		readonly?: boolean;
		onApplyEdit: (edit: UiEdit) => Promise<boolean>;
		next?: Snippet;
		more?: Snippet;
	} = $props();

	const detail = $derived(node.detail.kind === 'aiAgent' ? node.detail : null);

	type ToolType = 'agent' | 'embedWorkflow' | 'waitForSignal';

	let connections = $state<ConnectionSummary[]>([]);

	let idDraft = $state('');
	/** A changed reference that can't be a step id: said under the field, never applied. */
	const idProblem = $derived(
		idDraft.trim() && idDraft.trim() !== node.id ? stepIdProblem(idDraft.trim()) : null
	);
	let modelDraft = $state('');
	let modelShown = '';
	let connectionDraft = $state('');
	let systemDraft = $state('');
	let systemIsText = $state(true);
	let userDraft = $state('');
	let userIsText = $state(true);
	let temperatureDraft = $state('');
	let maxTokensDraft = $state('');
	let maxIterationsDraft = $state('');
	let turnTimeoutMsDraft = $state('');
	let timeoutMsDraft = $state('');
	let maxRetriesDraft = $state('');
	let retryDelayMsDraft = $state('');
	let durableDraft = $state<'inherit' | 'true' | 'false'>('inherit');
	let breakpointDraft = $state(false);

	// Tools, MCP, memory and answer fields are only written when touched.
	let memoryTouched = $state(false);
	let memoryCleared = $state(false);
	let memAgentId = $state('');
	let memConversationId = $state('');
	let memStrategy = $state<'summarize' | 'sliding-window'>('sliding-window');
	let memMaxMessages = $state('');

	let mcpTouched = $state(false);
	let mcpEntries = $state<Array<{ name: string; connection: string }>>([]);

	let toolsTouched = $state(false);
	let toolEntries = $state<
		Array<{ name: string; toolType: ToolType; target: string; description: string }>
	>([]);

	let outputSchemaTouched = $state(false);
	let outputFields = $state<Array<{ name: string; type: DataType; required: boolean }>>([]);

	let errorMsg = $state<string | null>(null);
	let lastNodeId = '';
	let lastNodeKey = '';
	let destroyed = false;
	let dirty = false;
	let lastAppliedSig = '';

	const auto = createAutoApply(commit);

	onDestroy(() => {
		auto.flushIfPending();
		destroyed = true;
	});

	$effect(() => {
		core
			.connections({})
			.then((res) => {
				if (!destroyed) connections = res.data.content ?? [];
			})
			.catch(() => undefined);
	});

	function textOrCode(expr: string): { text: string; isText: boolean } {
		const t = literalText(expr);
		return t === null ? { text: expr, isText: false } : { text: t, isText: true };
	}

	function syncDrafts() {
		if (!detail) return;
		idDraft = node.id;
		modelShown = literalText(detail.model) ?? detail.model ?? '';
		modelDraft = modelShown;
		connectionDraft = detail.connection ?? '';
		const sys = textOrCode(detail.system);
		systemDraft = sys.text;
		systemIsText = sys.isText;
		const usr = textOrCode(detail.user);
		userDraft = usr.text;
		userIsText = usr.isText;
		temperatureDraft = detail.temperature ?? '';
		maxTokensDraft = detail.maxTokens ?? '';
		maxIterationsDraft = detail.maxIterations !== undefined ? String(detail.maxIterations) : '';
		turnTimeoutMsDraft = detail.turnTimeoutMs !== undefined ? String(detail.turnTimeoutMs) : '';
		timeoutMsDraft = detail.timeoutMs ?? '';
		maxRetriesDraft = detail.maxRetries !== undefined ? String(detail.maxRetries) : '';
		retryDelayMsDraft = detail.retryDelayMs !== undefined ? String(detail.retryDelayMs) : '';
		durableDraft =
			detail.durable === true ? 'true' : detail.durable === false ? 'false' : 'inherit';
		breakpointDraft = detail.breakpoint;

		memoryTouched = false;
		memoryCleared = false;
		memAgentId = detail.memory?.agentId ?? '';
		memConversationId = detail.memory?.conversationId ?? '';
		memStrategy = detail.memory?.strategy === 'summarize' ? 'summarize' : 'sliding-window';
		memMaxMessages =
			detail.memory?.maxMessages !== undefined ? String(detail.memory.maxMessages) : '';

		mcpTouched = false;
		mcpEntries = (detail.mcp ?? []).map((m) => ({ name: m.name, connection: m.connection }));

		toolsTouched = false;
		toolEntries = (detail.tools ?? []).map((t) => ({
			name: t.name,
			toolType:
				t.toolType === 'EmbedWorkflow'
					? 'embedWorkflow'
					: t.toolType === 'WaitForSignal'
						? 'waitForSignal'
						: 'agent',
			target: t.target,
			description: t.description ?? ''
		}));

		outputSchemaTouched = false;
		outputFields = Object.entries(detail.outputSchema ?? {}).map(([name, val]) => {
			const rec =
				val && typeof val === 'object' && !Array.isArray(val)
					? (val as Record<string, unknown>)
					: {};
			return {
				name,
				type: (typeof rec.type === 'string' ? rec.type : 'string') as DataType,
				required: Boolean(rec.required)
			};
		});
		errorMsg = null;
	}

	$effect.pre(() => {
		if (!detail) return;
		const key = `${node.id}::${JSON.stringify(detail)}`;
		if (key === lastNodeKey) return;
		const nodeChanged = node.id !== lastNodeId;
		lastNodeKey = key;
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

	async function resolveInScopeNames(
		targetNodeId: string,
		targetNode: FlowNode,
		targetFlowGraph: FlowGraphView | null,
		targetLispSource: string
	): Promise<Record<string, true>> {
		if (targetLispSource.trim()) {
			try {
				const ctxRes = await buildReplStepContext(targetLispSource, targetNodeId);
				if (ctxRes.success) {
					const names: Record<string, true> = { data: true, variables: true, run: true };
					for (const r of targetNode.reads ?? []) {
						if (r.binding) names[r.binding] = true;
					}
					for (const b of ctxRes.inScopeBindings) {
						if (b.name && b.name !== '_') names[b.name] = true;
					}
					for (const k of Object.keys(ctxRes.variables ?? {})) {
						if (k && k !== '_') names[k] = true;
					}
					for (const k of Object.keys(targetFlowGraph?.config.variables ?? {})) {
						if (k && k !== '_') names[k] = true;
					}
					return names;
				}
			} catch {
				// Fall back to graph-based scope walk when WASM context lookup is unavailable
			}
		}
		return collectInScopeNamesFromGraph(targetNode, targetFlowGraph);
	}

	function normalizeModelDraft(raw: string, inScopeNames: Record<string, true>): string {
		const trimmed = raw.trim();
		if (!trimmed) return '';
		if (
			(trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
			trimmed.startsWith('(') ||
			trimmed.startsWith(':') ||
			trimmed.startsWith('[') ||
			trimmed.startsWith('{') ||
			trimmed.startsWith('#') ||
			trimmed === 'nil' ||
			trimmed === 'true' ||
			trimmed === 'false' ||
			/\s/.test(trimmed)
		) {
			return trimmed;
		}
		if (Object.prototype.hasOwnProperty.call(inScopeNames, trimmed)) {
			return trimmed;
		}
		return JSON.stringify(trimmed);
	}

	function textPatch(draft: string, isText: boolean, current: string): string | undefined {
		if (isText) {
			if (literalText(current) === draft) return undefined;
			return textLiteral(draft);
		}
		return draft !== current ? draft : undefined;
	}

	async function commit() {
		dirty = false;
		// The drafts belong to the step they were made for; a step switch may arrive first.
		if (node.id !== lastNodeId) return;
		if (readonly || !detail) return;

		const targetNode = node;
		const targetNodeId = node.id;
		const targetDetail = detail;
		const targetFlowGraph = flowGraph;
		const targetLispSource = lispSource;
		const modelChanged = modelDraft.trim() !== modelShown.trim();
		const snapModelDraft = modelDraft;

		try {
			let modelPatch: string | null | undefined = undefined;
			if (modelChanged) {
				const inScopeNames = await resolveInScopeNames(
					targetNodeId,
					targetNode,
					targetFlowGraph,
					targetLispSource
				);
				if (
					destroyed ||
					readonly ||
					!detail ||
					node.id !== targetNodeId ||
					lispSource !== targetLispSource
				) {
					return;
				}
				modelPatch = toPatchString(
					targetDetail.model,
					normalizeModelDraft(snapModelDraft, inScopeNames)
				);
			}

			const idPatch = idProblem ? undefined : toPatchString(targetNodeId, idDraft.trim());
			const connPatch = toPatchString(targetDetail.connection, connectionDraft);
			const systemPatch = textPatch(systemDraft, systemIsText, targetDetail.system);
			const userPatch = textPatch(userDraft, userIsText, targetDetail.user);
			const tempPatch = toPatchString(targetDetail.temperature, temperatureDraft);
			const maxTokensPatch = toPatchString(targetDetail.maxTokens, maxTokensDraft);
			const maxIterPatch = toPatchNumber(targetDetail.maxIterations, maxIterationsDraft);
			const turnTimeoutPatch = toPatchNumber(targetDetail.turnTimeoutMs, turnTimeoutMsDraft);
			const timeoutPatch = toPatchString(targetDetail.timeoutMs, timeoutMsDraft);
			const retriesPatch = toPatchNumber(targetDetail.maxRetries, maxRetriesDraft);
			const retryDelayPatch = toPatchNumber(targetDetail.retryDelayMs, retryDelayMsDraft);
			const nextDurable =
				durableDraft === 'true' ? true : durableDraft === 'false' ? false : undefined;

			let memoryPatch: AiMemoryInput | null | undefined = undefined;
			if (memoryTouched) {
				if (memoryCleared || (!memAgentId.trim() && !memConversationId.trim())) {
					memoryPatch = targetDetail.memory ? null : undefined;
				} else {
					const maxMsgRaw = String(memMaxMessages ?? '').trim();
					memoryPatch = {
						agentId: memAgentId.trim(),
						conversationId: memConversationId.trim(),
						strategy: memStrategy,
						...(maxMsgRaw ? { maxMessages: Number(maxMsgRaw) } : {})
					};
				}
			}

			let mcpPatch: Record<string, AiMcpInput> | undefined = undefined;
			if (mcpTouched) {
				mcpPatch = {};
				for (const entry of mcpEntries) {
					if (entry.name.trim() && entry.connection.trim()) {
						mcpPatch[entry.name.trim()] = { connection: entry.connection.trim() };
					}
				}
			}

			let toolsPatch: Record<string, AiToolInput> | undefined = undefined;
			if (toolsTouched) {
				toolsPatch = {};
				for (const entry of toolEntries) {
					const name = entry.name.trim();
					if (!name) continue;
					const description = entry.description.trim()
						? { description: entry.description.trim() }
						: {};
					if (entry.toolType === 'embedWorkflow') {
						toolsPatch[name] = {
							toolType: 'embedWorkflow',
							childWorkflowId: entry.target.trim(),
							...description
						};
					} else if (entry.toolType === 'waitForSignal') {
						toolsPatch[name] = {
							toolType: 'waitForSignal',
							...(entry.target.trim() ? { actionKey: entry.target.trim() } : {}),
							...description
						};
					} else {
						const [agentId, capabilityId] = entry.target.split('/');
						toolsPatch[name] = {
							toolType: 'agent',
							agentId: agentId?.trim() || entry.target.trim(),
							capabilityId: capabilityId?.trim() || 'default',
							...description
						};
					}
				}
			}

			let outputSchemaPatch: Record<string, SchemaFieldInput> | undefined = undefined;
			if (outputSchemaTouched) {
				outputSchemaPatch = {};
				for (const f of outputFields) {
					if (f.name.trim()) {
						outputSchemaPatch[f.name.trim()] = { type: f.type, required: f.required };
					}
				}
			}

			const edit: UiEdit = {
				op: 'updateAiAgentStep',
				nodeId: targetNodeId,
				...(idPatch ? { id: idPatch } : {}),
				...(modelPatch !== undefined ? { model: modelPatch } : {}),
				...(connPatch !== undefined ? { connection: connPatch } : {}),
				...(systemPatch !== undefined ? { system: systemPatch } : {}),
				...(userPatch !== undefined ? { user: userPatch } : {}),
				...(tempPatch !== undefined ? { temperature: tempPatch } : {}),
				...(maxTokensPatch !== undefined ? { maxTokens: maxTokensPatch } : {}),
				...(maxIterPatch !== undefined ? { maxIterations: maxIterPatch } : {}),
				...(turnTimeoutPatch !== undefined ? { turnTimeoutMs: turnTimeoutPatch } : {}),
				...(timeoutPatch !== undefined ? { timeoutMs: timeoutPatch } : {}),
				...(retriesPatch !== undefined ? { maxRetries: retriesPatch } : {}),
				...(retryDelayPatch !== undefined ? { retryDelayMs: retryDelayPatch } : {}),
				...(durableDraft === 'inherit'
					? targetDetail.durable !== undefined
						? { durable: null }
						: {}
					: nextDurable !== targetDetail.durable
						? { durable: nextDurable }
						: {}),
				...(breakpointDraft !== targetDetail.breakpoint ? { breakpoint: breakpointDraft } : {}),
				...(memoryPatch !== undefined ? { memory: memoryPatch } : {}),
				...(mcpPatch !== undefined ? { mcp: mcpPatch } : {}),
				...(toolsPatch !== undefined ? { tools: toolsPatch } : {}),
				...(outputSchemaPatch !== undefined ? { outputSchema: outputSchemaPatch } : {})
			};
			if (!editHasChanges(edit)) return;
			const sig = JSON.stringify(edit);
			if (sig === lastAppliedSig) return;
			lastAppliedSig = sig;
			errorMsg = null;

			const ok = await onApplyEdit(edit);
			if (!destroyed && node.id === targetNodeId) {
				if (!ok) {
					errorMsg = 'That change could not be made. Check what was typed.';
				} else {
					memoryTouched = false;
					mcpTouched = false;
					toolsTouched = false;
					outputSchemaTouched = false;
				}
			}
		} catch (err) {
			lastAppliedSig = '';
			if (!destroyed && node.id === targetNodeId) {
				errorMsg = err instanceof Error ? err.message : 'That change could not be made.';
			}
		}
	}
</script>

{#if detail}
	<div data-testid="inspector-ai-form">
		<PanelSection title="What it does">
			<div>
				<label for="ai-system" class={LABEL_CLASS}>Instructions</label>
				<textarea
					id="ai-system"
					rows={4}
					disabled={readonly}
					bind:value={systemDraft}
					oninput={typed}
					onblur={settle}
					class={systemIsText ? AREA_CLASS : CODE_AREA_CLASS}></textarea>
			</div>
			<div>
				<label for="ai-user" class={LABEL_CLASS}>Message</label>
				<textarea
					id="ai-user"
					rows={3}
					disabled={readonly}
					bind:value={userDraft}
					oninput={typed}
					onblur={settle}
					class={userIsText ? AREA_CLASS : CODE_AREA_CLASS}></textarea>
				{#if !userIsText}
					<p class={HINT_CLASS}>Put together from values when the step runs.</p>
				{/if}
			</div>
		</PanelSection>

		<PanelSection title="What it uses">
			<div>
				<label for="ai-model" class={LABEL_CLASS}>Model</label>
				<input
					id="ai-model"
					type="text"
					disabled={readonly}
					placeholder="gpt-4o-mini"
					bind:value={modelDraft}
					oninput={typed}
					onblur={settle}
					class={FIELD_CLASS}
				/>
			</div>
			<ConnectionPicker
				id="ai-connection"
				bind:value={connectionDraft}
				{connections}
				{readonly}
				oninput={typed}
				oncommit={chosen}
			/>
		</PanelSection>

		<PanelSection title="What it returns">
			<div class="space-y-1.5" data-testid="ai-answer-fields">
				<div class="flex items-center justify-between">
					<span class="text-meta text-secondary">
						{outputFields.length === 0 ? 'An answer in text' : 'Answer fields'}
					</span>
					{#if !readonly}
						<button
							type="button"
							class={ADD_CLASS}
							onclick={() => {
								outputSchemaTouched = true;
								outputFields = [...outputFields, { name: '', type: 'string', required: true }];
							}}
						>
							+ Add an answer field
						</button>
					{/if}
				</div>
				{#each outputFields as f, idx (idx)}
					<div class="flex gap-1.5">
						<input
							type="text"
							aria-label={`Answer field ${idx + 1} name`}
							placeholder="name"
							disabled={readonly}
							value={f.name}
							oninput={(e) => {
								outputSchemaTouched = true;
								outputFields = outputFields.map((item, i) =>
									i === idx ? { ...item, name: e.currentTarget.value } : item
								);
								typed();
							}}
							onblur={settle}
							class="{FIELD_CLASS} flex-1"
						/>
						<select
							aria-label={`Answer field ${idx + 1} type`}
							disabled={readonly}
							value={f.type}
							onchange={(e) => {
								outputSchemaTouched = true;
								outputFields = outputFields.map((item, i) =>
									i === idx ? { ...item, type: e.currentTarget.value as DataType } : item
								);
								chosen();
							}}
							class="h-8 w-36 rounded-control border border-line bg-white px-2 text-support text-ink"
						>
							{#each Object.entries(DATA_TYPE_WORDS) as [value, words] (value)}
								<option {value}>{words}</option>
							{/each}
						</select>
						{#if !readonly}
							<button
								type="button"
								aria-label={`Remove answer field ${idx + 1}`}
								class="flex size-8 shrink-0 items-center justify-center text-support text-muted hover:text-failed-text"
								onclick={() => {
									outputSchemaTouched = true;
									outputFields = outputFields.filter((_, i) => i !== idx);
									chosen();
								}}
							>
								×
							</button>
						{/if}
					</div>
				{/each}
			</div>
		</PanelSection>

		{@render next?.()}

		<IfItFails
			idPrefix="ai"
			bind:retries={maxRetriesDraft}
			bind:retryDelay={retryDelayMsDraft}
			bind:timeLimit={timeoutMsDraft}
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
			<div class="grid grid-cols-2 gap-2">
				<div>
					<label for="ai-temp" class={LABEL_CLASS}>Temperature</label>
					<input
						id="ai-temp"
						type="text"
						disabled={readonly}
						placeholder="model default"
						bind:value={temperatureDraft}
						oninput={typed}
						onblur={settle}
						class={FIELD_CLASS}
					/>
				</div>
				<div>
					<label for="ai-max-tokens" class={LABEL_CLASS}>Longest answer, in tokens</label>
					<input
						id="ai-max-tokens"
						type="text"
						disabled={readonly}
						placeholder="model default"
						bind:value={maxTokensDraft}
						oninput={typed}
						onblur={settle}
						class={FIELD_CLASS}
					/>
				</div>
			</div>
			<div class="grid grid-cols-2 gap-2">
				<div>
					<label for="ai-max-iter" class={LABEL_CLASS}>At most, tool rounds</label>
					<input
						id="ai-max-iter"
						type="text"
						inputmode="numeric"
						disabled={readonly}
						placeholder="default"
						bind:value={maxIterationsDraft}
						oninput={typed}
						onblur={settle}
						class={FIELD_CLASS}
					/>
				</div>
				<DurationInput
					id="ai-turn-timeout"
					label="Time limit per round"
					placeholder="none"
					bind:value={turnTimeoutMsDraft}
					{readonly}
					oninput={typed}
					oncommit={settle}
				/>
			</div>

			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-meta text-secondary">Tools it can use ({toolEntries.length})</span>
					{#if !readonly}
						<button
							type="button"
							class={ADD_CLASS}
							onclick={() => {
								toolsTouched = true;
								toolEntries = [
									...toolEntries,
									{ name: '', toolType: 'agent', target: '', description: '' }
								];
							}}
						>
							+ Add a tool
						</button>
					{/if}
				</div>
				{#each toolEntries as tool, idx (idx)}
					<div class="flex gap-1">
						<input
							type="text"
							aria-label={`Tool ${idx + 1} name`}
							placeholder="name"
							disabled={readonly}
							value={tool.name}
							oninput={(e) => {
								toolsTouched = true;
								toolEntries = toolEntries.map((t, i) =>
									i === idx ? { ...t, name: e.currentTarget.value } : t
								);
								typed();
							}}
							onblur={settle}
							class={FIELD_CLASS}
						/>
						<select
							aria-label={`Tool ${idx + 1} kind`}
							disabled={readonly}
							value={tool.toolType}
							onchange={(e) => {
								toolsTouched = true;
								toolEntries = toolEntries.map((t, i) =>
									i === idx ? { ...t, toolType: e.currentTarget.value as ToolType } : t
								);
								chosen();
							}}
							class="h-8 rounded-control border border-line bg-white px-1.5 text-support"
						>
							<option value="agent">App step</option>
							<option value="embedWorkflow">Workflow</option>
							<option value="waitForSignal">Ask and wait</option>
						</select>
						<input
							type="text"
							aria-label={`Tool ${idx + 1} uses`}
							placeholder="app/action"
							disabled={readonly}
							value={tool.target}
							oninput={(e) => {
								toolsTouched = true;
								toolEntries = toolEntries.map((t, i) =>
									i === idx ? { ...t, target: e.currentTarget.value } : t
								);
								typed();
							}}
							onblur={settle}
							class={CODE_FIELD_CLASS}
						/>
						{#if !readonly}
							<button
								type="button"
								aria-label={`Remove tool ${idx + 1}`}
								class="flex size-8 items-center justify-center text-support text-muted hover:text-failed-text"
								onclick={() => {
									toolsTouched = true;
									toolEntries = toolEntries.filter((_, i) => i !== idx);
									chosen();
								}}
							>
								×
							</button>
						{/if}
					</div>
				{/each}
			</div>

			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-meta text-secondary">MCP toolsets ({mcpEntries.length})</span>
					{#if !readonly}
						<button
							type="button"
							class={ADD_CLASS}
							onclick={() => {
								mcpTouched = true;
								mcpEntries = [...mcpEntries, { name: '', connection: '' }];
							}}
						>
							+ Add a toolset
						</button>
					{/if}
				</div>
				{#each mcpEntries as entry, idx (idx)}
					<div class="flex gap-1.5">
						<input
							type="text"
							aria-label={`Toolset ${idx + 1} name`}
							placeholder="name"
							disabled={readonly}
							value={entry.name}
							oninput={(e) => {
								mcpTouched = true;
								mcpEntries = mcpEntries.map((m, i) =>
									i === idx ? { ...m, name: e.currentTarget.value } : m
								);
								typed();
							}}
							onblur={settle}
							class="{FIELD_CLASS} flex-1"
						/>
						<input
							type="text"
							aria-label={`Toolset ${idx + 1} connection`}
							placeholder="connection"
							disabled={readonly}
							value={entry.connection}
							oninput={(e) => {
								mcpTouched = true;
								mcpEntries = mcpEntries.map((m, i) =>
									i === idx ? { ...m, connection: e.currentTarget.value } : m
								);
								typed();
							}}
							onblur={settle}
							class="{CODE_FIELD_CLASS} flex-1"
						/>
						{#if !readonly}
							<button
								type="button"
								aria-label={`Remove toolset ${idx + 1}`}
								class="flex size-8 shrink-0 items-center justify-center text-support text-muted hover:text-failed-text"
								onclick={() => {
									mcpTouched = true;
									mcpEntries = mcpEntries.filter((_, i) => i !== idx);
									chosen();
								}}
							>
								×
							</button>
						{/if}
					</div>
				{/each}
			</div>

			<div class="space-y-1.5">
				<div class="flex items-center justify-between">
					<span class="text-meta text-secondary">Memory between runs</span>
					{#if !readonly && (memAgentId || memConversationId)}
						<button
							type="button"
							class="text-meta text-secondary hover:text-failed-text"
							onclick={() => {
								memoryTouched = true;
								memoryCleared = true;
								memAgentId = '';
								memConversationId = '';
								chosen();
							}}
						>
							Forget memory
						</button>
					{/if}
				</div>
				<div class="grid grid-cols-2 gap-1.5">
					<input
						type="text"
						aria-label="Memory kept by"
						placeholder="kept by"
						disabled={readonly}
						value={memAgentId}
						oninput={(e) => {
							memoryTouched = true;
							memoryCleared = false;
							memAgentId = e.currentTarget.value;
							typed();
						}}
						onblur={settle}
						class={FIELD_CLASS}
					/>
					<input
						type="text"
						aria-label="Conversation"
						placeholder="conversation"
						disabled={readonly}
						value={memConversationId}
						oninput={(e) => {
							memoryTouched = true;
							memoryCleared = false;
							memConversationId = e.currentTarget.value;
							typed();
						}}
						onblur={settle}
						class={CODE_FIELD_CLASS}
					/>
				</div>
			</div>

			<div>
				<label for="ai-durable" class={LABEL_CLASS}>Keep progress if the server restarts</label>
				<select
					id="ai-durable"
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
				<label for="ai-step-id" class={LABEL_CLASS}>Reference</label>
				<input
					id="ai-step-id"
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
