// A connection form's conditions (formDefinition `conditions.visible` / `conditions.required`),
// read against the values typed so far. Shared by Connect and by editing a connection.
import type { FormConditionExpr } from '#lib/api/types.js';

/** A string, number or yes/no as text; anything else (nothing, a list, an object) as ''. */
export function primitiveStr(v: unknown): string {
	if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
	return '';
}

/** A typed value as text: '' when there is none. */
export const strVal = primitiveStr;

/** Whether `expr` holds for `vals`; no condition always holds. */
export function evalCondition(
	expr: FormConditionExpr | null | undefined,
	vals: Record<string, unknown>
): boolean {
	if (!expr) return true;
	const op = expr.op ?? '';
	if (op === 'eq' && expr.field) return strVal(vals[expr.field]) === primitiveStr(expr.value);
	if (op === 'ne' && expr.field) return strVal(vals[expr.field]) !== primitiveStr(expr.value);
	if (op === 'in' && expr.field && Array.isArray(expr.values)) {
		const cur = strVal(vals[expr.field]);
		return expr.values.some((v) => primitiveStr(v) === cur);
	}
	if (op === 'and' && Array.isArray(expr.conditions))
		return expr.conditions.every((c) => evalCondition(c, vals));
	if (op === 'or' && Array.isArray(expr.conditions))
		return expr.conditions.some((c) => evalCondition(c, vals));
	if (op === 'not' && expr.condition) return !evalCondition(expr.condition, vals);
	return true;
}
