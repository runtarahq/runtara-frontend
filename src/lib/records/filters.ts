// The Records filter builder's operators, checks and conditions (16, "Filters").
import type { Column, ColumnKind } from './schema';
import { numberText, shortDate } from './cells';

export type FilterOp =
	| 'is'
	| 'isnot'
	| 'contains'
	| 'starts'
	| 'empty'
	| 'set'
	| 'notset'
	| 'eq'
	| 'gte'
	| 'lte'
	| 'between'
	| 'after'
	| 'before'
	| 'yes'
	| 'no'
	| 'has';

export interface Filter {
	path: string;
	op: FilterOp;
	value?: string;
	value2?: string;
}

export interface Condition {
	op: string;
	arguments?: unknown[];
}

const TEXT_OPS: FilterOp[] = ['is', 'isnot', 'contains', 'starts', 'empty', 'set', 'notset'];

export const OPERATORS: Record<ColumnKind, FilterOp[]> = {
	text: TEXT_OPS,
	choice: TEXT_OPS,
	number: ['eq', 'gte', 'lte', 'between', 'set', 'notset'],
	date: ['after', 'before', 'between', 'set', 'notset'],
	boolean: ['yes', 'no', 'notset'],
	textList: ['has', 'empty', 'set', 'notset'],
	objectList: ['empty', 'set', 'notset'],
	object: ['set', 'notset']
};

export const OP_WORDS: Record<FilterOp, string> = {
	is: 'is',
	isnot: 'is not',
	contains: 'contains',
	starts: 'starts with',
	empty: 'is empty',
	set: 'is set',
	notset: 'is not set',
	eq: '=',
	gte: '≥',
	lte: '≤',
	between: 'between',
	after: 'after',
	before: 'before',
	yes: 'is yes',
	no: 'is no',
	has: 'has'
};

/** What each type does, one line under the builder. */
export const TYPE_NOTES: Record<ColumnKind, string> = {
	text: 'Text matches as typed. Contains also finds it in lower case, capitals or capitalised.',
	choice: 'Text matches as typed. Contains also finds it in lower case, capitals or capitalised.',
	number: 'Number filters skip values saved as text.',
	date: 'Dates compare in UTC.',
	boolean: 'A record without a value is neither yes nor no.',
	textList: 'Has finds an exact entry in the list.',
	objectList: 'A list with no items counts as empty.',
	object: 'Set means the record has any value here.'
};

export function valueCount(op: FilterOp): 0 | 1 | 2 {
	if (op === 'between') return 2;
	return ['empty', 'set', 'notset', 'yes', 'no'].includes(op) ? 0 : 1;
}

export function parseNumber(s: string | undefined): number | null {
	if (s === undefined) return null;
	const t = s.trim().replace(/,/g, '');
	if (!t) return null;
	const n = Number(t);
	return Number.isFinite(n) ? n : null;
}

function parseDay(s: string | undefined): string | null {
	const t = s?.trim() ?? '';
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
	if (!m) return null;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const dt = new Date(Date.UTC(y, mo - 1, d));
	if (
		Number.isNaN(dt.getTime()) ||
		dt.getUTCFullYear() !== y ||
		dt.getUTCMonth() + 1 !== mo ||
		dt.getUTCDate() !== d
	)
		return null;
	return t;
}

/** Checks a value before anything is sent; `null` when it is fine. */
export function checkFilter(f: Filter, col: Column): string | null {
	const n = valueCount(f.op);
	if (n === 0) return null;
	const vals = n === 2 ? [f.value, f.value2] : [f.value];
	if (col.kind === 'number') {
		const nums = vals.map(parseNumber);
		if (nums.some((x) => x === null)) return 'Enter a number, like 1500.';
		if (n === 2 && (nums[0] as number) > (nums[1] as number))
			return 'Put the smaller number first.';
		return null;
	}
	if (col.kind === 'date') {
		const days = vals.map(parseDay);
		if (days.some((x) => x === null)) return 'Pick a date, like 1 Dec 2026.';
		if (n === 2 && (days[0] as string) > (days[1] as string)) return 'Put the earlier date first.';
		return null;
	}
	if (col.kind === 'choice' && (f.op === 'is' || f.op === 'isnot')) {
		if (!f.value) return 'Pick a value.';
		if (col.options.length > 0 && !col.options.some((o) => o.value === f.value))
			return 'Pick a value.';
		return null;
	}
	return f.value?.trim() ? null : 'Enter the text to look for.';
}

