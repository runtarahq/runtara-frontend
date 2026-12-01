import { expect, test, type Page } from '@playwright/test';
import {
	clearApiIntercepts,
	interceptApiStatus,
	number,
	open,
	reload,
	sim,
	waitForRouteReady
} from './helpers';

async function finishFreshSetup(page: Page, structure: 'team' | 'clean') {
	await open(page, '/welcome', 'fresh');
	await waitForRouteReady(page, page.getByTestId('area-documents'));
	await page.getByTestId('setup-primary').click();
	await expect(page.getByRole('heading', { name: 'What you can count on.' })).toBeVisible();
	await page.getByRole('button', { name: 'Set up your workspace' }).click();
	await expect(page.getByRole('heading', { name: 'Tell us about your company.' })).toBeVisible();
	await page.getByTestId('company-name').fill('Acme');
	await page.getByTestId('setup-primary').click();
	await expect(page.getByRole('heading', { name: 'How is your work organised?' })).toBeVisible();
	await page.getByTestId(`structure-${structure}`).click();
	if (structure === 'team') {
		await expect(page.getByRole('heading', { name: "Here's a starting point" })).toBeVisible();
		await page.getByRole('button', { name: 'Looks right' }).click();
	}
	await expect(page.getByRole('heading', { name: 'Invite your team.' })).toBeVisible();
	await page.getByTestId('setup-later').click();
	await expect(
		page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
	).toBeVisible();
	await page.getByTestId('setup-later').click();
	await expect(page).toHaveURL('/');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
}

test('busy home → space → Library and Activity', async ({ page }) => {
	await open(page, '/');
	await expect(page.getByTestId('space-heading')).toHaveText('Acme');
	await expect(page.getByTestId('space-line')).toHaveText('5 spaces · 68 workflows');
	expect(await number(page, 'n-waiting')).toBe(6);
	expect(await number(page, 'n-failing')).toBe(3);
	await expect(page.getByTestId('n-failing').locator('[data-value]')).toHaveClass(
		/text-failed-text/
	);
	await expect(page.getByTestId('space-card')).toHaveCount(5);
	await expect(page.getByRole('radio', { name: 'All · 5' })).toBeVisible();

	// Needs attention · 4 (Support is healthy), sorted failing first.
	await page.getByRole('radio', { name: 'Needs attention · 4' }).click();
	await expect(page.getByTestId('space-card')).toHaveCount(4);
	// Cards and table show the same data, filters and sort.
	await page.getByRole('radio', { name: 'Table' }).click();
	await expect(page.locator('div[role="region"][aria-label="Spaces"]')).toHaveAttribute(
		'tabindex',
		'0'
	);
	await expect(page.getByTestId('space-row')).toHaveCount(4);
	await expect(page.locator('[data-testid="space-row"][data-space="Sales"]')).toContainText(
		'Finance · Create invoice'
	);
	await expect(page.locator('[data-testid="space-row"][data-space="Marketing"]')).toContainText(
		'Sales · Qualify lead'
	);
	await expect(page.locator('[data-testid="space-row"][data-space="Operations"]')).toContainText(
		/\+ 1/
	);
	await page.getByRole('radio', { name: 'A–Z' }).click();
	await expect(page.getByTestId('space-row')).toHaveText([
		/Finance/,
		/Marketing/,
		/Operations/,
		/Sales/
	]);
	await page.getByRole('radio', { name: 'All · 5' }).click();
	await expect(page.getByTestId('space-row')).toHaveCount(5);
	await expect(page.locator('[data-testid="space-row"][data-space="Support"]')).toBeVisible();
	await page.getByRole('radio', { name: 'Cards' }).click();

	// Into Marketing.
	await page.locator('[data-testid="space-card"][data-space="Marketing"]').click();
	await expect(page).toHaveURL('/s/marketing');
	await expect(page.getByTestId('breadcrumb')).toHaveText(/Acme\s*›\s*Marketing/);
	await expect(page.getByTestId('space-line')).toContainText('3 spaces · 11 workflows');
	await expect(page.getByTestId('needs-attention')).toContainText('Needs attention · 2');
	await expect(page.getByTestId('subspace-row')).toHaveText([/Content/, /Paid/, /Lifecycle/]);
	await page.getByRole('button', { name: 'Expand Paid' }).click();
	await expect(page.getByTestId('expanded')).toContainText('SPACE');
	await expect(page.getByTestId('section-connections')).toContainText('HubSpot — used by');
	// No tables on the overview: Records took their place (16).
	await expect(page.getByTestId('section-tables')).toHaveCount(0);
	await expect(page.getByTestId('space-line')).not.toContainText('table');

	// Library: kinds in order. Its third kind is Records: the workflows whose runs carry labels
	// (with or without state), as each workflow's Records tab counts them. An old tables link
	// lands there.
	await page.goto('/s/marketing/library/tables');
	await expect(page.getByRole('tab')).toHaveText([/^Workflows/, /^Connections/, /^Records/]);
	await expect(page.getByRole('region', { name: 'Records' })).toBeVisible();
	await page.getByTestId('kind-workflows').click();
	await expect(page.getByTestId('library-row')).toHaveCount(3);
	await page.getByRole('switch', { name: 'Everything inside' }).click();
	await expect(page.getByTestId('library-row')).toHaveCount(11);
	await expect(page.locator('thead')).toContainText('Lives in');
	await page.getByTestId('library-search').fill('zzz');
	await expect(page.getByTestId('library-empty')).toHaveText('Nothing here matches “zzz”.');

	// Activity for Marketing and everything inside.
	await page.getByRole('link', { name: 'Activity', exact: true }).click();
	await expect(page.getByText('Every run in Marketing and the spaces inside it.')).toBeVisible();
	await expect(page.getByTestId('run-row').first()).toBeVisible();
	await page.getByRole('radio', { name: 'Failed' }).click();
	await expect(page.getByTestId('run-row').first()).toHaveAttribute('data-status', 'failed');
	await page.getByRole('radio', { name: 'Stopped' }).click();
	await expect(page.getByTestId('activity-empty')).toHaveText('No runs like that today.');
});

