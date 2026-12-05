import initWasm, {
	addAgentCapabilities,
	agentCatalogComplete,
	agentCatalogLoaded,
	applyLispUiEditJson,
	buildReplStepContextJson,
	extractLispWorkflowMetadataJson,
	findLispNodeAtOffsetJson,
	formatLispWorkflowJson,
	getAgentJson,
	getAgentsJson,
	getCapabilitySchemaJson,
	getPublicRuntimeVariablesJson,
	initAgentCatalog,
	initSync,
	projectLispFlowGraphJson,
	pruneLispLayoutSidecarJson,
	validateLispWorkflowJson
} from 'runtara-validation-wasm';
import wasmUrl from 'runtara-validation-wasm/runtara_validation_bg.wasm?url';
import { core } from '#lib/api/client.js';
import type {
	AddAgentCapabilitiesResult,
	ApplyLispUiEditResult,
	DiagnosticView,
	BuildReplStepContextResult,
	EvalExpressionContext,
	EvaluateLispExpressionResult,
	ExtractLispWorkflowMetadataResult,
	FindLispNodeAtOffsetResult,
	FlowGraphView,
	FlowProjectionOptions,
	FormatLispWorkflowResult,
	InitAgentCatalogResult,
	LayoutSidecar,
	NodeLayout,
	ProjectLispFlowGraphResult,
	PruneLispLayoutSidecarResult,
	UiEdit,
	ValidateLispWorkflowResult,
	WasmAgentInfo,
	WasmCapabilityInfo
} from './types';

let initPromise: Promise<unknown> | null = null;
let wasmReady = false;

function isNodeRuntime(): boolean {
	return typeof process !== 'undefined' && Boolean(process.versions?.node);
}

function parseJson<T>(raw: string): T {
	return JSON.parse(raw) as T;
}

/**
 * Names the compiler makes for itself (a group of futures binds `__futures_<offset>`): not the
 * author's, so they are never shown or read as a step's values.
 */
const INTERNAL_NAME = /^__futures_/;

/** Drops compiler-internal names from a projected graph's writes and reads, in place. */
function withoutInternalNames<T>(result: T): T {
	const graph = (result as { flowGraph?: FlowGraphView } | null)?.flowGraph;
	for (const node of graph?.nodes ?? []) {
		if (node.writes) node.writes = node.writes.filter((w) => !INTERNAL_NAME.test(w));
		if (node.reads) node.reads = node.reads.filter((r) => !INTERNAL_NAME.test(r.binding));
	}
	return result;
}

function loadWasmBytesInNode(): Uint8Array {
	const fs = process.getBuiltinModule('node:fs');
	const mod = process.getBuiltinModule('node:module');
	const require = mod.createRequire(import.meta.url);
	const wasmPath = require.resolve('runtara-validation-wasm/runtara_validation_bg.wasm');
	return fs.readFileSync(wasmPath);
}

export function isWasmLoaded(): boolean {
	return wasmReady;
}

export function ensureWasmLoaded(): Promise<unknown> {
	if (wasmReady && initPromise) {
		return initPromise;
	}
	initPromise ??= (async () => {
		const out = isNodeRuntime()
			? await initWasm({ module_or_path: loadWasmBytesInNode() })
			: await initWasm({ module_or_path: wasmUrl });
		wasmReady = true;
		return out;
	})().catch((error: unknown) => {
		wasmReady = false;
		initPromise = null;
		throw error;
	});
	return initPromise;
}

/**
 * Synchronously instantiates the WASM module when running under Node (e.g., Vitest `server`
 * tests or synchronous mock step synthesis). Returns `false` in browser runtimes where async
 * `ensureWasmLoaded()` must be used.
 */
export function ensureWasmLoadedSyncInNode(): boolean {
	if (wasmReady) return true;
	if (!isNodeRuntime()) return false;
	const out = initSync({ module: loadWasmBytesInNode() });
	wasmReady = true;
	initPromise = Promise.resolve(out);
	return true;
}

