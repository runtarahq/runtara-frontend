import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	interceptApiStatus,
	number,
	open,
	reload,
	sim,
	topicsHeld,
	waitForRouteReady
} from './helpers';

async function auditWcag(page: Page, ready: Locator, includeSelector?: string): Promise<void> {
	await waitForRouteReady(page, ready);
	let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
	if (includeSelector) {
		builder = builder.include(includeSelector);
	}
	const result = await builder.analyze();
	const problems = result.violations.map(
		(v) =>
			`${v.id}: ${v.help} (${v.nodes
				.map((n) => n.target.join(' '))
				.slice(0, 3)
				.join(', ')})`
	);
	expect(problems).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page, ready: Locator): Promise<void> {
	await waitForRouteReady(page, ready);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
}

async function expectRunChartsContained(page: Page): Promise<void> {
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
		expect(chartBox!.x + chartBox!.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width + 0.5);
	}
}

async function completeFreshOnboarding(
	page: Page,
	opts: {
		companyName: string;
		companyDescription: string;
		structure: 'team' | 'region' | 'team_region' | 'client' | 'clean';
		inviteEmails: string;
		inviteSpaceLabel?: string;
		connectClaude?: boolean;
	}
): Promise<void> {
	await open(page, '/', 'fresh');
	await expect(page).toHaveURL(/\/welcome/);
	await expect(page.getByRole('progressbar', { name: 'Setup' })).toHaveAttribute(
		'aria-valuemax',
		'7'
	);

	// Page 1: areas
	await page.getByTestId('area-documents').click();
	await page.getByTestId('setup-primary').click();

	// Page 2: promises
	await expect(page.getByRole('heading', { name: 'What you can count on.' })).toBeVisible();
	await page.getByRole('button', { name: 'Set up your workspace' }).click();

	// Page 3: company name & description
	await expect(page.getByRole('heading', { name: 'Tell us about your company.' })).toBeVisible();
	await page.getByTestId('company-name').fill(opts.companyName);
	await page.getByTestId('company-description').fill(opts.companyDescription);
	await page.getByTestId('setup-primary').click();

	// Page 4 -> Page 5: organisation structure & spaces
	await expect(page.getByRole('heading', { name: 'How is your work organised?' })).toBeVisible();
	await page.getByTestId(`structure-${opts.structure}`).click();
	if (opts.structure !== 'clean') {
		await expect(page.getByRole('heading', { name: "Here's a starting point" })).toBeVisible();
		await page.getByRole('button', { name: 'Looks right' }).click();
	}

	// Page 6: team invitations with Works in
	await expect(page.getByRole('heading', { name: 'Invite your team.' })).toBeVisible();
	await page.getByTestId('setup-invite-emails').fill(opts.inviteEmails);
	if (opts.inviteSpaceLabel && opts.structure !== 'clean') {
		await page.getByTestId('setup-invite-space').selectOption({ label: opts.inviteSpaceLabel });
	}
	await page.getByTestId('setup-invite-add').click();
	await expect(page.getByTestId('ready-to-send')).toBeVisible();
	await page.getByTestId('setup-primary').click();

	// Page 7: connect AI tool or skip
	await expect(
		page.getByRole('heading', { name: 'Connect your favourite AI tool.' })
	).toBeVisible();
	if (opts.connectClaude) {
		await page.getByTestId('tool-claude').click();
		await expect.poll(() => topicsHeld(page)).toContain('onboarding:ai-tool');
		await sim(page, 'mcpRequest');
		await expect(page.getByTestId('setup-primary')).toBeEnabled();
		await page.getByTestId('setup-primary').click();
	} else {
		await page.getByTestId('setup-later').click();
	}
	await expect(page).toHaveURL('/');
}

