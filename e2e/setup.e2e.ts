import { expect, test } from '@playwright/test';
import {
	interceptApiStatus,
	number,
	open,
	reload,
	sim,
	topicsHeld,
	waitForRouteReady
} from './helpers';

test.describe('Baseline', () => {
	test('setup → fresh home → first workflow', async ({ page }) => {
		await open(page, '/', 'fresh');
		await expect(page).toHaveURL(/\/welcome/);

		// Page 1: what Runtara is, and what they want help with.
		await waitForRouteReady(page, page.getByTestId('area-documents'));
		await expect(
			page.getByRole('heading', { name: 'Runtara is your proactive workforce assistant.' })
		).toBeVisible();
		await page.getByTestId('area-documents').click();
		await page.getByTestId('area-other').click();
		await expect(page.getByText('What should Runtara take care of?')).toBeVisible();
		await page.getByTestId('something-else').fill("Chase customers who haven't paid after 30 days");
		await page.getByTestId('setup-primary').click();

		// Page 2: what you can count on.
		await expect(page.getByRole('heading', { name: 'What you can count on.' })).toBeVisible();
		await expect(page.getByText('Workflows ask a person when a decision is needed.')).toBeVisible();
		await page.getByRole('button', { name: 'Set up your workspace' }).click();

		// Page 3: company name and description.
		await expect(page.getByRole('heading', { name: 'Tell us about your company.' })).toBeVisible();
		await expect(page.getByText('What does your company do?')).toBeVisible();
		await page.getByTestId('company-name').fill('Nordic Gear');
		await expect(page.getByText('What does Nordic Gear do?')).toBeVisible();
		await page
			.getByTestId('company-description')
			.fill('We sell outdoor gear online and in 12 stores.');
		await page.getByTestId('setup-primary').click();

		// Page 4 → 5: by team, then edit the suggestion.
		await expect(page.getByRole('heading', { name: 'How is your work organised?' })).toBeVisible();
		await page.getByTestId('structure-team').click();
		await expect(page.getByRole('heading', { name: "Here's a starting point" })).toBeVisible();
		await expect(page.getByTestId('chip')).toHaveText([
			/^Marketing/,
			/^Sales/,
			/^Operations/,
			/^Finance/,
			/^Support/
		]);
		await page.getByRole('button', { name: 'Remove Support' }).click();
		await page.getByTestId('add-function').fill('Partnerships');
		await page.getByTestId('add-function').press('Enter');
		await page.getByRole('button', { name: 'Looks right' }).click();

		// Page 6: invite your team with Works in.
		await expect(page.getByRole('heading', { name: 'Invite your team.' })).toBeVisible();
		await page.getByTestId('setup-invite-emails').fill('mia@nordic.example, jonas@nordic.example');
		await page.getByTestId('setup-invite-role').selectOption('member');
		await page.getByTestId('setup-invite-space').selectOption({ label: 'Finance' });
		await expect(page.getByTestId('setup-invite-add')).toHaveText('Add 2');
		await page.getByTestId('setup-invite-add').click();
		await expect(page.getByTestId('ready-to-send')).toContainText('READY TO SEND · 2');
		await expect(page.getByTestId('setup-invite-row')).toHaveCount(2);
		await expect(page.getByTestId('setup-invite-row').first()).toContainText('Member · Finance');
		await expect(page.getByTestId('setup-primary')).toHaveText('Next · 2 invitations');
		await page.getByTestId('setup-primary').click();

		// Page 7: the AI tool and deferred invite banner.
		await expect(
			page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
		).toBeVisible();
		await expect(page.getByTestId('setup-invite-banner')).toHaveText(
			'Your 2 invitations go out when you leave this page.'
		);
		await expect(page.getByTestId('setup-primary')).toHaveText('Pick a tool');
		await expect(page.getByTestId('setup-primary')).toBeDisabled();
		await page.getByTestId('tool-claude').click();
		await expect(page.getByTestId('tool-status')).toHaveText(
			'Waiting for the first request from Claude…'
		);
		await expect(page.getByTestId('mcp-address')).toHaveText('https://acme.runtara.com/mcp');
		await expect(page.getByTestId('setup-primary')).toHaveText("I've connected Claude");
		await expect(page.getByTestId('setup-primary')).toBeDisabled();
		await expect.poll(() => topicsHeld(page)).toContain('onboarding:ai-tool');
		await sim(page, 'mcpRequest');
		await expect(page.getByTestId('tool-status')).toHaveText(
			'Claude is connected. Its first request just arrived.'
		);
		await expect(page.getByTestId('setup-primary')).toBeEnabled();
		await expect.poll(() => topicsHeld(page)).not.toContain('onboarding:ai-tool');
		await page.getByTestId('setup-primary').click();

		// Fresh home: the same page as busy, simply empty.
		await expect(page).toHaveURL('/');
		await expect(page.getByTestId('space-heading')).toHaveText('Nordic Gear');
		await expect(page.getByTestId('space-line')).toHaveText('5 spaces · 0 workflows');
		for (const id of ['n-runs', 'n-handoffs', 'n-waiting', 'n-failing'])
			expect(await number(page, id)).toBe(0);
		// Zero is never coloured.
		await expect(page.getByTestId('n-failing').locator('[data-value]')).toHaveClass(/text-ink/);
		await expect(page.getByTestId('space-card')).toHaveCount(5);
		await expect(page.getByTestId('space-card').first().getByTestId('card-status')).toHaveText(
			'Nothing here yet'
		);
		await expect(page.getByTestId('gs-first_workflow')).toHaveAttribute('data-state', 'open');
		await expect(page.getByTestId('gs-decide_next')).toHaveCount(0);
		await expect(page.getByTestId('gs-ai_tool')).toContainText('Connected to Claude');
		await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-invite')).toContainText(
			'2 invitations sent · mia@nordic.example, jonas@nordic.example'
		);

		// First workflow: from Getting started, in Finance, from the suggestion.
		await page.getByTestId('gs-first_workflow').getByRole('link', { name: 'Start' }).click();
		await expect(page.getByRole('heading', { name: 'New workflow' })).toBeVisible();
		await page.getByTestId('lives-in').selectOption({ label: 'Finance' });
		await expect(page.getByTestId('suggestion')).toHaveText([/Read invoices that arrive by email/]);
		await page.getByTestId('suggestion').first().click();
		await expect(page.getByRole('heading', { name: 'Here is its inbox.' })).toBeVisible();
		await expect(page.getByTestId('start-value')).toHaveText('acme-orders@in.runtara.com');
		await expect(page.getByTestId('listening')).toHaveText('Waiting for the first message');

		// The first payload arrives (live) and advances to Received.
		await expect.poll(() => topicsHeld(page)).toContainEqual(expect.stringMatching(/^start:/));
		await sim(page, 'firstPayload');
		await expect(page.getByTestId('received')).toHaveText('Received');
		await expect(
			page.getByText('Read invoices that arrive by email starts with exactly this data')
		).toBeVisible();
		await expect(page.getByTestId('payload')).toContainText('Invoice NL-2026-1187');
		await page.getByTestId('save-later').click();

		// It lives in Finance, with no steps yet; Activity shows the sample.
		await expect(page).toHaveURL('/s/finance');
		await expect(page.getByTestId('workflow-row')).toHaveText([
			/Read invoices that arrive by email.*No steps yet/
		]);
		await page.getByRole('link', { name: 'Activity' }).click();
		await expect(page.getByTestId('run-row')).toHaveCount(1);
		await expect(page.getByTestId('run-row')).toContainText('Sample received');

		// Getting started checks it off; the space shows one run and one workflow.
		await page.goto('/');
		await expect(page.getByTestId('gs-first_workflow')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-decide_next')).toHaveAttribute('data-state', 'open');
		await expect(
			page.locator('[data-testid="space-card"][data-space="Finance"] [data-testid="card-counts"]')
		).toHaveText('1 run · 1 workflow');
	});

	test('Start clean skips Page 5, omits Works in on Page 6, and lists workflows directly', async ({
		page
	}) => {
		await open(page, '/welcome', 'fresh');
		await page.getByTestId('setup-primary').click();
		await page.getByRole('button', { name: 'Set up your workspace' }).click();
		await page.getByTestId('company-name').fill('Nordic Clean');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-clean').click();

		// Page 5 is skipped; Page 6 opens directly without Works in.
		await expect(page.getByRole('heading', { name: 'Invite your team.' })).toBeVisible();
		await expect(page.getByTestId('setup-invite-space')).toHaveCount(0);
		await expect(page.getByTestId('setup-invite-note')).not.toContainText(
			'Works in is where they start'
		);
		await page.getByTestId('setup-later').click();

		await expect(
			page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
		).toBeVisible();
		await page.getByTestId('setup-later').click();

		await expect(page).toHaveURL('/');
		await expect(page.getByTestId('space-heading')).toHaveText('Nordic Clean');
		await expect(page.getByTestId('space-line')).toHaveText('0 workflows');
		await expect(page.getByRole('heading', { name: 'Spaces' })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Workflows' })).toBeVisible();
		await expect(page.getByText('No workflows in Nordic Clean yet.')).toBeVisible();
	});

	test('layout geometry: 7 progress bars, 2-line heading reservation, and sticky mobile actions', async ({
		page
	}) => {
		await open(page, '/welcome', 'fresh');
		const bar = page.getByRole('progressbar', { name: 'Setup' });
		await waitForRouteReady(page, bar);
		await expect(bar).toHaveAttribute('aria-valuemax', '7');
		await expect(bar.locator('span')).toHaveCount(7);

		const measureContentY = async (expectedPage: number) => {
			await expect(bar).toHaveAttribute('aria-valuenow', String(expectedPage));
			await expect(page.getByTestId('setup-page')).toHaveAttribute(
				'data-page',
				String(expectedPage)
			);
			const box = await page.locator('[data-testid="setup-page"] > p').first().boundingBox();
			if (!box) throw new Error(`Missing supporting paragraph on page ${expectedPage}`);
			return box.y;
		};

		const y1 = await measureContentY(1);
		await page.getByTestId('setup-primary').click();

		const y2 = await measureContentY(2);
		expect(Math.abs(y2 - y1)).toBeLessThanOrEqual(1.5);
		await page.getByTestId('setup-primary').click();

		const y3 = await measureContentY(3);
		expect(Math.abs(y3 - y1)).toBeLessThanOrEqual(1.5);
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();

		const y4 = await measureContentY(4);
		expect(Math.abs(y4 - y1)).toBeLessThanOrEqual(1.5);
		await page.getByTestId('structure-team').click();

		const y5 = await measureContentY(5);
		expect(Math.abs(y5 - y1)).toBeLessThanOrEqual(1.5);
		await page.getByRole('button', { name: 'Looks right' }).click();

		const y6 = await measureContentY(6);
		expect(Math.abs(y6 - y1)).toBeLessThanOrEqual(1.5);

		// Sticky bottom action bar remains inside mobile viewport on Page 6 and Page 1.
		await page.setViewportSize({ width: 390, height: 844 });
		await page.getByTestId('setup-invite-emails').fill('a@acme.example, b@acme.example');
		await page.getByTestId('setup-invite-add').click();
		const p6BtnBox = await page.getByTestId('setup-primary').boundingBox();
		expect(p6BtnBox).not.toBeNull();
		expect(p6BtnBox!.y + p6BtnBox!.height).toBeLessThanOrEqual(844);

		await page.setViewportSize({ width: 1360, height: 900 });
		await page.getByTestId('setup-later').click();
		const y7 = await measureContentY(7);
		expect(Math.abs(y7 - y1)).toBeLessThanOrEqual(1.5);

		await open(page, '/welcome', 'fresh');
		await page.setViewportSize({ width: 390, height: 844 });
		await waitForRouteReady(page, page.getByTestId('area-other'));
		await page.getByTestId('area-other').click();
		const p1BtnBox = await page.getByTestId('setup-primary').boundingBox();
		expect(p1BtnBox).not.toBeNull();
		expect(p1BtnBox!.y + p1BtnBox!.height).toBeLessThanOrEqual(844);
	});

	test('Back navigation and reload persistence preserve choices across Pages 1–7', async ({
		page
	}) => {
		await open(page, '/welcome', 'fresh');
		await page.getByTestId('area-orders').click();
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('company-name').fill('Velo GmbH');
		await page.getByTestId('company-description').fill('B2B cycles.');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-team_region').click();
		await expect(page.getByTestId('suggestion-note')).toHaveText(
			'You can look at Finance in DACH, or all of DACH.'
		);
		await page.getByRole('button', { name: 'Looks right' }).click();
		await page.getByTestId('setup-invite-emails').fill('ops@velo.example');
		await page.getByTestId('setup-invite-add').click();
		await page.getByTestId('setup-primary').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '7');

		await reload(page);
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '7');
		await expect(page.getByTestId('setup-invite-banner')).toHaveText(
			'Your invitation goes out when you leave this page.'
		);

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '6');
		await expect(page.getByTestId('ready-to-send')).toContainText('ops@velo.example');

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '5');

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '4');

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '3');
		await expect(page.getByTestId('company-name')).toHaveValue('Velo GmbH');
		await expect(page.getByTestId('company-description')).toHaveValue('B2B cycles.');

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '2');

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '1');
		await expect(page.getByTestId('area-orders')).toHaveAttribute('aria-checked', 'true');
	});

	test('Page 6 supports multi-batch roles and spaces and removing an invitation', async ({
		page
	}) => {
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-team').click();
		await page.getByRole('button', { name: 'Looks right' }).click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '6');

		await page.getByTestId('setup-invite-emails').fill('a@acme.example\nb@acme.example');
		await page.getByTestId('setup-invite-role').selectOption('viewer');
		await page.getByTestId('setup-invite-space').selectOption({ label: 'Operations' });
		await expect(page.getByTestId('setup-invite-add')).toHaveText('Add 2');
		await page.getByTestId('setup-invite-add').click();
		await expect(page.getByTestId('ready-to-send')).toContainText('READY TO SEND · 2');

		await page.getByTestId('setup-invite-emails').fill('c@acme.example');
		await page.getByTestId('setup-invite-role').selectOption('admin');
		await page.getByTestId('setup-invite-space').selectOption('');
		await expect(page.getByTestId('setup-invite-add')).toHaveText('Add');
		await page.getByTestId('setup-invite-add').click();

		await expect(page.getByTestId('ready-to-send')).toContainText('READY TO SEND · 3');
		await expect(page.getByTestId('setup-invite-row')).toHaveCount(3);
		await expect(
			page.getByTestId('setup-invite-row').filter({ hasText: 'a@acme.example' })
		).toContainText('Viewer · Operations');
		await expect(
			page.getByTestId('setup-invite-row').filter({ hasText: 'c@acme.example' })
		).toContainText('Admin · Whole company');

		await page.getByRole('button', { name: 'Remove b@acme.example' }).click();
		await expect(page.getByTestId('ready-to-send')).toContainText('READY TO SEND · 2');
		await expect(page.getByTestId('setup-primary')).toHaveText('Next · 2 invitations');
	});

	test('reopening /welcome?page=7&back=/settings returns to ?back and preserves Settings › Team invites', async ({
		page
	}) => {
		await open(page, '/settings', 'acme');
		await page.getByRole('link', { name: 'Connect another' }).click();
		await expect(page).toHaveURL(/\/welcome\?page=7&back=(%2F|\/)settings/);
		await expect(page.getByTestId('setup-invite-banner')).toHaveCount(0);
		await page.getByRole('link', { name: 'Back' }).click();
		await expect(page).toHaveURL('/settings');

		// Also verify fresh setup invites persist into /settings/members with Works in.
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Nordic Gear');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-team').click();
		await page.getByRole('button', { name: 'Looks right' }).click();
		await page.getByTestId('setup-invite-emails').fill('mia@nordic.example');
		await page.getByTestId('setup-invite-space').selectOption({ label: 'Finance' });
		await page.getByTestId('setup-invite-add').click();
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('setup-later').click();
		await expect(page).toHaveURL('/');

		await page.goto('/settings/members');
		await expect(
			page.getByTestId('invitation').filter({ hasText: 'mia@nordic.example' })
		).toContainText('Member · Finance');
	});

	test('Page 3 empty or whitespace company name disables Next and 422 invalid_name shows alert', async ({
		page
	}) => {
		await open(page, '/welcome?page=3', 'fresh');
		await expect(page.getByTestId('setup-primary')).toBeDisabled();
		await expect(page.getByTestId('setup-primary')).toHaveText('Name your company');
		await expect(page.getByText('What does your company do?')).toBeVisible();

		await page.getByTestId('company-name').fill('   ');
		await expect(page.getByTestId('setup-primary')).toBeDisabled();
		await expect(page.getByTestId('setup-primary')).toHaveText('Name your company');

		await page.getByTestId('company-name').fill('Acme');
		await expect(page.getByTestId('setup-primary')).toBeEnabled();
		await expect(page.getByTestId('setup-primary')).toHaveText('Next');
		await interceptApiStatus(
			page,
			'/api/onboarding/setup',
			422,
			{ success: false, error: 'invalid_name', message: 'Give your company a name.' },
			'PATCH'
		);
		await page.getByTestId('setup-primary').click();
		await expect(page.getByRole('alert')).toHaveText('Give your company a name.');
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '3');
	});

	test('Page 5 duplicate space name error and empty dimensions disable Looks right', async ({
		page
	}) => {
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-team').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '5');

		await page.getByTestId('add-function').fill('marketing');
		await page.getByTestId('add-function').press('Enter');
		await expect(page.getByRole('alert')).toHaveText(
			'There is already a space called marketing here.'
		);

		for (const label of ['Marketing', 'Sales', 'Operations', 'Finance', 'Support']) {
			await page.getByRole('button', { name: `Remove ${label}` }).click();
		}
		await expect(page.getByTestId('chip')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Looks right' })).toBeDisabled();
	});

	test('Page 6 empty list disables primary CTA, invalid and duplicate emails stay in box, and Later clears invites', async ({
		page
	}) => {
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-team').click();
		await page.getByRole('button', { name: 'Looks right' }).click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '6');

		await expect(page.getByTestId('setup-primary')).toBeDisabled();
		await expect(page.getByTestId('setup-primary')).toHaveText('Add someone first');

		await page.getByTestId('setup-invite-emails').fill('bad-addr, mia@acme.test, mia@acme.test');
		await page.getByTestId('setup-invite-add').click();

		await expect(page.getByTestId('ready-to-send')).toContainText('READY TO SEND · 1');
		await expect(page.getByTestId('setup-invite-row')).toContainText('mia@acme.test');
		await expect(page.getByRole('alert')).toContainText('bad-addr is not an email address.');
		await expect(page.getByRole('alert')).toContainText('mia@acme.test is already on the list.');
		await expect(page.getByTestId('setup-invite-emails')).toHaveValue('bad-addr, mia@acme.test');

		await page.getByTestId('setup-later').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '7');
		await expect(page.getByTestId('setup-invite-banner')).toHaveCount(0);

		await page.getByTestId('setup-back').click();
		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '6');
		await expect(page.getByTestId('ready-to-send')).toHaveCount(0);
	});

	test('Page 7 with !enabled(mcp) hides Pick a tool, shows disabled copy, keeps Later & Back, and sends invites', async ({
		page
	}) => {
		await interceptApiStatus(
			page,
			'/api/runtime/entitlements',
			200,
			{
				tenantId: 'acme',
				pricingTier: 'free',
				features: { database: true, api: true, mcp: false },
				agents: [],
				limits: {}
			},
			'GET'
		);
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-clean').click();

		await page.getByTestId('setup-invite-emails').fill('teammate@acme.example');
		await page.getByTestId('setup-invite-add').click();
		await page.getByTestId('setup-primary').click();

		await expect(page.getByTestId('setup-page')).toHaveAttribute('data-page', '7');
		await expect(page.getByTestId('mcp-disabled')).toHaveText(
			'MCP is not enabled for this workspace.'
		);
		await expect(page.getByTestId('setup-invite-banner')).toHaveText(
			'Your invitation goes out when you leave this page.'
		);
		await expect(page.getByTestId('setup-primary')).toHaveCount(0);
		await expect(page.getByTestId('setup-later')).toBeEnabled();
		await expect(page.getByTestId('setup-back')).toBeEnabled();

		await page.getByTestId('setup-later').click();
		await expect(page).toHaveURL('/');
		await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-invite')).toContainText(
			'1 invitation sent · teammate@acme.example'
		);
		await expect(page.getByTestId('gs-ai_tool')).toHaveCount(0);
	});

	test('Page 7 failed or skipped invite send on finish does not block landing and shows warning notice', async ({
		page
	}) => {
		await open(page, '/welcome?page=3', 'fresh');
		await page.getByTestId('company-name').fill('Acme');
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('structure-clean').click();

		await page
			.getByTestId('setup-invite-emails')
			.fill('good@acme.example, lena.fischer@acme.example');
		await page.getByTestId('setup-invite-add').click();
		await page.getByTestId('setup-primary').click();
		await page.getByTestId('setup-later').click();

		await expect(page).toHaveURL('/');
		await expect(page.getByTestId('notice')).toContainText('1 invitation could not be sent.');
		await expect(page.getByTestId('notice')).toContainText(
			'Check Settings › Your team: lena.fischer@acme.example'
		);
		await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-invite')).toContainText(
			'1 invitation sent · good@acme.example'
		);
	});

	test('?back=//evil.com and ?back=https://evil.com open redirects are rejected to /', async ({
		page
	}) => {
		await open(page, '/welcome?page=7&back=//evil.com', 'acme');
		await page.getByTestId('setup-later').click();
		await expect(page).toHaveURL('/');

		await open(page, '/welcome?page=7&back=https://evil.com/phish', 'acme');
		await page.getByTestId('setup-later').click();
		await expect(page).toHaveURL('/');
	});
});
