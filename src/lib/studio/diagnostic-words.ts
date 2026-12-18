// Plain-English diagnostic headlines and one-click quick-fix builders driven by
// the compiler's structured `code`, `params`, `related`, and `fix` fields (SYN-973).
import type { DiagnosticView, FlowGraphView, UiEdit } from './types';

function strParam(diag: DiagnosticView, key: string): string | null {
	const v = diag.params?.[key];
	return typeof v === 'string' && v.trim() ? v : null;
}

/** Human-friendly summary sentence for a diagnostic, falling back to `diag.message`. */
export function diagnosticHeadline(diag: DiagnosticView): string {
	switch (diag.code) {
		case 'E152': {
			const id = strParam(diag, 'id');
			return id ? `Two steps share the ID "${id}".` : diag.message;
		}
		case 'E137': {
			const v = strParam(diag, 'variable');
			return v ? `Workflow setting "${v}" hasn't been declared yet.` : diag.message;
		}
		case 'E022': {
			const input = strParam(diag, 'input');
			const effect = strParam(diag, 'effect');
			if (input && effect) return `Missing required input "${input}" on ${effect}.`;
			return diag.message;
		}
		case 'L031': {
			const name = strParam(diag, 'name');
			return name ? `"${name}" isn't available at this step.` : diag.message;
		}
		case 'L005': {
			const close = strParam(diag, 'close');
			return close ? `Unclosed bracket — missing "${close}".` : diag.message;
		}
		case 'L006': {
			const key = strParam(diag, 'key');
			return key ? `Missing value after "${key}".` : diag.message;
		}
		default:
			return diag.message;
	}
}

export interface DiagnosticQuickFix {
	label: string;
	/** Either apply a typed UiEdit directly, or select a node to fix in the panel. */
	edit?: UiEdit;
	focusNodeId?: string;
}

function nextUniqueStepId(base: string, flowGraph: FlowGraphView | null): string {
	const used = new Set((flowGraph?.nodes ?? []).map((n) => n.id));
	const clean = base.replace(/-\d+$/, '');
	let n = 2;
	while (used.has(`${clean}-${n}`)) n += 1;
	return `${clean}-${n}`;
}

/** Build a one-click visual fix when the compiler tagged the diagnostic with `fix`. */
export function quickFixFor(
	diag: DiagnosticView,
	flowGraph: FlowGraphView | null
): DiagnosticQuickFix | null {
	if (!diag.fix) return null;
	switch (diag.fix) {
		case 'rename-step': {
			const id = strParam(diag, 'id') ?? diag.nodeId;
			if (!diag.nodeId || !id) return null;
			const nextId = nextUniqueStepId(id, flowGraph);
			return {
				label: `Rename to "${nextId}"`,
				edit: { op: 'updateStepConfig', nodeId: diag.nodeId, id: nextId }
			};
		}
		case 'declare-variable': {
			const variable = strParam(diag, 'variable');
			if (!variable) return null;
			return {
				label: `Add setting "${variable}"`,
				edit: {
					op: 'upsertVariable',
					name: variable,
					variable: { type: 'string', value: '' }
				}
			};
		}
		case 'add-input': {
			if (!diag.nodeId) return null;
			const input = strParam(diag, 'input');
			return {
				label: input ? `Fill "${input}" in step` : 'Open step to fill input',
				focusNodeId: diag.nodeId
			};
		}
		default:
			return null;
	}
}
