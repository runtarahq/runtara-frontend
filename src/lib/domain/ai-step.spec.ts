import { describe, expect, it } from 'vitest';
import { aiStepView, formatAiTokens, isAiStep } from './ai-step';

describe('aiStepView', () => {
	it('detects ai-tools steps by effect and extracts model, camelCase usage, prompt, and structured output', () => {
		const step = {
			effect: 'ai-tools/text-completion',
			kindLabel: 'Ai Tools',
			inputs: {
				system_prompt: 'Extract invoice fields.',
				prompt: 'Invoice #42 total $199.00',
				model: 'mistral-small-latest',
				connectionId: 'conn-1'
			},
			outputs: {
				text: '{"invoice":"42","total":199}',
				model: 'mistral-small-2503',
				usage: { promptTokens: 890, completionTokens: 350, totalTokens: 1240 },
				structured_output: { invoice: '42', total: 199 }
			}
		};

		expect(isAiStep(step)).toBe(true);
		const view = aiStepView(step);
		expect(view).toEqual({
			capabilityLabel: 'Text completion',
			model: 'mistral-small-2503',
			usage: { promptTokens: 890, completionTokens: 350, totalTokens: 1240 },
			systemPrompt: 'Extract invoice fields.',
			prompt: 'Invoice #42 total $199.00',
			messages: [],
			outputText: '{"invoice":"42","total":199}',
			structuredOutput: { invoice: '42', total: 199 },
			hasStructuredOutput: true,
			toolCalls: []
		});
		expect(formatAiTokens(view!.usage!)).toBe('1,240 tokens (890 in · 350 out)');
	});

	it('handles snake_case usage and chat-turn messages and tool calls', () => {
		const view = aiStepView({
			effect: 'ai-tools/chat-turn',
			kindLabel: 'Ai Tools',
			inputs: {
				messages: [
					{ role: 'user', content: 'Look up order 100' },
					{ role: 'assistant', content: [{ text: 'Checking Odoo now.' }] }
				]
			},
			outputs: {
				action: 'tools',
				model: 'claude-sonnet-4-5',
				usage: { prompt_tokens: 400, completion_tokens: 120, total_tokens: 520 },
				tool_calls: [{ id: 'tc_1', name: 'get_order' }]
			}
		});

		expect(view?.capabilityLabel).toBe('Chat turn');
		expect(view?.model).toBe('claude-sonnet-4-5');
		expect(view?.usage).toEqual({ promptTokens: 400, completionTokens: 120, totalTokens: 520 });
		expect(view?.messages).toEqual([
			{ role: 'user', content: 'Look up order 100' },
			{ role: 'assistant', content: 'Checking Odoo now.' }
		]);
		expect(view?.toolCalls).toEqual([{ id: 'tc_1', name: 'get_order' }]);
	});

	it('falls back to kindLabel for legacy runs without effect and ignores non-AI steps', () => {
		const legacy = aiStepView({
			effect: null,
			kindLabel: 'Ai Tools',
			inputs: { prompt: 'Summarize this' },
			outputs: { text: 'Summary.', model: 'gpt-4o-mini' }
		});
		expect(legacy?.model).toBe('gpt-4o-mini');
		expect(legacy?.prompt).toBe('Summarize this');

		expect(
			aiStepView({
				effect: 'http/http-request',
				kindLabel: 'Http',
				inputs: { url: 'https://example.com' },
				outputs: { status: 200 }
			})
		).toBeNull();
	});
});
