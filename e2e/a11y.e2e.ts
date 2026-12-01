import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { open, openNewSpace, waitForRouteReady } from './helpers';

// WCAG 2.1 A and AA checks on every screen (axe-core).
async function audit(page: Page, ready: Locator) {
	await waitForRouteReady(page, ready);
	const result = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	const problems = result.violations.map(
		(v) =>
			`${v.id}: ${v.help} (${v.nodes
				.map((n) => n.target.join(' '))
				.slice(0, 3)
				.join(', ')})`
	);
	expect(problems).toEqual([]);
}

async function expectFocusRingVisible(page: Page, locator: Locator) {
	await expect(locator).toBeVisible();
	// Establish keyboard modality before focusing the control so :focus-visible engages across browsers.
	await page.keyboard.press('Tab');
	await locator.focus();
	const styles = await locator.evaluate((el) => {
		const s = getComputedStyle(el);
		return {
			focused: document.activeElement === el,
			focusVisible: el.matches(':focus-visible'),
			outlineStyle: s.outlineStyle,
			outlineWidth: parseFloat(s.outlineWidth)
		};
	});
	expect(styles.focused).toBe(true);
	expect(styles.focusVisible).toBe(true);
	expect(styles.outlineStyle).not.toBe('none');
	expect(styles.outlineWidth).toBeGreaterThanOrEqual(2);
}

const baselineRoutes: Array<{ path: string; ready: (page: Page) => Locator }> = [
	{ path: '/', ready: (p) => p.getByTestId('space-cards') },
	{ path: '/s/marketing', ready: (p) => p.getByTestId('subspace-row').first() },
	{ path: '/s/marketing?view=grouped', ready: (p) => p.getByTestId('group-table') },
	{ path: '/s/marketing?region=dach', ready: (p) => p.getByTestId('cut-table') },
	{ path: '/s/marketing/activity', ready: (p) => p.getByTestId('activity-table') },
	{ path: '/s/marketing/library/workflows', ready: (p) => p.getByTestId('library-table') },
	{ path: '/s/sales/library/records', ready: (p) => p.getByTestId('library-table') },
	{ path: '/runs/run_8f2c41', ready: (p) => p.getByTestId('run-detail') },
	{ path: '/waiting', ready: (p) => p.getByTestId('decision-question') },
	{ path: '/new?space=sp_finance', ready: (p) => p.getByTestId('suggestion').first() },
	{ path: '/workflows/wf_reorder', ready: (p) => p.getByTestId('workflow-page') },
	{ path: '/settings', ready: (p) => p.getByTestId('api-key').first() },
	{ path: '/settings/members', ready: (p) => p.getByTestId('members') },
	{ path: '/connect', ready: (p) => p.getByTestId('app-picker') },
	{ path: '/connect?app=shopify_access_token', ready: (p) => p.getByTestId('new-connection') },
	{ path: '/connections/c_supplier', ready: (p) => p.getByTestId('used-by') },
	{ path: '/activity', ready: (p) => p.getByTestId('activity-table') },
	{ path: '/library/workflows', ready: (p) => p.getByTestId('library-table') }
];

