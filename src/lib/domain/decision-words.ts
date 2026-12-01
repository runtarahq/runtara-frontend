// A decision as people read it: facts with words for labels and figures with separators, and a
// title that is never the engine's "Unnamed". Applied as decisions arrive, so every page agrees.
import type { Decision, DecisionQuestion } from '#lib/api/types.js';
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
