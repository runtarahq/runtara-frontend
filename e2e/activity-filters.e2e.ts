import { expect, test } from '@playwright/test';
import { open, sim, topicsHeld, waitForRouteReady } from './helpers';

test('search (debounce-safe P1-12), workflow and label filters live in the link', async ({
	page
}) => {
	await open(page, '/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));

	// Typing character-by-character across the 250ms debounce retains full input without clobbering.
	const searchInput = page.getByTestId('run-search');
	await searchInput.pressSequentially('re-order', { delay: 120 });
	await expect(searchInput).toHaveValue('re-order');
	await expect(page).toHaveURL(/q=re-order/);
	await expect(page.getByTestId('run-row').first()).toContainText('Re-order stock below threshold');
	await expect(page.getByTestId('run-row').filter({ hasNotText: 'Re-order stock' })).toHaveCount(0);

	await page.getByTestId('run-label').first().click();
	await expect(page).toHaveURL(/label=hourly\+reorder|label=hourly%20reorder/);
	await expect(page.getByTestId('label-filter')).toContainText('hourly reorder');
	await expect(page.getByTestId('run-row').first()).toContainText('hourly reorder');
	await expect(page.getByTestId('run-row').filter({ hasNotText: 'hourly reorder' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Clear the label filter' }).click();
	await searchInput.fill('');
	await expect(page).not.toHaveURL(/q=/);

	// Count stock nightly runs daily at 06:00 Europe/Berlin, so use 7d so runs exist 24h a day.
	await page.getByTestId('range').selectOption('7d');
	await expect(page).toHaveURL(/range=7d/);
	await page.getByTestId('workflow-filter').selectOption({ label: 'Count stock nightly' });
	await expect(page).toHaveURL(/workflow=/);
	await expect(page.getByTestId('run-row').first()).toContainText('Count stock nightly');

	// The link restores the same view.
	const url = page.url();
	await page.goto('/');
	await page.goto(url.replace(/^https?:\/\/[^/]+/, ''));
	await expect(page.getByTestId('workflow-filter')).toHaveValue(/.+/);
	await expect(page.getByTestId('run-row').first()).toContainText('Count stock nightly');
});

test('custom dates serialize in Workspace.timeZone and show empty state', async ({ page }) => {
	await open(page, '/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));

	await page.getByTestId('range').selectOption('custom');
	const reqFrom = page.waitForRequest(
		(r) =>
			r.url().includes('/api/runtime/executions') &&
			!r.url().includes('/summary') &&
			r.url().includes('createdFrom=')
	);
	await page.getByTestId('from').fill('2026-11-01');
	const fromUrl = new URL((await reqFrom).url());
	expect(fromUrl.searchParams.get('createdFrom')).toBe('2026-10-31T23:00:00.000Z');

	const reqBoth = page.waitForRequest(
		(r) =>
			r.url().includes('/api/runtime/executions') &&
			!r.url().includes('/summary') &&
			r.url().includes('createdTo=')
	);
	await page.getByTestId('to').fill('2026-11-02');
	const bothUrl = new URL((await reqBoth).url());
	expect(bothUrl.searchParams.get('createdFrom')).toBe('2026-10-31T23:00:00.000Z');
	expect(bothUrl.searchParams.get('createdTo')).toBe('2026-11-02T23:00:00.000Z');

	await expect(page.getByTestId('activity-empty')).toHaveText('No runs like that in these dates.');
	await expect(page.getByTestId('a-runs')).toContainText('Runs in these dates');
});

test('copy a run id across all browsers', async ({ page, context, browserName }) => {
	if (browserName === 'chromium') {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	} else {
		await page.addInitScript(() => {
			const w = window as unknown as { __copiedText?: string };
			const stub = {
				writeText: (text: string) => {
					w.__copiedText = text;
					return Promise.resolve();
				},
				readText: () => Promise.resolve(w.__copiedText ?? '')
			};
			try {
				Object.defineProperty(navigator, 'clipboard', { configurable: true, value: stub });
			} catch {
				try {
					Object.defineProperty(Navigator.prototype, 'clipboard', {
						configurable: true,
						get: () => stub
					});
				} catch {
					if (navigator.clipboard) {
						navigator.clipboard.writeText = stub.writeText;
					}
				}
			}
		});
	}

	await open(page, '/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	const row = page.getByTestId('run-row').first();
	const id = await row.getAttribute('data-run');
	expect(id).toBeTruthy();

	await row.getByTestId('copy-run-id').click();
	await expect(row.getByTestId('copy-run-id')).toHaveText('Copied');

	const copied =
		browserName === 'chromium'
			? await page.evaluate(() => navigator.clipboard.readText())
			: await page.evaluate(() => (window as unknown as { __copiedText?: string }).__copiedText);
	expect(copied).toBe(id);
});

test('status filters update rows & 4 numbers, and row clicks navigate safely (P0-11)', async ({
	page
}) => {
	await open(page, '/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));

	await expect(page.getByTestId('a-runs')).toContainText('Runs today');
	await expect(page.getByTestId('a-failed')).toBeVisible();
	await expect(page.getByTestId('a-waiting')).toBeVisible();
	await expect(page.getByTestId('a-running')).toBeVisible();

	// Clicking a non-anchor cell on row 0 navigates cleanly (Safari/WebKit row click safety).
	const firstRow = page.getByTestId('run-row').first();
	const firstId = await firstRow.getAttribute('data-run');
	const firstStatus = await firstRow.getAttribute('data-status');
	expect(firstId).toBeTruthy();
	await firstRow.locator('td').nth(3).click();
	if (firstStatus === 'suspended') {
		await expect(page).toHaveURL(/\/waiting\?d=/);
	} else {
		await expect(page).toHaveURL(`/runs/${firstId}`);
	}

	// Failed filter shows failed rows and clicking opens /runs/:id.
	await page.goto('/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await page.getByRole('radio', { name: 'Failed' }).click();
	await expect(page).toHaveURL(/show=failed/);
	await expect(page.getByTestId('run-row').first()).toHaveAttribute('data-status', 'failed');
	await page.getByTestId('run-row').first().locator('td').nth(3).click();
	await expect(page).toHaveURL(/\/runs\/run_/);

	// Waiting filter shows waiting rows and clicking opens /waiting?d=.
	await page.goto('/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await page.getByRole('radio', { name: 'Waiting' }).click();
	await expect(page).toHaveURL(/show=suspended/);
	await expect(page.getByTestId('run-row').first()).toHaveAttribute('data-status', 'suspended');
	await page.getByTestId('run-row').first().locator('td').nth(3).click();
	await expect(page).toHaveURL(/\/waiting\?d=/);

	// Finished and Stopped pills update the URL filter.
	await page.goto('/s/operations/activity');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await page.getByRole('radio', { name: 'Finished' }).click();
	await expect(page).toHaveURL(/show=completed/);
	await expect(page.getByTestId('run-row').first()).toHaveAttribute('data-status', 'completed');

	await page.getByRole('radio', { name: 'Stopped' }).click();
	await expect(page).toHaveURL(/show=cancelled/);
	await expect(page.getByTestId('activity-empty')).toHaveText('No runs like that today.');
});

test('filtered Activity views receive live transitions via run.changed SSE (P0-20)', async ({
	page
}) => {
	// Failed view receives failed run only when it fails.
	await open(page, '/s/finance/activity?show=failed');
	await waitForRouteReady(page, page.getByTestId('activity-filters'));
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const runId1 = await sim(page, 'newRun');
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId1}"]`)).toHaveCount(0);
	await sim(page, 'failStep', runId1);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId1}"]`)).toHaveAttribute(
		'data-status',
		'failed'
	);

	// Finished view receives newly finished run live.
	await page.goto('/s/finance/activity?show=completed');
	await waitForRouteReady(page, page.getByTestId('activity-filters'));
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const runId2 = await sim(page, 'newRun');
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId2}"]`)).toHaveCount(0);
	await sim(page, 'finishRun', runId2);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId2}"]`)).toHaveAttribute(
		'data-status',
		'completed'
	);

	// Running view adds running run live and removes it when finished.
	await page.goto('/s/finance/activity?show=running');
	await waitForRouteReady(page, page.getByTestId('activity-filters'));
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const runId3 = await sim(page, 'newRun');
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId3}"]`)).toHaveAttribute(
		'data-status',
		'running'
	);
	await sim(page, 'finishRun', runId3);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId3}"]`)).toHaveCount(0);

	// Waiting view receives newly created waiting decision run live.
	await page.goto('/activity?show=suspended');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_top');

	const beforeWaiting = await page.getByTestId('run-row').count();
	await sim(page, 'newDecision');
	await expect(page.getByTestId('run-row')).toHaveCount(beforeWaiting + 1);
});