test.describe('Baseline', () => {
	for (const route of baselineRoutes) {
		test(`accessible: ${route.path}`, async ({ page }) => {
			await open(page, route.path);
			await audit(page, route.ready(page));
		});
	}

	test('accessible: setup pages', async ({ page }) => {
		await open(page, '/welcome', 'fresh');
		await expect(page.getByRole('progressbar', { name: 'Setup' })).toHaveAttribute(
			'aria-valuemax',
			'7'
		);
		// Page 1: help areas + "Something else" input
		await audit(page, page.getByTestId('area-other'));
		await page.getByTestId('area-other').click();
		await audit(page, page.getByTestId('something-else'));

		// Page 2: promises
		await page.getByTestId('setup-primary').click();
		await audit(page, page.locator('[data-testid="setup-page"][data-page="2"]'));

		// Page 3: company name & description
		await page.getByRole('button', { name: 'Set up your workspace' }).click();
		await expect(page.getByRole('heading', { name: 'Tell us about your company.' })).toBeVisible();
		await audit(page, page.locator('[data-testid="setup-page"][data-page="3"]'));
		await page.getByLabel('Company name').fill('Acme');
		await page.getByTestId('company-description').fill('Outdoor gear across Germany and Austria.');

		// Page 4: structure radiogroup
		await page.getByTestId('setup-primary').click();
		await audit(page, page.locator('[data-testid="setup-page"][data-page="4"]'));

		// Page 5: suggested spaces
		await page.getByTestId('structure-team_region').click();
		await audit(page, page.getByTestId('add-function'));

		// Page 6: invite your team + ready-to-send list
		await page.getByRole('button', { name: 'Looks right' }).click();
		await expect(page.getByRole('heading', { name: 'Invite your team.' })).toBeVisible();
		await audit(page, page.locator('[data-testid="setup-page"][data-page="6"]'));
		await page.getByTestId('setup-invite-emails').fill('alex@acme.test');
		await page.getByTestId('setup-invite-add').click();
		await expect(page.getByTestId('setup-primary')).toBeEnabled();
		await expect(page.getByTestId('setup-primary')).toHaveCSS(
			'background-color',
			'rgb(11, 11, 15)'
		);
		await audit(page, page.getByTestId('ready-to-send'));

		// Page 7: connect AI tool
		await page.getByTestId('setup-primary').click();
		await expect(
			page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
		).toBeVisible();
		await expect(page.getByTestId('setup-invite-banner')).toBeVisible();
		await page.getByTestId('tool-claude').click();
		await audit(page, page.getByTestId('connect-how'));
	});

	test('accessible: dialogs', async ({ page }) => {
		await open(page, '/s/marketing');
		await waitForRouteReady(page, page.getByTestId('subspace-row').first());
		const newSpaceDialog = await openNewSpace(page);
		await audit(page, newSpaceDialog);
		await page.keyboard.press('Escape');
		await page.keyboard.press('ControlOrMeta+k');
		await page.getByTestId('jump-input').fill('stock');
		await audit(page, page.getByRole('button', { name: /Re-order stock/ }));
	});
});