/** "lamp" → lamp, LAMP, Lamp: the server's contains is exact, so look for the usual spellings. */
export function spellings(text: string): string[] {
	const t = text.trim();
	const cap = t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
	const title = t.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
	return [...new Set([t, t.toLowerCase(), t.toUpperCase(), cap, title])].filter(Boolean);
}

export function anyOf(conds: Condition[]): Condition {
	return conds.length === 1 ? conds[0] : { op: 'OR', arguments: conds };
}

export function allOf(conds: Condition[]): Condition | undefined {
	if (!conds.length) return undefined;
	return conds.length === 1 ? conds[0] : { op: 'AND', arguments: conds };
}

/** A text contains, in the usual spellings. */
export function containsText(path: string, text: string): Condition {
	return anyOf(spellings(text).map((s) => ({ op: 'CONTAINS', arguments: [path, s] })));
}

/** The condition for one filter (16, "Mapping"). */
export function filterCondition(f: Filter, col: Column): Condition {
	const p = col.path;
	const num = (s?: string) => parseNumber(s) as number;
	switch (f.op) {
		case 'is':
			return { op: 'EQ', arguments: [p, f.value ?? ''] };
		case 'isnot':
			return { op: 'NE', arguments: [p, f.value ?? ''] };
		case 'contains':
			return containsText(p, f.value ?? '');
		case 'starts':
			return anyOf(spellings(f.value ?? '').map((s) => ({ op: 'STARTS_WITH', arguments: [p, s] })));
		case 'empty':
			return { op: 'IS_EMPTY', arguments: [p] };
		case 'set':
			return { op: 'IS_DEFINED', arguments: [p, true] };
		case 'notset':
			return { op: 'IS_DEFINED', arguments: [p, false] };
		case 'eq':
			return { op: 'EQ', arguments: [p, num(f.value)] };
		case 'gte':
			return { op: 'GTE', arguments: [p, num(f.value)] };
		case 'lte':
			return { op: 'LTE', arguments: [p, num(f.value)] };
		case 'between':
			return col.kind === 'date'
				? {
						op: 'AND',
						arguments: [
							{ op: 'GTE', arguments: [p, `${f.value}T00:00:00.000Z`] },
							{ op: 'LTE', arguments: [p, `${f.value2}T23:59:59.999Z`] }
						]
					}
				: {
						op: 'AND',
						arguments: [
							{ op: 'GTE', arguments: [p, num(f.value)] },
							{ op: 'LTE', arguments: [p, num(f.value2)] }
						]
					};
		case 'after':
			return { op: 'GT', arguments: [p, `${f.value}T23:59:59.999Z`] };
		case 'before':
			return { op: 'LT', arguments: [p, `${f.value}T00:00:00.000Z`] };
		case 'yes':
			return { op: 'EQ', arguments: [p, true] };
		case 'no':
			return { op: 'EQ', arguments: [p, false] };
		case 'has':
			return { op: 'CONTAINS', arguments: [p, f.value ?? ''] };
	}
}

function valueWords(v: string | undefined, col: Column): string {
	if (v === undefined) return '';
	if (col.kind === 'number') {
		const n = parseNumber(v);
		return n === null ? v : numberText(n, col.integer);
	}
	if (col.kind === 'date') return parseDay(v) ? shortDate(`${v}T12:00:00Z`, 'UTC') : v;
	if (col.kind === 'choice') return col.options.find((o) => o.value === v)?.label ?? v;
	return `“${v}”`;
}

/** "Total ≥ 1,500.00", "Carrier is not set", "Shipped between 1 Dec and 5 Dec". */
export function describeFilter(f: Filter, col: Column | undefined): string {
	const label = col?.label ?? 'A field no longer saved';
	if (!col) return label;
	const n = valueCount(f.op);
	if (n === 0) return `${label} ${OP_WORDS[f.op]}`;
	if (n === 2)
		return `${label} between ${valueWords(f.value, col)} and ${valueWords(f.value2, col)}`;
	return `${label} ${OP_WORDS[f.op]} ${valueWords(f.value, col)}`;
}

/** A server refusal in words, never the raw message (16, "States"). */
export function refusalWords(message: string): string {
	const m = message.toLowerCase();
	if (m.includes('reads text')) return 'Contains and starts with work on text only.';
	if (m.includes('limit') || m.includes('offset'))
		return 'That page is further than the server reads. Narrow the filters to get there.';
	if (m.includes('in/not_in') || m.includes('values')) return 'Too many values in one filter.';
	if (m.includes('path') || m.includes('segment'))
		return 'One of the filters names a field the records do not have.';
	return 'The server could not read these filters. Remove the last one and try again.';
}
