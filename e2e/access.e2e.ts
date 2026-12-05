import { expect, test } from '@playwright/test';
import {
	clearApiIntercepts,
	interceptApiStatus,
	open,
	reload,
	sim,
	topicsHeld,
	waitForRouteReady,
	withRuntimeConfig
} from './helpers';

test.describe('Baseline', () => {
	test('a read-only role sees everything and changes nothing', async ({ page }) => {
		await open(page, '/');
		await sim(page, 'setPermissions', 'viewer');
		await reload(page);
		await expect(page.getByTestId('space-heading')).toHaveText('Acme');
		await expect(page.getByTestId('new-workflow')).toHaveCount(0);
		await expect(page.getByTestId('new-space')).toHaveCount(0);

		await page.goto('/runs/run_8f2c41');
		await expect(page.getByTestId('run-status')).toHaveText('Failed at step 2');
		await expect(page.getByTestId('retry')).toHaveCount(0);
		await expect(page.getByTestId('run-again')).toHaveCount(0);

		await page.goto('/waiting');
		await page.getByTestId('inbox-row').first().click();
		await expect(page.getByTestId('read-only')).toHaveText(
			'You can see this question but not answer it.'
		);
		await expect(page.getByTestId('send-answer')).toHaveCount(0);
	});

	test('an owner sees the controls and who is signed in', async ({ page }) => {
		await open(page, '/');
		await expect(page.getByTestId('new-workflow')).toBeVisible();
		await page.getByTestId('avatar').click();
		await expect(page.getByTestId('profile-menu')).toContainText('Lena Fischer');
	});

	test('a request refused for a limit shows a notice naming it', async ({ page }) => {
		await open(page, '/');
		await expect(page.locator('[data-testid="space-card"][data-space="Marketing"]')).toBeVisible();
		await sim(page, 'failRequests', '/overview', {
			status: 429,
			body: {
				error: 'Limit exceeded',
				code: 'LIMIT_EXCEEDED',
				message: 'This tenant has reached its apiRequestsPerMinute limit (600).',
				limit: 'apiRequestsPerMinute',
				maximum: 600,
				retryAfterSeconds: 12
			}
		});
		await page.locator('[data-testid="space-card"][data-space="Marketing"]').click();
		await expect(page.getByTestId('notice')).toContainText('Too many API requests');
		await expect(page.getByTestId('notice')).toContainText(
			'This workspace may make at most 600 API requests a minute. Try again in 12 s.'
		);
	});

	test('making an API key over the limit says which limit', async ({ page }) => {
		await open(page, '/settings');
		await expect(page.getByTestId('api-key')).toHaveCount(3);
		await sim(page, 'setLimit', 'maxApiKeys', 3);
		await page.getByTestId('key-name').fill('One too many');
		await page.getByTestId('make-key').click();
		await expect(page.getByTestId('notice')).toContainText('Limit reached');
		await expect(page.getByTestId('notice')).toContainText(
			'This workspace has reached its limit of 3 API keys.'
		);
		await expect(page.getByTestId('settings-keys').getByRole('alert')).toHaveText(
			'This workspace has reached its limit of 3 API keys.'
		);
		await expect(page.getByTestId('api-key')).toHaveCount(3);
	});

	test('maintenance replaces the app and it comes back on its own', async ({ page }) => {
		await open(page, '/');
		await sim(page, 'setMaintenance', true);
		await reload(page);
		await expect(page.getByTestId('session-gate')).toHaveAttribute('data-phase', 'maintenance');
		await expect(page.getByRole('heading', { name: 'Runtara is being updated.' })).toBeVisible();
		await sim(page, 'setMaintenance', false);
		await expect(page.getByTestId('space-heading')).toHaveText('Acme');
	});

	test('a console that does not fit the server says so once', async ({ page }) => {
		await open(page, '/');
		await sim(page, 'setServerVersion', '15.0.0');
		await reload(page);
		// The mock build is versioned "dev", so the check stays quiet, as it must for unreleased builds.
		await expect(page.getByTestId('space-heading')).toHaveText('Acme');
		await expect(page.getByTestId('notice')).toHaveCount(0);
	});

	test('versioned console tolerates minor diff of 1 and warns once on major mismatch', async ({
		page
	}) => {
		await withRuntimeConfig(page, { version: '12.0.0' });
		await open(page, '/');
		await expect(page.getByTestId('space-heading')).toHaveText('Acme');
		await expect(page.getByTestId('notice')).toHaveCount(0);

		await sim(page, 'setServerVersion', '12.1.0');
		await reload(page);
		await expect(page.getByTestId('space-heading')).toHaveText('Acme');
		await expect(page.getByTestId('notice')).toHaveCount(0);

		await sim(page, 'setServerVersion', '15.0.0');
		await reload(page);
		const notice = page.getByTestId('notice');
		await expect(notice).toHaveCount(1);
		await expect(notice).toContainText('This console was not built for this server');
		await expect(notice).toContainText('Console 12.0.0, server 15.0.0. Some pages may not work.');
	});

	test('mid-session 503 maintenance replaces the app and auto-recovers', async ({ page }) => {
		await open(page, '/settings');
		await waitForRouteReady(page, page.getByTestId('ai-status'));
		await expect(page.getByTestId('api-key').first()).toBeVisible();
		await expect(page.getByTestId('settings-people')).toContainText('members');
		await expect(page.getByTestId('waiting-pill')).toBeVisible();
		await expect.poll(async () => (await topicsHeld(page)).length).toBeGreaterThan(0);

		await page.getByTestId('workspace-name').fill('Acme Updated');
		await sim(page, 'setMaintenance', true);
		await page.getByTestId('save-workspace').click();
		await expect(page.getByTestId('session-gate')).toHaveAttribute('data-phase', 'maintenance');
		await expect(page.getByRole('heading', { name: 'Runtara is being updated.' })).toBeVisible();
		await sim(page, 'setMaintenance', false);
		await expect(page.getByTestId('settings')).toBeVisible();
		await expect(page.getByTestId('workspace-name')).toHaveValue('Acme');
	});

	test('external ?back=https://evil.com redirect is rejected and lands on /', async ({ page }) => {
		await open(page, '/welcome?back=https://evil.com');
		const expectedOrigin = new URL(page.url()).origin;
		await expect(page.locator('a[href*="evil.com"]')).toHaveCount(0);
		await page.getByTestId('setup-primary').click();
		await expect(page).toHaveURL(/\/$/);
		const landed = new URL(page.url());
		expect(landed.origin).toBe(expectedOrigin);
		expect(landed.pathname).toBe('/');
		expect(landed.hostname).not.toBe('evil.com');
	});
});

