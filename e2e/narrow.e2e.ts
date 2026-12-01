import { expect, test, type Locator, type Page } from '@playwright/test';
import { open, openNewSpace, waitForRouteReady } from './helpers';

async function expectNoHorizontalOverflow(page: Page, ready: Locator) {
	await waitForRouteReady(page, ready);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

const baselineRoutes: Array<{ path: string; ready: (p: Page) => Locator }> = [
	{ path: '/', ready: (p) => p.getByTestId('space-cards') },
	{ path: '/s/marketing', ready: (p) => p.getByTestId('subspace-row').first() },
	{ path: '/s/marketing?view=grouped', ready: (p) => p.getByTestId('group-table') },
	{ path: '/s/marketing?region=dach', ready: (p) => p.getByTestId('cut-table') },
	{ path: '/s/marketing/activity', ready: (p) => p.getByTestId('activity-table') },
	{ path: '/s/marketing/library/workflows', ready: (p) => p.getByTestId('library-table') },
	{ path: '/runs/run_8f2c41', ready: (p) => p.getByTestId('run-detail') },
	{ path: '/waiting', ready: (p) => p.getByTestId('decision-question') },
	{ path: '/new?space=sp_finance', ready: (p) => p.getByTestId('suggestion').first() },
	{ path: '/workflows/wf_reorder', ready: (p) => p.getByTestId('workflow-page') },
	{ path: '/settings', ready: (p) => p.getByTestId('api-key').first() },
	{ path: '/settings/members', ready: (p) => p.getByTestId('members') },
	{ path: '/connect', ready: (p) => p.getByTestId('app-picker') },
	{ path: '/connect?app=shopify_access_token', ready: (p) => p.getByTestId('new-connection') },
	{ path: '/connections/c_supplier', ready: (p) => p.getByTestId('used-by') },
	{ path: '/s/sales/library/records', ready: (p) => p.getByTestId('library-table') },
	{ path: '/activity', ready: (p) => p.getByTestId('activity-table') }
];

test.describe('Baseline', () => {
	test.use({ viewport: { width: 390, height: 844 } });

	for (const route of baselineRoutes) {
		test(`no sideways scrolling at 390 px: ${route.path}`, async ({ page }) => {
			await open(page, route.path);
			await expectNoHorizontalOverflow(page, route.ready(page));
		});
	}

	test('setup fits a phone too', async ({ page }) => {
		await open(page, '/welcome', 'fresh');
		await expectNoHorizontalOverflow(page, page.getByTestId('setup-primary'));
		await expect(page.getByTestId('setup-primary')).toBeInViewport();
	});
});

test.describe('M1–M4 targets', () => {
	test.describe('1024x768 desktop-narrow', () => {
		test.use({ viewport: { width: 1024, height: 768 } });

		test('SpaceCard RunChart stays inside 4-column card bounds at 1024x768', async ({ page }) => {
			await open(page, '/');
			await waitForRouteReady(page, page.getByTestId('space-cards'));
			const cards = page.getByTestId('space-card');
			const count = await cards.count();
			expect(count).toBeGreaterThan(0);
			for (let i = 0; i < count; i++) {
				const card = cards.nth(i);
				const chart = card.locator('svg');
				const cardBox = await card.boundingBox();
				const chartBox = await chart.boundingBox();
				expect(cardBox).not.toBeNull();
				expect(chartBox).not.toBeNull();
				expect(chartBox!.x).toBeGreaterThanOrEqual(cardBox!.x);
				expect(chartBox!.x + chartBox!.width).toBeLessThanOrEqual(
					cardBox!.x + cardBox!.width + 0.5
				);
			}
		});

		test('SpaceCard draws no run chart when there were no runs', async ({ page }) => {
			await open(page, '/');
			await waitForRouteReady(page, page.getByTestId('space-cards'));
			const dialog = await openNewSpace(page);
			await dialog.getByTestId('space-name').fill('Zero Runs');
			await dialog.getByTestId('create-space').click();
			await expect(page.getByTestId('space-heading')).toHaveText('Zero Runs');

			await page.goto('/');
			await waitForRouteReady(page, page.getByTestId('space-cards'));
			const card = page.locator('[data-testid="space-card"][data-space="Zero Runs"]');
			await expect(card).toBeVisible();
			await expect(card.locator('svg rect')).toHaveCount(0);
		});
	});

	test.describe('390x844 mobile layout and M1–M4 routes', () => {
		test.use({ viewport: { width: 390, height: 844 } });

		test('WaitingView choice cards stack in 1 column on 390x844', async ({ page }) => {
			await open(page, '/waiting');
			await waitForRouteReady(page, page.getByTestId('decision-question'));
			const options = page.getByTestId('option');
			expect(await options.count()).toBeGreaterThanOrEqual(2);
			const b0 = await options.nth(0).boundingBox();
			const b1 = await options.nth(1).boundingBox();
			expect(b0).not.toBeNull();
			expect(b1).not.toBeNull();
			expect(b1!.y).toBeGreaterThanOrEqual(b0!.y + b0!.height - 1);
			expect(Math.abs(b1!.x - b0!.x)).toBeLessThanOrEqual(2);
		});

		test('ActivityView runLabel is visible inside cell and clickable at 390x844', async ({
			page
		}) => {
			await open(page, '/activity');
			await waitForRouteReady(page, page.getByTestId('activity-table'));
			const row = page
				.getByTestId('run-row')
				.filter({ hasText: 'Split shipments when stock is short' })
				.first();
			const runLabel = row.getByTestId('run-label');
			await expect(runLabel).toBeVisible();
			const tdBox = await runLabel.locator('..').boundingBox();
			const labelBox = await runLabel.boundingBox();
			expect(tdBox).not.toBeNull();
			expect(labelBox).not.toBeNull();
			expect(labelBox!.x + labelBox!.width).toBeLessThanOrEqual(tdBox!.x + tdBox!.width + 1);
			await runLabel.click();
			await expect(page.getByTestId('label-filter')).toBeVisible();
		});

		test('EverythingInside shows Lives in path below 768px on workflows', async ({ page }) => {
			await open(page, '/s/operations');
			await waitForRouteReady(page, page.getByTestId('subspace-row').first());
			await page.getByRole('switch', { name: 'Everything inside' }).click();
			const inside = page.getByTestId('everything-inside');
			await expect(inside).toBeVisible();
			const workflowWhere = inside
				.getByTestId('workflow-row')
				.first()
				.locator('a + div')
				.filter({ hasText: /Operations|Inventory|Fulfilment|Returns/ });
			await expect(workflowWhere).toBeVisible();
		});

		test('WaitingView and RunDetailView scroll detail into view on mobile selection', async ({
			page
		}) => {
			await open(page, '/waiting');
			await waitForRouteReady(page, page.getByTestId('decision-question'));
			await page.getByTestId('inbox-row').nth(1).click();
			const question = page.getByTestId('decision-question');
			await expect(question).toBeInViewport();
			const qBox = await question.boundingBox();
			expect(qBox).not.toBeNull();
			expect(qBox!.y).toBeLessThan(400);

			await open(page, '/runs/run_8f2c41');
			await waitForRouteReady(page, page.getByTestId('run-detail'));
			await page.getByTestId('step').first().click();
			const stepHeading = page.getByTestId('step-detail').getByRole('heading', { level: 2 });
			await expect(stepHeading).toBeInViewport();
			const sBox = await stepHeading.boundingBox();
			expect(sBox).not.toBeNull();
			expect(sBox!.y).toBeLessThan(400);
		});

		test('390x844: /waiting/questions and /waiting/questions/:key', async ({ page }) => {
			await open(page, '/waiting/questions');
			await expectNoHorizontalOverflow(page, page.getByText(/QUESTIONS · \d+/));
			await page.locator('a[href^="/waiting/questions/"]').first().click();
			await expectNoHorizontalOverflow(page, page.locator('table'));
		});

		test('390x844: /workflows/wf_reorder/edit (non-placeholder)', async ({ page }) => {
			await open(page, '/workflows/wf_reorder/edit');
			await expect(page.getByTestId('placeholder')).toHaveCount(0);
			// A phone reads the workflow (steps and runs) instead of the editor.
			await expectNoHorizontalOverflow(page, page.getByTestId('studio-phone'));
			await expect(page.getByTestId('studio-phone-note')).toHaveText(
				'Editing needs a wider screen.'
			);
			await expect(page.getByTestId('studio-phone-step').first()).toBeVisible();
			await expect(page.getByTestId('studio-workspace')).toHaveCount(0);
		});

		test('390x844: 7-page /welcome P3, P6, and P7 fit without overflow', async ({ page }) => {
			await open(page, '/welcome', 'fresh');
			await expect(page.getByRole('progressbar', { name: 'Setup' })).toHaveAttribute(
				'aria-valuemax',
				'7'
			);
			await page.getByTestId('setup-primary').click();
			await page.getByRole('button', { name: 'Set up your workspace' }).click();
			await expectNoHorizontalOverflow(
				page,
				page.getByRole('heading', { name: 'Tell us about your company.' })
			);
			await expect(page.getByTestId('setup-primary')).toBeInViewport();

			await page.getByLabel('Company name').fill('Acme');
			await page.getByTestId('setup-primary').click();
			await page.getByTestId('structure-team_region').click();
			await page.getByRole('button', { name: 'Looks right' }).click();
			await expectNoHorizontalOverflow(
				page,
				page.getByRole('heading', { name: 'Invite your team.' })
			);
			await expect(page.getByTestId('setup-later')).toBeInViewport();

			await page.getByTestId('setup-later').click();
			await expectNoHorizontalOverflow(
				page,
				page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
			);
			await expect(page.getByTestId('setup-later')).toBeInViewport();
		});
	});
});

test('Activity on a phone: statuses are a list to pick from, and the table has no cut columns', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, '/activity');
	await expect(page.getByTestId('show-select')).toBeVisible();
	await expect(page.getByTestId('show-filter')).toBeHidden();
	const region = page.getByRole('region', { name: 'Activity' });
	const overflow = await region.evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(overflow).toBeLessThanOrEqual(1);
	await page.getByTestId('show-select').selectOption('failed');
	await expect(page).toHaveURL(/show=failed/);
});
