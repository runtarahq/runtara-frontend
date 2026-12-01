import { expect, test } from '@playwright/test';
import {
	clearApiIntercepts,
	interceptApiStatus,
	open,
	reload,
	sim,
	waitForRouteReady
} from './helpers';

test('connect a new app: the key is sealed and the connection opens', async ({ page }) => {
	await open(page, '/connect');
	await expect(page.getByTestId('app')).toHaveCount(8);
	await page.getByTestId('app-search').fill('another');
	await page.getByTestId('app').filter({ hasText: 'Another API' }).click();
	await expect(page.getByRole('heading', { name: 'Connect Another API' })).toBeVisible();
	await expect(page.getByTestId('already-have')).toHaveCount(0);
	await expect(page.getByTestId('connection-title')).toHaveValue('Another API');
	await page.getByTestId('connection-title').fill('Courier API');
	await page.getByTestId('connection-space').selectOption({ label: 'Operations' });
	await page.getByTestId('field-base_url').fill('https://api.courier.example');
	await expect(page.getByTestId('save-connection')).toBeDisabled();
	await page.getByTestId('field-token').fill('s3cret-value');
	await expect(page.getByTestId('field-token')).toHaveAttribute('type', 'password');

	// Nothing readable leaves the browser: the request carries only the sealed envelope.
	const sent = page.waitForRequest((r) => r.method() === 'POST' && /\/connections$/.test(r.url()));
	await page.getByTestId('save-connection').click();
	const req = await sent;
	expect(req.postData()).not.toContain('s3cret-value');
	const payload = req.postDataJSON() as {
		connectionParameters: Record<string, unknown>;
		sealedSecrets?: { mock?: boolean; kid?: string; fields?: Record<string, number> };
	};
	expect(payload.connectionParameters).toEqual({
		base_url: 'https://api.courier.example',
		token: { $entered: true }
	});
	expect(payload.sealedSecrets).toEqual({
		mock: true,
		kid: 'mock-1',
		fields: { token: 12 }
	});

	await expect(page.getByTestId('item-name')).toHaveText('Courier API');
	await expect(page.getByTestId('breadcrumb')).toContainText('Operations');
	await expect(page.getByTestId('notice')).toContainText('Courier API is connected');
});

test('an app already connected is offered first', async ({ page }) => {
	await open(page, '/connect?app=Shopify');
	await expect(page.getByTestId('already-have')).toContainText('Shopify');
	await expect(page.getByTestId('connection-title')).toHaveValue('Shopify 2');
	await page.getByTestId('already-have').getByRole('link', { name: 'Shopify' }).click();
	await expect(page.getByTestId('item-name')).toHaveText('Shopify');
});

test('apps connected by signing in say they are not designed yet', async ({ page }) => {
	await open(page, '/connect?app=google_ads_oauth');
	await expect(page.getByTestId('oauth-not-designed')).toContainText('not designed yet');
});

test('a read-only role sees the apps but cannot connect', async ({ page }) => {
	await open(page, '/');
	await sim(page, 'setPermissions', 'viewer');
	await page.goto('/connect?app=stripe_api_key');
	await expect(page.getByText('You can see the apps but not connect them.')).toBeVisible();
});

test('the editor sits under its workflow', async ({ page }) => {
	await open(page, '/');
	const id = await sim(page, 'workflowId', 'Re-order stock below threshold');
	await page.goto(`/workflows/${id}/edit`);
	await expect(page).toHaveURL(new RegExp(`/workflows/${id}/edit$`));
	await waitForRouteReady(page, page.getByTestId('studio-workspace'));
	await expect(page.getByTestId('studio-canvas')).toBeVisible();
	await expect(page.getByTestId('studio-node-start')).toBeVisible();
	const breadcrumb = page.getByTestId('breadcrumb');
	await expect(breadcrumb).toContainText('Inventory');
	await expect(breadcrumb).toContainText('Re-order stock below threshold');
});