test.describe('Tier 3 — Cross-Feature Pairwise Coverage', () => {
	test('T3-01 (F05 × F06 × F07): 7-page onboarding -> workspace home & Getting Started -> /settings & /settings/members', async ({
		page
	}) => {
		await completeFreshOnboarding(page, {
			companyName: 'Nordic Gear GmbH',
			companyDescription: 'We equip alpine teams across Europe.',
			structure: 'team_region',
			inviteEmails: 'maya@nordic.test, liam@nordic.test',
			inviteSpaceLabel: 'Operations'
		});

		await expect(page.getByTestId('space-heading')).toHaveText('Nordic Gear GmbH');
		await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-invite')).toContainText('2 invitations sent');
		await expect(page.getByTestId('gs-invite')).toContainText('maya@nordic.test');
		await expect(page.locator('[data-testid="space-card"][data-space="Marketing"]')).toBeVisible();
		await expect(page.locator('[data-testid="space-card"][data-space="Operations"]')).toBeVisible();
		await page.goto('/?view=grouped');
		await expect(page.locator('[data-testid="group-row"][data-label="DACH"]')).toBeVisible();

		await page.goto('/settings');
		await waitForRouteReady(page, page.getByTestId('settings'));
		await expect(page.getByTestId('workspace-name')).toHaveValue('Nordic Gear GmbH');
		await expect(page.getByTestId('workspace-description')).toHaveValue(
			'We equip alpine teams across Europe.'
		);

		await page.getByTestId('open-team').click();
		await expect(page).toHaveURL('/settings/members');
		await expect(page.getByTestId('team-line')).toContainText('2 invitations waiting');
		await expect(
			page.getByTestId('invitation').filter({ hasText: 'maya@nordic.test' })
		).toContainText('Operations');
		await expect(
			page.getByTestId('invitation').filter({ hasText: 'liam@nordic.test' })
		).toContainText('Operations');
	});

	test('T3-02 (F08 × F09 × F13 × F11): cut view -> New workflow (&cut=) -> sample -> Cut Library & Activity -> × preserves tab', async ({
		page
	}) => {
		await open(page, '/s/marketing?region=dach');
		await expect(page.getByTestId('space-heading')).toHaveText('Marketing · DACH');
		await expect(page.getByTestId('cut-row')).toHaveCount(3);

		await page.getByRole('link', { name: 'New workflow here' }).click();
		await expect(page).toHaveURL('/new?space=sp_marketing&cut=sp_dach');
		await expect(page.getByTestId('lives-in')).toHaveValue('sp_marketing');
		await expect(page.getByText('· tagged DACH')).toBeVisible();

		await page.getByTestId('source-request').click();
		await expect(page.getByTestId('start-value')).toBeVisible();
		await page.getByTestId('send-sample').click();
		await expect(page.getByTestId('received')).toHaveText('Received');
		await page.getByTestId('workflow-name').fill('DACH Partner Sync');
		await page.getByTestId('save-later').click();

		await page.goto('/s/marketing?region=dach');
		await expect(page.getByTestId('cut-row')).toHaveCount(4);
		await expect(
			page.locator('[data-testid="cut-row"][data-name="DACH Partner Sync"]')
		).toBeVisible();

		// Cut Library -> × preserves Library tab
		await page.getByRole('link', { name: 'Library', exact: true }).click();
		await expect(page).toHaveURL('/s/marketing/library/workflows?region=dach');
		await expect(page.getByTestId('library-row')).toHaveCount(4);
		await page.getByRole('link', { name: 'Step out of DACH' }).click();
		await expect(page).toHaveURL('/s/marketing/library/workflows');
		await expect(page.getByTestId('library-table')).toBeVisible();

		// Cut Activity -> × preserves Activity tab
		await page.goto('/s/marketing?region=dach');
		await page.getByRole('link', { name: 'Activity', exact: true }).click();
		await expect(page).toHaveURL('/s/marketing/activity?region=dach');
		await expect(page.getByText('Every run tagged Marketing and DACH.')).toBeVisible();
		await page.getByRole('link', { name: 'Step out of DACH' }).click();
		await expect(page).toHaveURL('/s/marketing/activity');
		await expect(page.getByTestId('activity-table')).toBeVisible();
	});

	test('T3-03 (F11 × F08 × F19): a new space inside Marketing -> live space & rollup updates', async ({
		page
	}) => {
		await open(page, '/s/marketing');
		await waitForRouteReady(page, page.getByTestId('subspace-row').first());
		await expect.poll(() => topicsHeld(page)).toContain('rollup:sp_marketing');
		await expect.poll(() => topicsHeld(page)).toContain('contents:sp_marketing');
		await expect(page.getByTestId('space-line')).toContainText('3 spaces');

		// Another tab makes a space inside Marketing: this one shows it without a reload.
		await page.evaluate(async () => {
			const res = await fetch('/api/runtime/spaces', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: 'Events', parentId: 'sp_marketing' })
			});
			if (!res.ok) throw new Error(`Create space failed: ${res.status}`);
		});
		await expect(page.getByTestId('subspace-row').filter({ hasText: 'Events' })).toBeVisible();
		await expect(page.getByTestId('space-line')).toContainText('4 spaces');

		// Live rollup & contents update on Marketing when a Marketing workflow fails
		await page.goto('/s/marketing');
		await waitForRouteReady(page, page.getByTestId('subspace-row').first());
		await expect.poll(() => topicsHeld(page)).toContain('activity:sp_marketing');
		const wfId = await sim(page, 'workflowId', 'Route new leads to Sales');
		const runId = await sim(page, 'newRun', wfId);
		await sim(page, 'failStep', runId);
		await expect(
			page.getByTestId('attention-item').filter({ hasText: 'Route new leads to Sales' })
		).toBeVisible();
	});

	test('T3-04 (F15/F16 × F17): By-question Edit the question navigates to DSL 4.0 Studio with ?step=', async ({
		page
	}) => {
		await open(page, '/waiting/questions');
		await waitForRouteReady(page, page.getByTestId('questions-list'));
		await page
			.getByTestId('question-row')
			.filter({ hasText: 'Ship order … in two parts?' })
			.click();
		await expect(page).toHaveURL(/\/waiting\/questions\/wf_.*ask_split/);

		await page.getByTestId('edit-question').click();
		await expect(page).toHaveURL(/\/workflows\/wf_[\w]+\/edit\?step=ask_split/);
		await waitForRouteReady(page, page.getByTestId('studio-workspace'));
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		await expect(page.getByTestId('studio-canvas')).toBeVisible();
	});

	test('T3-05 (F09 × F12): /new App -> Connect (?space=&return=) -> back to pending start -> sample -> Open in the editor', async ({
		page
	}) => {
		await open(page, '/new?space=sp_operations');
		await page.getByTestId('source-app').click();
		// Which app is asked first.
		await page.getByTestId('app-choice').selectOption('Stripe');
		await page.getByTestId('app-go').click();
		await expect(page.getByTestId('start-value')).toContainText('Stripe');

		await page.getByTestId('connect-app-start').click();
		await expect(page).toHaveURL(/\/connect\?.*space=sp_operations.*return=/);
		await expect(page.getByTestId('back-return')).toHaveText('Back to workflow');

		await page.getByTestId('connection-title').fill('Operations Stripe');
		await page.getByTestId('field-api_key').fill('sk_test_operations_123');
		await page.getByTestId('save-connection').click();
		await expect(page).toHaveURL(/\/new\?.*start=st_/);
		await expect(page.getByTestId('notice')).toContainText('Operations Stripe is connected');
		await page.getByTestId('send-sample').click();
		await expect(page.getByTestId('received')).toHaveText('Received');

		await page.getByTestId('workflow-name').fill('Stripe Refund Watcher');
		await page.getByTestId('open-editor').click();
		await expect(page).toHaveURL(/\/workflows\/wf_[\w]+\/edit$/);
		await waitForRouteReady(page, page.getByTestId('studio-workspace'));
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		await expect(page.getByTestId('studio-canvas')).toBeVisible();
		await expect(page.getByTestId('studio-node-start')).toBeVisible();
	});

	test('T3-06 (F13 × F14 × F15 × F19): Activity Waiting + newDecision SSE -> Run Detail -> /waiting?d= answer updates Activity & Run Detail live', async ({
		page
	}) => {
		await open(page, '/activity');
		await waitForRouteReady(page, page.getByTestId('activity-table'));
		await expect.poll(() => topicsHeld(page)).toContain('activity:sp_top');

		await page.getByRole('radio', { name: 'Waiting' }).click();
		const decisionId = await sim(page, 'newDecision', {
			question: 'Approve urgent courier €95?'
		});

		const liveRow = page.getByTestId('run-row').filter({ hasText: 'Approve expenses' }).first();
		await expect(liveRow).toHaveAttribute('data-status', 'suspended');
		const runId = await liveRow.getAttribute('data-run');
		expect(runId).toBeTruthy();

		await page.goto(`/runs/${runId}`);
		await expect(page.getByTestId('run-status')).toHaveText('Waiting');
		await expect.poll(() => topicsHeld(page)).toContain(`run:${runId}`);

		await page.getByTestId('answer').click();
		await expect(page).toHaveURL(new RegExp(`/waiting\\?d=${decisionId}`));
		await expect(page.getByTestId('decision-question')).toHaveText('Approve urgent courier €95?');
		await page.getByTestId('send-answer').click();
		await expect(page.getByTestId('answered')).toBeVisible();

		await page.goto(`/runs/${runId}`);
		await expect(page.getByTestId('run-status')).toHaveText(/Running|Finished/);
		await page.goto('/activity?show=suspended');
		await expect(page.locator(`[data-testid="run-row"][data-run="${runId}"]`)).toHaveCount(0);
	});

	test('T3-07 (F04 × F06 × F14 × F16): viewer hides editing/Answer it/Edit the question; empty permissions: {} restores controls', async ({
		page
	}) => {
		await open(page, '/');
		await sim(page, 'newDecision', { question: 'Viewer gate check?' });
		await sim(page, 'setPermissions', 'viewer');
		await reload(page);

		// Settings read-only
		await page.goto('/settings');
		await expect(page.getByText('You can see these settings but not change them.')).toBeVisible();
		await expect(page.getByTestId('workspace-name')).toBeDisabled();
		await expect(page.getByTestId('make-key')).toHaveCount(0);

		// Run detail hides Retry and Answer it
		await page.goto('/runs/run_8f2c41');
		await expect(page.getByTestId('retry')).toHaveCount(0);
		await page.goto('/activity?show=suspended');
		const waitingRunId = await page.getByTestId('run-row').first().getAttribute('data-run');
		expect(waitingRunId).toBeTruthy();
		await page.goto(`/runs/${waitingRunId}`);
		await expect(page.getByTestId('run-status')).toHaveText('Waiting');
		await expect(page.getByTestId('answer')).toHaveCount(0);

		// By question hides Edit the question, Answer buttons, and checkboxes
		await page.goto('/waiting/questions');
		await page.getByTestId('question-row').first().click();
		await expect(page.getByTestId('edit-question')).toHaveCount(0);
		await expect(page.getByTestId('row-answer-btn')).toHaveCount(0);
		await expect(page.getByTestId('select-all')).toHaveCount(0);

		// Empty permissions: {} (enforcement off) restores all editing controls on a fresh session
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
		await expect(page.getByTestId('make-key')).toBeVisible();

		await page.goto('/runs/run_8f2c41');
		await expect(page.getByTestId('retry')).toBeVisible();

		await page.goto('/waiting/questions');
		await page.getByTestId('question-row').first().click();
		await expect(page.getByTestId('edit-question')).toBeVisible();
		await expect(page.getByTestId('row-answer-btn').first()).toBeVisible();
		await expect(page.getByTestId('select-all')).toBeVisible();
	});

	test('T3-08 (F04 × F19 × F16): Bulk answer queued (5s Undo) -> navigate flush & 503 maintenance auto-recovery + SSE resume', async ({
		page
	}) => {
		await open(page, '/');
		await sim(page, 'newDecision', {
			context: [
				['Who', 'Jonas Becker'],
				['Trip', 'Berlin summit'],
				['Amount', '€410.00']
			]
		});
		await sim(page, 'newDecision', {
			context: [
				['Who', 'Jonas Becker'],
				['Trip', 'Hamburg fair'],
				['Amount', '€612.40']
			]
		});
		await sim(page, 'newDecision', {
			context: [
				['Who', 'Clara Richter'],
				['Trip', 'Munich expo'],
				['Amount', '€890.00']
			]
		});

		await page.goto('/waiting/questions');
		await page
			.getByTestId('question-row')
			.filter({ hasText: "Approve …'s travel expenses" })
			.click();
		await expect(page.getByTestId('question-decision-row')).toHaveCount(3);

		// Queue bulk answer on 2 rows, then navigate away to flush immediately
		const checkboxes = page.getByTestId('row-checkbox');
		await checkboxes.nth(0).check();
		await checkboxes.nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();

		await page.getByRole('link', { name: '← All questions' }).click();
		await expect(page).toHaveURL('/waiting/questions');
		await expect(
			page.getByTestId('question-row').filter({ hasText: "Approve …'s travel expenses" })
		).toContainText('1 waiting');

		// Queue remaining row with bulk confirm, then trigger 503 maintenance and recover
		await page
			.getByTestId('question-row')
			.filter({ hasText: "Approve …'s travel expenses" })
			.click();
		await page.getByTestId('row-checkbox').first().check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();

		await sim(page, 'setMaintenance', true);
		await page.getByRole('link', { name: '← All questions' }).click();
		await expect(page.getByTestId('session-gate')).toHaveAttribute('data-phase', 'maintenance');
		await expect(page.getByRole('heading', { name: 'Runtara is being updated.' })).toBeVisible();

		await sim(page, 'setMaintenance', false);
		await expect(page.getByTestId('questions-list')).toBeVisible();
		await expect(page.getByTestId('reconnecting')).toBeHidden({ timeout: 15_000 });
		await expect.poll(() => topicsHeld(page)).toContain('decisions:me');
		await expect(
			page.getByTestId('question-row').filter({ hasText: "Approve …'s travel expenses" })
		).toHaveCount(0);
		await expect(page.getByTestId('waiting-count')).toHaveText('3');
	});

	test('T3-09 (F08 × F10 × F20): /s/emea/dach & /?view=grouped at 1024x768 & 390x844 -> non-empty Region, RunChart containment, Lives in, 0 axe errors', async ({
		page
	}) => {
		// 1024x768 narrow desktop checks
		await page.setViewportSize({ width: 1024, height: 768 });
		await open(page, '/');
		await waitForRouteReady(page, page.getByTestId('space-cards'));
		await expectRunChartsContained(page);

		await page.goto('/?view=grouped');
		await auditWcag(page, page.getByTestId('group-table'));

		await open(page, '/s/emea/dach');
		await waitForRouteReady(page, page.getByTestId('region-direct-empty'));
		await page.getByRole('switch', { name: 'Everything inside' }).click();
		await expect(page.getByTestId('everything-inside')).toBeVisible();
		expect(await page.getByTestId('workflow-row').count()).toBeGreaterThan(0);
		await auditWcag(
			page,
			page.getByTestId('everything-inside'),
			'[data-testid="everything-inside"]'
		);

		await open(page, '/s/emea/dach');
		await auditWcag(page, page.getByTestId('region-direct-empty'));

		// 390x844 mobile checks (fresh open() resets page/axe state cleanly across viewports)
		await page.setViewportSize({ width: 390, height: 844 });
		await open(page, '/?view=grouped');
		await expectNoHorizontalOverflow(page, page.getByTestId('group-table'));
		await auditWcag(page, page.getByTestId('group-table'));

		await open(page, '/s/emea/dach');
		await expectNoHorizontalOverflow(page, page.getByTestId('region-direct-empty'));
		await auditWcag(page, page.getByTestId('region-direct-empty'));

		await open(page, '/s/emea/dach');
		await waitForRouteReady(page, page.getByTestId('region-direct-empty'));
		await page.getByRole('switch', { name: 'Everything inside' }).click();
		await expect(page.getByTestId('everything-inside')).toBeVisible();
		const where = page
			.getByTestId('everything-inside')
			.getByTestId('workflow-row')
			.first()
			.locator('a + div');
		await expect(where).toBeVisible();
		await auditWcag(
			page,
			page.getByTestId('everything-inside'),
			'[data-testid="everything-inside"]'
		);
	});
});

