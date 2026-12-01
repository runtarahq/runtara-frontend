import '../../../routes/layout.css';
import '../studio-workspace.css';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import type { FlowGraphView, InsertAnchor, UiEdit, WasmAgentInfo } from '../types';
import StepPickerDialog from './StepPickerDialog.svelte';

const ANCHOR: InsertAnchor = { kind: 'afterNode', afterNodeId: 'log-1' };

const FLOW_GRAPH = {
	workflowName: 'Spec',
	config: { requires: [{ namespace: 'runtara.core', alias: 'wf' }] },
	nodes: [{ id: 'log-1', kind: 'Log', label: 'log-1', writes: [] }],
	edges: []
} as unknown as FlowGraphView;

function cap(id: string, name: string, extra: Record<string, unknown> = {}) {
	return {
		id,
		name,
		inputType: 'object',
		inputs: [],
		output: { type: 'object' },
		hasSideEffects: true,
		isIdempotent: false,
		rateLimited: false,
		trusted: true,
		...extra
	};
}

const AGENTS = [
	{
		id: 'slack',
		name: 'Slack',
		description: 'Team chat',
		hasSideEffects: true,
		supportsConnections: true,
		integrationIds: ['slack'],
		capabilities: [
			cap('post-message', 'post-message', {
				displayName: 'Send a message',
				description: 'Post a message to a channel'
			})
		]
	},
	{
		id: 'http',
		name: 'http',
		description: 'Calls web services',
		hasSideEffects: true,
		supportsConnections: false,
		integrationIds: [],
		capabilities: [cap('http-request', 'http-request', { description: 'Send an HTTP request' })]
	}
] as unknown as WasmAgentInfo[];

