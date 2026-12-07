import { expect, test } from '@playwright/test';
import { clearApiIntercepts, interceptApiStatus, open, openNewSpace, sim } from './helpers';

test.describe('Baseline', () => {
	test('an area that cannot load says so and recovers on Try again', async ({ page }) => {
		await open(page, '/');
		await expect(page.locator('[data-testid="space-card"][data-space="Marketing"]')).toBeVisible();
		await sim(page, 'failRequests', '/overview');
		await page.locator('[data-testid="space-card"][data-space="Marketing"]').click();
		await expect(page.getByTestId('load-error')).toHaveText(
			/This space could not be loaded right now\./
		);
		await sim(page, 'failRequests', null);
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect(page.getByTestId('load-error')).toHaveCount(0);
		await expect(page.getByTestId('space-heading')).toHaveText('Marketing');
	});

	test('Library pages long lists with Show more', async ({ page }) => {
		await open(page, '/library/workflows');
		await expect(page.getByTestId('kind-workflows')).toContainText('68');
		await expect(page.getByTestId('library-row')).toHaveCount(50);
		await page.getByTestId('show-more').click();
		await expect(page.getByTestId('library-row')).toHaveCount(68);
		await expect(page.getByTestId('show-more')).toHaveCount(0);
	});

	test('409 duplicate_name and name_is_other_space show errors in CreateSpaceDialog', async ({
		page
	}) => {
		await open(page, '/');
		const dialog = await openNewSpace(page);
		await dialog.getByTestId('space-name').fill('Partnerships');
		await interceptApiStatus(
			page,
			'/api/runtime/spaces',
			409,
			{
				success: false,
				error: 'duplicate_name',
				message: 'There is already a space called Partnerships here.'
			},
			'POST'
		);
		await dialog.getByTestId('create-space').click();
		await expect(dialog.getByTestId('space-check')).toHaveText(
			'There is already a space called Partnerships here.'
		);
		await expect(dialog).toBeVisible();

		await clearApiIntercepts(page);
		await dialog.getByRole('radio', { name: 'Region' }).click();
		await dialog.getByTestId('space-name').fill('LATAM');
		await interceptApiStatus(
			page,
			'/api/runtime/spaces',
			409,
			{
				success: false,
				error: 'name_is_other_space',
				message: 'There is already a space called LATAM.'
			},
			'POST'
		);
		await dialog.getByTestId('create-space').click();
		await expect(dialog.getByTestId('space-check')).toHaveText(
			'There is already a space called LATAM.'
		);
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	test('409 not_failed on RunDetailView Retry shows alert', async ({ page }) => {
		await open(page, '/runs/run_8f2c41');
		await expect(page.getByTestId('retry')).toBeVisible();
		await interceptApiStatus(
			page,
			'/retry',
			409,
			{
				success: false,
				error: 'not_failed',
				message: 'Only a failed run can be retried.'
			},
			'POST'
		);
		await page.getByTestId('retry').click();
		await expect(page.getByTestId('run-detail').getByRole('alert')).toHaveText(
			'Only a failed run can be retried.'
		);
	});

	test('422 invalid_name and invalid_icon validations across CreateSpaceDialog, SettingsView, and IconPicker', async ({
		page
	}) => {
		await open(page, '/');
		const dialog = await openNewSpace(page);
		await dialog.getByTestId('space-name').fill('Brand Ops');
		await interceptApiStatus(
			page,
			'/api/runtime/spaces',
			422,
			{ success: false, error: 'invalid_name', message: 'Give the space a name.' },
			'POST'
		);
		await dialog.getByTestId('create-space').click();
		await expect(dialog.getByTestId('space-check')).toHaveText('Give the space a name.');

		await clearApiIntercepts(page);
		await interceptApiStatus(
			page,
			'/api/runtime/spaces',
			422,
			{ success: false, error: 'invalid_icon', message: 'An icon is one emoji.' },
			'POST'
		);
		await dialog.getByTestId('create-space').click();
		await expect(dialog.getByTestId('space-check')).toHaveText('An icon is one emoji.');
		await page.keyboard.press('Escape');

		await open(page, '/settings');
		await expect(page.getByTestId('workspace-name')).toHaveValue('Acme');
		await page.getByTestId('workspace-name').fill('Acme 2');
		await interceptApiStatus(
			page,
			'/api/runtime/workspace',
			422,
			{ success: false, error: 'invalid_name', message: 'Give the workspace a name.' },
			'PATCH'
		);
		await page.getByTestId('save-workspace').click();
		await expect(page.getByTestId('settings-workspace').getByRole('alert')).toHaveText(
			'Give the workspace a name.'
		);

		await clearApiIntercepts(page);
		await page.getByTestId('key-name').fill('Shop backend');
		await interceptApiStatus(
			page,
			'/api/runtime/api-keys',
			422,
			{ error: 'invalid_name', message: 'Give the key a name.' },
			'POST'
		);
		await page.getByTestId('make-key').click();
		await expect(page.getByTestId('settings-keys').getByRole('alert')).toHaveText(
			'Give the key a name.'
		);

		await clearApiIntercepts(page);
		await open(page, '/s/marketing');
		await page.getByTestId('icon-button').click();
		const picker = page.getByTestId('icon-picker');
		await expect(picker).toBeVisible();
		await picker.getByTestId('icon-input').fill('abc');
		await expect(picker.getByRole('alert')).toHaveText('An icon is one emoji.');
		await expect(picker.getByRole('button', { name: 'Use', exact: true })).toBeDisabled();

		await picker.getByTestId('icon-input').fill('');
		await interceptApiStatus(
			page,
			'/api/runtime/spaces/',
			422,
			{ success: false, error: 'invalid_icon', message: 'An icon is one emoji.' },
			'PATCH'
		);
		await picker.getByRole('button').first().click();
		await expect(page.getByTestId('notice')).toContainText('The icon was not changed');
	});

	test('422 INPUT_INVALID_PAYLOAD on WaitingView submit shows alert', async ({ page }) => {
		await open(page, '/waiting');
		await expect(page.getByTestId('decision-question')).toBeVisible();
		const send = page.getByTestId('send-answer');
		if (await send.isDisabled()) {
			await page.getByTestId('option').first().click();
		}
		await interceptApiStatus(
			page,
			'/submit',
			422,
			{
				success: false,
				error: 'INPUT_INVALID_PAYLOAD',
				message: 'Pick one of the answers.'
			},
			'POST'
		);
		await send.click();
		await expect(page.getByTestId('decision').getByRole('alert')).toHaveText(
			'Pick one of the answers.'
		);
	});

	test('404 item and run routes render missing states', async ({ page }) => {
		await open(page, '/connections/c_nope');
		await expect(page.getByTestId('item-missing')).toBeVisible();
		await expect(page.getByRole('heading', { name: 'This connection is not here.' })).toBeVisible();
		await expect(page.getByText('It may have been deleted, or the link is wrong.')).toBeVisible();
		await expect(page.getByRole('link', { name: 'All connections in Library' })).toHaveAttribute(
			'href',
			'/library/connections'
		);

		await open(page, '/runs/run_nope');
		await expect(page.getByRole('heading', { name: 'This run does not exist.' })).toBeVisible();
		await expect(
			page.getByText('It may be older than what is kept, or the link is wrong.')
		).toBeVisible();
	});

	test('LoadError and Try again recovery across all 7 areas', async ({ page }) => {
		const areas: Array<{
			path: string;
			urlPart: string;
			scope?: 'settings-people' | 'settings-keys';
			expectedError: string;
			ready: () => ReturnType<typeof page.getByTestId>;
		}> = [
			{
				path: '/activity',
				urlPart: '/api/runtime/executions',
				expectedError: 'Activity could not be loaded right now.',
				ready: () => page.getByTestId('activity-table')
			},
			{
				path: '/library/workflows',
				urlPart: '/api/runtime/workflows',
				expectedError: 'This list could not be loaded right now.',
				ready: () => page.getByTestId('library-table')
			},
			{
				path: '/runs/run_8f2c41',
				urlPart: '/api/runtime/workflows/instances/run_8f2c41',
				expectedError: 'This run could not be loaded right now.',
				ready: () => page.getByTestId('run-detail')
			},
			{
				path: '/waiting',
				urlPart: '/api/runtime/operations/requests/query',
				expectedError: 'The inbox could not be loaded right now.',
				ready: () => page.getByTestId('inbox-row')
			},
			{
				path: '/settings',
				urlPart: '/api/runtime/people',
				scope: 'settings-people',
				expectedError: 'The people in this workspace could not be loaded right now.',
				ready: () => page.getByTestId('settings-people')
			},
			{
				path: '/settings',
				urlPart: '/api/runtime/api-keys',
				scope: 'settings-keys',
				expectedError: 'API keys could not be loaded right now.',
				ready: () => page.getByTestId('api-key')
			},
			{
				path: '/settings/members',
				urlPart: '/api/runtime/people',
				expectedError: 'Your team could not be loaded right now.',
				ready: () => page.getByTestId('members')
			},
			{
				path: '/connections/c_stripe',
				urlPart: '/overview',
				expectedError: 'This connection could not be loaded right now.',
				ready: () => page.getByTestId('used-by')
			},
			{
				path: '/connect',
				urlPart: '/connections/types',
				expectedError: 'The apps could not be loaded right now.',
				ready: () => page.getByTestId('app-picker')
			}
		];

		for (const area of areas) {
			await clearApiIntercepts(page);
			await interceptApiStatus(page, area.urlPart, 500);
			await open(page, area.path);
			const container = area.scope ? page.getByTestId(area.scope) : page.locator('main');
			const err = container.getByTestId('load-error');
			await expect(err).toContainText(area.expectedError);
			await clearApiIntercepts(page);
			await err.getByRole('button', { name: 'Try again' }).click();
			await expect(err).toHaveCount(0);
			await expect(area.ready().first()).toBeVisible();
			if (area.scope === 'settings-people') {
				await expect(area.ready()).toContainText('members');
			}
		}
	});
});

test.describe('M1–M4 targets', () => {
	test('409 INPUT_ALREADY_ANSWERED keeps "Someone answered this already." visible in WaitingView', async ({
		page
	}) => {
		await open(page, '/waiting');
		await expect(page.getByTestId('decision-question')).toBeVisible();
		await page.locator('[data-testid="inbox-row"][aria-current="true"]').click();
		await expect(page).toHaveURL(/[?&]d=[^&]+/);
		const decisionId = new URL(page.url()).searchParams.get('d')!;
		const latestDecision = await page.evaluate(async (id) => {
			const res = await fetch(`/api/runtime/operations/requests/${encodeURIComponent(id)}`);
			const json = (await res.json()) as {
				data: {
					answer?: { kind?: string; options?: Array<{ value: unknown; label: string }> };
					[k: string]: unknown;
				};
			};
			const firstOpt =
				json.data.answer?.kind === 'choice' ? json.data.answer.options?.[0] : undefined;
			return {
				...json.data,
				id,
				status: 'answered',
				answered: {
					value: firstOpt?.value ?? 'split',
					label: firstOpt?.label ?? 'Split it',
					note: null,
					by: 'u_other',
					at: new Date().toISOString()
				}
			};
		}, decisionId);

		const send = page.getByTestId('send-answer');
		if (await send.isDisabled()) {
			await page.getByTestId('option').first().click();
		}
		await interceptApiStatus(
			page,
			'/submit',
			409,
			{
				success: false,
				error: 'INPUT_ALREADY_ANSWERED',
				message: 'Someone answered this already.'
			},
			'POST'
		);
		await interceptApiStatus(
			page,
			`/api/runtime/operations/requests/${decisionId}`,
			200,
			{
				success: true,
				data: latestDecision
			},
			'GET'
		);
		await send.click();
		await expect(page.getByTestId('decision').getByRole('alert')).toContainText(
			'Someone answered this already.'
		);
		await expect(page.getByTestId('answered')).toBeVisible();
	});

	test('DecisionForm validates required fields and prefills defaults', async ({ page }) => {
		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/query',
			200,
			{
				success: true,
				data: {
					counts: { me: 1, team: 0 },
					items: [
						{
							id: 'act_form_1',
							requestId: 'req_form_1',
							runId: 'run_form_1',
							workflowId: 'wf_reorder',
							workflowName: 'Approve credit memo',
							spaceId: 'sp_finance',
							spacePath: 'Finance',
							question: 'Provide approval details for credit memo',
							why: null,
							facts: [{ label: 'Amount', value: '€420' }],
							questionKey: 'wf_reorder/credit_form',
							factValues: {},
							warning: null,
							answer: {
								kind: 'form',
								schema: {
									reason: {
										type: 'string',
										required: true,
										label: 'Reason',
										default: 'Approved by ops',
										order: 1
									},
									code: {
										type: 'string',
										required: true,
										label: 'Approval code',
										order: 2
									},
									tier: {
										type: 'string',
										required: true,
										label: 'Tier',
										enum: ['standard', 'urgent'],
										default: 'urgent',
										order: 3
									}
								}
							},
							bulk: false,
							assignee: null,
							deadline: null,
							askedAt: new Date().toISOString(),
							status: 'open',
							answered: null
						}
					]
				}
			},
			'POST'
		);
		await open(page, '/waiting');
		await expect(page.getByTestId('decision-form')).toBeVisible();
		const reasonInput = page.getByLabel('Reason');
		const codeInput = page.getByLabel('Approval code');
		const tierSelect = page.getByLabel('Tier');
		const send = page.getByTestId('send-answer');

		await expect(reasonInput).toHaveValue('Approved by ops');
		await expect(tierSelect).toHaveValue('urgent');
		await send.click();
		await expect(page.getByText('Approval code is required.')).toBeVisible();

		await codeInput.fill('OPS-42');
		await expect(page.getByText('Approval code is required.')).toHaveCount(0);

		await reasonInput.fill('');
		await send.click();
		await expect(page.getByText('Reason is required.')).toBeVisible();
	});

	test('SettingsView clearing Workspace Name retains empty string and disables Save', async ({
		page
	}) => {
		await open(page, '/settings');
		const nameInput = page.getByTestId('workspace-name');
		await expect(nameInput).toHaveValue('Acme');
		await nameInput.fill('');
		await expect(nameInput).toHaveValue('');
		await expect(page.getByTestId('save-workspace')).toBeDisabled();
	});
});