test.describe('Tier 4 — Real-World Application Scenarios', () => {
	test('T4-01: New Company First 10 Minutes (7-page Fresh setup -> First live workflow in Operations -> DSL 4.0 Studio save)', async ({
		page
	}) => {
		await completeFreshOnboarding(page, {
			companyName: 'Nordwind Logistics',
			companyDescription: 'Automated cold-chain freight across Northern Europe.',
			structure: 'team',
			inviteEmails: 'ops@nordwind.test',
			inviteSpaceLabel: 'Operations',
			connectClaude: true
		});

		await expect(page.getByTestId('space-heading')).toHaveText('Nordwind Logistics');
		await expect(page.getByTestId('space-line')).toHaveText('5 spaces · 0 workflows');
		await expect(page.getByTestId('gs-ai_tool')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-invite')).toHaveAttribute('data-state', 'done');
		await expect(page.getByTestId('gs-first_workflow')).toHaveAttribute('data-state', 'open');

		await page.getByTestId('gs-first_workflow').getByRole('link', { name: 'Start' }).click();
		await expect(page).toHaveURL('/new');
		await page.getByTestId('lives-in').selectOption({ label: 'Operations' });
		await page.getByTestId('source-email').click();
		await expect.poll(() => topicsHeld(page)).toContainEqual(expect.stringMatching(/^start:/));
		await sim(page, 'firstPayload');
		await expect(page.getByTestId('received')).toHaveText('Received');

		await page.getByTestId('workflow-name').fill('Inbound Orders');
		await page.getByTestId('open-editor').click();
		await expect(page).toHaveURL(/\/workflows\/wf_[\w]+\/edit$/);
		await waitForRouteReady(page, page.getByTestId('studio-workspace'));
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		await expect(page.getByTestId('studio-canvas')).toBeVisible();

		// Add a "Wait for a while" step in Studio; the draft saves itself.
		await expect(page.getByTestId('studio-first-step')).toBeVisible();
		await page
			.getByTestId('studio-first-step')
			.getByRole('button', { name: /Add the first step/i })
			.click();
		const picker = page.getByRole('dialog', { name: /Add step/i });
		await expect(picker).toBeVisible();
		await picker.getByRole('option', { name: /^Wait for a while$/i }).click();
		await picker.getByLabel('How long, in milliseconds').fill('500');
		await picker.getByRole('button', { name: /^Add step$/i }).click();
		await expect(picker).toBeHidden();
		await expect(page.getByTestId('studio-state-text')).toContainText('Saved', { timeout: 10_000 });

		await page.goto('/');
		await expect(page.getByTestId('gs-first_workflow')).toHaveAttribute('data-state', 'done');
		await expect(
			page.locator(
				'[data-testid="space-card"][data-space="Operations"] [data-testid="card-counts"]'
			)
		).toContainText('1 workflow');
	});

	test('T4-02: High-Volume Operations Triage (By-question URL filtering, sorting, single-row answer, bulk confirm, 5s Undo, partial alreadyAnswered)', async ({
		page
	}) => {
		await open(page, '/');
		const ids: string[] = [];
		ids.push(
			await sim(page, 'newDecision', {
				context: [
					['Who', 'Jonas Becker'],
					['Trip', 'Hamburg fair'],
					['Amount', '€612.40']
				]
			})
		);
		ids.push(
			await sim(page, 'newDecision', {
				context: [
					['Who', 'Jonas Becker'],
					['Trip', 'Berlin summit'],
					['Amount', '€410.00']
				]
			})
		);
		ids.push(
			await sim(page, 'newDecision', {
				context: [
					['Who', 'Clara Richter'],
					['Trip', 'Munich expo'],
					['Amount', '€890.00']
				]
			})
		);
		ids.push(
			await sim(page, 'newDecision', {
				context: [
					['Who', 'Clara Richter'],
					['Trip', 'Vienna workshop'],
					['Amount', '€1,250.00']
				]
			})
		);
		ids.push(
			await sim(page, 'newDecision', {
				context: [
					['Who', 'Lena Fischer'],
					['Trip', 'Zurich client'],
					['Amount', '€1,450.00']
				]
			})
		);

		await page.goto('/waiting/questions');
		const row = page.getByTestId('question-row').filter({ hasText: "Approve …'s travel expenses" });
		await expect(row).toContainText('5 waiting');
		await row.click();
		await expect(page.getByTestId('question-decision-row')).toHaveCount(5);

		// URL filtering via Show only chip
		const jonasChip = page.getByTestId('filter-chip').filter({ hasText: 'Who: Jonas Becker' });
		await jonasChip.click();
		await expect(page).toHaveURL(/f\.Who=Jonas\+Becker/);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(2);
		await jonasChip.click();
		await expect(page.getByTestId('question-decision-row')).toHaveCount(5);

		// Column sorting
		const amountTh = page.locator('th', { hasText: 'Amount' });
		await amountTh.getByRole('button').click();
		await expect(amountTh).toHaveAttribute('aria-sort', 'ascending');
		await expect(page).toHaveURL(/sort=f\.Amount/);
		await expect(page.getByTestId('question-decision-row').first()).toContainText('Berlin summit');

		// Single-row immediate answer
		const berlinRow = page
			.getByTestId('question-decision-row')
			.filter({ hasText: 'Berlin summit' });
		await berlinRow.getByTestId('row-answer-btn').filter({ hasText: 'Approve' }).click();
		await expect(berlinRow).toHaveAttribute('data-status', 'answered');
		await expect(page.getByTestId('waiting-count')).toHaveText('7');

		// Bulk select 2 rows, confirm, then Undo within 5s window
		const boxes = page.getByTestId('row-checkbox');
		await boxes.nth(0).check();
		await boxes.nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();
		await page.getByTestId('bulk-undo').click();
		await expect(page.getByTestId('bulk-bar')).toHaveCount(0);
		await expect(page.getByTestId('row-checkbox')).toHaveCount(4);

		// Partial alreadyAnswered: select 2 rows, confirm, answer 1 externally before 5s flush
		const firstHref = await page
			.getByTestId('question-decision-row')
			.filter({ hasNotText: 'Answered' })
			.first()
			.locator('a')
			.first()
			.getAttribute('href');
		const firstDecisionId = new URL(firstHref!, 'http://localhost').searchParams.get('d')!;
		expect(ids).toContain(firstDecisionId);

		await page.getByTestId('row-checkbox').nth(0).check();
		await page.getByTestId('row-checkbox').nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();

		await page.evaluate(async (dId) => {
			const res = await fetch(`/api/runtime/operations/requests/${encodeURIComponent(dId)}`);
			const json = (await res.json()) as {
				data: { id: string; workflowId: string; runId: string };
			};
			const d = json.data;
			const submitRes = await fetch(
				`/api/runtime/workflows/${encodeURIComponent(d.workflowId)}/instances/${encodeURIComponent(d.runId)}/actions/${encodeURIComponent(d.id)}/submit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ payload: { decision: 'approve' } })
				}
			);
			if (!submitRes.ok) throw new Error(`Submit failed: ${submitRes.status}`);
		}, firstDecisionId);

		// Wait for 5s Undo timer to flush automatically and surface partial alreadyAnswered banner
		await expect(page.getByTestId('bulk-bar')).toContainText('already answered', {
			timeout: 10_000
		});
	});

	test('T4-03: Incident Recovery & Durability Proof (Failing counter -> Operations > Inventory -> step retry -> live completion -> Copy -> child run)', async ({
		page,
		context,
		browserName
	}) => {
		await open(page, '/');
		expect(await number(page, 'n-failing')).toBe(3);

		await page.locator('[data-testid="space-card"][data-space="Operations"]').click();
		await expect(page).toHaveURL('/s/operations');
		await page
			.getByTestId('subspace-row')
			.filter({ hasText: 'Inventory' })
			.getByRole('link')
			.first()
			.click();
		await expect(page).toHaveURL('/s/operations/inventory');

		await page
			.getByTestId('attention-item')
			.filter({ hasText: 'Re-order stock below threshold' })
			.getByRole('link', { name: 'Open the run' })
			.click();
		await expect(page).toHaveURL('/runs/run_8f2c41');
		await expect(page.getByTestId('run-status')).toHaveText('Failed at step 3');
		await expect(page.getByTestId('run-explanation')).toHaveText(
			'Steps 1 and 2 are saved. Retrying starts at step 3 with exactly the same data; nothing before it runs again.'
		);
		await expect(page.getByTestId('step-error')).toContainText('TIMEOUT');
		// Run steps come from the workflow's Lisp source now, which names no connection, so the
		// "Called through … · the key stayed sealed" line is not shown for this mock run.
		await expect(page.getByTestId('step-detail')).toContainText('Order from supplier');

		if (browserName === 'chromium') {
			await context.grantPermissions(['clipboard-read', 'clipboard-write']);
			await page.getByTestId('copy-run-id').click();
			await expect(page.getByTestId('copy-run-id')).toHaveText('Copied');
			expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('run_8f2c41');
		} else {
			await expect(page.getByTestId('copy-run-id')).toHaveText('Copy');
			await page.getByTestId('copy-run-id').click();
		}

		await page.getByTestId('retry').click();
		await expect(page.getByTestId('run-status')).toHaveText('Retrying');
		await expect(page.getByTestId('run-status')).toHaveText('Finished', { timeout: 10_000 });
		await expect(page.getByTestId('attempts')).toContainText('You retried');

		// Run again from start and verify parent/child durability link
		await page.getByTestId('run-again').click();
		await page.getByTestId('confirm').click();
		await expect(page).not.toHaveURL('/runs/run_8f2c41');
		const parentRunId = new URL(page.url()).pathname.split('/').pop()!;
		const childRunId = await sim(page, 'newChildRun', parentRunId);
		await reload(page);
		await expect(page.getByTestId('run-children')).toContainText(childRunId);
		await page.getByTestId('run-children').getByRole('link', { name: childRunId }).click();
		await expect(page.getByTestId('parent-run')).toHaveText(parentRunId);
	});

	test('T4-07: Permissions Lifecycle & Enforcement Boundary (owner -> viewer -> Enforcement-Off permissions: {} across all surfaces)', async ({
		page
	}) => {
		await open(page, '/');
		const dId = await sim(page, 'newDecision', { question: 'Boundary check decision?' });
		await expect(page.getByTestId('new-workflow')).toBeVisible();
		await expect(page.getByTestId('new-space')).toBeVisible();

		// Switch to viewer
		await sim(page, 'setPermissions', 'viewer');
		await reload(page);

		await page.goto('/settings');
		await expect(page.getByTestId('workspace-name')).toBeDisabled();
		await expect(page.getByTestId('make-key')).toHaveCount(0);

		await page.goto('/s/operations');
		await expect(page.getByTestId('new-workflow')).toHaveCount(0);
		await expect(page.getByTestId('new-space')).toHaveCount(0);

		await page.goto('/activity?show=suspended');
		const boundaryRunId = await page.getByTestId('run-row').first().getAttribute('data-run');
		expect(boundaryRunId).toBeTruthy();
		await page.goto(`/runs/${boundaryRunId}`);
		await expect(page.getByTestId('run-status')).toHaveText('Waiting');
		await expect(page.getByTestId('answer')).toHaveCount(0);

		await page.goto('/connect?app=stripe_api_key');
		await expect(page.getByText('You can see the apps but not connect them.')).toBeVisible();

		await page.goto(`/waiting?d=${dId}`);
		await expect(page.getByTestId('read-only')).toBeVisible();
		await expect(page.getByTestId('send-answer')).toHaveCount(0);

		await page.goto('/workflows/wf_reorder/edit');
		await expect(page).toHaveURL(/\/workflows\/wf_reorder\/edit$/);
		await waitForRouteReady(page, page.getByTestId('studio-workspace'));
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		// Read-only: nothing to publish, undo, or format.
		await expect(page.getByRole('button', { name: /^Publish$/i })).toBeDisabled();
		await expect(page.getByRole('button', { name: /^Undo$/i })).toBeDisabled();
		await page.getByTestId('studio-more').click();
		await expect(page.getByRole('menuitem', { name: /^Format$/i })).toBeDisabled();
		await page.keyboard.press('Escape');

		// Enforcement-Off: permissions: {} restores owner-equivalent editing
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
		await reload(page);

		await page.goto('/settings');
		await expect(page.getByTestId('workspace-name')).toBeEnabled();
		await expect(page.getByTestId('make-key')).toBeVisible();

		await page.goto('/s/operations');
		await expect(page.getByTestId('new-workflow')).toBeVisible();

		await page.goto(`/waiting?d=${dId}`);
		await expect(page.getByTestId('send-answer')).toBeVisible();

		await page.goto('/workflows/wf_reorder/edit');
		await waitForRouteReady(page, page.getByTestId('studio-workspace'));
		await expect(page.getByTestId('placeholder')).toHaveCount(0);
		await page.getByTestId('studio-more').click();
		await expect(page.getByRole('menuitem', { name: /^Format$/i })).toBeEnabled();
	});

	test('T4-08: End-to-End Cut & Sub-Space Rollup Drill-Down (/?view=grouped -> /s/emea/dach -> Marketing · DACH -> New workflow here -> Cut Library & Activity -> × exit)', async ({
		page
	}) => {
		await open(page, '/?view=grouped');
		await expect(page.getByRole('radio', { name: 'Grouped by Region' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await expect(page.locator('[data-testid="group-row"][data-label="EMEA"]')).toBeVisible();
		await page.locator('[data-testid="group-row"][data-label="DACH"]').getByRole('link').click();
		await expect(page).toHaveURL('/s/emea/dach');
		await expect(page.getByTestId('region-direct-empty')).toBeVisible();

		await page.getByRole('button', { name: 'Everything inside' }).click();
		await expect(page.getByTestId('everything-inside')).toBeVisible();
		expect(await page.getByTestId('workflow-row').count()).toBeGreaterThan(0);

		await page.goto('/s/marketing');
		await page.getByTestId('dimension-chip').click();
		await page.locator('[data-testid="group-row"][data-label="DACH"]').getByRole('link').click();
		await expect(page).toHaveURL('/s/marketing?region=dach');

		await page.getByRole('link', { name: 'New workflow here' }).click();
		await expect(page).toHaveURL('/new?space=sp_marketing&cut=sp_dach');
		await page.getByTestId('source-request').click();
		await page.getByTestId('send-sample').click();
		await expect(page.getByTestId('received')).toHaveText('Received');
		await page.getByTestId('workflow-name').fill('DACH Cut Flow');
		await page.getByTestId('save-later').click();

		await page.goto('/s/marketing/library/workflows?region=dach');
		await expect(
			page.getByTestId('library-row').filter({ hasText: 'DACH Cut Flow' })
		).toBeVisible();

		await page.goto('/s/marketing/activity?region=dach');
		await expect(page.getByText('Every run tagged Marketing and DACH.')).toBeVisible();
		await page.getByRole('link', { name: 'Step out of DACH' }).click();
		await expect(page).toHaveURL('/s/marketing/activity');
	});

	test('T4-09: Schedule & App-Triggered Workflow Authoring with Error Recovery (/new Schedule cron edit + App Connect return + Send a sample polling fallback)', async ({
		page
	}) => {
		await open(page, '/new?space=sp_finance');
		await page.getByTestId('source-schedule').click();
		await page.getByTestId('edit-schedule').click();
		await page.getByTestId('schedule-cron-input').fill('not-a-cron');
		await page.getByTestId('save-schedule').click();
		await expect(page.getByRole('alert')).toContainText('5-part cron schedule');

		await page.getByTestId('schedule-cron-input').fill('15 8 * * 1-5');
		await page.getByTestId('save-schedule').click();
		await expect(page.getByTestId('start-value')).toHaveText('Weekdays at 08:15 Europe/Berlin');

		// App-triggered workflow + Connect return + polling fallback during SSE drop
		await page.goto('/new?space=sp_finance');
		await page.getByTestId('source-app').click();
		// Which app is asked first.
		await page.getByTestId('app-choice').selectOption('Stripe');
		await page.getByTestId('app-go').click();
		await page.getByTestId('connect-app-start').click();
		await expect(page).toHaveURL(/\/connect\?.*space=sp_finance.*return=/);
		await expect(page.getByTestId('back-return')).toHaveText('Back to workflow');
		await page.getByTestId('connection-title').fill('Finance Stripe');
		await page.getByTestId('field-api_key').fill('sk_test_finance_999');
		await page.getByTestId('save-connection').click();
		await expect(page).toHaveURL(/\/new\?.*start=st_/);
		await expect(page.getByTestId('notice')).toContainText('Finance Stripe is connected');

		await sim(page, 'dropConnection');
		await expect(page.getByTestId('reconnecting')).toBeVisible();
		await page.getByTestId('send-sample').click();
		await expect(page.getByTestId('received')).toHaveText('Received', { timeout: 10_000 });
		await sim(page, 'restoreConnection');

		await page.getByTestId('workflow-name').fill('Weekday Finance Digest');
		await page.getByTestId('save-later').click();
		await expect(page).toHaveURL('/s/finance');
		await expect(
			page.getByTestId('workflow-row').filter({ hasText: 'Weekday Finance Digest' })
		).toBeVisible();
	});
});
