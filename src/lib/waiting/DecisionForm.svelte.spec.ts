import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import '../../routes/layout.css';
import type { SchemaField } from '#lib/api/types.js';
import { validateFormValues } from '#lib/domain/decisions.js';
import DecisionForm from './DecisionForm.svelte';

describe('DecisionForm', () => {
	it('marks a reason required, and says it is missing, once the answer is to reject', async () => {
		const schema: Record<string, SchemaField> = {
			decision: { type: 'string', enum: ['approve', 'reject'], required: true },
			reason: { type: 'string', requiredWhen: { field: 'decision', equals: 'reject' } }
		};
		const values: Record<string, unknown> = $state({});
		const errors = $derived(validateFormValues(schema, values));
		const screen = await render(DecisionForm, {
			get schema() {
				return schema;
			},
			get values() {
				return values;
			},
			get errors() {
				return errors;
			}
		});
		await expect.element(screen.getByText('Reason (optional)')).toBeVisible();
		await userEvent.selectOptions(screen.getByRole('combobox'), 'reject');
		await expect.element(screen.getByText('Reason', { exact: true })).toBeVisible();
		await expect.element(screen.getByText('Reason is required.')).toBeVisible();
		await screen.unmount();
	});
});