test('a failing workflow row in Library opens the workflow, and its failed run beside it', async ({
	page
}) => {
	await open(page, '/s/operations/inventory/library/workflows');
	const row = page.locator(
		'[data-testid="library-row"][data-name="Re-order stock below threshold"]'
	);
	await row.getByRole('link', { name: 'See the failed run' }).click();
	await expect(page).toHaveURL('/runs/run_8f2c41');
	await page.goBack();
	await row.getByRole('link', { name: 'Re-order stock below threshold' }).click();
	await expect(page).toHaveURL(/\/workflows\/wf_/);
});

test('fresh home shows neutral zeroes, flat 24h bars, Needs attention · 0 empty state, and ordered Getting started', async ({
	page
}) => {
	await finishFreshSetup(page, 'team');

	await expect(page.getByTestId('space-heading')).toHaveText('Acme');
	await expect(page.getByTestId('space-line')).toHaveText('5 spaces · 0 workflows');
	for (const id of ['n-runs', 'n-handoffs', 'n-waiting', 'n-failing']) {
		expect(await number(page, id)).toBe(0);
		await expect(page.getByTestId(id).locator('[data-value]')).toHaveCSS(
			'color',
			'rgb(11, 11, 15)'
		);
	}

	const firstCard = page.getByTestId('space-card').first();
	await expect(firstCard.getByTestId('card-counts')).toHaveText('0 runs · 0 workflows');
	await expect(firstCard.getByTestId('card-status')).toHaveText('Nothing here yet');
	// No runs: no chart at all (a row of grey bars read as broken data).
	await expect(firstCard.locator('svg rect')).toHaveCount(0);

	await page.getByRole('radio', { name: 'Needs attention · 0' }).click();
	await expect(page.getByTestId('spaces-attention-empty')).toHaveText(
		'No spaces need attention right now.'
	);
	await page.getByRole('radio', { name: 'All · 5' }).click();
	await expect(page.getByTestId('space-card')).toHaveCount(5);

	// Open items before done items; decide_next hidden while locked.
	await expect(page.getByTestId('gs-first_workflow')).toHaveAttribute('data-state', 'open');
	await expect(page.getByTestId('gs-ai_tool')).toHaveAttribute('data-state', 'open');
	await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'open');
	await expect(page.getByTestId('gs-decide_next')).toHaveCount(0);

	await page.getByTestId('gs-first_workflow').getByRole('link', { name: 'Start' }).click();
	await expect(page).toHaveURL('/new');
	await page.getByTestId('source-email').click();
	await expect(page.getByTestId('listening')).toBeVisible();
	await sim(page, 'firstPayload');
	await expect(page.getByTestId('save-later')).toBeVisible();
	await page.getByTestId('save-later').click();
	await expect(page).toHaveURL('/');

	const gsItems = page.locator('[data-testid="getting-started"] ol > li');
	await expect(gsItems).toHaveCount(4);
	await expect(gsItems.nth(0)).toHaveAttribute('data-testid', 'gs-decide_next');
	await expect(gsItems.nth(0)).toHaveAttribute('data-state', 'open');
	await expect(gsItems.nth(1)).toHaveAttribute('data-testid', 'gs-ai_tool');
	await expect(gsItems.nth(1)).toHaveAttribute('data-state', 'open');
	await expect(gsItems.nth(2)).toHaveAttribute('data-testid', 'gs-invite');
	await expect(gsItems.nth(2)).toHaveAttribute('data-state', 'open');
	await expect(gsItems.nth(3)).toHaveAttribute('data-testid', 'gs-first_workflow');
	await expect(gsItems.nth(3)).toHaveAttribute('data-state', 'done');
	await expect(gsItems.nth(3)).toContainText('✓');
	await expect(gsItems.nth(3).locator('.line-through')).toHaveText('Create your first workflow');

	await page.getByRole('button', { name: 'Dismiss Getting started' }).click();
	await expect(page.getByTestId('getting-started')).toHaveCount(0);
	await reload(page);
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await expect(page.getByTestId('getting-started')).toHaveCount(0);
});

