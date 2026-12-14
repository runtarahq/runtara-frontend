// Structured view of an AI step (Gap 21): model, token usage, prompt/messages, and answer.
import type { RunStep } from '#lib/api/types.js';
import { humanise } from './decisions';
import { stepInputs, stepOutputs } from '#lib/studio/run-words.js';

export interface AiTokenUsage {
	promptTokens: number | null;
	completionTokens: number | null;
	totalTokens: number | null;
}

export interface AiPromptMessage {
	role: string;
	content: string;
}

export interface AiStepSummary {
	capabilityLabel: string | null;
	model: string | null;
	usage: AiTokenUsage | null;
	systemPrompt: string | null;
	prompt: string | null;
	messages: AiPromptMessage[];
	outputText: string | null;
	structuredOutput: unknown;
	hasStructuredOutput: boolean;
	toolCalls: unknown[];
}

const nf = new Intl.NumberFormat('en-US');

function asRecord(v: unknown): Record<string, unknown> | null {
	return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asNonEmptyString(v: unknown): string | null {
	return typeof v === 'string' && v.trim().length > 0 ? v : null;
}

function asFiniteNumber(v: unknown): number | null {
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function extractUsage(raw: unknown): AiTokenUsage | null {
	const rec = asRecord(raw);
	if (!rec) return null;
	const promptTokens = asFiniteNumber(rec.promptTokens ?? rec.prompt_tokens ?? rec.input_tokens);
	const completionTokens = asFiniteNumber(
		rec.completionTokens ?? rec.completion_tokens ?? rec.output_tokens
	);
	const totalTokens =
		asFiniteNumber(rec.totalTokens ?? rec.total_tokens) ??
		(promptTokens !== null && completionTokens !== null ? promptTokens + completionTokens : null);
	if (promptTokens === null && completionTokens === null && totalTokens === null) return null;
	return { promptTokens, completionTokens, totalTokens };
}

function extractMessageContent(content: unknown): string {
	if (typeof content === 'string') return content;
	if (Array.isArray(content)) {
		const parts = content
			.map((item) => {
				if (typeof item === 'string') return item;
				const rec = asRecord(item);
				if (!rec) return '';
				if (typeof rec.text === 'string') return rec.text;
				if (typeof rec.content === 'string') return rec.content;
				if (typeof rec.type === 'string') return `[${rec.type}]`;
				return JSON.stringify(rec);
			})
			.filter(Boolean);
		return parts.join('\n');
	}
	if (content === null || content === undefined) return '';
	return JSON.stringify(content);
}

function extractMessages(raw: unknown): AiPromptMessage[] {
	if (!Array.isArray(raw)) return [];
	const out: AiPromptMessage[] = [];
	for (const entry of raw) {
		const rec = asRecord(entry);
		if (!rec) continue;
		const role = asNonEmptyString(rec.role) ?? 'message';
		const content = extractMessageContent(rec.content);
		if (content) out.push({ role, content });
	}
	return out;
}

function extractChoiceText(choice: unknown): string | null {
	if (typeof choice === 'string') return asNonEmptyString(choice);
	if (Array.isArray(choice)) {
		const texts: string[] = [];
		for (const item of choice) {
			const t = extractChoiceText(item);
			if (t) texts.push(t);
		}
		return texts.length ? texts.join('\n') : null;
	}
	const rec = asRecord(choice);
	if (!rec) return null;
	const direct = asNonEmptyString(rec.text ?? rec.content);
	if (direct) return direct;
	if ('Text' in rec) return extractChoiceText(rec.Text);
	if ('head' in rec) {
		const parts: string[] = [];
		const head = extractChoiceText(rec.head);
		if (head) parts.push(head);
		if (Array.isArray(rec.tail)) {
			for (const item of rec.tail) {
				const t = extractChoiceText(item);
				if (t) parts.push(t);
			}
		}
		return parts.length ? parts.join('\n') : null;
	}
	return null;
}

/** Whether a run step represents an AI Tools capability call. */
export function isAiStep(
	step: Pick<RunStep, 'effect' | 'kindLabel' | 'inputs' | 'outputs'>
): boolean {
	if (step.effect && /^ai-tools\//i.test(step.effect)) return true;
	const kind = step.kindLabel.trim().toLowerCase();
	if (kind !== 'ai tools' && kind !== 'ai') return false;
	const ins = asRecord(stepInputs(step));
	const outs = asRecord(stepOutputs(step));
	return Boolean(
		ins?.prompt !== undefined ||
		ins?.messages !== undefined ||
		ins?.system_prompt !== undefined ||
		ins?.systemPrompt !== undefined ||
		outs?.model !== undefined ||
		outs?.usage !== undefined ||
		outs?.structured_output !== undefined ||
		outs?.structuredOutput !== undefined ||
		outs?.choice !== undefined
	);
}

/** Extract structured AI step details, or `null` for non-AI steps. */
export function aiStepView(
	step: Pick<RunStep, 'effect' | 'kindLabel' | 'inputs' | 'outputs'>
): AiStepSummary | null {
	if (!isAiStep(step)) return null;
	const ins = asRecord(stepInputs(step));
	const outs = asRecord(stepOutputs(step));

	const capabilityPart = step.effect?.split('/').slice(1).join('/') ?? '';
	const capabilityLabel = capabilityPart ? humanise(capabilityPart) : null;

	const model = asNonEmptyString(outs?.model) ?? asNonEmptyString(ins?.model);
	const usage = extractUsage(outs?.usage);
	const systemPrompt = asNonEmptyString(
		ins?.system_prompt ?? ins?.systemPrompt ?? ins?.system ?? ins?.instructions
	);
	const prompt = asNonEmptyString(ins?.prompt ?? ins?.text);
	const messages = extractMessages(ins?.messages ?? ins?.chat_history ?? ins?.chatHistory);

	const hasStructuredOutput =
		outs !== null &&
		((outs.structured_output !== undefined && outs.structured_output !== null) ||
			(outs.structuredOutput !== undefined && outs.structuredOutput !== null));
	const structuredOutput = hasStructuredOutput
		? (outs?.structured_output ?? outs?.structuredOutput)
		: null;

	const outputText =
		asNonEmptyString(outs?.text) ??
		extractChoiceText(outs?.choice) ??
		asNonEmptyString(outs?.response);

	const rawTools = outs?.tool_calls ?? outs?.toolCalls;
	const toolCalls = Array.isArray(rawTools) ? rawTools : [];

	return {
		capabilityLabel,
		model,
		usage,
		systemPrompt,
		prompt,
		messages,
		outputText,
		structuredOutput,
		hasStructuredOutput,
		toolCalls
	};
}

/** Format token counts concisely: `"1,240 tokens (890 in · 350 out)"`. */
export function formatAiTokens(usage: AiTokenUsage): string {
	const total = usage.totalTokens;
	const parts: string[] = [];
	if (usage.promptTokens !== null) parts.push(`${nf.format(usage.promptTokens)} in`);
	if (usage.completionTokens !== null) parts.push(`${nf.format(usage.completionTokens)} out`);
	if (total !== null) {
		const unit = total === 1 ? 'token' : 'tokens';
		return parts.length
			? `${nf.format(total)} ${unit} (${parts.join(' · ')})`
			: `${nf.format(total)} ${unit}`;
	}
	return parts.join(' · ');
}