export function normalizeLayoutSidecar(
	sidecar?: Partial<LayoutSidecar> | LayoutSidecar | null
): LayoutSidecar {
	const schemaVersion =
		typeof sidecar?.schemaVersion === 'number' && Number.isFinite(sidecar.schemaVersion)
			? sidecar.schemaVersion
			: 1;

	const nodes: Record<string, NodeLayout> = {};
	if (sidecar?.nodes && typeof sidecar.nodes === 'object' && !Array.isArray(sidecar.nodes)) {
		for (const [key, raw] of Object.entries(sidecar.nodes)) {
			if (!raw || typeof raw !== 'object') continue;
			const entry: NodeLayout = {};
			if (
				raw.position &&
				typeof raw.position.x === 'number' &&
				typeof raw.position.y === 'number' &&
				Number.isFinite(raw.position.x) &&
				Number.isFinite(raw.position.y)
			) {
				entry.position = { x: raw.position.x, y: raw.position.y };
			}
			if (typeof raw.collapsed === 'boolean') {
				entry.collapsed = raw.collapsed;
			}
			nodes[key] = entry;
		}
	}

	const normalized: LayoutSidecar = {
		schemaVersion,
		nodes
	};

	if (
		sidecar?.viewport &&
		typeof sidecar.viewport.x === 'number' &&
		typeof sidecar.viewport.y === 'number' &&
		typeof sidecar.viewport.zoom === 'number' &&
		Number.isFinite(sidecar.viewport.x) &&
		Number.isFinite(sidecar.viewport.y) &&
		Number.isFinite(sidecar.viewport.zoom)
	) {
		normalized.viewport = {
			x: sidecar.viewport.x,
			y: sidecar.viewport.y,
			zoom: sidecar.viewport.zoom
		};
	}

	return normalized;
}

function serializeSidecar(sidecar?: LayoutSidecar | string | null): string | undefined {
	if (sidecar === undefined || sidecar === null) return undefined;
	if (typeof sidecar === 'string') return sidecar;
	return JSON.stringify(normalizeLayoutSidecar(sidecar));
}

function serializeOptions(options?: FlowProjectionOptions): string | undefined {
	if (options === undefined) return undefined;
	return JSON.stringify(options);
}

// ---------------------------------------------------------------------------
// Agent Catalog Initialization & Inspection
// ---------------------------------------------------------------------------

export function isAgentCatalogLoaded(): boolean {
	return wasmReady && agentCatalogLoaded();
}

/**
 * Whether the loaded catalog is complete (pushed whole with `setAgentCatalog`). The Studio's is
 * partial: only the capabilities it has needed, an agent or capability it does not hold being
 * not loaded yet rather than missing (no error for it, nothing checked of its step).
 */
export function isAgentCatalogComplete(): boolean {
	return wasmReady && agentCatalogComplete();
}

/** A whole catalog (tests, the mock server): the validator then knows every agent there is. */
export async function setAgentCatalog(agents: WasmAgentInfo[]): Promise<InitAgentCatalogResult> {
	await ensureWasmLoaded();
	return parseJson<InitAgentCatalogResult>(initAgentCatalog(JSON.stringify(agents)));
}

export const initAgentCatalogWasm = setAgentCatalog;

/**
 * Merges agents, each with the capabilities to add (full schemas), into the loaded catalog,
 * making a partial one when none is loaded. Takes `POST /capabilities/schemas`'s answer as is.
 */
export async function addAgentCapabilitiesToCatalog(
	agents: WasmAgentInfo[] | { agents: WasmAgentInfo[] }
): Promise<AddAgentCapabilitiesResult> {
	await ensureWasmLoaded();
	return parseJson<AddAgentCapabilitiesResult>(addAgentCapabilities(JSON.stringify(agents)));
}

/** Whether the loaded catalog holds this capability's schema (false before the WASM loads). */
export function hasCapabilitySchema(agentId: string, capabilityId: string): boolean {
	if (!wasmReady || !agentCatalogLoaded()) return false;
	return (
		parseJson<WasmCapabilityInfo | null>(getCapabilitySchemaJson(agentId, capabilityId)) !== null
	);
}

/** The agents the loaded catalog holds (in the Studio, only those it has needed so far). */
export async function getAgentsFromWasm(): Promise<WasmAgentInfo[]> {
	await ensureWasmLoaded();
	return parseJson<{ agents: WasmAgentInfo[] }>(getAgentsJson()).agents;
}

export async function getAgentFromWasm(agentId: string): Promise<WasmAgentInfo | null> {
	await ensureWasmLoaded();
	return parseJson<WasmAgentInfo | null>(getAgentJson(agentId));
}

export async function getCapabilitySchemaFromWasm(
	agentId: string,
	capabilityId: string
): Promise<WasmCapabilityInfo | null> {
	await ensureWasmLoaded();
	return parseJson<WasmCapabilityInfo | null>(getCapabilitySchemaJson(agentId, capabilityId));
}

export async function getPublicRuntimeVariables(): Promise<
	Array<{ name: string; description: string }>
> {
	await ensureWasmLoaded();
	return parseJson<{ variables: Array<{ name: string; description: string }> }>(
		getPublicRuntimeVariablesJson()
	).variables;
}

// ---------------------------------------------------------------------------
// DSL 4.0 Lisp WASM Bindings
// ---------------------------------------------------------------------------

export async function validateLispWorkflow(
	source: string,
	sidecar?: LayoutSidecar | string | null,
	options?: FlowProjectionOptions
): Promise<ValidateLispWorkflowResult> {
	await ensureWasmLoaded();
	return withoutInternalNames(
		parseJson<ValidateLispWorkflowResult>(
			validateLispWorkflowJson(source, serializeSidecar(sidecar), serializeOptions(options))
		)
	);
}

