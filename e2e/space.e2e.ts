import { expect, test } from '@playwright/test';
import { open, openNewSpace, sim, waitForRouteReady } from './helpers';

test('creating a space', async ({ page }) => {
	await open(page, '/s/marketing');
	await openNewSpace(page);
	const dialog = page.getByRole('dialog', { name: 'New space' });
	await expect(dialog.getByTestId('space-parent')).toHaveValue('sp_marketing');
	await dialog.getByTestId('space-name').fill('Content');
	await expect(dialog.getByTestId('space-check')).toHaveText(
		'There is already a space called Content here.'
	);
	await expect(dialog.getByTestId('create-space')).toBeDisabled();
	await dialog.getByTestId('space-name').fill('Partnerships');
	await expect(dialog.getByText('You land in the new space. It starts empty.')).toBeVisible();
	await dialog.getByTestId('create-space').click();

	await expect(page).toHaveURL('/s/marketing/partnerships');
	await expect(page.getByTestId('breadcrumb')).toHaveText(
		/Acme\s*›\s*Marketing\s*›\s*Partnerships/
	);
	await expect(page.getByTestId('empty-space')).toContainText('Nothing in Partnerships yet.');
	await expect(page.getByRole('link', { name: 'New workflow in Partnerships' })).toBeVisible();
	await expect(page.getByTestId('new-space')).toHaveText('New space inside Partnerships');
	await page.getByTestId('breadcrumb').getByRole('link', { name: 'Marketing' }).click();
	await expect(page.getByTestId('subspace-row')).toHaveText([
		/Content/,
		/Paid/,
		/Lifecycle/,
		/Partnerships/
	]);
});

test('names that clash with the other dimension', async ({ page }) => {
	await open(page, '/');
	await openNewSpace(page);
	const dialog = page.getByRole('dialog', { name: 'New space' });
	// A team space named like a region: allowed, but discouraged.
	await dialog.getByTestId('space-name').fill('DACH');
	await expect(dialog.getByTestId('space-check')).toHaveText(
		'DACH is already a region. Tag work with it instead of making a space for it.'
	);
	await expect(dialog.getByTestId('create-space')).toBeEnabled();
	// A region named like a team space: blocked.
	await dialog.getByRole('radio', { name: 'Region' }).click();
	await dialog.getByTestId('space-name').fill('Marketing');
	await expect(dialog.getByTestId('space-check')).toHaveText(
		'Marketing is already a team space. Pick another name for the region.'
	);
	await expect(dialog.getByTestId('create-space')).toBeDisabled();
	await expect(dialog.getByTestId('space-parent')).toHaveCount(0);
	// A new region: the person stays where they were.
	await dialog.getByTestId('space-name').fill('LATAM');
	await expect(
		dialog.getByText('Regions cut across teams: any workflow can be tagged with one.')
	).toBeVisible();
	await dialog.getByTestId('create-space').click();
	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL(/\/(\?fixture=acme)?$/);
	await expect(page.getByTestId('space-heading')).toHaveText('Acme');
});

test('leaf region with tagged work is not empty and toggles Everything inside', async ({
	page
}) => {
	await open(page, '/s/emea/dach');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await expect(page.getByTestId('space-heading')).toHaveText('DACH');
	await expect(page.getByTestId('empty-space')).toHaveCount(0);
	await expect(page.getByRole('radio', { name: 'Grouped by Function' })).toBeVisible();
	await expect(page.getByRole('switch', { name: 'Everything inside' })).toBeVisible();
	await expect(page.getByTestId('region-direct-empty')).toContainText(
		'Nothing lives directly in DACH.'
	);

	await page.getByRole('switch', { name: 'Everything inside' }).click();
	await expect(page.getByTestId('everything-inside')).toBeVisible();
	expect(
		await page.getByTestId('everything-inside').getByTestId('workflow-row').count()
	).toBeGreaterThanOrEqual(4);
	await expect(page.getByTestId('everything-inside')).toContainText('Translate articles for DACH');
	await expect(page.getByTestId('everything-inside')).toContainText('Run DACH payroll');
});

test('creating a nested space inside a Region space via SpaceOverview and command menu', async ({
	page
}) => {
	await open(page, '/s/emea');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	const dialog = await openNewSpace(page);
	await expect(dialog.getByTestId('space-parent')).toHaveValue('sp_emea');
	await expect(dialog.getByRole('radiogroup', { name: 'It is a' })).toHaveCount(0);

	await dialog.getByTestId('space-name').fill('Austria');
	await dialog.getByTestId('create-space').click();
	await expect(page).toHaveURL('/s/emea/austria');
	await expect(page.getByTestId('breadcrumb')).toHaveText(/Acme\s*›\s*EMEA\s*›\s*Austria/);
	await expect(page.getByTestId('empty-space')).toContainText('Nothing in Austria yet.');

	await page.goto('/s/emea');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await page.keyboard.press('ControlOrMeta+k');
	const jump = page.getByRole('dialog', { name: 'Jump to anything' });
	await expect(jump).toBeVisible();
	const newSpaceItem = jump.getByRole('button', { name: /New space…/ });
	await expect(newSpaceItem).toContainText('inside EMEA');
	await newSpaceItem.click();
	const newDialog = page.getByRole('dialog', { name: 'New space' });
	await expect(newDialog).toBeVisible();
	await expect(newDialog.getByTestId('space-parent')).toHaveValue('sp_emea');
});