test('paused run semantics, cut Activity, 50-row paging, and fresh empty states', async ({
	page
}) => {
	// Paused run appears live in Waiting via run.changed and opens /runs/:id from All.
	await open(page, '/s/finance/activity?show=suspended');
	await waitForRouteReady(page, page.getByTestId('activity-filters'));
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const runId = await sim(page, 'newRun');
	await page.evaluate(async (id) => {
		await fetch(`/api/runtime/workflows/instances/${id}/pause`, { method: 'POST' });
	}, runId);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId}"]`)).toHaveAttribute(
		'data-status',
		'paused'
	);

	await page.goto('/s/finance/activity');
	const pausedRow = page.locator(`[data-testid="run-row"][data-run="${runId}"]`);
	await expect(pausedRow).toHaveAttribute('data-status', 'paused');
	await expect(pausedRow).toContainText('Paused');
	await pausedRow.locator('td').nth(3).click();
	await expect(page).toHaveURL(`/runs/${runId}`);

	// 50-row paging Show more on Last 7 days.
	await page.goto('/activity?range=7d');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await expect(page.getByTestId('run-row')).toHaveCount(50);
	await page.getByRole('button', { name: 'Show more' }).click();
	await expect.poll(() => page.getByTestId('run-row').count()).toBeGreaterThan(50);

	// Cut Activity copy and empty-state phrasing across ranges.
	await page.goto('/s/marketing/activity?region=dach');
	await waitForRouteReady(page, page.getByTestId('activity-filters'));
	await expect(page.getByText('Every run tagged Marketing and DACH.')).toBeVisible();
	await page.getByTestId('run-search').fill('no-such-run-xyz');
	await page.getByTestId('range').selectOption('yesterday');
	await expect(page.getByTestId('activity-empty')).toHaveText('No runs like that yesterday.');
	await page.getByTestId('range').selectOption('7d');
	await expect(page.getByTestId('activity-empty')).toHaveText(
		'No runs like that in the last 7 days.'
	);

	// Fresh workspace empty state (finish onboarding first so /activity does not redirect to /welcome).
	await open(page, '/', 'fresh');
	await page.evaluate(async () => {
		const res = await fetch('/api/onboarding/setup/finish', { method: 'POST' });
		if (!res.ok) throw new Error(`finishSetup failed: ${res.status}`);
	});
	await page.goto('/activity');
	await expect(page.getByTestId('activity-empty')).toHaveText(
		'No runs yet. A run appears here the moment something starts a workflow.'
	);
});
