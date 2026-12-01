import { expect, test } from '@playwright/test';
import { open, waitForRouteReady } from './helpers';

test('a cut and its narrowed view', async ({ page }) => {
	await open(page, '/s/marketing');
	await page.getByTestId('dimension-chip').click();
	await expect(page.getByRole('radio', { name: 'Grouped by Region' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(page.getByTestId('group-row')).toHaveText([
		/^EMEA/,
		/^DACH/,
		/^CEE/,
		/^Nordics/,
		/^UK/,
		/^Americas/,
		/^APAC/,
		/^No region/
	]);
	await expect(page.locator('[data-testid="group-row"][data-label="EMEA"]')).toContainText(
		'(DACH, CEE, Nordics, UK)'
	);
	await expect(page.locator('[data-testid="group-row"][data-label="APAC"]')).toContainText(
		'Nothing yet'
	);
	await expect(page.locator('[data-testid="group-row"]').last()).toContainText('No region');
	await expect(page.getByTestId('group-footnote')).toContainText(
		'EMEA includes everything in DACH, CEE, Nordics and UK.'
	);

	await page.locator('[data-testid="group-row"][data-label="DACH"]').getByRole('link').click();
	await expect(page).toHaveURL('/s/marketing?region=dach');
	await expect(page.getByTestId('space-heading')).toHaveText('Marketing · DACH');
	await expect(page.getByTestId('cut-line')).toHaveText(
		/^Tagged both Marketing and DACH · 3 workflows · \d+ runs today$/
	);
	await expect(page.getByTestId('cut-row')).toHaveCount(3);
	await expect(
		page.locator('[data-testid="cut-row"][data-name="Pause keywords over budget"]')
	).toContainText('Paid › Search');
	await expect(
		page.getByText('Anything you create here is tagged Marketing and DACH — it shows up in both.')
	).toBeVisible();

	// Tabs inside the cut are filtered the same way, and &cut= is preserved on New workflow.
	await page.getByRole('link', { name: 'Activity', exact: true }).click();
	await expect(page).toHaveURL('/s/marketing/activity?region=dach');
	await expect(page.getByText('Every run tagged Marketing and DACH.')).toBeVisible();
	await page.getByRole('link', { name: 'Library', exact: true }).click();
	await expect(page).toHaveURL('/s/marketing/library/workflows?region=dach');
	await expect(page.getByTestId('library-row')).toHaveCount(3);
	await expect(page.getByRole('link', { name: 'New workflow' })).toHaveAttribute(
		'href',
		'/new?space=sp_marketing&cut=sp_dach'
	);

	// × steps out of the cut while preserving the active Library tab.
	await page.getByRole('link', { name: 'Step out of DACH' }).click();
	await expect(page).toHaveURL('/s/marketing/library/workflows');
	await expect(page.getByTestId('breadcrumb')).toHaveText(/Acme\s*›\s*Marketing/);
	await expect(page.getByTestId('library-row')).toHaveCount(3);

	// × preserves Activity tab and non-cut query filters.
	await page.goto('/s/marketing/activity?region=dach');
	await waitForRouteReady(page, page.getByTestId('run-row'));
	await page.getByRole('radio', { name: 'Failed' }).click();
	await expect(page).toHaveURL('/s/marketing/activity?region=dach&show=failed');
	await page.getByRole('link', { name: 'Step out of DACH' }).click();
	await expect(page).toHaveURL('/s/marketing/activity?show=failed');

	// × on Overview returns to space overview.
	await page.goto('/s/marketing?region=dach');
	await waitForRouteReady(page, page.getByTestId('cut-line'));
	await page.getByRole('link', { name: 'Step out of DACH' }).click();
	await expect(page).toHaveURL('/s/marketing');
	await expect(page.getByTestId('space-heading')).toHaveText('Marketing');
});

test('a long cut list is grouped by sub-spaces', async ({ page }) => {
	await open(page, '/?region=dach');
	await expect(page.getByTestId('space-heading')).toHaveText('Acme · DACH');
	await expect(page.getByTestId('cut-line')).toBeVisible();
	const groups = page.getByTestId('cut-group');
	await expect.poll(() => groups.count()).toBeGreaterThan(1);
	await expect(groups.first().locator('th')).toHaveText(/^\w[\w ]* · \d+$/);
	const rows = await page.getByTestId('cut-row').count();
	const line = await page.getByTestId('cut-line').textContent();
	expect(line).toContain(`${rows} workflows`);
});

test('top-level grouped view links to /s/<slug>, hides the Group by chip, keeps the grouping in the address, and toggles back to Overview', async ({
	page
}) => {
	await open(page, '/');
	await page.getByTestId('dimension-chip').click();
	await expect(page).toHaveURL('/?view=grouped');
	await expect(page.getByTestId('dimension-chip')).toHaveCount(0);

	const groupBy = page.getByRole('radiogroup', { name: 'Group by' });
	await expect(groupBy.getByRole('radio', { name: 'Grouped by Region' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await expect(groupBy.getByRole('radio', { name: 'Overview' })).toBeVisible();

	await page.locator('[data-testid="group-row"][data-label="DACH"]').getByRole('link').click();
	await expect(page).toHaveURL('/s/emea/dach');
	await expect(page.getByTestId('space-heading')).toHaveText('DACH');

	await page.goto('/?view=grouped');
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await groupBy.getByRole('radio', { name: 'Grouped by Function' }).click();
	await expect(page).toHaveURL('/?view=grouped&by=function');
	await page.reload();
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await expect(groupBy.getByRole('radio', { name: 'Grouped by Function' })).toHaveAttribute(
		'aria-checked',
		'true'
	);
	await page.locator('[data-testid="group-row"][data-label="Marketing"]').getByRole('link').click();
	await expect(page).toHaveURL('/s/marketing');
	await expect(page.getByTestId('space-heading')).toHaveText('Marketing');

	await page.goto('/?view=grouped');
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await groupBy.getByRole('radio', { name: 'Overview' }).click();
	await expect(page).toHaveURL('/');
	await expect(page.getByTestId('space-card')).toHaveCount(5);
});

test('clicking a GroupedView row cell navigates to that row target without last-row hijacking', async ({
	page
}) => {
	await open(page, '/s/marketing?view=grouped');
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await page.locator('[data-testid="group-row"][data-label="EMEA"] td').nth(2).click();
	await expect(page).toHaveURL('/s/marketing?region=emea');

	await open(page, '/?view=grouped');
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await page.locator('[data-testid="group-row"][data-label="EMEA"] td').nth(2).click();
	await expect(page).toHaveURL('/s/emea');
});

test('CutView renders Needs attention, Connections, and empty cut state', async ({ page }) => {
	await open(page, '/s/marketing?region=dach');
	await expect(page.getByTestId('needs-attention')).toContainText('Needs attention · 1');
	await expect(page.getByTestId('needs-attention')).toContainText('Pause "lamp sale" ads in DACH');

	await open(page, '/?region=dach');
	await expect(page.getByTestId('cut-connections')).toBeVisible();
	await expect(
		page.getByTestId('cut-connections').getByRole('link', { name: 'Commerzbank' })
	).toHaveAttribute('href', '/connections/c_bank');

	await open(page, '/s/marketing?region=apac');
	await expect(page.getByTestId('cut-empty')).toHaveText(
		'Nothing is tagged both Marketing and APAC yet.'
	);
	await expect(page.getByRole('link', { name: 'New workflow here' })).toHaveAttribute(
		'href',
		'/new?space=sp_marketing&cut=sp_apac'
	);
});

test('GroupedView shows space header, actions, Needs attention, non-link No region, and empty group dashes', async ({
	page
}) => {
	await open(page, '/s/marketing?view=grouped');
	await waitForRouteReady(page, page.getByTestId('group-table'));
	await expect(page.getByTestId('space-heading')).toHaveText('Marketing');
	await expect(page.getByTestId('space-line')).toHaveText(
		/3 spaces · 11 workflows · \d+ runs today/
	);
	await expect(page.getByTestId('icon-button')).toBeVisible();
	await expect(page.getByTestId('new-space')).toHaveText('New space inside Marketing');
	await expect(page.getByTestId('new-workflow')).toBeVisible();
	await expect(page.getByTestId('needs-attention')).toContainText('Needs attention · 2');

	await expect(
		page.locator('[data-testid="group-row"][data-label="No region"]').getByRole('link')
	).toHaveCount(0);
	const apacRow = page.locator('[data-testid="group-row"][data-label="APAC"]');
	await expect(apacRow).toContainText('—');
	await expect(apacRow).toContainText('Nothing yet');
});

test('existing workflows are added to a cut, and a workflow is moved to another space', async ({
	page
}) => {
	await open(page, '/s/marketing?region=nordics');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	const rows = page.getByTestId('cut-row');
	const before = await rows.count();
	await page.getByTestId('add-existing').click();
	const dialog = page.getByTestId('add-to-cut');
	const first = dialog.getByRole('checkbox').first();
	const name = (await dialog.locator('label').first().innerText()).split('\n')[0].trim();
	await first.check();
	await page.getByTestId('add-to-cut-save').click();
	await expect(rows).toHaveCount(before + 1);
	await expect(page.locator(`[data-testid="cut-row"][data-name="${name}"]`)).toBeVisible();

	// Move it: it now lives in Sales.
	await page
		.locator(`[data-testid="cut-row"][data-name="${name}"]`)
		.getByRole('link')
		.first()
		.click();
	await waitForRouteReady(page, page.getByTestId('workflow-page'));
	await page.getByTestId('move-workflow').click();
	await page.getByTestId('place-home').selectOption({ label: 'Sales' });
	await page.getByTestId('place-save').click();
	await expect(page.getByTestId('place-workflow')).toHaveCount(0);
	await page.goto('/s/sales/library/workflows');
	await expect(page.locator(`[data-testid="library-row"][data-name="${name}"]`)).toBeVisible();
});
