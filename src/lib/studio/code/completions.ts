import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete';
import type { FlowGraphView, WasmAgentInfo } from '../types';

const WF_STDLIB_COMPLETIONS: Completion[] = [
	{
		label: 'wf/log',
		type: 'function',
		detail: 'stdlib',
		info: 'Emit a structured workflow log entry: (wf/log :info "message" {:id "log-1"})'
	},
	{
		label: 'wf/delay',
		type: 'function',
		detail: 'stdlib',
		info: 'Durable sleep for duration in ms: (wf/delay 1000 {:id "delay-1"})'
	},
	{
		label: 'wf/set-state',
		type: 'function',
		detail: 'stdlib',
		info: 'Persist workflow state values: (wf/set-state {:stage "done"} {:id "set-state"})'
	},
	{
		label: 'wf/get-state',
		type: 'function',
		detail: 'stdlib',
		info: 'Read current workflow state: (wf/get-state {} {:id "get-state"})'
	},
	{
		label: 'wf/wait-for-signal',
		type: 'function',
		detail: 'stdlib',
		info: 'Pause and wait for an external signal or human decision'
	},
	{
		label: 'wf/wait-for-instances',
		type: 'function',
		detail: 'stdlib',
		info: 'Wait for child workflow instances to finish'
	},
	{
		label: 'wf/ai-agent',
		type: 'function',
		detail: 'stdlib',
		info: 'Invoke an LLM agent turn with optional tools, MCP, and memory'
	},
	{
		label: 'future',
		type: 'keyword',
		detail: 'control',
		info: 'Start a step alongside the next ones: (let [a (future ...) b (future ...)] {:a @a :b @b})'
	},
	{
		label: '@',
		type: 'keyword',
		detail: 'control',
		info: "Read a future's value, waiting for it: @a"
	},
	{
		label: 'mapv',
		type: 'function',
		detail: 'control',
		info: 'Run a step for each item, one by one: (mapv (fn [item] ...) items)'
	},
	{
		label: 'pmap',
		type: 'function',
		detail: 'control',
		info: 'Run a step for each item at the same time: ^{:parallelism 4} (pmap (fn [item] ...) items)'
	},
	{
		label: 'map-indexed',
		type: 'function',
		detail: 'control',
		info: 'Run a step for each item with its position: (map-indexed (fn [idx item] ...) items)'
	},
	{
		label: 'loop',
		type: 'keyword',
		detail: 'control',
		info: 'Repeat steps, carrying values round: (loop [prev nil idx 0] (if ... (recur ... (inc idx)) prev))'
	},
	{
		label: 'recur',
		type: 'keyword',
		detail: 'control',
		info: "Start the loop's next round with new values"
	},
	{
		label: 'try',
		type: 'function',
		detail: 'control',
		info: 'Catch a failed step: (try (fn [] ...) (fn [err] ...))'
	},
	{
		label: 'fail',
		type: 'function',
		detail: 'control',
		info: 'Fail the workflow with a structured error: (fail {:code ... :message ...})'
	}
];

const STR_STDLIB_COMPLETIONS: Completion[] = [
	{ label: 'str/trim', type: 'function', detail: 'runtara.string' },
	{ label: 'str/lower-case', type: 'function', detail: 'runtara.string' },
	{ label: 'str/upper-case', type: 'function', detail: 'runtara.string' },
	{ label: 'str/blank?', type: 'function', detail: 'runtara.string' },
	{ label: 'str/join', type: 'function', detail: 'runtara.string' },
	{ label: 'str/starts-with?', type: 'function', detail: 'runtara.string' },
	{ label: 'str/ends-with?', type: 'function', detail: 'runtara.string' },
	{ label: 'str/includes?', type: 'function', detail: 'runtara.string' },
	{ label: 'str/split', type: 'function', detail: 'runtara.string' },
	{ label: 'str/replace', type: 'function', detail: 'runtara.string' },
	{ label: 'math/round', type: 'function', detail: 'runtara.math' },
	{ label: 'math/floor', type: 'function', detail: 'runtara.math' },
	{ label: 'math/ceil', type: 'function', detail: 'runtara.math' },
	{ label: 'math/pow', type: 'function', detail: 'runtara.math' },
	{ label: 'math/sqrt', type: 'function', detail: 'runtara.math' },
	{ label: 'time/parse', type: 'function', detail: 'runtara.time' },
	{ label: 'time/format-iso', type: 'function', detail: 'runtara.time' },
	{ label: 'time/format', type: 'function', detail: 'runtara.time' },
	{ label: 'time/plus', type: 'function', detail: 'runtara.time' },
	{ label: 'time/between', type: 'function', detail: 'runtara.time' },
	{ label: 'time/round', type: 'function', detail: 'runtara.time' },
	{ label: 'time/field', type: 'function', detail: 'runtara.time' }
];

