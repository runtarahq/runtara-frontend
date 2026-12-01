import { expect, test } from '@playwright/test';
import { clearApiIntercepts, interceptApiStatus, open, waitForRouteReady } from './helpers';

test('failed run → retry from step', async ({ page }) => {
	await open(page, '/s/operations');
	await page
		.getByTestId('attention-item')
		.filter({ hasText: 'Re-order stock below threshold' })
		.getByRole('link', { name: 'Open the run' })
		.click();
	await expect(page).toHaveURL('/runs/run_8f2c41');
	await expect(page.getByTestId('breadcrumb')).toHaveText(
		/Acme\s*›\s*Operations\s*›\s*Inventory\s*›\s*Re-order stock below threshold\s*›\s*run_8f2c41/
	);
	await expect(page.getByTestId('run-status')).toHaveText('Failed at step 3');
	await expect(page.getByTestId('run-explanation')).toHaveText(
		'Steps 1 and 2 are saved. Retrying starts at step 3 with exactly the same data; nothing before it runs again.'
	);
	// The failed step is selected by default, with its attempts and the error.
	await expect(page.getByTestId('step-detail')).toContainText(
		'Step 3 · App step Order from supplier'
	);
	await expect(page.getByTestId('attempts')).toContainText(
		'Waited 8s, timed out after 30s — gave up'
	);
	await expect(page.getByTestId('step-error')).toContainText('TIMEOUT');
	// Run steps are now synthesised from the workflow's Lisp source, which carries no
	// connection, so the mock no longer shows "Called through … · the key stayed sealed" here
	// (RunDetailView.svelte.spec.ts still covers that line).
	await expect(page.locator('[data-testid="step"][data-number="5"]')).toHaveAttribute(
		'data-status',
		'not_run'
	);

	await page.getByTestId('retry').click();
	await expect(page.getByTestId('run-status')).toHaveText('Retrying');
	// Step by step, live, until it finishes.
	await expect(page.locator('[data-testid="step"][data-number="3"]')).toHaveAttribute(
		'data-status',
		'completed'
	);
	await expect(page.getByTestId('run-status')).toHaveText('Finished', { timeout: 10_000 });
	await expect(page.getByTestId('run-explanation')).toHaveText(
		/^Finished\. Steps 1 and 2 ran once, at \d\d:\d\d\. Steps 3–6 ran when you retried at \d\d:\d\d — nothing before step 3 ran again\.$/
	);
	await expect(page.getByTestId('attempts')).toContainText('You retried · answered in 820 ms');
	await expect(page.getByRole('link', { name: 'Open the workflow' })).toBeVisible();
});

test('step inspector switches between finished, failed, and not-run steps cleanly', async ({
	page
}) => {
	await open(page, '/runs/run_8f2c41');
	await waitForRouteReady(page, page.getByTestId('step-detail'));

	// Step 1: finished table step has OUTPUT and no step-error.
	await page.locator('[data-testid="step"][data-number="1"]').click();
	await expect(page.getByTestId('step-detail')).toContainText(
		'Step 1 · App step Read stock levels'
	);
	await expect(
		page.getByTestId('step-detail').getByRole('region', { name: 'Output' })
	).toBeVisible();
	await expect(page.getByTestId('step-error')).toHaveCount(0);

	// Step 5: not_run app step shows '—' for INPUT and OUTPUT.
	await page.locator('[data-testid="step"][data-number="5"]').click();
	const detail = page.getByTestId('step-detail');
	await expect(detail).toContainText('Step 5 · App step Tell the warehouse');
	await expect(detail.getByRole('region', { name: 'Input' })).toHaveText('—');
	await expect(detail.getByRole('region', { name: 'Output' })).toHaveText('—');

	// Step 3: failed step shows ERROR TIMEOUT again when reselected.
	await page.locator('[data-testid="step"][data-number="3"]').click();
	await expect(page.getByTestId('step-error')).toContainText('TIMEOUT');
});

test('retry 409 not_failed, 422 invalid_step, and 404 unknown run show proper error states', async ({
	page
}) => {
	await open(page, '/runs/run_nope');
	await expect(page.getByRole('heading', { name: 'This run does not exist.' })).toBeVisible();

	await page.goto('/runs/run_8f2c41');
	await waitForRouteReady(page, page.getByTestId('run-detail'));

	await interceptApiStatus(
		page,
		'/retry',
		409,
		{ success: false, error: 'not_failed', message: 'Only a failed run can be retried.' },
		'POST'
	);
	await page.getByTestId('retry').click();
	await expect(page.getByRole('alert')).toHaveText('Only a failed run can be retried.');

	await clearApiIntercepts(page);
	await interceptApiStatus(
		page,
		'/retry',
		422,
		{
			success: false,
			error: 'invalid_step',
			message: 'Retry from the failed step or one before it.'
		},
		'POST'
	);
	await page.getByTestId('retry').click();
	await expect(page.getByRole('alert')).toHaveText('Retry from the failed step or one before it.');
});
