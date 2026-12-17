// Decisions from wait steps (13-api.md 1.9): how the step's responseSchema
// becomes answers, and how the deadline is worded. Shared by the console and
// the mock server, so both read the platform's fields the same way.
import type {
	Decision,
	DecisionAnswer,
	DecisionQuestion,
	FieldCondition,
	SchemaField
} from '#lib/api/types.js';
import { isBlobRef } from './blob-ref.js';

/** `approve` → "Approve", `send_replacement` → "Send replacement". */
export function humanise(value: unknown): string {
	if (typeof value === 'boolean') return value ? 'Yes' : 'No';
	const s = String(value)
		.replace(/[_-]+/g, ' ')
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.trim()
		.toLowerCase();
	return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * One required enum field (or a boolean) is a choice, shown as one card per
 * value; anything else is a form generated from the schema.
 */
export function answerFromSchema(schema: Record<string, SchemaField>): DecisionAnswer {
	const keys = Object.keys(schema);
	if (keys.length === 1) {
		const field = keys[0];
		const f = schema[field];
		if (f.enum && f.enum.length) {
			return {
				kind: 'choice',
				field,
				options: f.enum.map((value) => {
					const named = f.enumOptions?.find((o) => o.value === value);
					return {
						value,
						label: named?.label ?? humanise(value),
						effect: named?.description ?? null
					};
				}),
				default: f.default ?? null
			};
		}
		if (f.type === 'boolean') {
			return {
				kind: 'choice',
				field,
				options: [true, false].map((value) => {
					const named = f.enumOptions?.find((o) => o.value === value);
					return {
						value,
						label: named?.label ?? humanise(value),
						effect: named?.description ?? null
					};
				}),
				default: f.default ?? null
			};
		}
	}
	return { kind: 'form', schema };
}

/** What happens if nobody answers (11), from the step's timeout and onTimeout. */
export function deadlineLine(
	d: Pick<Decision, 'deadline' | 'assignee'>,
	when: (iso: string) => string
): string[] {
	const lines: string[] = [];
	if (!d.deadline) lines.push('The run keeps waiting until someone answers.');
	else if (d.deadline.onTimeout === 'remind')
		lines.push(
			`If nobody answers by ${when(d.deadline.at)}, the run keeps waiting and your team lead is reminded.`
		);
	else if (d.deadline.onTimeout === 'fallback')
		lines.push(
			`If nobody answers by ${when(d.deadline.at)}, the run carries on with its fallback.`
		);
	else
		lines.push(`If nobody answers by ${when(d.deadline.at)}, this step fails and the run stops.`);
	if (!d.assignee) lines.push('Anyone can answer. The first answer counts.');
	else if (d.assignee.kind === 'team')
		lines.push('Anyone in the team can answer. The first answer counts.');
	return lines;
}

function calendarDateKey(
	d: Date,
	timeZone?: string
): { year: number; month: number; day: number; key: string } {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(d);
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	const year = get('year');
	const month = get('month');
	const day = get('day');
	const pad2 = (n: number) => String(n).padStart(2, '0');
	return { year, month, day, key: `${year}-${pad2(month)}-${pad2(day)}` };
}

/** "tomorrow 09:00", "Friday 12:00", "today 16:30". */
export function whenWords(iso: string, timeZone?: string, now = Date.now()): string {
	const at = new Date(iso);
	const atDay = calendarDateKey(at, timeZone);
	const nowDay = calendarDateKey(new Date(now), timeZone);
	const next = new Date(Date.UTC(nowDay.year, nowDay.month - 1, nowDay.day + 1));
	const pad2 = (n: number) => String(n).padStart(2, '0');
	const tomorrowKey = `${next.getUTCFullYear()}-${pad2(next.getUTCMonth() + 1)}-${pad2(next.getUTCDate())}`;
	const time = new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		timeZone
	}).format(at);
	if (atDay.key === nowDay.key) return `today ${time}`;
	if (atDay.key === tomorrowKey) return `tomorrow ${time}`;
	const diffMs = at.getTime() - now;
	if (diffMs < 0 || diffMs > 6 * 86_400_000) {
		const date = new Intl.DateTimeFormat('en-GB', {
			day: 'numeric',
			month: 'short',
			timeZone
		}).format(at);
		return `${date} ${time}`;
	}
	const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone }).format(at);
	return `${weekday} ${time}`;
}