test('Connect prefills Lives in from ?space= (P1-11), handles empty search and 409 duplicate_title', async ({
	page
}) => {
	await open(page, '/s/marketing/library/connections');
	await page.getByRole('link', { name: 'Connect an app' }).click();
	await expect(page).toHaveURL('/connect?space=sp_marketing');

	// Empty search shows helpful fallback.
	await page.getByTestId('app-search').fill('nonexistent');
	await expect(
		page.getByText('No app like that. Try "Another API" for any HTTP API that takes a key.')
	).toBeVisible();

	// Pick Stripe: space is prefilled from ?space=sp_marketing and required secret disables save.
	await page.getByTestId('app-search').fill('');
	await page.getByTestId('app').filter({ hasText: 'Stripe' }).click();
	await expect(page.getByTestId('connection-space')).toHaveValue('sp_marketing');
	await expect(page.getByTestId('field-api_key')).toHaveAttribute('aria-required', 'true');
	await expect(page.getByTestId('save-connection')).toBeDisabled();

	// Duplicate connection title returns 409 duplicate_title alert.
	await page.getByTestId('connection-title').fill('Stripe');
	await page.getByTestId('field-api_key').fill('sk_test_123');
	await page.getByTestId('save-connection').click();
	await expect(page.getByRole('alert')).toHaveText('There is already a connection called Stripe.');
});

test('New workflow: Schedule inline cron edit without 404 (P0-04), custom Step 3 name (P1-08), and Open in the editor', async ({
	page
}) => {
	await open(page, '/new?space=sp_operations');
	await waitForRouteReady(page, page.getByTestId('new-workflow-page'));
	await expect(page.getByTestId('lives-in')).toHaveValue('sp_operations');
	await expect(page.getByTestId('ask-tool')).toContainText('Claude');

	// Keyboard shortcut '2' picks A schedule without navigating away.
	await page.keyboard.press('2');
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'listening');
	await expect(page.getByTestId('start-value')).toHaveText('0 6 * * * · UTC');

	// Invalid cron shows alert without closing editor.
	await page.getByTestId('edit-schedule').click();
	await expect(page.getByTestId('schedule-editor')).toBeVisible();
	await page.getByTestId('schedule-cron-input').fill('bad cron');
	await page.getByTestId('save-schedule').click();
	await expect(page.getByRole('alert')).toHaveText('Enter a 5-part cron schedule, e.g. 0 6 * * *.');

	// Valid 5-part cron updates start-value inline and stays on /new.
	await page.getByTestId('schedule-cron-input').fill('30 7 * * 1-5');
	await page.getByTestId('save-schedule').click();
	// Saved on the start (what will run), and shown in words in the workspace's time zone.
	await expect(page.getByTestId('start-value')).toHaveText('Weekdays at 07:30 Europe/Berlin');
	await expect(page).toHaveURL(/\/new\?space=sp_operations/);
	await expect(page).not.toHaveURL(/\/workflows\/new\/edit/);

	// Sample run advances to Received, preserving Step 3 workflow name input and opening editor.
	await page.getByTestId('send-sample').click();
	await expect(page.getByTestId('received')).toBeVisible();
	await expect(page.getByTestId('payload')).toBeVisible();
	await expect(page.getByTestId('workflow-name')).toHaveValue('Untitled workflow');
	await page.getByTestId('workflow-name').fill('Nightly ops check');
	await page.getByTestId('open-editor').click();

	await expect(page).toHaveURL(/\/workflows\/wf_[^/]+\/edit$/);
	await waitForRouteReady(page, page.getByTestId('studio-workspace'));
	await expect(page.getByTestId('studio-canvas')).toBeVisible();
	await expect(page.getByTestId('studio-node-start')).toBeVisible();
	await expect(page.getByTestId('breadcrumb')).toContainText('Nightly ops check');
});

