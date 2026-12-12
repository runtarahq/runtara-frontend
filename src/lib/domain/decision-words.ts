// A decision as people read it: facts with words for labels and figures with separators, and a
// title that is never the engine's "Unnamed". Applied as decisions arrive, so every page agrees.
import type { Decision, DecisionClosureReason, DecisionQuestion } from '#lib/api/types.js';
import { humanise } from './decisions';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

/** "currentLimit" → "Current limit"; a label already in words stays as it is. */
export function factLabel(label: string): string {
	return !/\s/.test(label) && /[a-z][A-Z]|_|^[a-z]/.test(label) ? humanise(label) : label;
}

/** "250000" → "250,000"; anything that is not a plain number stays as it is. */
export function factValue(value: string): string {
	const t = value.trim();
	if (!/^-?\d+(\.\d+)?$/.test(t)) return value;
	const n = Number(t);
	return Number.isFinite(n) && Math.abs(n) >= 1000 ? nf.format(n) : value;
}

/** The question's title: its own, else the question key's last part in words, else the workflow. */
export function questionTitle(q: {
	question: string;
	questionKey?: string;
	key?: string;
	workflowName: string;
}): string {
	const own = q.question?.trim();
	if (own && own !== 'Unnamed') return own;
	const key = (q.questionKey ?? q.key ?? '').split('/').at(-1) ?? '';
	if (key && !/^[0-9a-f-]{20,}$/i.test(key)) return humanise(key);
	return q.workflowName;
}

export function tidyDecision(d: Decision): Decision {
	return {
		...d,
		question: questionTitle(d),
		facts: d.facts.map((f) => ({ label: factLabel(f.label), value: factValue(f.value) }))
	};
}

export function tidyQuestion(q: DecisionQuestion): DecisionQuestion {
	return {
		...q,
		question: questionTitle(q),
		facts: q.facts.map((f) => ({ ...f, label: factLabel(f.label) }))
	};
}

/**
 * What an answer was, in words: the chosen value ("Rejected") and its reason. Older answers
 * are labelled only "Answered": the value they carry says more.
 */
export function answerWords(a: NonNullable<Decision['answered']>): {
	label: string;
	note: string | null;
} {
	const v = a.value && typeof a.value === 'object' ? (a.value as Record<string, unknown>) : null;
	let label = a.label;
	if ((!label || label === 'Answered') && v) {
		const pick = v.decision ?? v.answer ?? v.choice;
		if (typeof pick === 'string' || typeof pick === 'boolean') label = humanise(pick);
	}
	const text = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim() : null);
	const note = a.note ?? (v ? (text(v.reason) ?? text(v.note) ?? text(v.comment)) : null);
	return { label: label || 'Answered', note };
}

/** Why a decision closed without an answer, as a sentence. */
export function closedWords(reason: DecisionClosureReason | null | undefined): string {
	switch (reason) {
		case 'expired':
			return 'Nobody answered in time.';
		case 'abandoned':
			return 'The run stopped waiting for an answer.';
		case 'instance_terminated':
			return 'The run ended before anyone answered.';
		default:
			return 'This question can no longer be answered.';
	}
}