test('start-clean layout omits Spaces and shows Workflows and Connections directly', async ({
	page
}) => {
	await finishFreshSetup(page, 'clean');

	await expect(page.getByTestId('space-line')).toHaveText('0 workflows');
	await expect(page.getByRole('heading', { name: 'Spaces' })).toHaveCount(0);
	await expect(page.getByTestId('clean-workflows')).toContainText('No workflows in Acme yet.');

	await page.getByTestId('gs-first_workflow').getByRole('link', { name: 'Start' }).click();
	await expect(page).toHaveURL('/new');
	await page.getByTestId('source-app').click();
	// Which app is asked first.
	await page.getByTestId('app-choice').selectOption('Stripe');
	await page.getByTestId('app-go').click();
	await page.getByTestId('send-sample').click();
	await expect(page.getByTestId('save-later')).toBeVisible();
	await page.getByTestId('save-later').click();
	await expect(page).toHaveURL('/');

	await expect(page.getByTestId('clean-workflows')).toContainText('Workflows · 1');
	await expect(page.getByTestId('clean-connections')).toContainText('Connections · 1');
	await expect(page.getByTestId('clean-connections')).toContainText('Stripe');
	await expect(
		page.getByTestId('clean-connections').getByRole('link', { name: 'Connect' })
	).toBeVisible();
});

test('Getting started guards missing workflowId and restricted permissions', async ({ page }) => {
	await interceptApiStatus(page, '/api/onboarding/getting-started', 200, {
		success: true,
		data: {
			dismissed: false,
			items: [
				{ key: 'first_workflow', state: 'open', detail: null, workflowId: null },
				{ key: 'decide_next', state: 'open', detail: null, workflowId: null },
				{ key: 'ai_tool', state: 'open', detail: null, workflowId: null },
				{ key: 'invite', state: 'open', detail: null, workflowId: null }
			]
		}
	});
	await open(page, '/');
	await waitForRouteReady(page, page.getByTestId('getting-started'));
	await expect(page.getByTestId('gs-decide_next')).toBeVisible();
	await expect(page.getByTestId('gs-decide_next').getByRole('link', { name: 'Open' })).toHaveCount(
		0
	);

	await clearApiIntercepts(page);
	await interceptApiStatus(page, '/api/onboarding/getting-started', 200, {
		success: true,
		data: {
			dismissed: false,
			items: [
				{ key: 'first_workflow', state: 'open', detail: null, workflowId: null },
				{ key: 'decide_next', state: 'open', detail: null, workflowId: 'wf_001' },
				{ key: 'ai_tool', state: 'open', detail: null, workflowId: null },
				{ key: 'invite', state: 'open', detail: null, workflowId: null }
			]
		}
	});
	await sim(page, 'setPermissions', ['workflow:read']);
	await reload(page);
	// Getting started is the setup checklist, for whoever runs the workspace: a read-only
	// person gets a welcome instead.
	await waitForRouteReady(page, page.getByTestId('welcome'));
	await expect(page.getByTestId('getting-started')).toHaveCount(0);
});