test.describe('M1–M4 targets', () => {
	test('ProfileMenu shows workspace name and Settings menuitem navigating to /settings', async ({
		page
	}) => {
		await open(page, '/');
		await page.getByTestId('avatar').click();
		const menu = page.getByTestId('profile-menu');
		await expect(menu).toContainText('Acme');
		const settings = menu.getByRole('menuitem', { name: 'Settings' });
		await expect(settings).toHaveAttribute('href', '/settings');
		await settings.click();
		await expect(page.getByTestId('settings')).toBeVisible();
	});

	test('canManageWorkspace() allows editing when permissions enforcement is off and denies viewer', async ({
		page
	}) => {
		await interceptApiStatus(page, '/api/runtime/me', 200, {
			org_id: 'org_acme',
			tenant_slug: 'acme',
			user_id: 'u_me',
			email: 'lena@acme.test',
			name: 'Lena Fischer',
			role: null,
			scope: 'full',
			permissions: {}
		});
		await open(page, '/settings');
		await expect(page.getByTestId('workspace-name')).toBeEnabled();
		await expect(page.getByTestId('save-workspace')).toBeVisible();
		await expect(page.getByTestId('settings')).not.toContainText('not change them');

		await clearApiIntercepts(page);
		await sim(page, 'setPermissions', 'viewer');
		await reload(page);
		await expect(page.getByTestId('settings')).toContainText(
			'You can see these settings but not change them.'
		);
		await expect(page.getByTestId('workspace-name')).toBeDisabled();
	});

	test('protocol-relative ?back=//evil.com open redirect is rejected and lands on /', async ({
		page
	}) => {
		await open(page, '/welcome?back=//evil.com');
		const expectedOrigin = new URL(page.url()).origin;
		await expect(page.locator('a[href*="evil.com"]')).toHaveCount(0);
		await page.getByTestId('setup-primary').click();
		await expect(page).toHaveURL(/\/$/);
		const landed = new URL(page.url());
		expect(landed.origin).toBe(expectedOrigin);
		expect(landed.pathname).toBe('/');
		expect(landed.hostname).not.toBe('evil.com');
	});

	test('401 on SSE /api/live/stream stops reconnect loop', async ({ page }) => {
		await interceptApiStatus(page, '/api/live/stream', 401, { error: 'unauthorized' });
		await page.addInitScript(() => {
			const w = window as unknown as {
				__streamFetchCount?: number;
				__streamLastStatus?: number;
			};
			w.__streamFetchCount = 0;
			w.__streamLastStatus = 0;
			const orig = window.fetch.bind(window);
			window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
				const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
				const res = await orig(input, init);
				if (u.includes('/api/live/stream')) {
					w.__streamFetchCount = (w.__streamFetchCount ?? 0) + 1;
					w.__streamLastStatus = res.status;
				}
				return res;
			};
		});
		await open(page, '/');
		await page.waitForFunction(() => {
			const w = window as unknown as {
				__streamFetchCount?: number;
				__streamLastStatus?: number;
			};
			return (w.__streamFetchCount ?? 0) >= 1 && w.__streamLastStatus === 401;
		});
		await expect(page.getByTestId('reconnecting')).toHaveCount(0);
		// Wait past LiveConnection's 1000-1200ms initial backoff window after dispatching 'online'
		// so an active retry loop or online reconnect deterministically increments the count.
		const countAfterBackoff = await page.evaluate(async () => {
			window.dispatchEvent(new Event('online'));
			await new Promise((r) => setTimeout(r, 1500));
			return (window as unknown as { __streamFetchCount?: number }).__streamFetchCount ?? 0;
		});
		expect(countAfterBackoff).toBe(1);
		await expect(page.getByTestId('reconnecting')).toHaveCount(0);
	});

	test('mid-session 503 on SSE /api/live/stream enters maintenance', async ({ page }) => {
		await open(page, '/');
		await interceptApiStatus(page, '/api/live/stream', 503, { status: 'maintenance' });
		await sim(page, 'dropConnection');
		await sim(page, 'restoreConnection');
		await expect(page.getByTestId('session-gate')).toHaveAttribute('data-phase', 'maintenance');
		await expect(page.getByRole('heading', { name: 'Runtara is being updated.' })).toBeVisible();
	});
});

test('a viewer opening New workflow is told they cannot make one, before any click', async ({
	page
}) => {
	await open(page, '/');
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	await page.goto('/new');
	await expect(
		page.getByRole('heading', { name: 'You can see the workflows but not make them.' })
	).toBeVisible();
	await expect(page.getByTestId('source-request')).toHaveCount(0);
});

test('the waiting queue has Everyone, kept in the address, and the overview leads to it', async ({
	page
}) => {
	await open(page, '/');
	await expect(page.getByTestId('n-waiting')).toHaveAttribute('href', '/waiting?everyone=1');
	await page.getByTestId('n-waiting').click();
	await expect(page).toHaveURL('/waiting?everyone=1');
	const whose = page.getByRole('radiogroup', { name: 'Whose' });
	await expect(whose.getByRole('radio', { name: /^Everyone/ })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(page.getByTestId('inbox-row').first()).toBeVisible();
	await whose.getByRole('radio', { name: /^Me/ }).click();
	await expect(page).toHaveURL('/waiting');
});
