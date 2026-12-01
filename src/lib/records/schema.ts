// A workflow's declared state fields as the columns of its Records table (16, "The table").
import type { SchemaField } from '#lib/api/types.js';

export type ColumnKind =
	| 'text'
	| 'choice' // text with a set of values
	| 'number'
	| 'date'
	| 'boolean'
	| 'textList'
	| 'objectList'
	| 'object'; // deeper than one level: one cell, "{…} N fields"

export interface Column {
	/** The query path: `state.total`, `state.customer.country`. */
	path: string;
	/** Segments under `state`. */
	keys: string[];
	/** Heading: the field's label, or the key in sentence case. */
	label: string;
	description: string | null;
	kind: ColumnKind;
	integer: boolean;
	/** For a choice: its values and their names. */
	options: { value: string; label: string }[];
	/** A field of an object one level down: the object's own label ("Customer"). */
	parent: string | null;
}

/** `shipped_on` → "Shipped on", `customerName` → "Customer name". */
export function sentenceCase(key: string): string {
	const s = key
		.replace(/[_-]+/g, ' ')
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.trim()
		.toLowerCase();
	return s.charAt(0).toUpperCase() + s.slice(1);
}

/** `picking` → "Picking"; a value with its own capitals ("UPS", "DHL") stays as written. */
export function optionWords(v: string): string {
	return v === v.toLowerCase() ? sentenceCase(v) : v;
}

/** The schema's own order: `order` first where set, then as declared. */
export function orderedFields(schema: Record<string, SchemaField> | null | undefined) {
	const entries = Object.entries(schema ?? {});
	return entries
		.map((e, i) => ({ e, i }))
		.sort((a, b) => (a.e[1].order ?? a.i) - (b.e[1].order ?? b.i) || a.i - b.i)
		.map((x) => x.e);
}

function kindOf(f: SchemaField): ColumnKind {
	switch (f.type) {
		case 'integer':
		case 'number':
			return 'number';
		case 'boolean':
			return 'boolean';
		case 'array':
			return f.items?.type === 'object' ? 'objectList' : 'textList';
		case 'object':
			return 'object';
		case 'string':
			if (f.format === 'date' || f.format === 'datetime' || f.format === 'date-time') return 'date';
			return f.enum?.length ? 'choice' : 'text';
		default:
			return 'text';
	}
}

function column(key: string[], f: SchemaField, parent: string | null): Column {
	const kind = kindOf(f);
	return {
		path: `state.${key.join('.')}`,
		keys: key,
		label: f.label?.trim() || sentenceCase(key[key.length - 1]),
		description: f.description?.trim() || null,
		kind,
		integer: f.type === 'integer',
		options:
			kind === 'choice'
				? (f.enum ?? []).map((v) => ({
						value: String(v),
						label: f.enumOptions?.find((o) => o.value === v)?.label ?? optionWords(String(v))
					}))
				: [],
		parent
	};
}

/**
 * One column per declared field, in the schema's order. An object one level down gives each of
 * its fields a column; an object without declared fields, or a deeper one, is one cell.
 */
export function recordColumns(schema: Record<string, SchemaField> | null | undefined): Column[] {
	const cols: Column[] = [];
	for (const [key, f] of orderedFields(schema)) {
		const props = f.type === 'object' ? orderedFields(f.properties) : [];
		if (props.length) {
			const parent = f.label?.trim() || sentenceCase(key);
			for (const [sub, sf] of props) cols.push(column([key, sub], sf, parent));
		} else {
			cols.push(column([key], f, null));
		}
	}
	return cols;
}

/** The value at a column's keys in a record's state. */
export function valueAt(state: unknown, keys: string[]): unknown {
	let v: unknown = state;
	for (const k of keys) {
		if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
		v = (v as Record<string, unknown>)[k];
	}
	return v;
}

/** Fields that can be grouped: text with a set of values, yes / no, and text in general. */
export function groupable(cols: Column[]): Column[] {
	return cols.filter((c) => c.kind === 'choice' || c.kind === 'boolean' || c.kind === 'text');
}

/** The first two declared text fields, for the record's line ("Picking · Kessler Outdoor"). */
export function summaryColumns(cols: Column[]): Column[] {
	return cols.filter((c) => c.kind === 'text' || c.kind === 'choice').slice(0, 2);
}