test('overview recovers from initial LoadError and preserves existing data on refresh failure', async ({
	page
}) => {
	await interceptApiStatus(page, '/api/runtime/spaces/sp_top/overview', 500);
	await open(page, '/');
	await expect(page.getByTestId('load-error')).toContainText(
		'The overview could not be loaded right now.'
	);

	await clearApiIntercepts(page);
	await page.getByTestId('load-error').getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByTestId('load-error')).toHaveCount(0);
	await expect(page.getByTestId('space-card')).toHaveCount(5);

	await interceptApiStatus(page, '/api/runtime/spaces/sp_top/overview', 500);
	await sim(page, 'dropConnection', { forget: true });
	await expect(page.getByTestId('reconnecting')).toBeVisible();
	await sim(page, 'restoreConnection');
	await expect(page.getByTestId('reconnecting')).toHaveCount(0);
	await expect(page.getByTestId('load-error')).toHaveCount(0);
	await expect(page.getByTestId('space-heading')).toHaveText('Acme');
	await expect(page.getByTestId('space-card')).toHaveCount(5);
});

test('Library Records, Connect ?space=, Show more paging, and fresh empty states', async ({
	page
}) => {
	await open(page, '/s/marketing/library/connections');
	await waitForRouteReady(page, page.getByTestId('library-table'));
	await expect(page.getByRole('link', { name: 'Connect an app' })).toHaveAttribute(
		'href',
		'/connect?space=sp_marketing'
	);

	// Records: workflows that keep records, with no create button (records come from runs).
	await open(page, '/s/sales/library/records');
	await waitForRouteReady(page, page.getByTestId('library-table'));
	await expect(page.getByTestId('library-row').first()).toContainText('Confirm new orders');
	await expect(page.getByRole('link', { name: 'New table' })).toHaveCount(0);
	await page.getByTestId('library-row').first().getByRole('link').first().click();
	await expect(page).toHaveURL(/\/workflows\/[^/]+\/records$/);

	await open(page, '/library/workflows');
	await waitForRouteReady(page, page.getByTestId('library-table'));
	await expect(page.getByTestId('library-row')).toHaveCount(50);
	await expect(page.getByTestId('show-more')).toBeVisible();
	await page.getByTestId('show-more').click();
	await expect(page.getByTestId('library-row')).toHaveCount(68);
	await expect(page.getByTestId('show-more')).toHaveCount(0);

	// Fresh Library empty states.
	await finishFreshSetup(page, 'clean');
	await page.goto('/library/workflows');
	await expect(page.getByTestId('library-empty')).toHaveText('No workflows in Acme yet.');
	await page.goto('/library/connections');
	await expect(page.getByTestId('library-empty')).toHaveText(
		'No connections yet. You connect an app the first time a workflow needs one, and it is kept here.'
	);
	await page.goto('/library/records');
	await expect(page.getByTestId('library-empty')).toContainText('No records here yet.');
});

test('Everything inside switch persists across Library tab switches', async ({ page }) => {
	await open(page, '/s/marketing/library/workflows');
	await waitForRouteReady(page, page.getByTestId('library-table'));
	const toggle = page.getByRole('switch', { name: 'Everything inside' });
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await page.getByTestId('kind-connections').click();
	await expect(page).toHaveURL('/s/marketing/library/connections');
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(page.getByTestId('library-table')).toBeVisible();
});
