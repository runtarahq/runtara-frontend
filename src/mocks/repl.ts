import type {
	AgentInfo,
	ReplEvalRequest,
	ReplEvalResponse,
	ReplTraceEvent
} from '#lib/api/types.js';
import type { DiagnosticView } from '#lib/studio/types.js';
import { validateLispWorkflow } from '#lib/studio/wasm.js';
import { evaluateMockExpression } from './expressions';

export const AGENT_CATALOG_MOCK: AgentInfo[] = [
	{
		id: 'http',
		name: 'HTTP',
		description: 'Make outbound HTTP requests to REST and GraphQL APIs.',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['http_bearer'],
		capabilities: [
			{
				id: 'http-request',
				name: 'HTTP Request',
				displayName: 'HTTP Request',
				description: 'Execute an HTTP request and parse the response.',
				inputType: 'HttpRequestInput',
				inputs: [
					{ name: 'method', type: 'string', required: false, default: 'GET' },
					{ name: 'url', type: 'string', required: true },
					{ name: 'headers', type: 'object', required: false },
					{ name: 'body', type: 'object', required: false }
				],
				output: { type: 'object', displayName: 'HTTP Response' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: true,
				trusted: false
			}
		]
	},
	{
		id: 'slack',
		name: 'Slack',
		description: 'Post notifications and interactive updates to Slack channels.',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['slack_bot'],
		capabilities: [
			{
				id: 'post-message',
				name: 'Post Message',
				displayName: 'Post Message',
				description: 'Post a message to a Slack channel.',
				inputType: 'SlackPostMessageInput',
				inputs: [
					{ name: 'channel', type: 'string', required: true },
					{ name: 'text', type: 'string', required: true }
				],
				output: { type: 'object', displayName: 'Slack Message' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: true,
				trusted: false
			}
		]
	},
	{
		id: 'email',
		name: 'Email',
		description: 'Send transactional emails via configured mail provider.',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['smtp', 'sendgrid_api_key'],
		capabilities: [
			{
				id: 'send-email',
				name: 'Send Email',
				displayName: 'Send Email',
				description: 'Send an email message.',
				inputType: 'SendEmailInput',
				inputs: [
					{ name: 'to', type: 'string', required: true },
					{ name: 'subject', type: 'string', required: true },
					{ name: 'body', type: 'string', required: true }
				],
				output: { type: 'object', displayName: 'Email Receipt' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: true,
				trusted: false
			}
		]
	},
	{
		id: 'postgres',
		name: 'PostgreSQL',
		description: 'Execute parameterized SQL queries against PostgreSQL.',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['postgres_dsn'],
		capabilities: [
			{
				id: 'query',
				name: 'Run Query',
				displayName: 'Run Query',
				description: 'Run a SQL query and return rows.',
				inputType: 'PostgresQueryInput',
				inputs: [
					{ name: 'sql', type: 'string', required: true },
					{ name: 'params', type: 'array', required: false }
				],
				output: { type: 'object', displayName: 'Query Result' },
				hasSideEffects: false,
				isIdempotent: true,
				rateLimited: false,
				trusted: false
			}
		]
	},
	{
		id: 'crm',
		name: 'CRM',
		description: 'Read and update customer records in CRM.',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['hubspot_private_app'],
		capabilities: [
			{
				id: 'get-contact',
				name: 'Get Contact',
				displayName: 'Get Contact',
				description: 'Look up a contact by ID or email.',
				inputType: 'CrmGetContactInput',
				inputs: [{ name: 'email', type: 'string', required: true }],
				output: { type: 'object', displayName: 'Contact' },
				hasSideEffects: false,
				isIdempotent: true,
				rateLimited: true,
				trusted: false
			}
		]
	},
	{
		id: 'utils',
		name: 'Utils',
		description: 'Deterministic and utility primitives for workflows.',
		hasSideEffects: false,
		supportsConnections: false,
		integrationIds: [],
		capabilities: [
			{
				id: 'uuid',
				name: 'Generate UUID',
				displayName: 'Generate UUID',
				description: 'Generate a UUID v4 string.',
				inputType: 'UuidInput',
				inputs: [],
				output: { type: 'string', displayName: 'UUID' },
				hasSideEffects: false,
				isIdempotent: false,
				rateLimited: false,
				trusted: false
			}
		]
	},
	{
		id: 'transform',
		name: 'Transform',
		description: 'Structured data shaping and mapping capabilities.',
		hasSideEffects: false,
		supportsConnections: false,
		integrationIds: [],
		capabilities: [
			{
				id: 'pick-fields',
				name: 'Pick Fields',
				displayName: 'Pick Fields',
				description: 'Select specific keys from an object.',
				inputType: 'PickFieldsInput',
				inputs: [
					{ name: 'input', type: 'object', required: true },
					{ name: 'keys', type: 'array', required: true }
				],
				output: { type: 'object', displayName: 'Transformed Object' },
				hasSideEffects: false,
				isIdempotent: true,
				rateLimited: false,
				trusted: false
			}
		]
	},
	{
		id: 'tables',
		name: 'Tables',
		description: "Read and write rows in the workspace's tables.",
		hasSideEffects: true,
		supportsConnections: false,
		integrationIds: [],
		capabilities: [
			{
				id: 'query-rows',
				name: 'Query Rows',
				displayName: 'Query Rows',
				description: 'Read the rows of a table that match a filter.',
				inputType: 'TableQueryInput',
				inputs: [
					{ name: 'table', type: 'string', required: true },
					{ name: 'where', type: 'object', required: false },
					{ name: 'limit', type: 'integer', required: false }
				],
				output: { type: 'object', displayName: 'Rows' },
				hasSideEffects: false,
				isIdempotent: true,
				rateLimited: false,
				trusted: false
			},
			{
				id: 'insert-row',
				name: 'Insert Row',
				displayName: 'Insert Row',
				description: 'Add a row to a table.',
				inputType: 'TableInsertInput',
				inputs: [
					{ name: 'table', type: 'string', required: true },
					{ name: 'row', type: 'object', required: true }
				],
				output: { type: 'object', displayName: 'Inserted Row' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: false,
				trusted: false
			},
			{
				id: 'update-rows',
				name: 'Update Rows',
				displayName: 'Update Rows',
				description: 'Change the rows of a table that match a filter.',
				inputType: 'TableUpdateInput',
				inputs: [
					{ name: 'table', type: 'string', required: true },
					{ name: 'where', type: 'object', required: true },
					{ name: 'set', type: 'object', required: true }
				],
				output: { type: 'object', displayName: 'Update Result' },
				hasSideEffects: true,
				isIdempotent: true,
				rateLimited: false,
				trusted: false
			}
		]
	},
	{
		// A workflow published as an agent: an AI agent is an ordinary workflow, called like any
		// agent (runtara's docs/ai-agent-workflow.md).
		id: 'ai-agent',
		name: 'AI agent',
		description: 'Asks a model in turns and calls the workflows it may use as tools.',
		hasSideEffects: true,
		supportsConnections: false,
		integrationIds: [],
		capabilities: [
			{
				id: 'run',
				name: 'Run',
				displayName: 'Run',
				description: 'Answer a request with a model, calling tools as it asks.',
				inputType: 'AiAgentInput',
				inputs: [
					{ name: 'system', type: 'string', required: true },
					{ name: 'user', type: 'string', required: true },
					{ name: 'llm', type: 'string', required: true },
					{ name: 'model', type: 'string', required: false },
					{ name: 'scope', type: 'object', required: false },
					{ name: 'outputSchema', type: 'object', required: false }
				],
				output: { type: 'object', displayName: 'Answer' },
				hasSideEffects: true,
				isIdempotent: false,
				rateLimited: false,
				trusted: false
			}
		]
	}
];

function skipWsAndComments(src: string, idx: number): number {
	let i = idx;
	while (i < src.length) {
		const ch = src[i];
		if (/\s|,/.test(ch)) {
			i++;
		} else if (ch === ';') {
			while (i < src.length && src[i] !== '\n') i++;
		} else {
			break;
		}
	}
	return i;
}

function readBalancedForm(src: string, start: number): { text: string; end: number } | null {
	const i0 = skipWsAndComments(src, start);
	if (i0 >= src.length) return null;
	const first = src[i0];
	if (first === '(' || first === '[' || first === '{' || (first === '#' && src[i0 + 1] === '{')) {
		const stack: string[] = [];
		let i = i0;
		if (first === '#') {
			stack.push('}');
			i += 2;
		} else {
			stack.push(first === '(' ? ')' : first === '[' ? ']' : '}');
			i += 1;
		}
		while (i < src.length && stack.length > 0) {
			const ch = src[i];
			if (ch === '"') {
				i++;
				while (i < src.length) {
					if (src[i] === '\\') {
						i += 2;
					} else if (src[i] === '"') {
						i++;
						break;
					} else {
						i++;
					}
				}
			} else if (ch === ';') {
				while (i < src.length && src[i] !== '\n') i++;
			} else if (ch === '(' || ch === '[' || ch === '{') {
				stack.push(ch === '(' ? ')' : ch === '[' ? ']' : '}');
				i++;
			} else if (ch === ')' || ch === ']' || ch === '}') {
				if (stack[stack.length - 1] !== ch) return null;
				stack.pop();
				i++;
			} else {
				i++;
			}
		}
		if (stack.length > 0) return null;
		return { text: src.slice(i0, i), end: i };
	}
	if (first === '"') {
		let i = i0 + 1;
		while (i < src.length) {
			if (src[i] === '\\') i += 2;
			else if (src[i] === '"') {
				i++;
				return { text: src.slice(i0, i), end: i };
			} else i++;
		}
		return null;
	}
	let i = i0;
	while (i < src.length && !/[\s,()[\]{};"]/.test(src[i])) i++;
	if (i === i0) return null;
	return { text: src.slice(i0, i), end: i };
}

function stripLineComments(src: string): string {
	let out = '';
	let i = 0;
	while (i < src.length) {
		const ch = src[i];
		if (ch === '"') {
			const start = i;
			i++;
			while (i < src.length) {
				if (src[i] === '\\') {
					i += 2;
				} else if (src[i] === '"') {
					i++;
					break;
				} else {
					i++;
				}
			}
			out += src.slice(start, i);
		} else if (ch === ';') {
			while (i < src.length && src[i] !== '\n') {
				i++;
			}
		} else {
			out += ch;
			i++;
		}
	}
	return out;
}

function splitListForms(listSrc: string): string[] | null {
	const trimmed = stripLineComments(listSrc).trim();
	if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return null;
	const outer = readBalancedForm(trimmed, 0);
	if (!outer || outer.end !== trimmed.length) return null;
	const inner = trimmed.slice(1, -1);
	const forms: string[] = [];
	let pos = 0;
	while (pos < inner.length) {
		const nextPos = skipWsAndComments(inner, pos);
		if (nextPos >= inner.length) break;
		const form = readBalancedForm(inner, nextPos);
		if (!form || form.end <= nextPos) return null;
		forms.push(form.text);
		pos = form.end;
	}
	return forms;
}

interface ParsedHelper {
	name: string;
	params: string[];
	body: string;
}

function parseParamVector(paramsStr: string): string[] | null {
	const trimmed = paramsStr.trim();
	if (!trimmed.startsWith('[') || !trimmed.endsWith(']')) return null;
	const outer = readBalancedForm(trimmed, 0);
	if (!outer || outer.end !== trimmed.length) return null;
	const inner = trimmed.slice(1, -1);
	const params: string[] = [];
	let pos = 0;
	while (pos < inner.length) {
		const np = skipWsAndComments(inner, pos);
		if (np >= inner.length) break;
		const f = readBalancedForm(inner, np);
		if (!f || f.end <= np) return null;
		params.push(f.text);
		pos = f.end;
	}
	return params;
}

function parseHelpers(helpers: string[] | undefined): Map<string, ParsedHelper> {
	const map = new Map<string, ParsedHelper>();
	for (const raw of helpers ?? []) {
		const forms = splitListForms(raw);
		if (!forms || forms.length < 4 || forms[0] !== 'defn-') continue;
		const name = forms[1];
		if (!name || /^["[\]{}()]/.test(name)) continue;
		let paramsIdx = 2;
		if (forms[paramsIdx]?.startsWith('"')) {
			paramsIdx += 1;
		}
		if (forms.length <= paramsIdx + 1) continue;
		const params = parseParamVector(forms[paramsIdx]);
		if (!params) continue;
		const bodyForms = forms.slice(paramsIdx + 1);
		const body = bodyForms.length === 1 ? bodyForms[0] : `(do ${bodyForms.join(' ')})`;
		map.set(name, { name, params, body });
	}
	return map;
}

function expandHelperCalls(
	expr: string,
	helpers: Map<string, ParsedHelper>,
	depth = 0,
	counter: { n: number } = { n: 0 }
): string {
	if (helpers.size === 0 || depth > 8) return expr;
	const trimmed = stripLineComments(expr).trim();
	if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
		const forms = splitListForms(trimmed);
		if (forms && forms.length >= 1) {
			const head = forms[0];
			const helper = helpers.get(head);
			if (helper && helper.params.length === forms.length - 1) {
				const expandedArgs = forms
					.slice(1)
					.map((a) => expandHelperCalls(a, helpers, depth + 1, counter));
				const expandedBody = expandHelperCalls(helper.body, helpers, depth + 1, counter);
				if (helper.params.length === 0) return expandedBody;
				const temps = helper.params.map(() => `__repl_arg_${counter.n++}`);
				const tempBindings = expandedArgs.map((arg, idx) => `${temps[idx]} ${arg}`);
				const paramBindings = helper.params.map((p, idx) => `${p} ${temps[idx]}`);
				return `(let [${[...tempBindings, ...paramBindings].join(' ')}] ${expandedBody})`;
			}
			return `(${forms.map((f) => expandHelperCalls(f, helpers, depth + 1, counter)).join(' ')})`;
		}
	}
	if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
		const outer = readBalancedForm(trimmed, 0);
		if (outer && outer.end === trimmed.length) {
			const inner = trimmed.slice(1, -1);
			const items: string[] = [];
			let pos = 0;
			while (pos < inner.length) {
				const np = skipWsAndComments(inner, pos);
				if (np >= inner.length) break;
				const f = readBalancedForm(inner, np);
				if (!f || f.end <= np) return expr;
				items.push(expandHelperCalls(f.text, helpers, depth + 1, counter));
				pos = f.end;
			}
			return `[${items.join(' ')}]`;
		}
	}
	if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
		const outer = readBalancedForm(trimmed, 0);
		if (outer && outer.end === trimmed.length) {
			const inner = trimmed.slice(1, -1);
			const items: string[] = [];
			let pos = 0;
			while (pos < inner.length) {
				const np = skipWsAndComments(inner, pos);
				if (np >= inner.length) break;
				const f = readBalancedForm(inner, np);
				if (!f || f.end <= np) return expr;
				items.push(expandHelperCalls(f.text, helpers, depth + 1, counter));
				pos = f.end;
			}
			return `{${items.join(' ')}}`;
		}
	}
	if (trimmed.startsWith('#{') && trimmed.endsWith('}')) {
		const outer = readBalancedForm(trimmed, 0);
		if (outer && outer.end === trimmed.length) {
			const inner = trimmed.slice(2, -1);
			const items: string[] = [];
			let pos = 0;
			while (pos < inner.length) {
				const np = skipWsAndComments(inner, pos);
				if (np >= inner.length) break;
				const f = readBalancedForm(inner, np);
				if (!f || f.end <= np) return expr;
				items.push(expandHelperCalls(f.text, helpers, depth + 1, counter));
				pos = f.end;
			}
			return `#{${items.join(' ')}}`;
		}
	}
	return expr;
}

function toClojureLiteral(val: unknown): string {
	if (val === null || val === undefined) return 'nil';
	if (typeof val === 'boolean') return val ? 'true' : 'false';
	if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'nil';
	if (typeof val === 'string') return JSON.stringify(val);
	if (Array.isArray(val)) return `[${val.map((v) => toClojureLiteral(v)).join(' ')}]`;
	if (typeof val === 'object') {
		const entries = Object.entries(val as Record<string, unknown>).map(
			([k, v]) => `:${k} ${toClojureLiteral(v)}`
		);
		return `{${entries.join(' ')}}`;
	}
	return 'nil';
}

function variableType(v: unknown): string {
	if (typeof v === 'number') return Number.isInteger(v) ? ':integer' : ':number';
	if (typeof v === 'boolean') return ':boolean';
	if (typeof v === 'string') return ':string';
	if (Array.isArray(v)) return ':array';
	return ':object';
}

function buildValidationWrapper(
	exprOrFn: string,
	req: ReplEvalRequest,
	extraHelper?: string
): string {
	const reqSpecs: string[] = ['[runtara.core :as wf]', '[runtara.string :as str]'];
	const seenNs = new Set<string>(['runtara.core', 'runtara.string']);
	for (const r of req.requires ?? []) {
		const entry = r as { namespace?: string; alias?: string };
		if (!entry.namespace || seenNs.has(entry.namespace)) continue;
		seenNs.add(entry.namespace);
		reqSpecs.push(entry.alias ? `[${entry.namespace} :as ${entry.alias}]` : `[${entry.namespace}]`);
	}
	const helpersBlock = [...(req.helpers ?? []), ...(extraHelper ? [extraHelper] : [])].join('\n\n');
	const localsEntries = Object.entries(req.locals ?? {}).map(
		([k, v]) => `${k} ${toClojureLiteral(v)}`
	);
	const body =
		localsEntries.length > 0 ? `(let [${localsEntries.join(' ')}]\n  ${exprOrFn}\n)` : exprOrFn;

	// Declare the variables the request brings: the validator rejects undeclared ones (L043).
	const variableEntries = Object.entries(req.variables ?? {}).map(
		([k, v]) => `:${k} {:type ${variableType(v)} :value ${toClojureLiteral(v)}}`
	);
	const variablesConfig = variableEntries.length
		? `\n   :variables {${variableEntries.join('\n               ')}}`
		: '';

	return `(ns repl.session
  (:require ${reqSpecs.join('\n            ')}))

(def config
  {:name "REPL Session"${variablesConfig}})

${helpersBlock}

(defn run [data {:keys [variables]}]
  ${body}
)
`;
}

function containsParkingCall(src: string): boolean {
	// Strip string literals & comments before checking for parking calls.
	const stripped = src.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/;[^\n]*/g, '');
	return /\(\s*(?:wf\/)?(?:wait-for-signal|wait-for-instances)\b/.test(stripped);
}

/** The mock engine's answer for one pure expression, in the shape the REPL reads. */
function evaluateExpression(
	source: string,
	ctx: ReturnType<typeof buildContext>
):
	| { success: true; value: unknown }
	| { success: false; error: string; diagnostic?: DiagnosticView } {
	const res = evaluateMockExpression({ source, ...ctx });
	return res.success
		? { success: true, value: res.value ?? null }
		: { success: false, error: res.error ?? 'No value.' };
}

function buildContext(req: ReplEvalRequest) {
	return {
		data: req.data ?? {},
		variables: req.variables ?? {},
		run: {},
		bindings: req.locals ?? {}
	};
}

export async function evaluateMockRepl(req: ReplEvalRequest): Promise<ReplEvalResponse> {
	const started = performance.now();
	const source = (req.source ?? '').trim();
	const baseState = req.state ? { ...req.state } : {};
	const trace: ReplTraceEvent[] = [];

	if (!source) {
		return {
			success: false,
			state: baseState,
			diagnostics: [],
			error: 'Empty REPL expression.',
			compileMs: 0,
			execMs: 0
		};
	}

	if (containsParkingCall(source)) {
		return {
			success: false,
			state: baseState,
			diagnostics: [],
			error:
				'Cannot evaluate durable parking primitives (wf/wait-for-signal / wf/wait-for-instances) in stateless REPL.',
			compileMs: 1,
			execMs: 0
		};
	}

	const helpersMap = parseHelpers(req.helpers);
	const ctx = buildContext(req);

	// 1. Full workflow source `(ns ...)`
	if (/^\(\s*ns\b/.test(stripLineComments(source).trim())) {
		const valRes = await validateLispWorkflow(source);
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (!valRes.valid) {
			return {
				success: false,
				state: baseState,
				diagnostics: valRes.diagnostics,
				error: valRes.errors[0] ?? 'Workflow validation failed.',
				compileMs: elapsed,
				execMs: 0
			};
		}
		return {
			success: true,
			value: { workflowName: valRes.workflowName ?? 'ok' },
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: valRes.diagnostics,
			compileMs: elapsed,
			execMs: 1
		};
	}

	const forms = splitListForms(source);

	// 2. `(defn- name [params...] body...)`
	if (forms && forms[0] === 'defn-') {
		if (forms.length < 4) {
			return {
				success: false,
				state: baseState,
				diagnostics: [],
				error: 'Invalid (defn- name [params] body) definition.',
				compileMs: 1,
				execMs: 0
			};
		}
		const helperName = forms[1];
		const wrapper = buildValidationWrapper('{:ok true}', req, source);
		const valRes = await validateLispWorkflow(wrapper);
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (!valRes.valid) {
			return {
				success: false,
				state: baseState,
				diagnostics: valRes.diagnostics,
				error: valRes.errors[0] ?? 'Invalid helper definition.',
				compileMs: elapsed,
				execMs: 0
			};
		}
		return {
			success: true,
			value: null,
			helperAdded: helperName,
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs: elapsed,
			execMs: 1
		};
	}

	// 3. `(def name expr)`
	if (forms && forms[0] === 'def') {
		if (forms.length !== 3) {
			return {
				success: false,
				state: baseState,
				diagnostics: [],
				error: 'Expected (def name expr).',
				compileMs: 1,
				execMs: 0
			};
		}
		const bindingName = forms[1];
		const exprSrc = forms[2];
		const wrapper = buildValidationWrapper(exprSrc, req);
		const valRes = await validateLispWorkflow(wrapper);
		const compileMs = Math.max(1, Math.round(performance.now() - started));
		const errs = valRes.diagnostics.filter((d: DiagnosticView) => d.severity === 'error');
		if (!valRes.success || !valRes.flowGraph || errs.length > 0) {
			return {
				success: false,
				state: baseState,
				diagnostics: valRes.diagnostics,
				error: valRes.errors[0] ?? errs[0]?.message ?? 'Invalid expression.',
				compileMs,
				execMs: 0
			};
		}
		const expanded = expandHelperCalls(exprSrc, helpersMap);
		const evalRes = evaluateExpression(expanded, ctx);
		const execMs = Math.max(1, Math.round(performance.now() - started) - compileMs);
		if (!evalRes.success) {
			return {
				success: false,
				state: baseState,
				diagnostics: evalRes.diagnostic ? [evalRes.diagnostic] : [],
				error: evalRes.error,
				compileMs,
				execMs
			};
		}
		if (req.trace) {
			trace.push({
				kind: 'binding',
				message: `def ${bindingName}`,
				payload: { name: bindingName, value: evalRes.value },
				data: evalRes.value
			});
		}
		return {
			success: true,
			value: evalRes.value,
			binding: { name: bindingName, value: evalRes.value },
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs,
			execMs
		};
	}

	// 4. `(wf/get-state)`
	if (forms && forms[0] === 'wf/get-state') {
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (req.trace) {
			trace.push({
				kind: 'debug_end',
				stepId: 'repl-get-state',
				message: 'wf/get-state',
				payload: { state: baseState },
				data: baseState
			});
		}
		return {
			success: true,
			value: baseState,
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs: elapsed,
			execMs: 1
		};
	}

	// 5. `(wf/set-state mapExpr ...)`
	if (forms && forms[0] === 'wf/set-state') {
		const mapExpr = forms[1] ?? '{}';
		const expanded = expandHelperCalls(mapExpr, helpersMap);
		const evalRes = evaluateExpression(expanded, ctx);
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (!evalRes.success) {
			return {
				success: false,
				state: baseState,
				diagnostics: evalRes.diagnostic ? [evalRes.diagnostic] : [],
				error: evalRes.error,
				compileMs: elapsed,
				execMs: 0
			};
		}
		const patch =
			evalRes.value && typeof evalRes.value === 'object' && !Array.isArray(evalRes.value)
				? (evalRes.value as Record<string, unknown>)
				: {};
		const nextState = { ...baseState, ...patch };
		if (req.trace) {
			trace.push({
				kind: 'debug_end',
				stepId: 'repl-set-state',
				message: 'wf/set-state',
				payload: { state: nextState, patch },
				data: nextState
			});
		}
		return {
			success: true,
			value: nextState,
			state: nextState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs: elapsed,
			execMs: 1
		};
	}

	// 6. `(wf/log level msgExpr ...)`
	if (forms && forms[0] === 'wf/log') {
		const level = forms[1] ?? ':info';
		const msgExpr = forms[2] ?? '""';
		const expanded = expandHelperCalls(msgExpr, helpersMap);
		const evalRes = evaluateExpression(expanded, ctx);
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (!evalRes.success) {
			return {
				success: false,
				state: baseState,
				diagnostics: evalRes.diagnostic ? [evalRes.diagnostic] : [],
				error: evalRes.error,
				compileMs: elapsed,
				execMs: 0
			};
		}
		if (req.trace) {
			trace.push({
				kind: 'log',
				stepId: 'repl-log',
				message:
					typeof evalRes.value === 'string' ? evalRes.value : JSON.stringify(evalRes.value ?? ''),
				payload: { level, message: evalRes.value },
				data: evalRes.value
			});
		}
		return {
			success: true,
			value: evalRes.value ?? null,
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs: elapsed,
			execMs: 1
		};
	}

	// 7. `(wf/delay ...)`
	if (forms && forms[0] === 'wf/delay') {
		const elapsed = Math.max(1, Math.round(performance.now() - started));
		if (req.trace) {
			trace.push({
				kind: 'debug_end',
				stepId: 'repl-delay',
				message: 'wf/delay',
				payload: { durationMs: forms[1] ?? '0' },
				data: null
			});
		}
		return {
			success: true,
			value: null,
			state: baseState,
			trace: req.trace ? trace : undefined,
			diagnostics: [],
			compileMs: elapsed,
			execMs: 1
		};
	}

	// 8. General expression evaluation (validated via Rust AST + evaluated via WASM)
	const wrapper = buildValidationWrapper(source, req);
	const valRes = await validateLispWorkflow(wrapper);
	const compileMs = Math.max(1, Math.round(performance.now() - started));
	const errs = valRes.diagnostics.filter((d: DiagnosticView) => d.severity === 'error');
	if (!valRes.success || !valRes.flowGraph || errs.length > 0) {
		return {
			success: false,
			state: baseState,
			diagnostics: valRes.diagnostics,
			error: valRes.errors[0] ?? errs[0]?.message ?? 'Invalid expression.',
			compileMs,
			execMs: 0
		};
	}

	const expanded = expandHelperCalls(source, helpersMap);
	const evalRes = evaluateExpression(expanded, ctx);
	const execMs = Math.max(1, Math.round(performance.now() - started) - compileMs);
	if (!evalRes.success) {
		return {
			success: false,
			state: baseState,
			diagnostics: evalRes.diagnostic ? [evalRes.diagnostic] : [],
			error: evalRes.error,
			compileMs,
			execMs
		};
	}

	if (req.trace) {
		trace.push({
			kind: 'debug_end',
			stepId: 'repl-eval',
			message: source,
			payload: { value: evalRes.value },
			data: evalRes.value
		});
	}

	return {
		success: true,
		value: evalRes.value,
		state: baseState,
		trace: req.trace ? trace : undefined,
		diagnostics: valRes.diagnostics.filter((d: DiagnosticView) => d.severity !== 'error'),
		compileMs,
		execMs
	};
}