test('cross-dimension conflict offers actionable tag-instead and icon Enter does not submit outer form', async ({
	page
}) => {
	await open(page, '/s/marketing');
	const dialog = await openNewSpace(page);

	await dialog.getByTestId('icon-button').click();
	await expect(dialog.getByTestId('icon-picker')).toBeVisible();
	await dialog.getByTestId('icon-input').fill('🚀');
	await dialog.getByTestId('icon-input').press('Enter');
	await expect(dialog.getByTestId('icon-picker')).toHaveCount(0);
	await expect(dialog).toBeVisible();
	await expect(dialog.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('🚀');

	await dialog.getByTestId('space-name').fill('DACH');
	await expect(dialog.getByTestId('space-check')).toHaveText(
		'DACH is already a region. Tag work with it instead of making a space for it.'
	);
	await expect(dialog.getByTestId('tag-instead')).toHaveText(
		"Tag Marketing's work with DACH instead"
	);
	await dialog.getByTestId('tag-instead').click();

	await expect(dialog).toBeHidden();
	await expect(page).toHaveURL('/s/marketing?region=dach');
	await expect(page.getByTestId('space-heading')).toHaveText('Marketing · DACH');
});

test('connection rows link to detail and Everything inside renders direct space name and hides empty sections', async ({
	page
}) => {
	await open(page, '/s/marketing');
	await waitForRouteReady(page, page.getByTestId('section-connections'));
	await page.getByTestId('section-connections').getByRole('link', { name: 'HubSpot' }).click();
	await expect(page).toHaveURL('/connections/c_hubspot');
	await expect(page.getByTestId('item-name')).toHaveText('HubSpot');

	await page.goto('/s/marketing');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await page.getByRole('switch', { name: 'Everything inside' }).click();
	const everything = page.getByTestId('everything-inside');
	await expect(everything).toBeVisible();
	await expect(
		everything.locator('[data-testid="workflow-row"][data-name="Route new leads to Sales"]')
	).toContainText('Marketing');
	// Only workflows are listed: the console shows no tables.
	await expect(everything.getByRole('heading', { name: /^TABLES ·/ })).toHaveCount(0);

	// A sub-space lists its workflows the same way.
	await page.goto('/s/marketing/paid/search');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await page.getByRole('switch', { name: 'Everything inside' }).click();
	await expect(page.getByTestId('everything-inside')).toBeVisible();
	await expect(page.getByRole('heading', { name: /^WORKFLOWS ·/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: /^TABLES ·/ })).toHaveCount(0);
});

test('SpaceRowItem singular 1 run, live expanded update, and SpaceOverview live decision clearing', async ({
	page
}) => {
	// 1. Singular "1 run" for a new sub-space with 1 sample run.
	await open(page, '/s/support');
	const dialog = await openNewSpace(page);
	await dialog.getByTestId('space-name').fill('NewCo');
	await dialog.getByTestId('create-space').click();
	await expect(page).toHaveURL('/s/support/newco');
	await page.getByRole('link', { name: 'New workflow in NewCo' }).click();
	await expect(page).toHaveURL(/\/new\?space=/);
	await page.getByTestId('source-email').click();
	await page.getByTestId('send-sample').click();
	await expect(page.getByTestId('save-later')).toBeVisible();
	await page.getByTestId('save-later').click();
	await expect(page).toHaveURL('/s/support/newco');
	await page.goto('/s/support');
	await waitForRouteReady(page, page.getByTestId('subspace-row'));
	await expect(
		page.locator('[data-testid="subspace-row"][data-space="NewCo"]').getByTestId('subspace-runs')
	).toHaveText('1 run');

	// 2. Live expanded update in SpaceRowItem without reload.
	await page.goto('/s/marketing');
	await waitForRouteReady(page, page.getByTestId('subspace-row'));
	await page.getByRole('button', { name: 'Expand Paid' }).click();
	const expanded = page.getByTestId('expanded');
	await expect(expanded).toContainText('Social');
	const socialRow = expanded.locator('li', { hasText: 'Social' });
	await expect(socialRow).not.toContainText('Failing');

	const wfId = await sim(page, 'workflowId', 'Post product launches');
	expect(wfId).toBeTruthy();
	const runId = await sim(page, 'newRun', wfId);
	await sim(page, 'failStep', runId);
	await expect(socialRow).toContainText('1 failing');

	// 3. SpaceOverview clears answered decision from Needs attention live without reload.
	await page.goto('/s/operations');
	await waitForRouteReady(page, page.getByTestId('needs-attention'));
	const orderItem = page.locator('[data-testid="attention-item"]', {
		hasText: 'Ship order #1042 in two parts?'
	});
	await expect(orderItem).toBeVisible();
	const decideHref = await orderItem.getByRole('link', { name: 'Decide' }).getAttribute('href');
	const decisionId = new URL(decideHref!, 'http://localhost').searchParams.get('d')!;
	await page.evaluate(async (id) => {
		const res = await fetch(`/api/runtime/operations/requests/${encodeURIComponent(id)}`);
		const json = (await res.json()) as {
			data: { id: string; workflowId: string; runId: string; requestId: string };
		};
		const d = json.data;
		await fetch(
			`/api/runtime/workflows/${encodeURIComponent(d.workflowId)}/instances/${encodeURIComponent(d.runId)}/actions/${encodeURIComponent(d.id)}/submit`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					operationId: crypto.randomUUID(),
					requestId: d.requestId,
					payload: { decision: 'split' }
				})
			}
		);
	}, decisionId);
	await expect(orderItem).toHaveCount(0);
});
