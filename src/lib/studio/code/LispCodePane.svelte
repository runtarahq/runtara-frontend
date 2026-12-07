<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import {
		autocompletion,
		closeBrackets,
		closeBracketsKeymap,
		completionKeymap
	} from '@codemirror/autocomplete';
	import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
	import {
		bracketMatching,
		defaultHighlightStyle,
		foldGutter,
		foldKeymap,
		indentOnInput,
		indentUnit,
		syntaxHighlighting
	} from '@codemirror/language';
	import { lintGutter, linter, setDiagnostics, type Diagnostic } from '@codemirror/lint';
	import {
		Annotation,
		Compartment,
		EditorState,
		Prec,
		StateEffect,
		StateField,
		Transaction
	} from '@codemirror/state';
	import {
		Decoration,
		type DecorationSet,
		EditorView,
		drawSelection,
		highlightActiveLine,
		highlightActiveLineGutter,
		keymap,
		lineNumbers
	} from '@codemirror/view';
	import { clojure } from '@nextjournal/lang-clojure';
	import type { DiagnosticView, FlowGraphView, SourceSpanView } from '../types';
	import { findLispNodeAtOffset } from '../wasm';
	import { buildClojureCompletionSource } from './completions';
	import './lisp-code-pane.css';
	import { clampSpanToDoc, utf16OffsetToUtf8Byte } from './utf8';

	let {
		source,
		diagnostics = [],
		flowGraph = null,
		selectedNodeId = null,
		showBindings = true,
		readonly = false,
		hasSyntaxError = false,
		onChange,
		onCursorNodeSelect,
		onFormat
	}: {
		source: string;
		diagnostics?: DiagnosticView[];
		flowGraph?: FlowGraphView | null;
		selectedNodeId?: string | null;
		showBindings?: boolean;
		readonly?: boolean;
		hasSyntaxError?: boolean;
		onChange?: (nextSource: string) => void;
		onCursorNodeSelect?: (nodeId: string | null) => void;
		onFormat?: () => void;
	} = $props();

	let hostEl = $state<HTMLDivElement | undefined>(undefined);
	let view = $state<EditorView | undefined>(undefined);

	const ExternalSyncAnnotation = Annotation.define<boolean>();
	const ProgrammaticSpanAnnotation = Annotation.define<boolean>();
	const setActiveSpanEffect = StateEffect.define<{ from: number; to: number } | null>();

	const activeSpanField = StateField.define<DecorationSet>({
		create: () => Decoration.none,
		update(deco, tr) {
			let next = tr.docChanged ? deco.map(tr.changes) : deco;
			for (const effect of tr.effects) {
				if (effect.is(setActiveSpanEffect)) {
					const range = effect.value;
					if (range && range.to > range.from) {
						next = Decoration.set([
							Decoration.mark({
								class: 'cm-active-node-span',
								attributes: { 'data-active-span': 'true' }
							}).range(range.from, range.to)
						]);
					} else {
						next = Decoration.none;
					}
				}
			}
			return next;
		},
		provide: (field) => EditorView.decorations.from(field)
	});

	const readonlyCompartment = new Compartment();

	let cursorTimer: ReturnType<typeof setTimeout> | null = null;
	let cursorLookupSeq = 0;
	let lastCursorSyncedNodeId: string | null = null;
	let prevSelectedNodeId: string | null = null;
	let destroyed = false;

	function scheduleCursorNodeLookup(state: EditorState) {
		if (!onCursorNodeSelect) return;
		if (cursorTimer) {
			clearTimeout(cursorTimer);
		}
		const headUtf16 = state.selection.main.head;
		const docText = state.doc.toString();
		cursorTimer = setTimeout(() => {
			cursorTimer = null;
			const seq = ++cursorLookupSeq;
			const byteOffset = utf16OffsetToUtf8Byte(docText, headUtf16);
			void findLispNodeAtOffset(docText, byteOffset, {
				includePureBindings: showBindings,
				includeHelpers: true
			})
				.then((res) => {
					if (destroyed || seq !== cursorLookupSeq) return;
					if (res.success && res.nodeId) {
						if (res.nodeId !== selectedNodeId) {
							lastCursorSyncedNodeId = res.nodeId;
							onCursorNodeSelect?.(res.nodeId);
						}
					}
				})
				.catch(() => undefined);
		}, 120);
	}

	const studioEditorTheme = EditorView.theme({
		'&': {
			height: '100%',
			fontSize: '12.5px',
			fontFamily: 'var(--font-mono)',
			backgroundColor: '#ffffff',
			color: 'var(--color-ink)'
		},
		'.cm-scroller': {
			overflow: 'auto',
			fontFamily: 'var(--font-mono)',
			lineHeight: '1.55'
		},
		'.cm-content': {
			padding: '10px 0'
		},
		'.cm-gutters': {
			backgroundColor: 'var(--color-tint)',
			color: 'var(--color-muted)',
			borderRight: '1px solid var(--color-hairline)'
		},
		'.cm-activeLine': {
			backgroundColor: 'var(--color-selected)'
		},
		'.cm-activeLineGutter': {
			backgroundColor: 'var(--color-row)'
		},
		'.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
			backgroundColor: 'var(--color-dataflow-up-border)'
		}
	});

	export function focusSpan(span: SourceSpanView, nodeId?: string): void {
		if (!view) return;
		const range = clampSpanToDoc(view.state.doc, span);
		if (!range) return;
		view.dispatch({
			selection: { anchor: range.from },
			effects: [
				setActiveSpanEffect.of(range),
				EditorView.scrollIntoView(range.from, { y: 'center' })
			],
			annotations: ProgrammaticSpanAnnotation.of(true)
		});
		view.focus();
		if (nodeId) {
			onCursorNodeSelect?.(nodeId);
		}
	}

	export function getEditorView(): EditorView | undefined {
		return view;
	}

	onMount(() => {
		if (!hostEl) return;

		const completionSource = buildClojureCompletionSource(() => ({ flowGraph }));

		let tabReleased = false;
		const formatKeymap = Prec.high(
			keymap.of([
				{
					key: 'Mod-Shift-f',
					run: () => {
						if (!readonly) {
							onFormat?.();
						}
						return true;
					}
				}
			])
		);

		const state = EditorState.create({
			doc: untrack(() => source),
			extensions: [
				studioEditorTheme,
				clojure(),
				syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
				lineNumbers(),
				highlightActiveLine(),
				highlightActiveLineGutter(),
				drawSelection(),
				bracketMatching(),
				closeBrackets(),
				indentOnInput(),
				foldGutter(),
				indentUnit.of('  '),
				EditorView.lineWrapping,
				history(),
				linter(null),
				lintGutter(),
				autocompletion({
					override: [completionSource],
					activateOnTyping: true
				}),
				activeSpanField,
				readonlyCompartment.of([
					EditorState.readOnly.of(untrack(() => readonly)),
					EditorView.editable.of(!untrack(() => readonly))
				]),
				formatKeymap,
				Prec.highest(
					keymap.of([
						{
							key: 'Escape',
							run() {
								tabReleased = true;
								return false;
							}
						},
						{
							key: 'Tab',
							run() {
								if (tabReleased) {
									tabReleased = false;
									return false;
								}
								return false;
							}
						}
					])
				),
				EditorView.domEventHandlers({
					keydown(e) {
						if (e.key === 'Escape') {
							tabReleased = true;
						} else if (e.key !== 'Tab' && e.key !== 'Shift') {
							tabReleased = false;
						}
						return false;
					},
					blur() {
						tabReleased = false;
						return false;
					},
					mousedown() {
						tabReleased = false;
						return false;
					}
				}),
				keymap.of([
					...closeBracketsKeymap,
					...defaultKeymap,
					...historyKeymap,
					...foldKeymap,
					...completionKeymap,
					{
						key: 'Tab',
						run: (v) => {
							if (tabReleased) {
								tabReleased = false;
								return false;
							}
							return indentWithTab.run ? indentWithTab.run(v) : false;
						},
						shift: (v) => {
							if (tabReleased) {
								tabReleased = false;
								return false;
							}
							return indentWithTab.shift ? indentWithTab.shift(v) : false;
						}
					}
				]),
				EditorView.contentAttributes.of({
					'aria-label': 'Clojure workflow source editor. Press Escape then Tab to leave the editor.'
				}),
				EditorView.updateListener.of((update) => {
					const isExternal = update.transactions.some((tr) =>
						tr.annotation(ExternalSyncAnnotation)
					);
					if (isExternal) return;

					if (update.docChanged) {
						const nextDoc = update.state.doc.toString();
						onChange?.(nextDoc);
					}

					const isProgrammaticSpan = update.transactions.some((tr) =>
						tr.annotation(ProgrammaticSpanAnnotation)
					);
					if (update.selectionSet && !isProgrammaticSpan) {
						scheduleCursorNodeLookup(update.state);
					}
				})
			]
		});

		view = new EditorView({
			state,
			parent: hostEl
		});
	});

	onDestroy(() => {
		destroyed = true;
		if (cursorTimer) {
			clearTimeout(cursorTimer);
			cursorTimer = null;
		}
		view?.destroy();
		view = undefined;
	});

	// Sync readonly compartment
	$effect(() => {
		const isReadonly = readonly;
		if (!view) return;
		view.dispatch({
			effects: readonlyCompartment.reconfigure([
				EditorState.readOnly.of(isReadonly),
				EditorView.editable.of(!isReadonly)
			])
		});
	});

	// Sync external source -> CM6 document
	$effect(() => {
		const nextSource = source;
		if (!view) return;
		const currentDoc = view.state.doc.toString();
		if (nextSource === currentDoc) return;

		const prevHead = view.state.selection.main.head;
		const nextHead = Math.max(0, Math.min(prevHead, nextSource.length));
		view.dispatch({
			changes: { from: 0, to: currentDoc.length, insert: nextSource },
			selection: { anchor: nextHead },
			annotations: [ExternalSyncAnnotation.of(true), Transaction.addToHistory.of(false)]
		});
	});

	// Sync active node highlight decoration (+ scrollIntoView when selected from canvas)
	$effect(() => {
		const nodeId = selectedNodeId;
		const graph = flowGraph;
		const currentSource = source;
		if (!view || !currentSource) return;

		const node = nodeId && graph ? graph.nodes.find((n) => n.id === nodeId) : undefined;
		const range = node ? clampSpanToDoc(view.state.doc, node.span) : null;
		const selectionChanged = nodeId !== prevSelectedNodeId;
		prevSelectedNodeId = nodeId;
		const fromCursorSync = nodeId !== null && nodeId === lastCursorSyncedNodeId;
		if (fromCursorSync) {
			lastCursorSyncedNodeId = null;
		}

		const effects =
			range && selectionChanged && !fromCursorSync
				? [setActiveSpanEffect.of(range), EditorView.scrollIntoView(range.from, { y: 'center' })]
				: [setActiveSpanEffect.of(range)];

		view.dispatch({
			effects,
			annotations: ProgrammaticSpanAnnotation.of(true)
		});
	});

	// Push-driven diagnostics into @codemirror/lint
	$effect(() => {
		const list = diagnostics;
		const currentSource = source;
		if (!view) return;
		if (view.state.doc.toString() !== currentSource) return;

		const cmDiagnostics: Diagnostic[] = list.map((d) => {
			const mapped = clampSpanToDoc(view!.state.doc, d.span);
			let from = mapped?.from ?? 0;
			let to = mapped?.to ?? 0;
			if (to <= from && view!.state.doc.length > 0) {
				if (from >= view!.state.doc.length) {
					from = Math.max(0, view!.state.doc.length - 1);
					to = view!.state.doc.length;
				} else {
					to = Math.min(view!.state.doc.length, from + 1);
				}
			}
			return {
				from,
				to,
				severity: d.severity === 'warning' ? 'warning' : 'error',
				source: d.code,
				message: d.hint ? `${d.code}: ${d.message} (${d.hint})` : `${d.code}: ${d.message}`
			};
		});

		view.dispatch({
			...setDiagnostics(view.state, cmDiagnostics),
			annotations: ExternalSyncAnnotation.of(true)
		});
	});
</script>

<div
	data-testid="studio-code-pane"
	data-has-syntax-error={hasSyntaxError ? 'true' : 'false'}
	class="flex h-full min-h-0 flex-col overflow-hidden bg-white"
>
	<div bind:this={hostEl} class="min-h-0 flex-1 overflow-hidden"></div>
</div>
