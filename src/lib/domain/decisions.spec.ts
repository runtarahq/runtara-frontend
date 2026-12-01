import { describe, expect, it } from 'vitest';
import type { SchemaField } from '#lib/api/types.js';
import { createEngine } from '../../mocks/runtime';
import {
	actionKeyFromQuestionKey,
	answerFromSchema,
	buildFactFilterChips,
	buildFormPayload,
	deadlineLine,
	editQuestionHref,
	encodeQuestionKey,
	humanise,
	initialFormValues,
	maskQuestionTemplate,
	questionHref,
	shortAge,
	validateFormValues,
	isRequired,
	whenWords
} from './decisions';

describe('decisions from wait steps', () => {
	it('a single enum field is a choice; enumOptions name the answers and their effects', () => {
		const a = answerFromSchema({
			decision: {
				type: 'string',
				required: true,
				enum: ['split', 'wait'],
				enumOptions: [{ value: 'split', label: 'Split it', description: 'Ships today.' }],
				default: 'split'
			}
		});
		expect(a).toEqual({
			kind: 'choice',
			field: 'decision',
			options: [
				{ value: 'split', label: 'Split it', effect: 'Ships today.' },
				{ value: 'wait', label: 'Wait', effect: null }
			],
			default: 'split'
		});
	});

	it("today's bare steps still work: raw values are humanised, booleans are Yes / No", () => {
		const bare = answerFromSchema({
			decision: { type: 'string', enum: ['approve', 'send_replacement'] }
		});
		expect(bare.kind === 'choice' && bare.options.map((o) => [o.label, o.effect])).toEqual([
			['Approve', null],
			['Send replacement', null]
		]);
		const yesNo = answerFromSchema({ approved: { type: 'boolean', required: true } });
		expect(yesNo.kind === 'choice' && yesNo.options.map((o) => o.label)).toEqual(['Yes', 'No']);
		expect(yesNo.kind === 'choice' && yesNo.default).toBeNull();
	});

	it('anything else is a form', () => {
		expect(answerFromSchema({ amount: { type: 'number' }, reason: { type: 'string' } }).kind).toBe(
			'form'
		);
		expect(answerFromSchema({ response: { type: 'string', required: true } }).kind).toBe('form');
	});

	it('words the deadline from the timeout and what happens then', () => {
		const at = '2026-11-27T08:00:00Z';
		const when = () => 'tomorrow 09:00';
		const me = { kind: 'person' as const, personId: 'u', name: 'Lena' };
		expect(deadlineLine({ deadline: { at, onTimeout: 'remind' }, assignee: me }, when)).toEqual([
			'If nobody answers by tomorrow 09:00, the run keeps waiting and your team lead is reminded.'
		]);
		expect(deadlineLine({ deadline: { at, onTimeout: 'fail' }, assignee: null }, when)).toEqual([
			'If nobody answers by tomorrow 09:00, this step fails and the run stops.',
			'Anyone can answer. The first answer counts.'
		]);
		expect(
			deadlineLine(
				{ deadline: null, assignee: { kind: 'team', teamId: 't', teamName: 'Ops' } },
				when
			)
		).toEqual([
			'The run keeps waiting until someone answers.',
			'Anyone in the team can answer. The first answer counts.'
		]);
	});

	it('says when in words', () => {
		const now = Date.parse('2026-11-26T12:00:00Z');
		expect(whenWords('2026-11-27T08:00:00Z', 'Europe/Berlin', now)).toBe('tomorrow 09:00');
		expect(whenWords('2026-11-26T15:30:00Z', 'Europe/Berlin', now)).toBe('today 16:30');
		expect(whenWords('2026-11-28T11:00:00Z', 'Europe/Berlin', now)).toBe('Saturday 12:00');
		expect(humanise('day_rate')).toBe('Day rate');
	});

	it('computes tomorrow accurately across spring-forward and fall-back DST transitions', () => {
		// Europe/Berlin spring-forward (23h day on 2026-03-29)
		const springNow = Date.parse('2026-03-28T23:30:00+01:00');
		expect(whenWords('2026-03-29T12:00:00+02:00', 'Europe/Berlin', springNow)).toBe(
			'tomorrow 12:00'
		);

		// America/Los_Angeles fall-back (25h day on 2026-11-01)
		const fallNow = Date.parse('2026-11-01T00:30:00-07:00');
		expect(whenWords('2026-11-02T12:00:00-08:00', 'America/Los_Angeles', fallNow)).toBe(
			'tomorrow 12:00'
		);
		expect(whenWords('2026-11-01T23:30:00-08:00', 'America/Los_Angeles', fallNow)).toBe(
			'today 23:30'
		);

		// Year-end calendar rollover
		const yearEndNow = Date.parse('2026-12-31T23:30:00+01:00');
		expect(whenWords('2027-01-01T09:00:00+01:00', 'Europe/Berlin', yearEndNow)).toBe(
			'tomorrow 09:00'
		);
	});

	it('the server validates answers against the step’s schema and keeps the note', () => {
		const e = createEngine('acme');
		const d = e.decisions('me', 'open').items.find((x) => x.question.startsWith('Ship order'))!;
		expect(() => e.answerDecision(d.workflowId, d.runId, d.id, { decision: 'nope' })).toThrow(
			'Pick one of the answers.'
		);
		expect(() => e.answerDecision(d.workflowId, d.runId, d.id, {})).toThrow('is required');
		const done = e.answerDecision(
			d.workflowId,
			d.runId,
			d.id,
			{ decision: 'split' },
			' Customer is in a hurry. '
		);
		expect(done.answered).toMatchObject({
			value: 'split',
			label: 'Split it',
			note: 'Customer is in a hurry.'
		});
		expect(() => e.answerDecision(d.workflowId, d.runId, d.id, { decision: 'wait' })).toThrow(
			'Someone answered this already.'
		);
	});

	it('unassigned questions wait on anyone and show under My teams', () => {
		const e = createEngine('acme');
		const team = e.decisions('team', 'open').items;
		const bare = team.find((x) => x.question.startsWith('Accept the return'))!;
		expect(bare.assignee).toBeNull();
		expect(bare.why).toBeNull();
		expect(bare.facts[1]).toEqual({ label: 'Refund amount', value: '€89.00' });
		expect(bare.deadline?.onTimeout).toBe('fail');
		expect(e.decisions('me', 'open').items.some((x) => x.id === bare.id)).toBe(false);
	});

	it('initializes form defaults, validates required/numeric fields, and builds payloads', () => {
		const schema: Record<string, SchemaField> = {
			category: { type: 'string', required: true, enum: ['a', 'b'], default: 'b' },
			priority: { type: 'string', required: true, enum: ['low', 'high'] },
			qty: { type: 'integer', required: true },
			urgent: { type: 'boolean' },
			note: { type: 'string' }
		};
		expect(initialFormValues(schema)).toEqual({ category: 'b', urgent: false });
		expect(
			initialFormValues({
				priority: { type: 'string', required: true, enum: ['low', 'high'], default: null },
				qty: { type: 'integer', default: null },
				urgent: { type: 'boolean', default: null }
			})
		).toEqual({ urgent: false });
		expect(validateFormValues(schema, { category: 'b', urgent: false })).toEqual({
			priority: 'Priority is required.',
			qty: 'Qty is required.'
		});
		expect(
			validateFormValues(schema, { category: 'b', priority: 'high', qty: 1.5, urgent: false })
		).toEqual({
			qty: 'Qty must be a whole number.'
		});
		expect(
			buildFormPayload(schema, { category: 'b', priority: 'high', qty: 1.5, urgent: false })
		).toBeNull();
		expect(
			buildFormPayload(schema, {
				category: 'b',
				priority: 'high',
				qty: 0,
				urgent: false,
				note: '  '
			})
		).toEqual({
			category: 'b',
			priority: 'high',
			qty: 0,
			urgent: false
		});
	});

	it('encodes question keys segment-wise and builds By-question and edit links', () => {
		expect(encodeQuestionKey('wf_1/ask split')).toBe('wf_1/ask%20split');
		expect(questionHref('wf_1/ask_split', 'me')).toBe('/waiting/questions/wf_1/ask_split');
		expect(questionHref('wf_1/ask_split', 'team')).toBe('/waiting/questions/wf_1/ask_split?team=1');
		expect(actionKeyFromQuestionKey('wf_1/ask_split')).toBe('ask_split');
		expect(editQuestionHref('wf_1', 'wf_1/ask_split')).toBe('/workflows/wf_1/edit?step=ask_split');
		expect(maskQuestionTemplate('Ship order [Order number] in [Parts] parts?')).toBe(
			'Ship order … in … parts?'
		);
	});

	it('formats compact shortAge strings', () => {
		const now = Date.parse('2026-11-27T12:00:00Z');
		expect(shortAge('2026-11-27T11:59:30Z', now)).toBe('just now');
		expect(shortAge('2026-11-27T11:45:00Z', now)).toBe('15m');
		expect(shortAge('2026-11-27T09:00:00Z', now)).toBe('3h');
		expect(shortAge('2026-11-25T12:00:00Z', now)).toBe('2d');
	});

	it('builds Show-only filter chips for money/number ranges and repeated text values while skipping unique IDs', () => {
		const e = createEngine('acme');
		const base = e.decisions('me', 'open').items[0];
		const d1 = {
			...base,
			id: 'd1',
			facts: [
				{ label: 'Order', value: '#1042' },
				{ label: 'Back on', value: 'Friday' },
				{ label: 'Extra shipping', value: '€6.90' }
			],
			factValues: { order: '#1042', back_on: 'Friday', extra_shipping: 6.9 }
		};
		const d2 = {
			...base,
			id: 'd2',
			facts: [
				{ label: 'Order', value: '#1047' },
				{ label: 'Back on', value: 'Friday' },
				{ label: 'Extra shipping', value: '€12.50' }
			],
			factValues: { order: '#1047', back_on: 'Friday', extra_shipping: 12.5 }
		};
		const d3 = {
			...base,
			id: 'd3',
			facts: [
				{ label: 'Order', value: '#1055' },
				{ label: 'Back on', value: 'Monday' },
				{ label: 'Extra shipping', value: '€4.20' }
			],
			factValues: { order: '#1055', back_on: 'Monday', extra_shipping: 4.2 }
		};
		const chips = buildFactFilterChips(
			[
				{ key: 'order', label: 'Order', type: 'text' },
				{ key: 'back_on', label: 'Back on', type: 'text' },
				{ key: 'extra_shipping', label: 'Extra shipping', type: 'money' }
			],
			[d1, d2, d3]
		);
		expect(chips).toEqual([
			{
				id: 'f.back_on=Friday',
				label: 'Back on: Friday',
				param: 'f.back_on',
				value: 'Friday'
			},
			{
				id: 'f.extra_shipping.max=7',
				label: 'Extra shipping up to €7',
				param: 'f.extra_shipping.max',
				value: '7'
			}
		]);
	});

	it('a field required only when another answer says so: "reason, when rejecting"', () => {
		const schema: Record<string, SchemaField> = {
			decision: { type: 'string', enum: ['approve', 'reject'], required: true },
			reason: { type: 'string', requiredWhen: { field: 'decision', equals: 'reject' } }
		};
		expect(isRequired(schema.reason, { decision: 'approve' })).toBe(false);
		expect(isRequired(schema.reason, { decision: 'reject' })).toBe(true);
		expect(validateFormValues(schema, { decision: 'approve' })).toEqual({});
		expect(validateFormValues(schema, { decision: 'reject', reason: ' ' })).toEqual({
			reason: 'Reason is required.'
		});
		expect(buildFormPayload(schema, { decision: 'reject' })).toBeNull();
		expect(buildFormPayload(schema, { decision: 'reject', reason: 'Over limit' })).toEqual({
			decision: 'reject',
			reason: 'Over limit'
		});
	});
});