test.describe('M1–M4 targets', () => {
	test('ProfileMenu has non-empty menu with Settings, non-tabbable backdrop, and focus open/Escape restore', async ({
		page
	}) => {
		await open(page, '/');
		await waitForRouteReady(page, page.getByTestId('space-cards'));
		const avatar = page.getByTestId('avatar');
		await avatar.click();
		const menu = page.getByTestId('profile-menu');
		await expect(menu).toHaveAttribute('role', 'menu');
		const items = menu.getByRole('menuitem');
		expect(await items.count()).toBeGreaterThan(0);
		await expect(menu.getByRole('menuitem', { name: 'Settings' })).toHaveAttribute(
			'href',
			'/settings'
		);
		await expect(page.getByRole('button', { name: 'Close the menu' })).toHaveAttribute(
			'tabindex',
			'-1'
		);
		const focusInsideMenu = await page.evaluate(
			() => document.activeElement?.closest('[data-testid="profile-menu"]') !== null
		);
		expect(focusInsideMenu).toBe(true);
		await page.keyboard.press('Escape');
		await expect(menu).toHaveCount(0);
		await expect(avatar).toBeFocused();
	});

	test('CommandMenu supports ArrowUp/ArrowDown/Enter, empty search message, Escape query clear, and pointer close', async ({
		page
	}) => {
		await open(page, '/');
		await waitForRouteReady(page, page.getByTestId('space-cards'));

		await page.keyboard.press('ControlOrMeta+k');
		const dialog = page.getByRole('dialog', { name: 'Jump to anything' });
		const jumpInput = page.getByTestId('jump-input');
		await jumpInput.fill('stock');
		await expect(dialog.getByRole('button', { name: /Re-order stock/ })).toBeVisible();
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('ArrowUp');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/\/workflows\/wf_reorder/);

		await page.keyboard.press('ControlOrMeta+k');
		await jumpInput.fill('zzzznotfound');
		await expect(dialog).toContainText(/no .*match|nothing|no results/i);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(jumpInput).toHaveCount(0);

		await page.keyboard.press('ControlOrMeta+k');
		await expect(jumpInput).toHaveValue('');
		const closeBtn = dialog.getByRole('button', { name: /close|cancel/i });
		if (await closeBtn.count()) {
			await closeBtn.first().click();
		} else {
			await page.mouse.click(10, 10);
		}
		await expect(dialog).toBeHidden();
	});

	test('Arrow-key and roving tabindex navigation on Segmented, LibraryView tablist, WaitingView radiogroup, and SetupFlow radiogroup', async ({
		page
	}) => {
		// Segmented on WorkspaceOverview
		await open(page, '/');
		await waitForRouteReady(page, page.getByTestId('space-cards'));
		const showGroup = page.getByRole('radiogroup', { name: 'Show' });
		const showRadios = showGroup.getByRole('radio');
		await expect(showRadios.nth(0)).toHaveAttribute('tabindex', '0');
		await expect(showRadios.nth(1)).toHaveAttribute('tabindex', '-1');
		await showRadios.nth(0).focus();
		await page.keyboard.press('ArrowRight');
		await expect(showRadios.nth(1)).toHaveAttribute('aria-checked', 'true');
		await expect(showRadios.nth(1)).toHaveAttribute('tabindex', '0');
		await expect(showRadios.nth(0)).toHaveAttribute('tabindex', '-1');
		await expect(showRadios.nth(1)).toBeFocused();

		// LibraryView tablist
		await open(page, '/s/marketing/library/workflows');
		await waitForRouteReady(page, page.getByTestId('library-table'));
		const tablist = page.getByRole('tablist', { name: 'Kind' });
		const wfTab = tablist.getByRole('tab', { name: /Workflows/ });
		const connTab = tablist.getByRole('tab', { name: /Connections/ });
		await expect(wfTab).toHaveAttribute('tabindex', '0');
		await expect(connTab).toHaveAttribute('tabindex', '-1');
		const controlsId = await wfTab.getAttribute('aria-controls');
		expect(controlsId).toBeTruthy();
		await expect(page.locator(`[role="tabpanel"]#${controlsId}`)).toBeVisible();
		await wfTab.focus();
		await page.keyboard.press('ArrowRight');
		await expect(connTab).toBeFocused();
		await expect(connTab).toHaveAttribute('aria-selected', 'true');

		// WaitingView answers radiogroup
		await open(page, '/waiting');
		await waitForRouteReady(page, page.getByTestId('decision-question'));
		const answersGroup = page.getByRole('radiogroup', { name: 'Answers' });
		const answerRadios = answersGroup.getByRole('radio');
		expect(await answerRadios.count()).toBeGreaterThanOrEqual(2);
		const firstTabindex = await answerRadios.nth(0).getAttribute('tabindex');
		const secondTabindex = await answerRadios.nth(1).getAttribute('tabindex');
		expect([firstTabindex, secondTabindex]).toEqual(['0', '-1']);
		await answerRadios.nth(0).focus();
		await page.keyboard.press('ArrowDown');
		await expect(answerRadios.nth(1)).toHaveAttribute('aria-checked', 'true');
		await expect(answerRadios.nth(1)).toBeFocused();

		// SetupFlow structure radiogroup
		await open(page, '/welcome?page=4', 'fresh');
		await waitForRouteReady(page, page.getByTestId('setup-page'));
		const orgGroup = page.getByRole('radiogroup', { name: 'How is your work organised?' });
		const orgRadios = orgGroup.getByRole('radio');
		await expect(orgRadios.first()).toHaveAttribute('tabindex', '0');
		await expect(orgRadios.nth(1)).toHaveAttribute('tabindex', '-1');
		await orgRadios.first().focus();
		await page.keyboard.press('ArrowDown');
		await expect(orgRadios.nth(1)).toBeFocused();
	});

	test('Dialog Escape and reopen works on RunDetailView run-again and SettingsView revoke-key', async ({
		page
	}) => {
		await open(page, '/runs/run_8f2c41');
		await waitForRouteReady(page, page.getByTestId('run-detail'));
		await page.getByTestId('run-again').click();
		const runAgainDialog = page.getByRole('dialog', { name: 'Run again from the start?' });
		await expect(runAgainDialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(runAgainDialog).toBeHidden();
		await page.getByTestId('run-again').click();
		await expect(runAgainDialog).toBeVisible();

		await open(page, '/settings');
		await waitForRouteReady(page, page.getByTestId('api-key').first());
		await page.getByTestId('revoke-key').first().click();
		const revokeDialog = page.getByRole('dialog', { name: /Revoke/ });
		await expect(revokeDialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(revokeDialog).toBeHidden();
		await page.getByTestId('revoke-key').first().click();
		await expect(revokeDialog).toBeVisible();
	});

	test(':focus-visible outline is not suppressed on key inputs and textareas', async ({ page }) => {
		await open(page, '/s/marketing/library/workflows');
		await waitForRouteReady(page, page.getByTestId('library-table'));
		await expectFocusRingVisible(page, page.getByTestId('library-search'));

		await open(page, '/s/marketing/activity');
		await waitForRouteReady(page, page.getByTestId('activity-table'));
		await expectFocusRingVisible(page, page.getByTestId('run-search'));

		await open(page, '/connect');
		await waitForRouteReady(page, page.getByTestId('app-picker'));
		await expectFocusRingVisible(page, page.getByTestId('app-search'));

		await open(page, '/connect?app=shopify_access_token');
		await waitForRouteReady(page, page.getByTestId('new-connection'));
		await expectFocusRingVisible(page, page.getByTestId('connection-title'));

		await open(page, '/waiting');
		await waitForRouteReady(page, page.getByTestId('decision-question'));
		await expectFocusRingVisible(page, page.locator('textarea').first());
	});

	test('overflow-x-auto tables are focusable regions on WorkspaceOverview, GroupedView, and CutView', async ({
		page
	}) => {
		await open(page, '/');
		await waitForRouteReady(page, page.getByTestId('space-cards'));
		await page.getByRole('radio', { name: 'Table' }).click();
		const homeScroller = page.locator('table').locator('..');
		await expect(homeScroller).toHaveAttribute('tabindex', '0');
		await expect(homeScroller).toHaveAttribute('role', 'region');
		await homeScroller.focus();
		await expect(homeScroller).toBeFocused();

		await open(page, '/s/marketing?view=grouped');
		await waitForRouteReady(page, page.getByTestId('group-table'));
		const groupScroller = page.getByTestId('group-table').locator('..');
		await expect(groupScroller).toHaveAttribute('tabindex', '0');
		await expect(groupScroller).toHaveAttribute('role', 'region');
		await groupScroller.focus();
		await expect(groupScroller).toBeFocused();

		await open(page, '/s/marketing?region=dach');
		await waitForRouteReady(page, page.getByTestId('cut-table'));
		const cutScroller = page.getByTestId('cut-table').locator('..');
		await expect(cutScroller).toHaveAttribute('tabindex', '0');
		await expect(cutScroller).toHaveAttribute('role', 'region');
		await cutScroller.focus();
		await expect(cutScroller).toBeFocused();
	});

	test('TopBar renders exactly one terminal aria-current="page" across routes', async ({
		page
	}) => {
		const routes: Array<{ path: string; ready: (p: Page) => Locator }> = [
			{ path: '/', ready: (p) => p.getByTestId('space-cards') },
			{ path: '/s/marketing', ready: (p) => p.getByTestId('subspace-row').first() },
			{ path: '/s/marketing?region=dach', ready: (p) => p.getByTestId('cut-table') },
			{ path: '/runs/run_8f2c41', ready: (p) => p.getByTestId('run-detail') },
			{ path: '/settings', ready: (p) => p.getByTestId('settings') },
			{ path: '/settings/members', ready: (p) => p.getByTestId('members') },
			{ path: '/waiting', ready: (p) => p.getByTestId('decision-question') },
			{ path: '/connect', ready: (p) => p.getByTestId('app-picker') }
		];

		for (const r of routes) {
			await open(page, r.path);
			await waitForRouteReady(page, r.ready(page));
			const nav = page.getByRole('navigation', { name: 'Breadcrumb' });
			await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
		}
	});

	test('WaitingView marks the active inbox row with aria-current="true"', async ({ page }) => {
		await open(page, '/waiting');
		await waitForRouteReady(page, page.getByTestId('decision-question'));
		const rows = page.getByTestId('inbox-row');
		await expect(page.locator('[data-testid="inbox-row"][aria-current="true"]')).toHaveCount(1);
		await expect(rows.first()).toHaveAttribute('aria-current', 'true');
		await rows.nth(1).click();
		await expect(rows.nth(1)).toHaveAttribute('aria-current', 'true');
		await expect(page.locator('[data-testid="inbox-row"][aria-current="true"]')).toHaveCount(1);
	});

	test('accessible: /waiting/questions and /waiting/questions/:key', async ({ page }) => {
		await open(page, '/waiting/questions');
		await audit(page, page.getByText(/QUESTIONS · \d+/));
		await page.locator('a[href^="/waiting/questions/"]').first().click();
		await audit(page, page.locator('table'));
	});

	test('accessible: /workflows/wf_reorder/edit (DSL 4.0 Studio)', async ({ page }) => {
		await open(page, '/workflows/wf_reorder/edit');
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		await audit(page, page.getByTestId('studio-workspace'));
	});
});
