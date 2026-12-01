import '../../layout.css';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { core } from '#lib/api/client.js';
import type { WorkflowDetail } from '#lib/api/types.js';
import { app } from '#lib/app/app.svelte.js';
import PageComponent from './+page.svelte';

const mockGoto = vi.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);

vi.mock('$app/navigation', () => ({
	goto: (...args: unknown[]) => mockGoto(...args),
	beforeNavigate: () => {}
}));

vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/new'), params: {} }
}));

describe('/new on a headless server', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		mockGoto.mockClear();
		app.headless = true;
	});

	afterEach(() => {
		app.headless = false;
	});

	it('creates nothing on load, and creates and opens the editor when asked', async () => {
		const createSpy = vi.spyOn(core, 'createWorkflow').mockResolvedValue({
			id: 'wf_new'
		} as WorkflowDetail);
		const updateSpy = vi.spyOn(core, 'updateWorkflow').mockResolvedValue({
			success: true,
			workflowId: 'wf_new',
			version: 1
		});

		const screen = await render(PageComponent);
		await expect.element(screen.getByTestId('new-workflow-headless')).toBeVisible();
		expect(createSpy).not.toHaveBeenCalled();

		await page.getByLabelText('Name').fill('Restock alerts');
		await page.getByRole('button', { name: 'Create and edit' }).click();

		await expect.poll(() => mockGoto.mock.calls.length).toBe(1);
		expect(createSpy).toHaveBeenCalledWith({ name: 'Restock alerts', description: '' });
		const [updatedId, payload] = updateSpy.mock.calls[0];
		expect(updatedId).toBe('wf_new');
		expect(payload.lispSource).toContain('Restock alerts');
		expect(mockGoto).toHaveBeenCalledWith('/workflows/wf_new/edit', { replace: true });
		await screen.unmount();
	});
});