const DSL_NAMES = /\(wf\/|\(let\)|wf\/log|http\/http-request|defn|Pure binding|Checkpoint/;

async function mountPicker(props: Record<string, unknown> = {}) {
	const edits: UiEdit[] = [];
	const onApplyEdit = vi.fn((edit: UiEdit) => {
		edits.push(edit);
		return Promise.resolve(true);
	});
	const screen = await render(StepPickerDialog, {
		props: {
			open: true,
			anchor: ANCHOR,
			flowGraph: FLOW_GRAPH,
			agents: AGENTS,
			onApplyEdit,
			...props
		}
	});
	const dialog = page.getByRole('dialog', { name: 'Add step' });
	await expect.element(dialog).toBeVisible();
	return { screen, dialog, edits, onApplyEdit };
}

function optionLabels(): string[] {
	return Array.from(document.querySelectorAll('[role="option"]')).map(
		(el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? ''
	);
}

function groupNames(): string[] {
	return Array.from(document.querySelectorAll('[role="listbox"] [role="group"]')).map(
		(el) => el.getAttribute('aria-label') ?? ''
	);
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('StepPickerDialog', () => {
	it('groups steps in words: Apps, Paths, Waiting, Other, with no DSL names', async () => {
		const { dialog } = await mountPicker();
		expect(groupNames()).toEqual(['Apps', 'Paths', 'Waiting', 'Other']);

		const labels = optionLabels();
		expect(labels).toContain('S Send a message Slack');
		expect(labels).toContain('H Http request Http');
		for (const words of [
			'Yes / no',
			'Route by value',
			'At the same time',
			'For each',
			'Repeat',
			'If it fails',
			'Wait for a while',
			'Wait for a signal',
			'Wait for runs it started',
			'Value',
			'Remember values',
			'Read remembered values',
			'Write to the log',
			'Run another workflow',
			'Stop with an error',
			'AI step'
		]) {
			expect(labels).toContain(words);
		}
		expect(dialog.element().textContent ?? '').not.toMatch(DSL_NAMES);
	});

	it('focuses the search first and filters across groups by words and app descriptions', async () => {
		await mountPicker();
		const search = page.getByRole('combobox', { name: /Search steps/i });
		await expect.element(search).toHaveFocus();

		await userEvent.type(search, 'wait');
		expect(groupNames()).toEqual(['Waiting']);
		expect(optionLabels()).toEqual([
			'Wait for a while',
			'Wait for a signal',
			'Wait for runs it started'
		]);

		await userEvent.clear(search);
		await userEvent.type(search, 'channel');
		expect(optionLabels()).toEqual(['S Send a message Slack']);

		await userEvent.clear(search);
		await userEvent.type(search, 'loop');
		expect(groupNames()).toEqual(['Paths']);
		expect(optionLabels()).toEqual(['For each', 'Repeat']);

		await userEvent.clear(search);
		await userEvent.type(search, 'zzzz');
		await expect.element(page.getByText('Nothing matches “zzzz”.')).toBeVisible();
	});

	it('moves through results across groups with the arrows and inserts with Enter', async () => {
		const { edits, onApplyEdit } = await mountPicker();
		const search = page.getByRole('combobox', { name: /Search steps/i });
		const active = () => document.querySelector('[role="option"][aria-selected="true"]');

		expect(active()?.textContent).toContain('Send a message');
		await userEvent.keyboard('{ArrowDown}');
		expect(active()?.textContent).toContain('Http request');
		await userEvent.keyboard('{ArrowDown}');
		// Crossed from Apps into Paths.
		expect(active()?.textContent).toContain('Yes / no');
		expect(search.element().getAttribute('aria-activedescendant')).toBe(active()?.id);
		await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
		// Wrapped around to the last result.
		expect(active()?.textContent).toContain('AI step');

		await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}');
		expect(active()?.textContent).toContain('Remember values');
		await userEvent.keyboard('{ArrowDown}');
		expect(active()?.textContent).toContain('Read remembered values');
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => onApplyEdit.mock.calls.length).toBe(1);
		expect(edits[0]).toEqual({
			op: 'insertAt',
			anchor: ANCHOR,
			bindingName: 'state-val',
			exprSource: '(wf/get-state)',
			ensureRequires: [{ namespace: 'runtara.core', alias: 'wf' }]
		});
		await expect.element(page.getByRole('dialog', { name: 'Add step' })).not.toBeInTheDocument();
	});

	it('adds an app action at once, named in words but called by its id', async () => {
		const { edits } = await mountPicker();
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => edits.length).toBe(1);
		expect(edits[0]).toEqual({
			op: 'insertAt',
			anchor: ANCHOR,
			bindingName: 'res',
			exprSource: '(slack/post-message {})',
			ensureRequires: [{ namespace: 'slack', alias: 'slack' }]
		});
	});

	it('starts Write to the log with an empty message and a placeholder, not "Checkpoint"', async () => {
		const { dialog, edits } = await mountPicker();
		await userEvent.type(page.getByRole('combobox', { name: /Search steps/i }), 'log');
		await userEvent.keyboard('{Enter}');

		const message = dialog.getByLabelText('Message');
		await expect.element(message).toHaveValue('');
		await expect.element(message).toHaveFocus();
		expect(message.element().getAttribute('placeholder')).toMatch(/^e\.g\./);
		await expect.element(dialog.getByRole('button', { name: 'Add step' })).toBeDisabled();

		await userEvent.type(message, 'Order received');
		await userEvent.keyboard('{Enter}');
		await expect.poll(() => edits.length).toBe(1);
		expect(edits[0]).toEqual({
			op: 'insertAt',
			anchor: ANCHOR,
			exprSource: '(wf/log :info "Order received")',
			ensureRequires: [{ namespace: 'runtara.core', alias: 'wf' }]
		});
	});

	it('Escape goes back from settings to the list, then closes', async () => {
		const { dialog } = await mountPicker();
		await userEvent.type(page.getByRole('combobox', { name: /Search steps/i }), 'yes');
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog.getByLabelText('Yes when')).toHaveValue('');
		await userEvent.keyboard('{Escape}');
		await expect.element(page.getByRole('combobox', { name: /Search steps/i })).toBeInTheDocument();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog).not.toBeInTheDocument();
	});

	it('closes on a click outside and returns focus to what opened it', async () => {
		const opener = document.createElement('button');
		opener.textContent = '+';
		document.body.appendChild(opener);
		opener.focus();
		const { dialog } = await mountPicker();
		await expect.element(page.getByRole('combobox', { name: /Search steps/i })).toHaveFocus();

		document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		await expect.element(dialog).not.toBeInTheDocument();
		expect(document.activeElement).toBe(opener);
	});

	it('opens next to the clicked "+" and stays inside the viewport', async () => {
		const at = { x: 16, y: 48 };
		await mountPicker({ at });
		const el = page.getByTestId('studio-step-picker').element() as HTMLElement;
		expect(el.dataset.side).toBe('right');
		// To the right of the "+", its top edge just above it.
		await expect.poll(() => Math.round(el.getBoundingClientRect().left)).toBe(at.x + 12);
		expect(Math.round(el.getBoundingClientRect().top)).toBe(at.y - 16);
		expect(el.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
	});

	it('flips left and up when the "+" is near the bottom-right corner', async () => {
		const at = { x: window.innerWidth - 20, y: window.innerHeight - 20 };
		await mountPicker({ at });
		const el = page.getByTestId('studio-step-picker').element() as HTMLElement;
		await expect.poll(() => el.dataset.side).toBe('left');
		const rect = el.getBoundingClientRect();
		expect(rect.right).toBeLessThanOrEqual(window.innerWidth);
		expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight);
		expect(rect.left).toBeGreaterThanOrEqual(0);
		expect(rect.top).toBeGreaterThanOrEqual(0);
	});

	it('is centred when no point is given', async () => {
		await mountPicker({ at: null });
		const el = page.getByTestId('studio-step-picker').element() as HTMLElement;
		expect(el.dataset.side).toBe('center');
		await expect
			.poll(() => {
				const r = el.getBoundingClientRect();
				return Math.abs(r.left + r.width / 2 - window.innerWidth / 2) < 2;
			})
			.toBe(true);
	});

	it('lists results in one scrolling column with nothing cut off sideways', async () => {
		await mountPicker();
		const list = page.getByTestId('studio-step-picker-results').element() as HTMLElement;
		expect(getComputedStyle(list).overflowY).toBe('auto');
		const listRect = list.getBoundingClientRect();
		const options = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));
		const lefts = new Set(options.map((o) => Math.round(o.getBoundingClientRect().left)));
		expect(lefts.size).toBe(1);
		for (const o of options) {
			const r = o.getBoundingClientRect();
			expect(r.right).toBeLessThanOrEqual(listRect.right + 0.5);
		}
	});

	it('validates the name of a Value and keeps the picker open', async () => {
		const { dialog, onApplyEdit } = await mountPicker();
		await userEvent.click(dialog.getByRole('option', { name: 'Value', exact: true }));
		await userEvent.type(dialog.getByLabelText('Value'), '(:qty data)');
		await userEvent.type(dialog.getByLabelText(/Name/), '123 bad');
		await userEvent.click(dialog.getByRole('button', { name: 'Add step' }));
		await expect.element(dialog.getByRole('alert')).toBeVisible();
		expect(onApplyEdit).not.toHaveBeenCalled();
	});
});