/** The label of a submitted value, for "Split it. The run carried on…". */
export function answerLabel(answer: DecisionAnswer, value: unknown): string {
	if (answer.kind === 'choice')
		return answer.options.find((o) => o.value === value)?.label ?? humanise(value);
	return 'Answered';
}

export function initialFormValues(schema: Record<string, SchemaField>): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const [key, f] of Object.entries(schema)) {
		if (f.default !== undefined && f.default !== null) out[key] = f.default;
		else if (f.type === 'boolean') out[key] = false;
	}
	return out;
}

/** Whether `cond` holds for the form's current values. */
function holds(cond: FieldCondition, values: Record<string, unknown>): boolean {
	const v = values[cond.field];
	if ('equals' in cond && cond.equals !== undefined) return v === cond.equals;
	if ('notEquals' in cond && cond.notEquals !== undefined) return v !== cond.notEquals;
	return v !== undefined && v !== null && v !== '';
}

/** Required now: always, or because of what another field says ("reason, when rejecting"). */
export function isRequired(f: SchemaField, values: Record<string, unknown>): boolean {
	return Boolean(f.required) || (!!f.requiredWhen && holds(f.requiredWhen, values));
}

/** Shown now: unless it is only for when another field says something else. */
export function isVisible(f: SchemaField, values: Record<string, unknown>): boolean {
	return !f.visibleWhen || holds(f.visibleWhen, values);
}

export function validateFormValues(
	schema: Record<string, SchemaField>,
	values: Record<string, unknown>
): Record<string, string> {
	const errors: Record<string, string> = {};
	for (const [key, f] of Object.entries(schema)) {
		const label = f.label ?? humanise(key);
		const v = values[key];
		const empty = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
		if (!isVisible(f, values)) continue;
		if (empty) {
			if (isRequired(f, values)) errors[key] = `${label} is required.`;
			continue;
		}
		if (f.type === 'file') {
			if (!isBlobRef(v)) {
				errors[key] = `${label} must be an uploaded file.`;
			}
		} else if (f.type === 'number' || f.type === 'integer') {
			if (typeof v !== 'number' || Number.isNaN(v)) {
				errors[key] = `${label} must be a number.`;
			} else if (f.type === 'integer' && !Number.isInteger(v)) {
				errors[key] = `${label} must be a whole number.`;
			}
		}
	}
	return errors;
}

export function buildFormPayload(
	schema: Record<string, SchemaField>,
	values: Record<string, unknown>
): Record<string, unknown> | null {
	if (Object.keys(validateFormValues(schema, values)).length > 0) return null;
	const out: Record<string, unknown> = {};
	for (const [key, f] of Object.entries(schema)) {
		const v = values[key];
		const empty = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
		if (!isVisible(f, values)) continue;
		if (empty && !isRequired(f, values)) continue;
		if (!empty) out[key] = typeof v === 'string' ? v.trim() : v;
	}
	return out;
}

export function encodeQuestionKey(key: string): string {
	return key.split('/').map(encodeURIComponent).join('/');
}

export function questionHref(key: string, who: 'me' | 'team' | 'all'): string {
	const q = who === 'team' ? '?team=1' : who === 'all' ? '?everyone=1' : '';
	return `/waiting/questions/${encodeQuestionKey(key)}${q}`;
}

export function actionKeyFromQuestionKey(questionKey: string): string {
	const i = questionKey.indexOf('/');
	return i === -1 ? questionKey : questionKey.slice(i + 1);
}

