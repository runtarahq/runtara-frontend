import { expect, test } from '@playwright/test';
import {
	clearApiIntercepts,
	interceptApiStatus,
	open,
	reload,
	sim,
	waitForRouteReady
} from './helpers';

test('pause, resume and stop a run in progress', async ({ page }) => {
	await open(page, '/');
	const runId = await sim(page, 'newRun');
	await page.goto(`/runs/${runId}`);
	await expect(page.getByTestId('run-status')).toHaveText('Running');

	await page.getByTestId('pause').click();
	await expect(page.getByTestId('confirm-text')).toHaveText(
		'It stops before its next step and keeps everything it has done. Resume carries on from there.'
	);
	await page.getByTestId('confirm').click();
	await expect(page.getByTestId('run-status')).toHaveText('Paused');
	await expect(page.getByTestId('wait-reason')).toHaveText('Paused by a person');
	await expect(page.getByTestId('run-explanation')).toHaveText(
		'Paused before its next step. Resume carries on from there.'
	);

	await page.getByTestId('resume').click();
	await expect(page.getByTestId('run-status')).toHaveText('Running');

	await page.getByTestId('stop').click();
	await expect(page.getByTestId('confirm-text')).toHaveText(
		'Steps that already ran are not undone, and a stopped run cannot be resumed.'
	);
	await page.getByTestId('confirm').click();
	await expect(page.getByTestId('run-status')).toHaveText('Stopped');
	await expect(page.getByTestId('end-reason')).toHaveText('Stopped by a person');
	await expect(page.getByTestId('pause')).toHaveCount(0);
});

test('run again from the start warns about side effects first', async ({ page }) => {
	await open(page, '/runs/run_8f2c41');
	await page.getByTestId('run-again').click();
	await expect(page.getByTestId('confirm-text')).toHaveText(
		'Every step runs again, including steps that send messages, write to other apps or move money. The new run starts with the same data.'
	);
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page).toHaveURL(/\/runs\/run_8f2c41/);
	await page.getByTestId('run-again').click();
	await page.getByTestId('confirm').click();
	await expect(page).not.toHaveURL(/\/runs\/run_8f2c41/);
	await expect(page.getByTestId('run-status')).toHaveText('Running');
});

test('details, published state, child runs and the parent', async ({ page }) => {
	await open(page, '/runs/run_8f2c41');
	await expect(page.getByTestId('run-details')).toContainText('hourly reorder');
	// A failed run's status already says how it ended.
	await expect(page.getByTestId('end-reason')).toHaveCount(0);
	await expect(page.getByTestId('run-state')).toContainText('Items below threshold');
	await expect(page.getByTestId('run-state')).toContainText('Lumen Supply');
	await page.getByTestId('run-log').locator('summary').click();
	await expect(page.getByTestId('run-log')).toContainText('giving up after 3 attempts');

	const parent = await sim(page, 'newRun');
	const child = await sim(page, 'newChildRun', parent);
	await page.goto(`/runs/${parent}`);
	await expect(page.getByTestId('run-children')).toContainText(child);
	await page.getByTestId('run-children').getByRole('link', { name: child }).click();
	await expect(page.getByTestId('parent-run')).toHaveText(parent);
});

test('a waiting run points to its question', async ({ page }) => {
	await open(page, '/');
	const decision = await sim(page, 'newDecision');
	await page.goto('/waiting');
	await page.getByTestId('inbox-row').last().click();
	await page.getByTestId('decision').getByRole('link').last().click();
	await expect(page.getByTestId('run-status')).toHaveText('Waiting');
	await page.getByTestId('answer').click();
	await expect(page).toHaveURL(new RegExp(`/waiting\\?d=${decision}`));
});