export async function formatLispWorkflow(source: string): Promise<FormatLispWorkflowResult> {
	await ensureWasmLoaded();
	return parseJson<FormatLispWorkflowResult>(formatLispWorkflowJson(source));
}

export async function projectLispFlowGraph(
	source: string,
	sidecar?: LayoutSidecar | string | null,
	options?: FlowProjectionOptions
): Promise<ProjectLispFlowGraphResult> {
	await ensureWasmLoaded();
	return withoutInternalNames(
		parseJson<ProjectLispFlowGraphResult>(
			projectLispFlowGraphJson(source, serializeSidecar(sidecar), serializeOptions(options))
		)
	);
}

/**
 * Synchronous flow projection helper for callers that have already ensured WASM is loaded
 * (or are running under Node where `ensureWasmLoadedSyncInNode()` can load it).
 */
export function projectLispFlowGraphSync(
	source: string,
	sidecar?: LayoutSidecar | string | null,
	options?: FlowProjectionOptions
): ProjectLispFlowGraphResult {
	if (!wasmReady && !ensureWasmLoadedSyncInNode()) {
		return { success: false, error: 'WASM module is not loaded yet.' };
	}
	return withoutInternalNames(
		parseJson<ProjectLispFlowGraphResult>(
			projectLispFlowGraphJson(source, serializeSidecar(sidecar), serializeOptions(options))
		)
	);
}

export async function applyLispUiEdit(
	source: string,
	edit: UiEdit,
	sidecar?: LayoutSidecar | string | null,
	options?: FlowProjectionOptions
): Promise<ApplyLispUiEditResult> {
	await ensureWasmLoaded();
	const raw = applyLispUiEditJson(
		source,
		JSON.stringify(edit),
		serializeSidecar(sidecar),
		serializeOptions(options)
	);
	const parsed = parseJson<ApplyLispUiEditResult>(raw);
	if (!parsed.success) {
		return {
			success: false,
			diagnostic: parsed.diagnostic,
			diagnostics: parsed.diagnostics,
			error: parsed.error
		};
	}
	return withoutInternalNames(parsed);
}

export async function findLispNodeAtOffset(
	source: string,
	byteOffset: number,
	options?: FlowProjectionOptions
): Promise<FindLispNodeAtOffsetResult> {
	await ensureWasmLoaded();
	return parseJson<FindLispNodeAtOffsetResult>(
		findLispNodeAtOffsetJson(source, byteOffset, serializeOptions(options))
	);
}

export async function buildReplStepContext(
	source: string,
	nodeId: string
): Promise<BuildReplStepContextResult> {
	await ensureWasmLoaded();
	return parseJson<BuildReplStepContextResult>(buildReplStepContextJson(source, nodeId));
}

/**
 * Evaluates one pure expression on the engine (`POST /api/runtime/expressions/evaluate`): since
 * runtara 14.0.1 the browser's validator reads and checks a workflow but no longer runs any of
 * it. With `form`, the expression is a schema field's `:visible-when` or `:required-when`.
 */
export async function evaluateLispExpression(
	exprSource: string,
	context: EvalExpressionContext
): Promise<EvaluateLispExpressionResult> {
	try {
		const res = await core.evaluateExpression(
			'form' in context
				? { source: exprSource, form: context.form }
				: {
						source: exprSource,
						data: context.data ?? {},
						variables: context.variables ?? {},
						run: context.run ?? {},
						bindings: context.bindings ?? {}
					}
		);
		if (res.success) return { success: true, value: res.value ?? null };
		return {
			success: false,
			error:
				res.error ?? (res.reason === 'limit' ? 'The expression ran past its limits.' : 'No value.'),
			...(res.diagnostic ? { diagnostic: res.diagnostic as DiagnosticView } : {})
		};
	} catch (e) {
		return { success: false, error: e instanceof Error ? e.message : String(e) };
	}
}

export async function pruneLispLayoutSidecar(
	source: string,
	sidecar: LayoutSidecar | string
): Promise<PruneLispLayoutSidecarResult> {
	await ensureWasmLoaded();
	const serialized =
		typeof sidecar === 'string' ? sidecar : JSON.stringify(normalizeLayoutSidecar(sidecar));
	const parsed = parseJson<PruneLispLayoutSidecarResult>(
		pruneLispLayoutSidecarJson(source, serialized)
	);
	if (parsed.success) {
		return {
			success: true,
			layout: normalizeLayoutSidecar(parsed.layout)
		};
	}
	return parsed;
}

export async function extractLispWorkflowMetadata(
	source: string
): Promise<ExtractLispWorkflowMetadataResult> {
	await ensureWasmLoaded();
	return parseJson<ExtractLispWorkflowMetadataResult>(extractLispWorkflowMetadataJson(source));
}