test('New workflow: App Connect ?return= round-trip (P0-04), cut tag propagation, Cancel, and invalid ?start=', async ({
	page
}) => {
	await open(page, '/new?space=sp_marketing&cut=sp_dach');
	await waitForRouteReady(page, page.getByTestId('new-workflow-page'));
	await expect(page.getByText('· tagged DACH')).toBeVisible();

	await page.getByTestId('source-app').click();
	// Which app is asked first.
	await page.getByTestId('app-choice').selectOption('Stripe');
	await page.getByTestId('app-go').click();
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'listening');
	const connectBtn = page.getByTestId('connect-app-start');
	await expect(connectBtn).toHaveAttribute(
		'href',
		/\/connect\?app=Stripe&space=sp_marketing&return=.*start%3Dst_/
	);

	// Round-trip to /connect -> Back to workflow -> Connect -> save returns to pending start.
	await connectBtn.click();
	await expect(page).toHaveURL(/\/connect\?app=Stripe&space=sp_marketing&return=/);
	await expect(page.getByTestId('connection-space')).toHaveValue('sp_marketing');
	await page.getByTestId('back-return').click();
	await expect(page).toHaveURL(/\/new\?space=sp_marketing&cut=sp_dach&start=st_/);

	await page.getByTestId('connect-app-start').click();
	await page.getByTestId('connection-title').fill('Stripe MKT');
	await page.getByTestId('field-api_key').fill('sk_test_mkt_1');
	await page.getByTestId('save-connection').click();

	await expect(page).toHaveURL(/\/new\?space=sp_marketing&cut=sp_dach&start=st_/);
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'listening');

	// Real SSE arrival advances to Received; clearing name falls back to Untitled workflow.
	await sim(page, 'firstPayload');
	await expect(page.getByTestId('received')).toBeVisible();
	await page.getByTestId('workflow-name').fill('');
	await page.getByTestId('save-later').click();
	await expect(page).toHaveURL('/s/marketing');
	await expect(page.getByTestId('section-workflows')).toContainText('Untitled workflow');

	// Cancel on Step 2 deletes the start and navigates away; invalid ?start= shows an error alert.
	await page.goto('/new?space=sp_marketing');
	await page.getByTestId('source-request').click();
	await expect(page.getByTestId('start-value')).toBeVisible();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect(page).toHaveURL('/s/marketing');

	await page.goto('/new?start=st_nope');
	await expect(page.getByRole('alert')).toHaveText('No such start.');
});

test('New workflow: SSE-drop polling fallback, sample error, 409 not_received, and !enabled(mcp) hides ask-tool', async ({
	page
}) => {
	await open(page, '/new?space=sp_finance');
	await sim(page, 'setFeature', 'mcp', false);
	await reload(page);
	await waitForRouteReady(page, page.getByTestId('new-workflow-page'));
	await expect(page.getByTestId('ask-tool')).toHaveCount(0);

	// Suggested workflow enters listening state.
	await page.getByTestId('suggestion').first().click();
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'listening');

	// 500 on sample shows alert and re-enables button.
	await interceptApiStatus(
		page,
		'/sample',
		500,
		{ success: false, error: 'fail', message: 'Sample failed.' },
		'POST'
	);
	await page.getByTestId('send-sample').click();
	await expect(page.getByRole('alert')).toHaveText('Sample failed.');
	await expect(page.getByTestId('send-sample')).toBeEnabled();

	// Clear intercept, drop SSE, and verify polling fallback advances to Received.
	await clearApiIntercepts(page);
	await sim(page, 'dropConnection');
	await page.getByTestId('send-sample').click();
	await expect(page.getByTestId('received')).toBeVisible({ timeout: 10_000 });
	await sim(page, 'restoreConnection');

	// 409 not_received on save shows alert.
	await interceptApiStatus(
		page,
		'/workflow',
		409,
		{ success: false, error: 'not_received', message: 'Nothing has arrived yet.' },
		'POST'
	);
	await page.getByTestId('save-later').click();
	await expect(page.getByRole('alert')).toHaveText('Nothing has arrived yet.');
});

test('New workflow: Another app asks which app, and a start left listening is taken away on leaving', async ({
	page
}) => {
	await open(page, '/new?space=sp_operations');
	await page.getByTestId('source-app').click();
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'where');
	await expect(page.getByTestId('app-go')).toBeDisabled();
	await page.getByTestId('app-choice').selectOption('Stripe');
	await page.getByTestId('app-go').click();
	await expect(page.getByTestId('new-workflow-page')).toHaveAttribute('data-step', 'listening');
	const listening = await sim(page, 'latestListeningId');
	expect(listening).toBeTruthy();
	await page.getByRole('link', { name: 'Runtara' }).click();
	await expect(page).toHaveURL('/');
	await expect.poll(() => sim(page, 'latestListeningId')).toBeNull();
});
