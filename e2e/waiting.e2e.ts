import { expect, test } from '@playwright/test';
import type { Decision } from '../src/lib/api/types';
import { interceptApiStatus, open, sim } from './helpers';

test.describe('Baseline', () => {
	test('Waiting on me → answer', async ({ page }) => {
		await open(page, '/');
		await expect(page.getByTestId('waiting-count')).toHaveText('3');
		await page.getByTestId('waiting-pill').click();
		await expect(page).toHaveURL('/waiting');
		await expect(page.getByRole('radio', { name: 'Me · 3' })).toBeVisible();
		await page
			.getByTestId('inbox-row')
			.filter({ hasText: 'Ship order #1042 in two parts?' })
			.click();
		await expect(page.getByTestId('decision-question')).toHaveText(
			'Ship order #1042 in two parts?'
		);
		await expect(page.getByTestId('decision')).toContainText(
			'One item is out of stock until Friday.'
		);
		await expect(page.getByTestId('option')).toHaveText([
			/Split it.*€6.90 extra/,
			/Wait for Friday.*customer gets an email/
		]);
		// The default answer is preselected.
		await expect(page.getByTestId('option').first()).toHaveAttribute('aria-checked', 'true');
		await page.getByRole('textbox').fill('Customer asked for the lamp quickly.');
		await page.getByTestId('send-answer').click();
		await expect(page.getByTestId('answered')).toContainText(
			'Split it. The run carried on from where it was waiting.'
		);
		await expect(
			page.getByTestId('inbox-row').filter({ hasText: 'Ship order #1042' })
		).toHaveAttribute('data-status', 'answered');
		await expect(page.getByTestId('waiting-count')).toHaveText('2');

		// Answered items drop off the next time the list loads.
		await page.reload();
		await expect(page.getByTestId('inbox-row')).toHaveCount(2);
		await page.getByRole('radio', { name: 'My teams · 3' }).click();
		await expect(page).toHaveURL('/waiting?team=1');
		await expect(page.getByTestId('inbox-row')).toHaveCount(3);
	});

	test('a warning shows when something looks off', async ({ page }) => {
		await open(page, '/waiting');
		await page.getByTestId('inbox-row').filter({ hasText: "Pay Nordlicht's bill" }).click();
		await expect(page.getByTestId('decision-warning')).toHaveText(
			'No purchase order matches this bill. The last bill from Nordlicht was €2,150.'
		);
		await expect(page.getByTestId('option')).toHaveCount(3);
	});

	test("a bare wait step (today's platform) still reads plainly", async ({ page }) => {
		await open(page, '/waiting?team=1');
		await page
			.getByTestId('inbox-row')
			.filter({ hasText: 'Accept the return of order 1077' })
			.click();
		const pane = page.getByTestId('decision');
		await expect(pane.getByText('YOUR ANSWER')).toBeVisible();
		await expect(pane.getByText('WHAT HAPPENS NEXT')).toHaveCount(0);
		await expect(page.getByTestId('option')).toHaveText(['Approve', 'Reject']);
		await expect(pane.getByText('Refund amount')).toBeVisible();
		await expect(page.getByTestId('decision-warning')).toHaveCount(0);
		await expect(page.getByTestId('deadline')).toHaveText([
			/^If nobody answers by .*, this step fails and the run stops\.$/,
			'Anyone can answer. The first answer counts.'
		]);
		// No default on the step: nothing is preselected.
		await expect(page.getByTestId('send-answer')).toHaveText('Pick an answer');
		await expect(page.getByTestId('send-answer')).toBeDisabled();
		await page.getByTestId('option').first().click();
		await page.getByTestId('send-answer').click();
		await expect(page.getByTestId('answered')).toContainText(
			'Approve. The run carried on from where it was waiting.'
		);
	});

	test('with every question answered, the inbox says so above the answered ones', async ({
		page
	}) => {
		await open(page, '/waiting');
		// Acme has three questions waiting on me.
		for (let i = 0; i < 3; i++) {
			await page.locator('[data-testid="inbox-row"][data-status="open"]').first().click();
			const option = page.getByTestId('option');
			if (await option.count()) await option.first().click();
			await page.getByTestId('send-answer').click();
			await expect(page.getByTestId('answered')).toBeVisible();
			await expect(page.locator('[data-testid="inbox-row"][data-status="answered"]')).toHaveCount(
				i + 1
			);
		}
		await expect(page.getByTestId('inbox-done')).toHaveText('Nothing else is waiting on you.');
	});

	// Tier 1 additions (F15)
	test('P0-06 submitting without ?d= keeps confirmation and Open the run visible', async ({
		page
	}) => {
		await open(page, '/waiting');
		expect(new URL(page.url()).searchParams.has('d')).toBe(false);
		await expect(page.getByTestId('decision-question')).toHaveText(
			'Refund €240 to Tomás Ruiz for a damaged lamp?'
		);
		await page.getByTestId('send-answer').click();
		expect(new URL(page.url()).searchParams.has('d')).toBe(false);
		await expect(page.getByTestId('decision-question')).toHaveText(
			'Refund €240 to Tomás Ruiz for a damaged lamp?'
		);
		await expect(page.getByTestId('answered')).toContainText(
			'Refund it. The run carried on from where it was waiting.'
		);
		await expect(page.getByRole('link', { name: 'Open the run' })).toHaveAttribute(
			'href',
			/^\/runs\/run_/
		);
	});

	test('DecisionView header links, team assignee wording, and Open the run navigation', async ({
		page
	}) => {
		await open(page, '/waiting?team=1');
		await page
			.getByTestId('inbox-row')
			.filter({ hasText: 'Give Brightwave a 15% discount on their renewal?' })
			.click();

		const pane = page.getByTestId('decision');
		await expect(pane.getByRole('link', { name: /Sales/ })).toHaveAttribute(
			'href',
			'/s/sales/partners'
		);
		await expect(pane.getByRole('link', { name: 'Approve partner discounts' })).toHaveAttribute(
			'href',
			/^\/workflows\/wf_/
		);
		await expect(pane.getByRole('link', { name: /^run_/ })).toHaveAttribute(
			'href',
			/^\/runs\/run_/
		);
		await expect(pane.getByText('Waiting on Operations leads')).toBeVisible();
		await expect(page.getByTestId('deadline')).toHaveText([
			/^If nobody answers by .*, the run keeps waiting and your team lead is reminded\.$/,
			'Anyone in the team can answer. The first answer counts.'
		]);

		await page.getByTestId('option').filter({ hasText: 'Give 15%' }).click();
		await expect(page.getByTestId('send-answer')).toHaveText('Give 15%');
		await page.getByTestId('send-answer').click();
		await expect(page.getByTestId('answered')).toBeVisible();
		await page.getByRole('link', { name: 'Open the run' }).click();
		await expect(page).toHaveURL(/\/runs\/run_/);
		await expect(page.getByTestId('run-detail')).toBeVisible();
	});

	test('deep-link ?d= loads decision directly and view mode toggles to By question and back', async ({
		page
	}) => {
		await open(page, '/waiting');
		const id = await sim(page, 'newDecision', { question: 'Deep-linked expense check?' });
		await page.goto(`/waiting?d=${id}`);
		await page.waitForFunction(() => !!window.__mock);
		await expect(page.getByTestId('decision-question')).toHaveText('Deep-linked expense check?');
		await expect(
			page.getByTestId('inbox-row').filter({ hasText: 'Deep-linked expense check?' })
		).toHaveAttribute('aria-current', 'true');

		await page.getByRole('radio', { name: 'By question' }).click();
		await expect(page).toHaveURL('/waiting/questions');
		await expect(page.getByTestId('questions-list')).toBeVisible();

		await page.getByRole('radio', { name: 'One by one' }).click();
		await expect(page).toHaveURL('/waiting');
		await expect(page.getByTestId('inbox')).toBeVisible();
	});

	test('DecisionForm full submission with defaults, optional field, and note', async ({ page }) => {
		const formDecision: Decision = {
			id: 'act_form_submit',
			requestId: 'req_form_submit',
			runId: 'run_form_submit',
			workflowId: 'wf_form_submit',
			workflowName: 'Approve credit memo',
			spaceId: 'sp_finance',
			spacePath: 'Finance',
			question: 'Approve expedited credit memo?',
			why: 'Needs manual details.',
			facts: [{ label: 'Amount', value: '€420' }],
			questionKey: 'wf_form_submit/ask_credit',
			factValues: {},
			warning: null,
			answer: {
				kind: 'form',
				schema: {
					tier: {
						type: 'string',
						required: true,
						label: 'Tier',
						enum: ['standard', 'urgent'],
						default: 'urgent',
						order: 1
					},
					reason: {
						type: 'string',
						required: true,
						label: 'Reason',
						order: 2
					},
					ref: {
						type: 'string',
						required: false,
						label: 'Reference',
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
		};
		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/query',
			200,
			{ success: true, data: { counts: { me: 1, team: 0 }, items: [formDecision] } },
			'POST'
		);
		await interceptApiStatus(
			page,
			'/actions/act_form_submit/submit',
			200,
			{
				success: true,
				data: {
					acceptedAt: new Date().toISOString(),
					receiptId: 'rc_1',
					requestId: 'req_form_submit',
					decision: {
						...formDecision,
						status: 'answered',
						answered: {
							value: { tier: 'urgent', reason: 'Fast track' },
							label: 'Answered',
							note: 'Checked',
							by: 'u_me',
							at: new Date().toISOString()
						}
					}
				}
			},
			'POST'
		);

		await open(page, '/waiting');
		await expect(page.getByTestId('decision-form')).toBeVisible();
		await expect(page.getByTestId('send-answer')).toHaveText('Send the answer');
		await page.getByTestId('send-answer').click();
		await expect(page.getByText('Reason is required.')).toBeVisible();
		await expect(page.getByLabel('Tier')).toHaveValue('urgent');
		await expect(page.getByLabel('Reference (optional)')).toBeVisible();

		await page.getByLabel('Reason').fill('Fast track');
		await page.getByLabel('Note').fill('Checked');
		await expect(page.getByTestId('send-answer')).toBeEnabled();
		await page.getByTestId('send-answer').click();

		await expect(page.getByTestId('answered')).toContainText(
			'Answered. The run carried on from where it was waiting.'
		);
	});

	test('keyboard Arrow navigation in choice radiogroup changes primary CTA label', async ({
		page
	}) => {
		await open(page, '/waiting');
		await page
			.getByTestId('inbox-row')
			.filter({ hasText: 'Ship order #1042 in two parts?' })
			.click();
		const firstOpt = page.getByTestId('option').first();
		const secondOpt = page.getByTestId('option').nth(1);
		await expect(firstOpt).toHaveAttribute('aria-checked', 'true');
		await expect(page.getByTestId('send-answer')).toHaveText('Split it');

		await firstOpt.focus();
		await page.keyboard.press('ArrowRight');
		await expect(secondOpt).toHaveAttribute('aria-checked', 'true');
		await expect(page.getByTestId('send-answer')).toHaveText('Wait for Friday');

		await page.keyboard.press('Home');
		await expect(firstOpt).toHaveAttribute('aria-checked', 'true');
		await expect(page.getByTestId('send-answer')).toHaveText('Split it');
	});

	// Tier 2 additions (F15)
	test('P0-08 live SSE decision.answered updates open decision pane immediately', async ({
		page
	}) => {
		await open(page, '/waiting');
		await expect(page.getByTestId('decision-question')).toHaveText(
			'Refund €240 to Tomás Ruiz for a damaged lamp?'
		);
		await expect
			.poll(async () =>
				Object.values(await page.evaluate(() => window.__mock!.subscriptions())).flat()
			)
			.toContain('decisions:me');

		await page.evaluate(async () => {
			const res = await fetch('/api/runtime/operations/requests/query', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ for: 'me', status: 'open' })
			});
			const body = (await res.json()) as { data: { items: Decision[] } };
			const target = body.data.items[0];
			await fetch(
				`/api/runtime/workflows/${target.workflowId}/instances/${target.runId}/actions/${target.id}/submit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: crypto.randomUUID(),
						requestId: target.requestId,
						payload: { decision: 'replace' }
					})
				}
			);
		});

		await expect(page.getByTestId('decision-error')).toHaveText('Someone answered this already.');
		await expect(page.getByTestId('answered')).toContainText(
			'Send a replacement. The run carried on from where it was waiting.'
		);
		await expect(page.getByTestId('send-answer')).toHaveCount(0);
		await expect(page.getByTestId('waiting-count')).toHaveText('2');
	});

	test('P1-14 empty Me and empty My teams states on fresh fixture', async ({ page }) => {
		await open(page, '/welcome?page=7', 'fresh');
		await page.getByTestId('setup-primary').click();
		await expect(page).toHaveURL('/');
		await page.goto('/waiting');
		await expect(page.getByTestId('inbox-empty')).toHaveText('Nothing is waiting on you.');
		await expect(page.getByTestId('decision-question')).toHaveCount(0);

		await page.getByRole('radio', { name: 'My teams · 0' }).click();
		await expect(page).toHaveURL('/waiting?team=1');
		await expect(page.getByTestId('inbox-empty')).toHaveText('Nothing is waiting on your teams.');
	});

	test('P1-14 Me = 0 & My teams > 0 hides TopBar pill and offers CommandMenu /waiting?team=1 entry', async ({
		page
	}) => {
		await open(page, '/');
		await expect(page.getByTestId('waiting-pill')).toBeVisible();

		await page.evaluate(async () => {
			const res = await fetch('/api/runtime/operations/requests/query', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ for: 'me', status: 'open' })
			});
			const body = (await res.json()) as { data: { items: Decision[] } };
			for (const d of body.data.items) {
				const value = d.answer.kind === 'choice' ? d.answer.options[0].value : {};
				await fetch(
					`/api/runtime/workflows/${d.workflowId}/instances/${d.runId}/actions/${d.id}/submit`,
					{
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({
							operationId: crypto.randomUUID(),
							requestId: d.requestId,
							payload: { [d.answer.kind === 'choice' ? d.answer.field : 'decision']: value }
						})
					}
				);
			}
		});

		await expect(page.getByTestId('waiting-pill')).toHaveCount(0);
		await page.keyboard.press('ControlOrMeta+k');
		const cmd = page.getByRole('dialog');
		await expect(cmd).toBeVisible();
		const waitingItem = cmd.getByRole('button', { name: /Waiting on me.*My teams · 3/ });
		await expect(waitingItem).toBeVisible();
		await waitingItem.click();
		await expect(page).toHaveURL('/waiting?team=1');
		await expect(page.getByTestId('inbox-row')).toHaveCount(3);
	});

	test('DecisionForm blur validation, integer check, and un-defaulted required select', async ({
		page
	}) => {
		const formDecision: Decision = {
			id: 'act_form_val',
			requestId: 'req_form_val',
			runId: 'run_form_val',
			workflowId: 'wf_form_val',
			workflowName: 'Approve restock',
			spaceId: 'sp_ops',
			spacePath: 'Operations',
			question: 'Restock validation check?',
			why: null,
			facts: [],
			questionKey: 'wf_form_val/ask_restock',
			factValues: {},
			warning: null,
			answer: {
				kind: 'form',
				schema: {
					qty: {
						type: 'integer',
						required: true,
						label: 'Quantity',
						order: 1
					},
					carrier: {
						type: 'string',
						required: true,
						label: 'Carrier',
						enum: ['dhl', 'ups'],
						order: 2
					}
				}
			},
			bulk: false,
			assignee: null,
			deadline: null,
			askedAt: new Date().toISOString(),
			status: 'open',
			answered: null
		};
		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/query',
			200,
			{ success: true, data: { counts: { me: 1, team: 0 }, items: [formDecision] } },
			'POST'
		);

		await open(page, '/waiting');
		const qty = page.getByLabel('Quantity');
		const carrier = page.getByLabel('Carrier');
		const send = page.getByTestId('send-answer');

		await expect(carrier).toHaveValue('');
		await expect(carrier.locator('option:checked')).toHaveText('Select…');
		await send.click();
		await expect(qty.locator('..').getByRole('alert')).toHaveText('Quantity is required.');

		const qtyAlert = qty.locator('..').getByRole('alert');
		await qty.fill('1.5');
		await qty.press('Tab');
		await expect(qtyAlert).toHaveText('Quantity must be a whole number.');

		await qty.fill('');
		await qty.press('Tab');
		await expect(qtyAlert).toHaveText('Quantity is required.');

		await qty.fill('2');
		await carrier.selectOption('ups');
		await expect(send).toBeEnabled();
	});

	test('note has 2000-char limit and no-timeout decision displays single deadline line', async ({
		page
	}) => {
		const noTimeoutDecision: Decision = {
			id: 'act_no_timeout',
			requestId: 'req_no_timeout',
			runId: 'run_no_timeout',
			workflowId: 'wf_no_timeout',
			workflowName: 'Approve write-off',
			spaceId: 'sp_finance',
			spacePath: 'Finance',
			question: 'Approve indefinite wait?',
			why: null,
			facts: [],
			questionKey: 'wf_no_timeout/ask_indef',
			factValues: {},
			warning: null,
			answer: {
				kind: 'choice',
				field: 'decision',
				default: 'approve',
				options: [{ value: 'approve', label: 'Approve', effect: null }]
			},
			bulk: false,
			assignee: { kind: 'person', personId: 'u_me', name: 'Lena Fischer' },
			deadline: null,
			askedAt: new Date().toISOString(),
			status: 'open',
			answered: null
		};
		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/query',
			200,
			{ success: true, data: { counts: { me: 1, team: 0 }, items: [noTimeoutDecision] } },
			'POST'
		);

		await open(page, '/waiting');
		await expect(page.getByTestId('decision').locator('textarea')).toHaveAttribute(
			'maxlength',
			'2000'
		);
		await expect(page.getByTestId('deadline')).toHaveText([
			'The run keeps waiting until someone answers.'
		]);
	});

	test('all My teams items answered shows Nothing else is waiting on your teams while Me pill stays 3', async ({
		page
	}) => {
		await open(page, '/waiting?team=1');
		for (let i = 0; i < 3; i++) {
			await page.locator('[data-testid="inbox-row"][data-status="open"]').first().click();
			const option = page.getByTestId('option');
			if (await option.count()) await option.first().click();
			await page.getByTestId('send-answer').click();
			await expect(page.getByTestId('answered')).toBeVisible();
			await expect(page.locator('[data-testid="inbox-row"][data-status="answered"]')).toHaveCount(
				i + 1
			);
		}
		await expect(page.getByTestId('inbox-done')).toHaveText(
			'Nothing else is waiting on your teams.'
		);
		await expect(page.getByTestId('waiting-count')).toHaveText('3');
	});
});
