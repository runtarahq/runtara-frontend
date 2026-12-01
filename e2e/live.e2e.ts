import { expect, test } from '@playwright/test';
import { number, open, sim, topicsHeld, waitForRouteReady } from './helpers';

test('a new run deep in a space shows in visible Activity and in every visible ancestor', async ({
	page
}) => {
	await open(page, '/s/finance/activity');
	await expect(page.getByTestId('run-row').first()).toBeVisible();
	const before = await number(page, 'a-runs');
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const runId = await sim(page, 'newRun'); // Finance › Payables › Vendor bills
	await expect(page.getByTestId('run-row').first()).toHaveAttribute('data-run', runId);
	await expect(page.getByTestId('run-row').first()).toContainText(
		'Read invoices that arrive by email'
	);
	await expect(page.getByTestId('run-row').first()).toContainText('Running');
	await expect.poll(() => number(page, 'a-runs')).toBe(before + 1);

	// A failed step turns the same row red, in place.
	await sim(page, 'failStep', runId);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId}"]`)).toHaveAttribute(
		'data-status',
		'failed'
	);
	await expect(page.locator(`[data-testid="run-row"][data-run="${runId}"]`)).toContainText(
		'Failed'
	);
});

test('the home: the top numbers and the Finance card both count a run three levels down', async ({
	page
}) => {
	await open(page, '/');
	const finance = page.locator('[data-testid="space-card"][data-space="Finance"]');
	await expect(finance).toBeVisible();
	await expect.poll(() => topicsHeld(page)).toContain('rollup:sp_finance');
	const top = await number(page, 'n-runs');
	const card = Number(await finance.getByTestId('card-runs').textContent());
	await sim(page, 'newRun');
	await expect.poll(() => number(page, 'n-runs')).toBe(top + 1);
	await expect(finance.getByTestId('card-runs')).toHaveText(String(card + 1));

	// A failure makes Finance's status say so.
	const failingBefore = await number(page, 'n-failing');
	await sim(page, 'failStep');
	await expect.poll(() => number(page, 'n-failing')).toBe(failingBefore + 1);
	await expect(finance.getByTestId('card-status')).toHaveText('2 failing · 1 waiting');
});

test('a failed step turns red in place on run detail', async ({ page }) => {
	await open(page, '/');
	const runId = await sim(page, 'newRun');
	await page.goto(`/runs/${runId}`);
	await expect(page.getByTestId('run-status')).toHaveText('Running');
	await expect.poll(() => topicsHeld(page)).toContain(`run:${runId}`);
	await sim(page, 'runStep', runId);
	await expect(page.locator('[data-testid="step"][data-number="1"]')).toHaveAttribute(
		'data-status',
		'completed'
	);
	await expect(page.locator('[data-testid="step"][data-number="2"]')).toHaveAttribute(
		'data-status',
		'running'
	);
	await sim(page, 'failStep', runId);
	await expect(page.locator('[data-testid="step"][data-number="2"]')).toHaveAttribute(
		'data-status',
		'failed'
	);
	await expect(page.getByTestId('run-status')).toHaveText('Failed at step 2');
	await expect(page.getByTestId('retry')).toHaveText('Retry from step 2');
});

test('a new decision raises the Waiting on me count, and the open inbox shows it', async ({
	page
}) => {
	await open(page, '/waiting');
	await expect(page.getByTestId('waiting-count')).toHaveText('3');
	await expect(page.getByTestId('inbox-row')).toHaveCount(3);
	await expect.poll(() => topicsHeld(page)).toContain('decisions:me');
	await sim(page, 'newDecision');
	await expect(page.getByTestId('waiting-count')).toHaveText('4');
	await expect(page.getByTestId('inbox-row')).toHaveCount(4);
	await expect(page.getByRole('radio', { name: 'Me · 4' })).toBeVisible();
});

test('off-screen areas hold no subscriptions', async ({ page }) => {
	await page.setViewportSize({ width: 1360, height: 400 });
	await open(page, '/');
	await expect.poll(() => topicsHeld(page), { timeout: 15_000 }).toContain('rollup:sp_top');
	// Visible cards subscribe as they come into view; below-the-fold cards do not.
	await expect
		.poll(async () => (await topicsHeld(page)).filter((t) => /^rollup:(?!sp_top)/.test(t)).length)
		.toBeGreaterThan(0);
	const held = await topicsHeld(page);
	const cardTopics = held.filter((t) => t.startsWith('rollup:') && t !== 'rollup:sp_top');
	expect(cardTopics.length).toBeGreaterThan(0);
	expect(cardTopics.length).toBeLessThan(5);
	// No sub-space activity or item-detail run/start subscriptions are held on home.
	expect(
		held.some(
			(t) => /^activity:(?!sp_top$)/.test(t) || t.startsWith('run:') || t.startsWith('start:')
		)
	).toBe(false);

	// Leaving the home drops its topics; the inbox holds only its own.
	await page.getByTestId('waiting-pill').click();
	await expect
		.poll(async () => (await topicsHeld(page)).sort())
		.toEqual(['decisions:me', 'waiting-count']);
});

