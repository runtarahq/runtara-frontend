// 1:1 TypeScript types mirroring crates/runtara-dsl & crates/runtara-validation-wasm JSON schemas.

// ---------------------------------------------------------------------------
// Spans & Diagnostics (crates/runtara-dsl/src/lisp/span.rs + lisp_bindings.rs)
// ---------------------------------------------------------------------------

export interface SourceSpanView {
	start: number;
	end: number;
	startLine: number;
	startCol: number;
	endLine: number;
	endCol: number;
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface DiagnosticView {
	code: string;
	severity: DiagnosticSeverity;
	message: string;
	hint?: string;
	span: SourceSpanView;
	nodeId?: string;
}

export interface TerminalErrorInfo {
	stepId: string;
	stepName?: string;
	code: string;
	message: string;
	category: 'transient' | 'permanent' | (string & {});
	severity: 'info' | 'warning' | 'error' | 'critical' | (string & {});
	fromSubgraph?: boolean;
}

// ---------------------------------------------------------------------------
// Shared DSL Enums & Sidecar (common.rs + ast.rs)
// ---------------------------------------------------------------------------

export type DataType =
	'string' | 'integer' | 'number' | 'boolean' | 'array' | 'object' | 'file' | 'connection';

export type LispLogLevel = 'debug' | 'info' | 'warning' | 'error';
export type ErrorCategory = 'transient' | 'permanent';
export type ErrorSeverity = 'info' | 'warning' | 'error' | 'critical';
export type LabelConcurrency = 'allow' | 'queue' | 'refuse' | 'once';
export type WaitForInstancesMode = 'all' | 'any';

export interface Position {
	x: number;
	y: number;
}

export interface Viewport {
	x: number;
	y: number;
	zoom: number;
}

export interface NodeLayout {
	position?: Position;
	collapsed?: boolean;
}

export interface LayoutSidecar {
	schemaVersion: number;
	viewport?: Viewport;
	nodes: Record<string, NodeLayout>;
}

// ---------------------------------------------------------------------------
// Data-Flow (crates/runtara-dsl/src/lisp/dataflow.rs)
// ---------------------------------------------------------------------------

export type DataFlowKind = 'binding' | 'workflowInput' | 'scopeVar' | 'state';

export interface DataFlowRead {
	binding: string;
	path?: string[];
	producerNodeId: string;
	kind: DataFlowKind;
}

export interface DataFlowEdge {
	id: string;
	fromNodeId: string;
	toNodeId: string;
	binding: string;
	paths?: string[][];
	kind: DataFlowKind;
	transitive?: boolean;
}

// ---------------------------------------------------------------------------
// Flow Projection (crates/runtara-dsl/src/lisp/flow_projection.rs)
// ---------------------------------------------------------------------------

export interface FlowProjectionOptions {
	includePureBindings?: boolean;
	includeHelpers?: boolean;
}

export type FlowNodeKind =
	| 'Start'
	| 'Finish'
	| 'Binding'
	| 'Agent'
	| 'AiAgent'
	| 'EmbedWorkflow'
	| 'Delay'
	| 'WaitForSignal'
	| 'WaitForInstances'
	| 'SetState'
	| 'GetState'
	| 'Log'
	| 'Error'
	| 'If'
	| 'Cond'
	| 'Case'
	| 'Parallel'
	| 'Split'
	| 'Loop'
	| 'Try'
	| 'Merge';

export type FlowEdgeKind = 'next' | 'branch' | 'onError' | 'join' | 'onWait';

export interface CollapsedBindingSummary {
	nodeId: string;
	bindingName: string;
	exprPreview: string;
	span: SourceSpanView;
}

export type InsertAnchor =
	| { kind: 'workflowStart' }
	| { kind: 'afterNode'; afterNodeId: string }
	| { kind: 'intoSlot'; containerNodeId: string; slot: string };

export interface AiToolSummary {
	name: string;
	toolType: 'Agent' | 'EmbedWorkflow' | 'WaitForSignal' | (string & {});
	description?: string;
	target: string;
}

export interface AiMemorySummary {
	agentId: string;
	conversationId: string;
	maxMessages?: number;
	strategy?: 'summarize' | 'sliding-window' | (string & {});
}

export interface AiMcpSummary {
	name: string;
	connection: string;
}

export interface CondArmSummary {
	testExpr: string;
}

export interface CaseArmSummary {
	matchValue: unknown;
}

export interface ParallelBranchSummary {
	name: string;
	isPure: boolean;
}

export interface TryCatchArmSummary {
	condExpr: string;
}

/** How a split is written: `mapv`, `pmap` (items in parallel) or `map-indexed` (with `vec`). */
export type SplitSyntax = 'mapv' | 'pmap' | 'mapIndexed' | 'vecMapIndexed';

/** One binding of a `loop`: its pattern and initial value, as written. */
export interface LoopBindingSummary {
	pattern: string;
	initExpr: string;
}

export type FlowNodeDetail =
	| {
			kind: 'start';
			dataParam: string;
			inputKeys?: string[];
			ctxParam?: string;
	  }
	| {
			kind: 'finish';
			returnExpr: string;
	  }
	| {
			kind: 'binding';
			pattern: string;
			boundNames?: string[];
			exprSource: string;
			isPure: boolean;
	  }
	| {
			kind: 'agent';
			agentId: string;
			capabilityId: string;
			invokeAlias?: string;
			connection?: string;
			inputs?: Record<string, string>;
			maxRetries?: number;
			retryDelayMs?: number;
			timeoutMs?: string;
			durable?: boolean;
			breakpoint: boolean;
	  }
	| {
			kind: 'aiAgent';
			connection?: string;
			model?: string;
			temperature?: string;
			maxTokens?: string;
			maxIterations?: number;
			system: string;
			user: string;
			turnTimeoutMs?: number;
			timeoutMs?: string;
			maxRetries?: number;
			retryDelayMs?: number;
			outputSchema?: Record<string, unknown>;
			tools?: AiToolSummary[];
			memory?: AiMemorySummary;
			mcp?: AiMcpSummary[];
			durable?: boolean;
			breakpoint: boolean;
	  }
	| {
			kind: 'embedWorkflow';
			childWorkflowId: string;
			childVersion: string;
			invokeAlias?: string;
			inputs?: Record<string, string>;
			maxRetries?: number;
			retryDelayMs?: number;
			timeoutMs?: string;
			durable?: boolean;
			breakpoint: boolean;
	  }
	| {
			kind: 'delay';
			durationMs: string;
			breakpoint: boolean;
	  }
	| {
			kind: 'waitForSignal';
			timeoutMs?: string;
			responseSchema?: Record<string, unknown>;
			actionKey?: string;
			actionCorrelation?: Record<string, string>;
			actionContext?: Record<string, string>;
			onWaitSignalVar?: string;
			breakpoint: boolean;
	  }
	| {
			kind: 'waitForInstances';
			instanceIds: string;
			mode: WaitForInstancesMode | (string & {});
			deadlineMs?: string;
			breakpoint: boolean;
	  }
	| {
			kind: 'setState';
			values?: Record<string, string>;
			breakpoint: boolean;
	  }
	| {
			kind: 'getState';
			breakpoint: boolean;
	  }
	| {
			kind: 'log';
			level: LispLogLevel;
			message: string;
			context?: Record<string, string>;
			breakpoint: boolean;
	  }
	| {
			kind: 'error';
			category: ErrorCategory;
			code: string;
			message: string;
			severity?: ErrorSeverity;
			context?: Record<string, string>;
			breakpoint: boolean;
	  }
	| {
			kind: 'if';
			condExpr: string;
			hasElse: boolean;
	  }
	| {
			kind: 'cond';
			arms?: CondArmSummary[];
			hasElse: boolean;
	  }
	| {
			kind: 'case';
			scrutineeExpr: string;
			arms?: CaseArmSummary[];
			hasElse: boolean;
	  }
	| {
			kind: 'parallel';
			branches?: ParallelBranchSummary[];
	  }
	| {
			kind: 'split';
			syntax: SplitSyntax | (string & {});
			itemVar: string;
			indexVar?: string;
			collectionExpr: string;
			parallelism?: string;
			maxRetries?: number;
			retryDelayMs?: number;
			timeoutMs?: string;
			durable?: boolean;
			breakpoint: boolean;
	  }
	| {
			/** `(loop [...] ... (recur ...))`: its shape is edited in the source. */
			kind: 'loop';
			bindings: LoopBindingSummary[];
			timeoutMs?: string;
			durable?: boolean;
			breakpoint: boolean;
	  }
	| {
			kind: 'try';
			errorVar: string;
			catchArms?: TryCatchArmSummary[];
			hasElse: boolean;
	  }
	| {
			kind: 'merge';
			branchOwnerId: string;
	  };

export interface FlowNode {
	id: string;
	runtimeStepId?: string;
	altRuntimeStepIds?: string[];
	/**
	 * Whether the author named the step (runtara 16); absent from an older projection, read as
	 * named.
	 */
	named?: boolean;
	/** The step this one continues, by runtime step id (runtara 16); absent or null when none. */
	continuationOf?: string | null;
	kind: FlowNodeKind;
	label: string;
	subtitle?: string;
	span: SourceSpanView;
	parentId?: string;
	slot?: string;
	isContainer?: boolean;
	collapsed?: boolean;
	children?: string[];
	writes?: string[];
	reads?: DataFlowRead[];
	callsHelpers?: string[];
	detail: FlowNodeDetail;
	sourceSnippet?: string;
	/** The note of the node's construct: the comment above it in the source. */
	note?: string;
}

export interface FlowEdge {
	id: string;
	from: string;
	to: string;
	kind: FlowEdgeKind;
	label?: string;
	collapsedBindings?: CollapsedBindingSummary[];
	insertAnchor?: InsertAnchor;
}

export interface HelperSummary {
	name: string;
	params?: string[];
	span: SourceSpanView;
	sourceSnippet?: string;
	calledBy?: string[];
	note?: string;
}

export interface RequireSummary {
	namespace: string;
	alias?: string;
	kind: 'core' | 'runtaraString' | 'runtaraMath' | 'agent' | 'workflow' | (string & {});
}

export interface VariableSummary {
	type: DataType;
	value: unknown;
	description?: string;
}

export interface WorkflowConfigSummary {
	durable?: boolean;
	carryStateForward?: boolean;
	keepLatestPerLabel?: boolean;
	labelConcurrency?: LabelConcurrency;
	labelRequired?: boolean;
	executionTimeoutMs?: number;
	/** `:max-lifetime` as written, e.g. "30d": how long a run may live, waits included. */
	maxLifetime?: string;
	rateLimitBudgetMs: number;
	inputs?: Record<string, unknown>;
	outputs?: Record<string, unknown>;
	state?: Record<string, unknown>;
	variables?: Record<string, VariableSummary>;
	requires?: RequireSummary[];
}

export interface FlowGraphView {
	workflowName: string;
	namespace?: string;
	description?: string;
	config: WorkflowConfigSummary;
	nodes: FlowNode[];
	edges: FlowEdge[];
	dataFlowEdges?: DataFlowEdge[];
	helpers?: HelperSummary[];
	/** The workflow's note: the comment above `(ns …)`. */
	note?: string;
	viewport?: Viewport;
	orphanedLayoutKeys?: string[];
}

// ---------------------------------------------------------------------------
// UiEdit Engine (crates/runtara-dsl/src/lisp/ui_edits.rs)
// ---------------------------------------------------------------------------

export interface RequireSpecInput {
	namespace: string;
	alias?: string | null;
}

export type MoveDirection = 'up' | 'down';
export type SchemaTarget = 'inputs' | 'outputs' | 'state';

export interface SchemaFieldInput {
	type: DataType;
	description?: string | null;
	required?: boolean;
	nullable?: boolean | null;
	default?: unknown;
	example?: unknown;
	items?: SchemaFieldInput | null;
	enum?: unknown[] | null;
	integration?: string | null;
	properties?: Record<string, SchemaFieldInput> | null;
	label?: string | null;
	placeholder?: string | null;
	order?: number | null;
	format?: string | null;
	min?: number | null;
	max?: number | null;
	pattern?: string | null;
	visibleWhen?: string | null;
	requiredWhen?: string | null;
}

export interface VariableInput {
	type: DataType;
	value: unknown;
	description?: string | null;
}

export interface AiMemoryInput {
	agentId: string;
	connection?: string | null;
	conversationId: string;
	maxMessages?: number | null;
	strategy?: 'summarize' | 'sliding-window' | null;
}

export interface AiMcpInput {
	connection: string;
}

export type AiToolInput =
	| {
			toolType: 'agent';
			description?: string | null;
			agentId: string;
			capabilityId: string;
			connection?: string | null;
			fixedInputs?: Record<string, string>;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
	  }
	| {
			toolType: 'embedWorkflow';
			description?: string | null;
			childWorkflowId: string;
			childVersion?: string | null;
			fixedInputs?: Record<string, string>;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
	  }
	| {
			toolType: 'waitForSignal';
			description?: string | null;
			timeoutMs?: string | null;
			responseSchema?: Record<string, SchemaFieldInput>;
			actionKey?: string | null;
			actionCorrelation?: Record<string, string>;
			actionContext?: Record<string, string>;
	  };

/**
 * Clearing semantics on patch fields:
 * - Scalar/nested patch (`T | null` via `deserialize_patch`): omit (`undefined`) preserves, `null` clears, value sets.
 * - Map-typed fields (`Record<string, ...>` via `#[serde(default)]`): omit/`null` preserves, `{}` clears.
 */
export type UiEdit =
	| {
			op: 'insertAt';
			anchor: InsertAnchor;
			bindingName?: string | null;
			exprSource: string;
			ensureRequires?: RequireSpecInput[];
	  }
	| { op: 'deleteNode'; nodeId: string }
	| { op: 'moveBinding'; nodeId: string; direction: MoveDirection }
	| {
			op: 'updateStepConfig';
			nodeId: string;
			id?: string | null;
			name?: string | null;
			breakpoint?: boolean;
			durable?: boolean | null;
			timeoutMs?: string | null;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			durationMs?: string;
			logLevel?: LispLogLevel;
			message?: string;
			context?: Record<string, string>;
			errorCategory?: ErrorCategory;
			errorCode?: string;
			errorSeverity?: ErrorSeverity | null;
			stateValues?: Record<string, string>;
			instanceIds?: string;
			waitMode?: WaitForInstancesMode;
			deadlineMs?: string | null;
			responseSchema?: Record<string, SchemaFieldInput>;
			actionKey?: string | null;
			actionCorrelation?: Record<string, string>;
			actionContext?: Record<string, string>;
			onWaitSignalVar?: string | null;
			parallelism?: string | null;
			dontStopOnFailed?: boolean | null;
			maxIterations?: number | null;
	  }
	| {
			op: 'updateAgentStep';
			nodeId: string;
			id?: string | null;
			name?: string | null;
			agentId?: string;
			capabilityId?: string;
			connection?: string | null;
			inputs?: Record<string, string>;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
			durable?: boolean | null;
			breakpoint?: boolean;
	  }
	| {
			op: 'updateAiAgentStep';
			nodeId: string;
			id?: string | null;
			name?: string | null;
			connection?: string | null;
			system?: string;
			user?: string;
			model?: string | null;
			temperature?: string | null;
			maxTokens?: string | null;
			maxIterations?: number | null;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
			turnTimeoutMs?: number | null;
			outputSchema?: Record<string, SchemaFieldInput>;
			tools?: Record<string, AiToolInput>;
			memory?: AiMemoryInput | null;
			mcp?: Record<string, AiMcpInput>;
			durable?: boolean | null;
			breakpoint?: boolean;
	  }
	| {
			op: 'updateEmbedStep';
			nodeId: string;
			id?: string | null;
			name?: string | null;
			childWorkflowId?: string;
			childVersion?: string;
			inputs?: Record<string, string>;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
			durable?: boolean | null;
			breakpoint?: boolean;
	  }
	| {
			op: 'updateControlExpr';
			nodeId: string;
			condExpr?: string;
			scrutineeExpr?: string;
			caseMatchValues?: unknown[];
			armTests?: string[];
			errorVar?: string;
			catchConds?: string[];
			branchNames?: string[];
			itemVar?: string;
			indexVar?: string | null;
			collectionExpr?: string;
			parallelism?: string | null;
			id?: string | null;
			name?: string | null;
			maxRetries?: number | null;
			retryDelayMs?: number | null;
			timeoutMs?: string | null;
			durable?: boolean | null;
			breakpoint?: boolean;
			removeArmIndex?: number;
			removeElse?: boolean;
	  }
	| {
			op: 'updateBindingExpr';
			nodeId: string;
			pattern?: string | null;
			exprSource?: string | null;
	  }
	| { op: 'updateReturnExpr'; exprSource: string }
	| {
			op: 'wrapInIf';
			nodeId: string;
			condSource: string;
			elseSource?: string | null;
	  }
	| {
			op: 'wrapInTry';
			nodeId: string;
			errorVar?: string | null;
			catchCondSource?: string | null;
			catchHandlerSource?: string | null;
			elseSource?: string | null;
	  }
	| {
			op: 'wrapInSplit';
			nodeId: string;
			collectionSource: string;
			itemVar?: string | null;
			indexVar?: string | null;
	  }
	| {
			op: 'wrapInWhile';
			nodeId: string;
			conditionSource: string;
			prevVar?: string | null;
			indexVar?: string | null;
			maxIterations?: number | null;
	  }
	| {
			op: 'wrapInParallel';
			nodeId: string;
			branchName?: string | null;
			secondBranchName?: string | null;
			secondBranchSource?: string | null;
	  }
	| {
			op: 'unwrapContainer';
			nodeId: string;
			keepSlot?: string | null;
	  }
	| {
			op: 'addParallelBranch';
			nodeId: string;
			branchName: string;
			exprSource?: string | null;
	  }
	| { op: 'removeParallelBranch'; nodeId: string; branchName: string }
	| {
			op: 'addCondArm';
			nodeId: string;
			testSource?: string | null;
			bodySource?: string | null;
	  }
	| {
			op: 'addCaseArm';
			nodeId: string;
			matchValue?: unknown;
			bodySource?: string | null;
	  }
	| {
			op: 'addTryCatchArm';
			nodeId: string;
			condSource?: string | null;
			handlerSource?: string | null;
	  }
	| {
			op: 'updateWorkflowConfig';
			namespace?: string;
			name?: string;
			description?: string | null;
			durable?: boolean | null;
			carryStateForward?: boolean | null;
			keepLatestPerLabel?: boolean | null;
			labelConcurrency?: LabelConcurrency | null;
			labelRequired?: boolean | null;
			executionTimeoutMs?: number | null;
			rateLimitBudgetMs?: number;
			dataParam?: string;
			ctxParam?: string | null;
	  }
	| {
			op: 'upsertSchemaField';
			target: SchemaTarget;
			fieldName: string;
			previousName?: string | null;
			field: SchemaFieldInput;
	  }
	| { op: 'deleteSchemaField'; target: SchemaTarget; fieldName: string }
	| {
			op: 'upsertVariable';
			name: string;
			previousName?: string | null;
			variable: VariableInput;
	  }
	| { op: 'deleteVariable'; name: string }
	| {
			op: 'upsertHelper';
			name: string;
			previousName?: string | null;
			params: string[];
			bodySource: string;
	  }
	| { op: 'deleteHelper'; name: string }
	/** Write, replace or (text null/empty) remove a node's note: the comment above its construct. */
	| { op: 'setNote'; nodeId: string; text?: string | null }
	// Legacy compatibility ops:
	| { op: 'setStepName'; stepId: string; name?: string | null }
	| { op: 'setBreakpoint'; stepId: string; breakpoint: boolean }
	| { op: 'setTimeoutMs'; stepId: string; timeoutMs?: number | null }
	| { op: 'insertAfter'; afterStepId: string; bindingName: string; exprSource: string }
	| { op: 'deleteStep'; stepId: string };

// ---------------------------------------------------------------------------
// REPL Step Context (crates/runtara-dsl/src/lisp/repl_wrap.rs)
// ---------------------------------------------------------------------------

export interface ReplRequire {
	namespace: string;
	alias?: string;
}

export interface ReplScopeBinding {
	name: string;
	producerNodeId: string;
	kind: DataFlowKind;
}

export interface ReplStepContext {
	requires: ReplRequire[];
	helpers: string[];
	expression: string;
	inScopeBindings: ReplScopeBinding[];
	stateSchema: Record<string, DataType>;
	variables: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Agent Catalog Types (crates/runtara-dsl/src/agent_meta.rs)
// ---------------------------------------------------------------------------

export interface WasmKnownErrorInfo {
	code: string;
	description: string;
	kind: 'transient' | 'permanent' | (string & {});
	attributes?: string[];
}

export interface WasmFieldTypeInfo {
	type: string;
	format?: string;
	displayName?: string;
	description?: string;
	fields?: WasmOutputField[];
	items?: WasmFieldTypeInfo;
	nullable?: boolean;
}

export interface WasmOutputField {
	name: string;
	displayName?: string;
	description?: string;
	type: string;
	format?: string;
	example?: unknown;
	nullable?: boolean;
	items?: WasmFieldTypeInfo;
	fields?: WasmOutputField[];
}

export interface WasmCapabilityField {
	name: string;
	displayName?: string;
	description?: string;
	type: string;
	format?: string;
	items?: WasmFieldTypeInfo;
	required: boolean;
	default?: unknown;
	example?: unknown;
	enum?: string[];
	schema?: Record<string, unknown>;
}

export interface WasmCapabilityInfo {
	id: string;
	name: string;
	displayName?: string;
	description?: string;
	inputType: string;
	inputs: WasmCapabilityField[];
	output: WasmFieldTypeInfo;
	hasSideEffects: boolean;
	isIdempotent: boolean;
	rateLimited: boolean;
	trusted: boolean;
	suspends?: boolean;
	knownErrors?: WasmKnownErrorInfo[];
	tags?: string[];
	workflowRun?: { workflowId: string; version: number; parks?: boolean };
}

export interface WasmAgentInfo {
	id: string;
	name: string;
	description: string;
	hasSideEffects: boolean;
	supportsConnections: boolean;
	integrationIds: string[];
	capabilities: WasmCapabilityInfo[];
}

// ---------------------------------------------------------------------------
// WASM Response Envelopes (crates/runtara-validation-wasm/src/lisp_bindings.rs & lib.rs)
// ---------------------------------------------------------------------------

export type ValidateLispWorkflowResult =
	| {
			success: true;
			valid: boolean;
			workflowName?: string;
			diagnostics: DiagnosticView[];
			errors: string[];
			warnings: string[];
			terminalErrors?: TerminalErrorInfo[];
			flowGraph?: FlowGraphView;
	  }
	| {
			success: false;
			valid: false;
			diagnostics: DiagnosticView[];
			errors: string[];
			warnings: string[];
			error: string;
	  };

export type FormatLispWorkflowResult =
	| { success: true; formatted: string; diagnostics: DiagnosticView[] }
	| { success: false; diagnostics: DiagnosticView[]; error: string };

export type ProjectLispFlowGraphResult =
	| { success: true; flowGraph: FlowGraphView; diagnostics: DiagnosticView[] }
	| {
			success: false;
			diagnostic?: DiagnosticView;
			diagnostics?: DiagnosticView[];
			error: string;
	  };

export type ApplyLispUiEditResult =
	| {
			success: true;
			source: string;
			diagnostics: DiagnosticView[];
			flowGraph: FlowGraphView;
			sidecarJson?: string;
	  }
	| {
			success: false;
			diagnostic?: DiagnosticView;
			diagnostics?: DiagnosticView[];
			error: string;
	  };

export type FindLispNodeAtOffsetResult =
	| { success: true; nodeId?: string; span?: SourceSpanView }
	| { success: false; diagnostic?: DiagnosticView; error: string };

export type BuildReplStepContextResult =
	| ({ success: true } & ReplStepContext)
	| { success: false; diagnostic?: DiagnosticView; error: string };

export interface EvalExpressionWorkflowContext {
	data?: unknown;
	variables?: Record<string, unknown>;
	run?: Record<string, unknown>;
	bindings?: Record<string, unknown>;
}

export type EvalExpressionContext =
	{ form: Record<string, unknown> } | EvalExpressionWorkflowContext;

export type EvaluateLispExpressionResult =
	| { success: true; value: unknown }
	| { success: false; diagnostic?: DiagnosticView; error: string };

export type PruneLispLayoutSidecarResult =
	| { success: true; layout: LayoutSidecar }
	| { success: false; diagnostic?: DiagnosticView; error: string };

export interface LispWorkflowMetadata {
	namespace: string | null;
	name: string;
	description: string | null;
	inputKeys: string[];
	outputKeys: string[];
	stateKeys: string[];
	variableKeys: string[];
	requiredAgents: string[];
	childWorkflows: string[];
	terminalErrors: TerminalErrorInfo[];
	durable: boolean | null;
	keepLatestPerLabel: boolean | null;
	carryStateForward: boolean | null;
}

export type ExtractLispWorkflowMetadataResult =
	| { success: true; metadata: LispWorkflowMetadata }
	| { success: false; diagnostic?: DiagnosticView; error: string };

export type InitAgentCatalogResult =
	{ success: true; agentCount: number } | { success: false; error: string };

export type AddAgentCapabilitiesResult =
	| { success: true; agentCount: number; capabilityCount: number; complete: boolean }
	| { success: false; error: string };