export function editQuestionHref(workflowId: string, questionKey: string): string {
	return `/workflows/${encodeURIComponent(workflowId)}/edit?step=${encodeURIComponent(actionKeyFromQuestionKey(questionKey))}`;
}

export function maskQuestionTemplate(question: string): string {
	return question.replace(/\[[^\]]+\]/g, '…');
}

/** Short compact age for By question rows: "just now", "4m", "3h", "2d". */
export function shortAge(iso: string, now = Date.now()): string {
	const s = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));
	if (s < 60) return 'just now';
	const m = Math.floor(s / 60);
	if (m < 60) return `${m}m`;
	const h = Math.floor(m / 60);
	if (h < 24) return `${h}h`;
	const d = Math.floor(h / 24);
	return `${d}d`;
}

export interface FactFilterChip {
	id: string;
	label: string;
	param: string;
	value: string;
}

export function buildFactFilterChips(
	facts: DecisionQuestion['facts'],
	decisions: Decision[]
): FactFilterChip[] {
	if (decisions.length < 2) return [];
	const chips: FactFilterChip[] = [];
	const seen = new Set<string>();
	const pushChip = (chip: FactFilterChip) => {
		if (seen.has(chip.id) || chips.length >= 6) return;
		seen.add(chip.id);
		chips.push(chip);
	};

	for (const fact of facts) {
		if (fact.type === 'number' || fact.type === 'money') {
			const nums: number[] = [];
			let currency = '';
			for (const d of decisions) {
				const v = d.factValues[fact.key];
				if (typeof v === 'number' && !Number.isNaN(v)) nums.push(v);
				if (!currency && fact.type === 'money') {
					const display = d.facts.find((f) => f.label === fact.label)?.value;
					const match = display?.match(/^([€$£¥])/);
					if (match) currency = match[1];
				}
			}
			const uniq = [...new Set(nums)].sort((a, b) => a - b);
			if (uniq.length >= 2) {
				const mid = uniq[Math.floor((uniq.length - 1) / 2)];
				const max = uniq[uniq.length - 1];
				const rounded = mid < 20 ? Math.ceil(mid) : Math.ceil(mid / 10) * 10;
				const threshold = rounded < max ? rounded : mid;
				pushChip({
					id: `f.${fact.key}.max=${threshold}`,
					label: `${fact.label} up to ${currency}${threshold}`,
					param: `f.${fact.key}.max`,
					value: String(threshold)
				});
			}
		} else {
			const counts = new Map<string, number>();
			for (const d of decisions) {
				const v = d.factValues[fact.key];
				if (v === null || v === undefined) continue;
				const str = String(v).trim();
				if (!str) continue;
				counts.set(str, (counts.get(str) ?? 0) + 1);
			}
			if (counts.size === decisions.length) continue;
			const top = [...counts.entries()]
				.filter(([, count]) => count >= 2 && count < decisions.length)
				.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
				.slice(0, 2);
			for (const [val] of top) {
				pushChip({
					id: `f.${fact.key}=${val}`,
					label: `${fact.label}: ${val}`,
					param: `f.${fact.key}`,
					value: val
				});
			}
		}
	}

	return chips;
}

export const WAITING_OPTIMISTIC_EVENT = 'runtara:waiting-optimistic';
export const WAITING_OPTIMISTIC_SETTLED_EVENT = 'runtara:waiting-optimistic-settled';

export function emitWaitingOptimistic(meDelta: number, teamDelta = 0) {
	if (typeof window === 'undefined') return;
	window.dispatchEvent(
		new CustomEvent(WAITING_OPTIMISTIC_EVENT, { detail: { meDelta, teamDelta } })
	);
}

export function emitWaitingOptimisticSettled() {
	if (typeof window === 'undefined') return;
	window.dispatchEvent(new CustomEvent(WAITING_OPTIMISTIC_SETTLED_EVENT));
}