test('a dropped connection shows quietly after Waiting pill, then resumes and catches up', async ({
	page
}) => {
	await open(page, '/');
	await expect.poll(() => topicsHeld(page), { timeout: 15_000 }).toContain('rollup:sp_top');
	const before = await number(page, 'n-runs');
	await sim(page, 'dropConnection');
	await expect(page.getByTestId('reconnecting')).toHaveText('Reconnecting…');
	const topBarText = (await page.getByTestId('top-bar').textContent()) ?? '';
	expect(topBarText.indexOf('Waiting on me')).toBeLessThan(topBarText.indexOf('Reconnecting…'));

	await sim(page, 'newRun'); // happens while the connection is down
	await sim(page, 'restoreConnection');
	await expect(page.getByTestId('reconnecting')).toBeHidden({ timeout: 15_000 });
	await expect.poll(() => number(page, 'n-runs'), { timeout: 15_000 }).toBe(before + 1);
});

test('after a long outage the server forgot us: the page refetches what it shows', async ({
	page
}) => {
	await open(page, '/');
	await expect.poll(() => topicsHeld(page), { timeout: 15_000 }).toContain('rollup:sp_top');
	const before = await number(page, 'n-runs');
	await sim(page, 'dropConnection', { forget: true });
	await expect(page.getByTestId('reconnecting')).toBeVisible();
	await sim(page, 'newRun');
	await sim(page, 'newRun');
	await sim(page, 'restoreConnection');
	await expect(page.getByTestId('reconnecting')).toBeHidden({ timeout: 15_000 });
	await expect.poll(() => number(page, 'n-runs'), { timeout: 15_000 }).toBe(before + 2);
	await expect.poll(() => topicsHeld(page), { timeout: 15_000 }).toContain('rollup:sp_top');
});

test('live connection.changed, space.changed, and space.created broadcasts update open views without reload (P2-07)', async ({
	page
}) => {
	// Case A: connection.changed inserts newly created connection in open Library.
	await open(page, '/s/marketing/library/connections');
	await waitForRouteReady(page, page.getByTestId('library-row'));
	await expect.poll(() => topicsHeld(page)).toContain('contents:sp_marketing');

	await page.evaluate(async () => {
		const res = await fetch('/api/runtime/connections', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				title: 'Klaviyo',
				integrationId: 'http_bearer',
				connectionParameters: { base_url: 'https://a.klaviyo.com', token: { $entered: true } },
				connectionId: 'c_klaviyo_live',
				sealedSecrets: { mock: true, kid: 'mock-1', fields: { token: 8 } },
				spaceId: 'sp_marketing'
			})
		});
		if (!res.ok) throw new Error(`Create connection failed: ${res.status}`);
	});
	await expect(page.getByTestId('library-row').filter({ hasText: 'Klaviyo' })).toBeVisible();

	// Case B: space.changed updates TopBar breadcrumb live on home.
	await page.goto('/');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await expect.poll(() => topicsHeld(page)).toContain('contents:sp_top');

	await page.evaluate(async () => {
		const res = await fetch('/api/runtime/workspace', {
			method: 'PATCH',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: 'Acme Live' })
		});
		if (!res.ok) throw new Error(`Update workspace failed: ${res.status}`);
	});
	await expect(page.getByTestId('breadcrumb')).toContainText('Acme Live');

	// Case C: space.created + rollup.changed update open space overview live.
	await page.goto('/s/marketing');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await expect.poll(() => topicsHeld(page)).toContain('contents:sp_marketing');
	await expect.poll(() => topicsHeld(page)).toContain('rollup:sp_marketing');

	await page.evaluate(async () => {
		const res = await fetch('/api/runtime/spaces', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ name: 'Email', parentId: 'sp_marketing' })
		});
		if (!res.ok) throw new Error(`Create space failed: ${res.status}`);
	});
	await expect(page.getByTestId('subspace-row').filter({ hasText: 'Email' })).toBeVisible();
});

test('overlapping topics do not double-apply events, and useLive clears stale data on param change + error (P2-06, P2-07)', async ({
	page
}) => {
	// Overlapping rollup + activity topics on /s/finance increment runs today by exact +1.
	await open(page, '/s/finance');
	await waitForRouteReady(page, page.getByTestId('space-line'));
	await expect.poll(() => topicsHeld(page)).toContain('rollup:sp_finance');
	await expect.poll(() => topicsHeld(page)).toContain('activity:sp_finance');

	const lineBefore = (await page.getByTestId('space-line').textContent()) ?? '';
	const matchBefore = /(\d[\d,]*)\s+runs?\s+today/.exec(lineBefore);
	expect(matchBefore).toBeTruthy();
	const runsBefore = Number(matchBefore![1].replace(/,/g, ''));

	await sim(page, 'newRun');
	await expect
		.poll(async () => {
			const text = (await page.getByTestId('space-line').textContent()) ?? '';
			const m = /(\d[\d,]*)\s+runs?\s+today/.exec(text);
			return m ? Number(m[1].replace(/,/g, '')) : -1;
		})
		.toBe(runsBefore + 1);

	// Changing query params during an API error clears stale Library data and shows LoadError (P2-06).
	await page.goto('/library/workflows');
	await waitForRouteReady(page, page.getByTestId('library-table'));

	await sim(page, 'failRequests', '/workflows');
	await page.getByRole('radio', { name: 'Needs attention' }).click();
	await expect(page.getByTestId('load-error')).toBeVisible();
	await expect(page.getByTestId('library-table')).toHaveCount(0);

	await sim(page, 'failRequests', null);
	await page.getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByTestId('library-table')).toBeVisible();
});
