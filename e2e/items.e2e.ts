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

test('a workflow page lists its starts and versions: a start is removed, an earlier version made live, the workflow deleted', async ({
	page
}) => {
	await open(page, '/');
	const id = await sim(page, 'workflowId', 'Re-order stock below threshold');
	await page.goto(`/workflows/${id}`);
	await waitForRouteReady(page, page.getByTestId('workflow-page'));

	// Its schedule, in words.
	const starts = page.getByTestId('workflow-starts');
	await expect(starts.getByTestId('start-row')).toHaveCount(1);
	await expect(starts.getByTestId('start-row')).toContainText('Every hour');
	await starts.getByTestId('remove-start').click();
	await page.getByTestId('confirm-remove-start').click();
	await expect(starts.getByTestId('start-row')).toHaveCount(0);
	await expect(starts).toContainText('Nothing starts it on its own.');

	// The newest version is live; an earlier one can be made live.
	const versions = page.getByTestId('workflow-versions');
	const rows = versions.getByTestId('version-row');
	await expect(rows.first()).toContainText('Live');
	const count = await rows.count();
	if (count > 1) {
		await rows.nth(1).getByTestId('make-live').click();
		await expect(rows.nth(1)).toContainText('Live');
		await expect(rows.first().getByTestId('live-version')).toHaveCount(0);
	}

	// Deleting asks first, then goes back to where it lived.
	await page.getByTestId('delete-workflow').click();
	await page.getByTestId('confirm-delete-workflow').click();
	await expect(page).not.toHaveURL(/\/workflows\//);
	await page.goto(`/workflows/${id}`);
	await expect(page.getByRole('heading', { name: 'This workflow is not here.' })).toBeVisible();
});

test('a viewer sees the starts and versions but cannot remove, make live or delete', async ({
	page
}) => {
	await open(page, '/');
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	const id = await sim(page, 'workflowId', 'Re-order stock below threshold');
	await page.goto(`/workflows/${id}`);
	await waitForRouteReady(page, page.getByTestId('workflow-page'));
	await expect(page.getByTestId('start-row')).toHaveCount(1);
	await expect(page.getByTestId('remove-start')).toHaveCount(0);
	await expect(page.getByTestId('make-live')).toHaveCount(0);
	await expect(page.getByTestId('delete-workflow')).toHaveCount(0);
});