test('Escape closes Pause, Stop, and Run-again dialogs and permits reopening (P0-15)', async ({
	page
}) => {
	await open(page, '/');
	const runId = await sim(page, 'newRun');
	await page.goto(`/runs/${runId}`);
	await waitForRouteReady(page, page.getByTestId('run-detail'));

	// Pause dialog: Escape -> hidden -> reopen works cleanly.
	await page.getByTestId('pause').click();
	const pauseDialog = page.getByRole('dialog', { name: 'Pause this run?' });
	await expect(pauseDialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(pauseDialog).toHaveCount(0);
	await page.getByTestId('pause').click();
	await expect(pauseDialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(pauseDialog).toHaveCount(0);

	// Stop dialog: Escape -> hidden -> reopen works cleanly.
	await page.getByTestId('stop').click();
	const stopDialog = page.getByRole('dialog', { name: 'Stop this run?' });
	await expect(stopDialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(stopDialog).toHaveCount(0);
	await page.getByTestId('stop').click();
	await expect(stopDialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(stopDialog).toHaveCount(0);

	// Run again dialog on failed run: Escape -> hidden -> reopen works cleanly.
	await page.goto('/runs/run_8f2c41');
	await waitForRouteReady(page, page.getByTestId('run-detail'));
	await page.getByTestId('run-again').click();
	const againDialog = page.getByRole('dialog', { name: 'Run again from the start?' });
	await expect(againDialog).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(againDialog).toHaveCount(0);
	await page.getByTestId('run-again').click();
	await expect(againDialog).toBeVisible();
});

test('mid-step pause notice shows while running and clears when paused (P0-17)', async ({
	page
}) => {
	await open(page, '/');
	const runId = await sim(page, 'newRun');
	await page.goto(`/runs/${runId}`);
	await waitForRouteReady(page, page.getByTestId('run-detail'));

	// Simulate backend returning outcome: 'requested' while run is still running mid-step.
	await interceptApiStatus(
		page,
		'/pause',
		200,
		{ success: true, data: { outcome: 'requested' } },
		'POST'
	);
	await page.getByTestId('pause').click();
	await page.getByTestId('confirm').click();
	await expect(page.getByTestId('run-status')).toHaveText('Running');
	await expect(page.getByTestId('pause-requested')).toHaveText('It pauses before its next step.');

	// Real pause transitions to Paused and clears the pending notice.
	await clearApiIntercepts(page);
	await page.getByTestId('pause').click();
	await page.getByTestId('confirm').click();
	await expect(page.getByTestId('run-status')).toHaveText('Paused');
	await expect(page.getByTestId('pause-requested')).toHaveCount(0);
	await expect(page.getByTestId('run-explanation')).toHaveText(
		'Paused before its next step. Resume carries on from there.'
	);
});

test('viewer hides Answer it (mayRun, P1-13), Details Copy copies ID, empty state and stop error', async ({
	page,
	context,
	browserName
}) => {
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

	await open(page, '/');
	await sim(page, 'newDecision');
	await page.goto('/waiting');
	await page.getByTestId('inbox-row').last().click();
	await page.getByTestId('decision').getByRole('link').last().click();
	await waitForRouteReady(page, page.getByTestId('run-detail'));
	await expect(page.getByTestId('answer')).toBeVisible();

	// Viewer hides Answer it, Pause, and Stop on waiting run.
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	await waitForRouteReady(page, page.getByTestId('run-detail'));
	await expect(page.getByTestId('answer')).toHaveCount(0);
	await expect(page.getByTestId('pause')).toHaveCount(0);
	await expect(page.getByTestId('stop')).toHaveCount(0);

	// Viewer also hides Retry and Run again on failed run, while Copy button works.
	await page.goto('/runs/run_8f2c41');
	await waitForRouteReady(page, page.getByTestId('run-detail'));
	await expect(page.getByTestId('retry')).toHaveCount(0);
	await expect(page.getByTestId('run-again')).toHaveCount(0);

	await page.getByTestId('copy-run-id').click();
	await expect(page.getByTestId('copy-run-id')).toHaveText('Copied');
	const copied =
		browserName === 'chromium'
			? await page.evaluate(() => navigator.clipboard.readText())
			: await page.evaluate(() => (window as unknown as { __copiedText?: string }).__copiedText);
	expect(copied).toBe('run_8f2c41');

	// Restore owner, check empty run-state on a fresh running run and stop error alert.
	await sim(page, 'setPermissions', 'owner');
	const freshRun = await sim(page, 'newRun');
	await page.goto(`/runs/${freshRun}`);
	await waitForRouteReady(page, page.getByTestId('run-detail'));
	await expect(page.getByTestId('run-state')).toContainText('This run has published no state.');

	await interceptApiStatus(
		page,
		'/stop',
		500,
		{ success: false, error: 'internal', message: 'Could not stop the run.' },
		'POST'
	);
	await page.getByTestId('stop').click();
	await page.getByTestId('confirm').click();
	await expect(page.getByRole('alert')).toHaveText('Could not stop the run.');
});