const BUILTIN_SCOPE_COMPLETIONS: Completion[] = [
	{ label: 'data', type: 'variable', detail: 'workflow input' },
	{ label: 'variables', type: 'variable', detail: 'workflow variables' },
	{ label: 'run', type: 'variable', detail: 'run metadata' },
	{ label: 'let', type: 'keyword', detail: 'binding form' },
	{ label: 'if', type: 'keyword', detail: 'branch form' },
	{ label: 'cond', type: 'keyword', detail: 'multi-branch form' },
	{ label: 'case', type: 'keyword', detail: 'match branch form' },
	{ label: 'do', type: 'keyword', detail: 'sequence form' },
	{ label: 'fn', type: 'keyword', detail: 'lambda form' }
];

export interface ClojureCompletionContextData {
	flowGraph: FlowGraphView | null;
	agents: WasmAgentInfo[];
}

export function collectClojureCompletions(data: ClojureCompletionContextData): Completion[] {
	const seen = new Set<string>();
	const options: Completion[] = [];

	const pushUnique = (item: Completion) => {
		if (seen.has(item.label)) return;
		seen.add(item.label);
		options.push(item);
	};

	for (const item of WF_STDLIB_COMPLETIONS) pushUnique(item);
	for (const item of STR_STDLIB_COMPLETIONS) pushUnique(item);
	for (const item of BUILTIN_SCOPE_COMPLETIONS) pushUnique(item);

	const aliasByNamespace = new Map<string, string>();
	for (const req of data.flowGraph?.config.requires ?? []) {
		if (req.alias) {
			aliasByNamespace.set(req.namespace, req.alias);
		}
	}

	for (const agent of data.agents) {
		const alias = aliasByNamespace.get(agent.id) ?? agent.id;
		for (const cap of agent.capabilities) {
			pushUnique({
				label: `${alias}/${cap.id}`,
				type: 'function',
				detail: cap.name || agent.name,
				info: cap.description
			});
			if (alias !== agent.id) {
				pushUnique({
					label: `${agent.id}/${cap.id}`,
					type: 'function',
					detail: cap.name || agent.name,
					info: cap.description
				});
			}
		}
	}

	if (data.flowGraph) {
		for (const node of data.flowGraph.nodes) {
			for (const binding of node.writes ?? []) {
				if (binding && binding !== '_') {
					pushUnique({
						label: binding,
						type: 'variable',
						detail: node.kind === 'Binding' ? 'pure binding' : `${node.kind} output`
					});
				}
			}
		}

		for (const helper of data.flowGraph.helpers ?? []) {
			pushUnique({
				label: helper.name,
				type: 'function',
				detail: `(${(helper.params ?? []).join(' ')})`,
				info: 'defn- workflow helper'
			});
		}

		const config = data.flowGraph.config;
		for (const key of Object.keys(config.inputs ?? {})) {
			pushUnique({ label: `:${key}`, type: 'keyword', detail: ':inputs' });
		}
		for (const key of Object.keys(config.outputs ?? {})) {
			pushUnique({ label: `:${key}`, type: 'keyword', detail: ':outputs' });
		}
		for (const key of Object.keys(config.state ?? {})) {
			pushUnique({ label: `:${key}`, type: 'keyword', detail: ':state' });
		}
		for (const key of Object.keys(config.variables ?? {})) {
			pushUnique({ label: `:${key}`, type: 'keyword', detail: ':variables' });
		}
	}

	return options;
}

/** Whether the end of `before` (a line up to the cursor) is inside a comment or a string. */
export function inCommentOrString(before: string): boolean {
	let inString = false;
	for (let i = 0; i < before.length; i++) {
		const ch = before[i];
		if (inString) {
			if (ch === '\\') i++;
			else if (ch === '"') inString = false;
		} else if (ch === '"') inString = true;
		else if (ch === ';') return true;
	}
	return inString;
}

export function buildClojureCompletionSource(
	getContextData: () => ClojureCompletionContextData
): (context: CompletionContext) => CompletionResult | null {
	return (context: CompletionContext): CompletionResult | null => {
		// Words in a comment or a string are prose, not code: nothing to complete there.
		const line = context.state.doc.lineAt(context.pos);
		if (inCommentOrString(line.text.slice(0, context.pos - line.from))) return null;
		const match = context.matchBefore(/[:a-zA-Z_*+!?'<>=/-][a-zA-Z0-9_*+!?'<>=$/.-]*/);
		if (!match && !context.explicit) return null;
		const from = match ? match.from : context.pos;
		const options = collectClojureCompletions(getContextData());
		if (options.length === 0) return null;
		return {
			from,
			options,
			validFor: /^[a-zA-Z0-9_:*+!?'<>=$/.-]*$/
		};
	};
}
