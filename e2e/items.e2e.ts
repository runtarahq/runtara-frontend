import { expect, test } from '@playwright/test';
import { interceptApiStatus, open, reload, sim, waitForRouteReady } from './helpers';

test('a workflow route mounts the DSL 4.0 Studio with space breadcrumb', async ({ page }) => {
	await open(page, '/');
	const id = await sim(page, 'workflowId', 'Re-order stock below threshold');
	expect(id).toBeTruthy();
	await page.goto(`/workflows/${id}/edit`);
	await waitForRouteReady(page, page.getByTestId('studio-workspace'));

	await expect(page.getByTestId('studio-canvas')).toBeVisible();
	await expect(page.getByTestId('studio-node-start')).toBeVisible();
	await expect(page.getByTestId('breadcrumb')).toContainText('Inventory');
	await expect(page.getByTestId('breadcrumb')).toContainText('Re-order stock below threshold');
});

test('a link to something that is not there says so', async ({ page }) => {
	await open(page, '/workflows/wf_nope');
	await expect(page.getByRole('heading', { name: 'This workflow is not here.' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'All workflows in Library' })).toHaveAttribute(
		'href',
		'/library/workflows'
	);

	// The editor of a missing workflow says so too.
	await page.goto('/workflows/wf_nope/edit');
	await expect(page.getByRole('heading', { name: 'Workflow not found' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Back to overview' })).toHaveAttribute('href', '/');

	await page.goto('/connections/c_nope');
	await expect(page.getByRole('heading', { name: 'This connection is not here.' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'All connections in Library' })).toHaveAttribute(
		'href',
		'/library/connections'
	);
});

test('a pending connection links to /connect with app and space prefilled, hidden for viewer (P1-11)', async ({
	page
}) => {
	await open(page, '/');
	const pendingBody = {
		success: true,
		data: {
			connection: {
				id: 'c_pending',
				title: 'Stripe',
				app: 'Stripe',
				spaceId: 'sp_marketing',
				spacePath: 'Marketing',
				tags: [],
				shares: [],
				owner: null,
				usedBy: 1,
				credentials: 'Pending',
				health: { tone: 'waiting', text: 'Not connected yet' },
				needsAttention: true,
				status: 'PENDING_CONFIRMATION',
				validUntil: null
			},
			usedBy: []
		}
	};
	await interceptApiStatus(page, '/connections/c_pending/overview', 200, pendingBody, 'GET');

	await page.goto('/connections/c_pending');
	await waitForRouteReady(page, page.getByTestId('connection-page'));
	const connectLink = page.getByRole('link', { name: 'Connect', exact: true });
	await expect(connectLink).toHaveAttribute('href', '/connect?app=Stripe&space=sp_marketing');

	// Viewer cannot create connections so Connect button is hidden.
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	await waitForRouteReady(page, page.getByTestId('connection-page'));
	await expect(page.getByRole('link', { name: 'Connect', exact: true })).toHaveCount(0);

	await sim(page, 'setPermissions', 'owner');
	await reload(page);
	await waitForRouteReady(page, page.getByTestId('connection-page'));
	await page.getByRole('link', { name: 'Connect', exact: true }).click();
	await expect(page).toHaveURL('/connect?app=Stripe&space=sp_marketing');
	await expect(page.getByRole('heading', { name: 'Connect Stripe' })).toBeVisible();
	await expect(page.getByTestId('connection-space')).toHaveValue('sp_marketing');
});

test('Library cross-links navigate to connection and workflow item pages with Everything inside', async ({
	page
}) => {
	await open(page, '/s/marketing/library/connections');
	await waitForRouteReady(page, page.getByTestId('library-row'));

	const deepSwitch = page.getByRole('switch', { name: 'Everything inside' });
	await expect(deepSwitch).toHaveAttribute('aria-checked', 'false');
	await deepSwitch.click();
	await expect(deepSwitch).toHaveAttribute('aria-checked', 'true');
	await expect(page.locator('thead')).toContainText('Lives in');
	const linkedInLink = page
		.getByTestId('library-row')
		.filter({ hasText: 'LinkedIn' })
		.getByRole('link')
		.first();
	await expect(linkedInLink).toHaveAttribute('href', /\/connections\//);

	await linkedInLink.click();
	await waitForRouteReady(page, page.getByTestId('connection-page'));
	await expect(page.getByTestId('item-name')).toHaveText('LinkedIn');
});
