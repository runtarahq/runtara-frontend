import { expect, type Page, test } from '@playwright/test';
import type { Decision, DecisionQuestion } from '../src/lib/api/types';
import { clearApiIntercepts, interceptApiStatus, open, reload, sim, topicsHeld } from './helpers';

interface AnswerManyCall {
	operationId: string;
	answers: { decisionId: string; value: unknown }[];
	note?: string;
}

async function trackBulkAnswerPosts(page: Page) {
	await page.addInitScript(() => {
		const w = window as unknown as { __answerManyCalls?: AnswerManyCall[] };
		w.__answerManyCalls = [];
		const orig = window.fetch.bind(window);
		window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
			const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
			const m = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
			if (u.includes('/api/runtime/operations/requests/submit-batch') && m === 'POST') {
				let parsed: AnswerManyCall | null = null;
				try {
					if (typeof init?.body === 'string') parsed = JSON.parse(init.body) as AnswerManyCall;
				} catch {
					/* ignore */
				}
				if (parsed) w.__answerManyCalls!.push(parsed);
			}
			return orig(input, init);
		};
	});
}

async function seedExpenseBatch(page: Page) {
	const wfId = await sim(page, 'workflowId', 'Approve expenses');
	if (!wfId) throw new Error('Approve expenses workflow missing');
	const d1 = await sim(page, 'newDecision', {
		workflowId: wfId,
		actionKey: 'ask_expenses',
		question: "Approve Jonas's travel expenses of €450?",
		questionTemplate: "Approve [who]'s travel expenses of [amount]?",
		context: [
			['claim', '#E-101'],
			['employee', 'Jana Weber'],
			['extra_cost', '€4.50']
		]
	});
	const d2 = await sim(page, 'newDecision', {
		workflowId: wfId,
		actionKey: 'ask_expenses',
		question: "Approve Mia's travel expenses of €690?",
		questionTemplate: "Approve [who]'s travel expenses of [amount]?",
		context: [
			['claim', '#E-102'],
			['employee', 'Jana Weber'],
			['extra_cost', '€6.90']
		]
	});
	const d3 = await sim(page, 'newDecision', {
		workflowId: wfId,
		actionKey: 'ask_expenses',
		question: "Approve Lukas's travel expenses of €1,250?",
		questionTemplate: "Approve [who]'s travel expenses of [amount]?",
		context: [
			['claim', '#E-103'],
			['employee', 'Lukas Meyer'],
			['extra_cost', '€12.50']
		]
	});
	return { wfId, questionKey: `${wfId}/ask_expenses`, ids: [d1, d2, d3] };
}

test.describe('Baseline', () => {
	test('Questions list ordering, [brackets] masking, age, open count, and detail navigation', async ({
		page
	}) => {
		await open(page, '/waiting/questions');
		await expect.poll(() => topicsHeld(page)).toContain('decisions:me');
		const { wfId, questionKey } = await seedExpenseBatch(page);

		await expect(page.getByRole('heading', { name: 'Waiting on me' })).toBeVisible();
		await expect(page.getByRole('heading', { name: 'QUESTIONS · 4' })).toBeVisible();
		await expect(page.getByTestId('question-row')).toHaveCount(4);

		const firstRow = page.getByTestId('question-row').first();
		await expect(firstRow).toContainText("Approve …'s travel expenses of …?");
		await expect(firstRow).toContainText('Approve expenses · Finance › Payables');
		await expect(firstRow).toContainText('oldest just now');
		await expect(firstRow).toContainText('3 waiting');
		await expect(firstRow).toHaveAttribute('href', `/waiting/questions/${questionKey}`);

		await expect(
			page.getByTestId('question-row').filter({ hasText: 'Ship order … in two parts?' })
		).toContainText('1 waiting');

		await firstRow.click();
		await expect(page).toHaveURL(`/waiting/questions/${questionKey}`);
		await expect(page.getByTestId('question-title')).toHaveText(
			"Approve …'s travel expenses of …?"
		);
		await expect(page.getByTestId('question-subtitle')).toHaveText(
			'Approve expenses · Finance › Payables · waits on you · 3 waiting'
		);
		await expect(page.getByTestId('edit-question')).toHaveAttribute(
			'href',
			`/workflows/${wfId}/edit?step=ask_expenses`
		);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(3);
	});

	test('live decision.created and decision.answered update /waiting/questions without reload and exclude zero-open questions', async ({
		page
	}) => {
		await open(page, '/waiting/questions');
		await expect.poll(() => topicsHeld(page)).toContain('decisions:me');
		await expect.poll(() => topicsHeld(page)).toContain('waiting-count');

		await expect(page.getByRole('heading', { name: 'QUESTIONS · 3' })).toBeVisible();
		await expect(page.getByTestId('question-row')).toHaveCount(3);
		await expect(page.getByTestId('waiting-count')).toHaveText('3');
		await expect(page.getByRole('radio', { name: 'Me · 3' })).toBeVisible();

		const wfId = await sim(page, 'workflowId', 'Approve expenses');
		if (!wfId) throw new Error('Approve expenses workflow missing');

		const d1 = await sim(page, 'newDecision', {
			workflowId: wfId,
			actionKey: 'ask_expenses',
			question: "Approve Jonas's travel expenses of €450?",
			questionTemplate: "Approve [who]'s travel expenses of [amount]?",
			context: [['claim', '#E-201']]
		});

		// Live decision.created adds the new question group without reload.
		await expect(page.getByRole('heading', { name: 'QUESTIONS · 4' })).toBeVisible();
		await expect(page.getByTestId('question-row')).toHaveCount(4);
		const expenseRow = page
			.getByTestId('question-row')
			.filter({ hasText: "Approve …'s travel expenses of …?" });
		await expect(expenseRow).toContainText('1 waiting');
		await expect(page.getByTestId('waiting-count')).toHaveText('4');
		await expect(page.getByRole('radio', { name: 'Me · 4' })).toBeVisible();

		const d2 = await sim(page, 'newDecision', {
			workflowId: wfId,
			actionKey: 'ask_expenses',
			question: "Approve Mia's travel expenses of €690?",
			questionTemplate: "Approve [who]'s travel expenses of [amount]?",
			context: [['claim', '#E-202']]
		});
		await expect(expenseRow).toContainText('2 waiting');
		await expect(page.getByTestId('waiting-count')).toHaveText('5');
		await expect(page.getByRole('radio', { name: 'Me · 5' })).toBeVisible();

		// External decision.answered decrements open count live without reload.
		await page.evaluate(async (decisionId) => {
			const res = await fetch(`/api/runtime/operations/requests/${decisionId}`);
			const body = (await res.json()) as { data: Decision };
			const target = body.data;
			await fetch(
				`/api/runtime/workflows/${target.workflowId}/instances/${target.runId}/actions/${target.id}/submit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: crypto.randomUUID(),
						requestId: target.requestId,
						payload: { decision: 'approve' }
					})
				}
			);
		}, d1);

		await expect(expenseRow).toContainText('1 waiting');
		await expect(page.getByTestId('waiting-count')).toHaveText('4');
		await expect(page.getByRole('radio', { name: 'Me · 4' })).toBeVisible();

		// Answering the last open decision removes the zero-open question live without reload.
		await page.evaluate(async (decisionId) => {
			const res = await fetch(`/api/runtime/operations/requests/${decisionId}`);
			const body = (await res.json()) as { data: Decision };
			const target = body.data;
			await fetch(
				`/api/runtime/workflows/${target.workflowId}/instances/${target.runId}/actions/${target.id}/submit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: crypto.randomUUID(),
						requestId: target.requestId,
						payload: { decision: 'approve' }
					})
				}
			);
		}, d2);

		await expect(expenseRow).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'QUESTIONS · 3' })).toBeVisible();
		await expect(page.getByTestId('question-row')).toHaveCount(3);
		await expect(page.getByTestId('waiting-count')).toHaveText('3');
		await expect(page.getByRole('radio', { name: 'Me · 3' })).toBeVisible();
	});

	test('Show only URL-synced filters persist across reload and columns sort by fact and Waiting', async ({
		page
	}) => {
		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		const costChip = page.getByTestId('filter-chip').filter({ hasText: 'Extra cost up to €7' });
		await costChip.click();
		await expect(costChip).toHaveAttribute('aria-pressed', 'true');
		await expect(page).toHaveURL(/f\.extra_cost\.max=7/);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(2);
		await expect(page.getByTestId('question-decision-row')).toContainText(['#E-101', '#E-102']);

		await reload(page);
		await expect(costChip).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByTestId('question-decision-row')).toHaveCount(2);

		await costChip.click();
		await expect(page.getByTestId('question-decision-row')).toHaveCount(3);

		const extraCostBtn = page.getByRole('button', { name: 'Extra cost', exact: true });
		await extraCostBtn.click();
		await expect(page.locator('th', { hasText: 'Extra cost' })).toHaveAttribute(
			'aria-sort',
			'ascending'
		);
		await expect(page).toHaveURL(/sort=f\.extra_cost/);
		await expect(page.getByTestId('question-decision-row')).toContainText([
			'#E-101',
			'#E-102',
			'#E-103'
		]);

		await extraCostBtn.click();
		await expect(page.locator('th', { hasText: 'Extra cost' })).toHaveAttribute(
			'aria-sort',
			'descending'
		);
		await expect(page).toHaveURL(/sort=-f\.extra_cost/);
		await expect(page.getByTestId('question-decision-row')).toContainText([
			'#E-103',
			'#E-102',
			'#E-101'
		]);

		const waitingBtn = page.getByRole('button', { name: 'Waiting', exact: true });
		await waitingBtn.click();
		await expect(page.locator('th', { hasText: 'Waiting' })).toHaveAttribute(
			'aria-sort',
			'ascending'
		);
		await waitingBtn.click();
		await expect(page.locator('th', { hasText: 'Waiting' })).toHaveAttribute(
			'aria-sort',
			'descending'
		);
		await expect(page).toHaveURL(/sort=-asked/);
	});

	test('single-row immediate answer keeps row in place until reload and links to One by one ?d=', async ({
		page
	}) => {
		await open(page, '/waiting');
		const { questionKey, ids } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		const rows = page.getByTestId('question-decision-row');
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(0).getByRole('link', { name: '#E-101' })).toHaveAttribute(
			'href',
			`/waiting?d=${ids[0]}`
		);

		await rows.nth(0).getByTestId('row-answer-btn').filter({ hasText: 'Approve' }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(rows.nth(0)).toHaveAttribute('data-status', 'answered');
		await expect(rows.nth(0)).toContainText('Approve · just now');
		await expect(rows.nth(0)).toContainText('Answered');
		await expect(page.getByTestId('question-subtitle')).toContainText('2 waiting');
		await expect(page.getByTestId('waiting-count')).toHaveText('5');

		await reload(page);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(2);
		await page.getByRole('link', { name: '#E-102' }).click();
		await expect(page).toHaveURL(`/waiting?d=${ids[1]}`);
		await expect(page.getByTestId('decision-question')).toHaveText(
			"Approve Mia's travel expenses of €690?"
		);
	});

	test('bulk select, confirm dialog with note, and natural 5s Undo expiry flush without waitForTimeout', async ({
		page
	}) => {
		await trackBulkAnswerPosts(page);
		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		await page.getByTestId('select-all').check();
		await expect(page.getByTestId('bulk-actions')).toContainText('3 selected');
		await expect(page.getByTestId('bulk-answer-btn')).toHaveText(['Approve', 'Ask for receipts']);
		await page.getByTestId('bulk-clear').click();
		await expect(page.getByTestId('bulk-actions')).toHaveCount(0);

		const checkboxes = page.getByTestId('row-checkbox');
		await checkboxes.nth(0).check();
		await checkboxes.nth(1).check();
		await expect(page.getByTestId('bulk-actions')).toContainText('2 selected');
		await expect(page.getByTestId('select-all')).toHaveJSProperty('indeterminate', true);

		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		const dialog = page.getByRole('dialog', { name: 'Approve for 2 runs?' });
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText('Jonas is paid with the next payroll.');
		await expect(dialog.getByTestId('bulk-confirm-items')).toHaveText('#E-101, #E-102');
		await dialog.getByTestId('bulk-note').fill('Batch approved');
		await expect(dialog.getByTestId('bulk-confirm-submit')).toHaveText('Approve for 2 runs');
		await dialog.getByTestId('bulk-confirm-submit').click();

		await expect(page.getByTestId('bulk-bar')).toContainText(
			'Approve for 2 runs. The runs carried on from where they were waiting.'
		);
		await expect(page.getByTestId('bulk-undo')).toBeVisible();
		await expect(page.getByTestId('question-subtitle')).toContainText('1 waiting');
		await expect(page.getByTestId('question-decision-row').nth(0)).toHaveAttribute(
			'data-status',
			'answered'
		);
		await expect(page.getByTestId('question-decision-row').nth(1)).toHaveAttribute(
			'data-status',
			'answered'
		);
		expect(
			await page.evaluate(
				() =>
					(window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls.length
			)
		).toBe(0);

		await expect(page.getByTestId('bulk-undo')).toHaveCount(0, { timeout: 10_000 });
		await expect(page.getByRole('button', { name: 'Dismiss' })).toBeVisible();
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						(window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls.length
				)
			)
			.toBe(1);
		const calls = await page.evaluate(
			() => (window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls
		);
		expect(calls[0].note).toBe('Batch approved');
		expect(calls[0].answers).toHaveLength(2);
		await expect(page.getByTestId('waiting-count')).toHaveText('4');

		await reload(page);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(1);
		await expect(page.getByTestId('question-decision-row').first()).toContainText('#E-103');
	});

	test('My teams mode on /waiting/questions?team=1 and detail ?team=1', async ({ page }) => {
		await open(page, '/waiting/questions?team=1');
		await expect(page.getByRole('radio', { name: 'My teams · 3' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
		await expect(page.getByRole('heading', { name: 'QUESTIONS · 3' })).toBeVisible();
		await page.getByTestId('question-row').first().click();
		await expect(page).toHaveURL(/\/waiting\/questions\/.*\?team=1$/);
		await expect(page.getByTestId('question-subtitle')).toContainText(
			'waits on your teams · 1 waiting'
		);
		await expect(page.getByRole('link', { name: '← All questions' })).toHaveAttribute(
			'href',
			'/waiting/questions?team=1'
		);
	});

	// Tier 2 additions (F16)
	test('bulk Undo within 5s sends ZERO HTTP requests and persists open rows across reload', async ({
		page
	}) => {
		await trackBulkAnswerPosts(page);
		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		const checkboxes = page.getByTestId('row-checkbox');
		await checkboxes.nth(0).check();
		await checkboxes.nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();

		await expect(page.getByTestId('bulk-undo')).toBeVisible();
		await expect(page.getByTestId('question-subtitle')).toContainText('1 waiting');
		await page.getByTestId('bulk-undo').click();

		await expect(page.getByTestId('bulk-bar')).toHaveCount(0);
		await expect(page.getByTestId('question-subtitle')).toContainText('3 waiting');
		for (let i = 0; i < 3; i++) {
			await expect(page.getByTestId('question-decision-row').nth(i)).toHaveAttribute(
				'data-status',
				'open'
			);
		}
		expect(
			await page.evaluate(
				() =>
					(window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls.length
			)
		).toBe(0);

		await reload(page);
		await expect(page.getByTestId('question-subtitle')).toContainText('3 waiting');
		await expect(page.getByTestId('question-decision-row')).toHaveCount(3);
	});

	test('navigating away before 5s expires flushes POST /api/runtime/operations/requests/submit-batch immediately', async ({
		page
	}) => {
		await trackBulkAnswerPosts(page);
		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		await page.getByTestId('select-all').check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();

		await page.getByRole('link', { name: '← All questions' }).click();
		await expect(page).toHaveURL('/waiting/questions');
		await expect
			.poll(() =>
				page.evaluate(
					() =>
						(window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls.length
				)
			)
			.toBe(1);
		await expect(page.getByRole('heading', { name: 'QUESTIONS · 3' })).toBeVisible();
		await expect(
			page.getByTestId('question-row').filter({ hasText: "Approve …'s travel expenses of …?" })
		).toHaveCount(0);
	});

	test('partial alreadyAnswered conflict during 5s bulk Undo window', async ({ page }) => {
		await open(page, '/waiting');
		const { questionKey, ids } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		const checkboxes = page.getByTestId('row-checkbox');
		await checkboxes.nth(0).check();
		await checkboxes.nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();
		await expect(page.getByTestId('bulk-undo')).toBeVisible();

		await page.evaluate(async (secondId) => {
			const res = await fetch(`/api/runtime/operations/requests/${secondId}`);
			const body = (await res.json()) as { data: Decision };
			const target = body.data;
			await fetch(
				`/api/runtime/workflows/${target.workflowId}/instances/${target.runId}/actions/${target.id}/submit`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						operationId: crypto.randomUUID(),
						requestId: target.requestId,
						payload: { decision: 'ask_for_receipts' }
					})
				}
			);
		}, ids[1]);

		await expect(page.getByTestId('bulk-undo')).toHaveCount(0, { timeout: 10_000 });
		await expect(page.getByTestId('bulk-bar')).toContainText(
			'Approve for 1 run. #E-102 was already answered.'
		);
		await expect(page.getByTestId('question-decision-row').nth(1)).toContainText(
			'Ask for receipts'
		);
	});

	test('non-bulk form-kind decision cannot be selected or bulk-answered and renders Open link', async ({
		page
	}) => {
		const q: DecisionQuestion = {
			key: 'wf_form/ask_form',
			question: 'Provide compliance details',
			workflowId: 'wf_form',
			workflowName: 'Compliance review',
			spacePath: 'Finance',
			open: 1,
			oldestAt: new Date().toISOString(),
			facts: [{ key: 'case', label: 'Case', type: 'text' }],
			answers: [],
			canEdit: true
		};
		const formDecision: Decision = {
			id: 'act_q_form',
			requestId: 'req_q_form',
			runId: 'run_q_form',
			workflowId: 'wf_form',
			workflowName: 'Compliance review',
			spaceId: 'sp_finance',
			spacePath: 'Finance',
			question: 'Provide compliance details',
			why: null,
			facts: [{ label: 'Case', value: '#C-9' }],
			questionKey: 'wf_form/ask_form',
			factValues: { case: '#C-9' },
			warning: null,
			answer: {
				kind: 'form',
				schema: {
					notes: { type: 'string', required: true, label: 'Notes', order: 1 }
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
			'/api/runtime/operations/queues',
			200,
			{ success: true, data: { items: [q] } },
			'GET'
		);
		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/query',
			200,
			{ success: true, data: { items: [formDecision], counts: { me: 1, team: 0 } } },
			'POST'
		);

		await open(page, '/waiting/questions/wf_form/ask_form');
		await expect(page.getByTestId('question-decision-row')).toHaveCount(1);
		await expect(page.getByTestId('row-checkbox')).toHaveCount(0);
		await expect(page.getByTestId('row-answer-btn')).toHaveCount(0);
		await expect(page.getByRole('link', { name: 'Open' })).toHaveAttribute(
			'href',
			'/waiting?d=act_q_form'
		);
	});

	test('filtered empty state copy, fresh empty states, and LoadError recovery on /waiting/questions', async ({
		page
	}) => {
		await open(page, '/welcome?page=7', 'fresh');
		await page.getByTestId('setup-primary').click();
		await expect(page).toHaveURL('/');
		await page.goto('/waiting/questions');
		await expect(page.getByTestId('questions-empty')).toHaveText('Nothing is waiting on you.');
		await page.getByRole('radio', { name: 'My teams · 0' }).click();
		await expect(page.getByTestId('questions-empty')).toHaveText(
			'Nothing is waiting on your teams.'
		);

		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}?f.claim=NONEXISTENT`);
		await expect(page.getByTestId('question-filtered-empty')).toHaveText(
			'Nothing waiting matches. Turn a filter off to see the rest.'
		);
		await page.goto(`/waiting/questions/${questionKey}?f.employee=Jana+Weber`);
		await expect(page.getByTestId('question-decision-row')).toHaveCount(2);
		const janaChip = page.getByTestId('filter-chip').filter({ hasText: 'Employee: Jana Weber' });
		await expect(janaChip).toHaveAttribute('aria-pressed', 'true');
		await janaChip.click();
		await expect(page.getByTestId('question-decision-row')).toHaveCount(3);

		await interceptApiStatus(
			page,
			'/api/runtime/operations/queues',
			500,
			{ success: false, error: 'server_error', message: 'Failed' },
			'GET'
		);
		await open(page, '/waiting/questions');
		await expect(page.getByTestId('load-error')).toContainText(
			'Waiting questions could not be loaded right now.'
		);
		await clearApiIntercepts(page);
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect(page.getByTestId('question-row')).toHaveCount(3);
	});

	test('viewer permission gating and single-row 409 INPUT_ALREADY_ANSWERED conflict', async ({
		page
	}) => {
		await open(page, '/waiting');
		const { questionKey, ids } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);
		await page.waitForFunction(() => !!window.__mock);

		await sim(page, 'setPermissions', 'viewer');
		await reload(page);
		await expect(page.getByTestId('edit-question')).toHaveCount(0);
		await expect(page.getByTestId('select-all')).toHaveCount(0);
		await expect(page.getByTestId('row-checkbox')).toHaveCount(0);
		await expect(page.getByTestId('row-answer-btn')).toHaveCount(0);

		await sim(page, 'setPermissions', 'owner');
		await reload(page);
		const latestDecision = await page.evaluate(async (id) => {
			const res = await fetch(`/api/runtime/operations/requests/${id}`);
			const body = (await res.json()) as { data: Decision };
			return body.data;
		}, ids[0]);

		await interceptApiStatus(
			page,
			`/actions/${ids[0]}/submit`,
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
			`/api/runtime/operations/requests/${ids[0]}`,
			200,
			{
				success: true,
				data: {
					...latestDecision,
					status: 'answered',
					answered: {
						value: 'ask_for_receipts',
						label: 'Ask for receipts',
						note: null,
						by: 'u_other',
						at: new Date().toISOString()
					}
				}
			},
			'GET'
		);

		const firstRow = page.getByTestId('question-decision-row').first();
		await firstRow.getByTestId('row-answer-btn').filter({ hasText: 'Approve' }).click();
		await expect(page.getByTestId('question-error')).toHaveText('Someone answered this already.');
		await expect(firstRow).toHaveAttribute('data-status', 'answered');
		await expect(firstRow).toContainText('Ask for receipts');
	});
});

test.describe('M1–M4 targets', () => {
	test('TopBar waiting-count pill drops immediately during 5s bulk Undo window and restores on Undo', async ({
		page
	}) => {
		await trackBulkAnswerPosts(page);
		await open(page, '/waiting');
		const { questionKey } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		await expect(page.getByTestId('waiting-count')).toHaveText('6');
		const checkboxes = page.getByTestId('row-checkbox');
		await checkboxes.nth(0).check();
		await checkboxes.nth(1).check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();

		await expect(page.getByTestId('bulk-undo')).toBeVisible();
		await expect(page.getByTestId('waiting-count')).toHaveText('4');
		expect(
			await page.evaluate(
				() =>
					(window as unknown as { __answerManyCalls: AnswerManyCall[] }).__answerManyCalls.length
			)
		).toBe(0);

		await page.getByTestId('bulk-undo').click();
		await expect(page.getByTestId('waiting-count')).toHaveText('6');
	});

	test('bulk answer invalid items surface question-error without a 0-run green banner', async ({
		page
	}) => {
		await open(page, '/waiting');
		const { questionKey, ids } = await seedExpenseBatch(page);
		await page.goto(`/waiting/questions/${questionKey}`);

		await interceptApiStatus(
			page,
			'/api/runtime/operations/requests/submit-batch',
			200,
			{
				success: true,
				data: {
					answered: [],
					alreadyAnswered: [],
					invalid: [{ decisionId: ids[0], code: 'INPUT_INVALID_PAYLOAD' }]
				}
			},
			'POST'
		);

		await page.getByTestId('row-checkbox').first().check();
		await page.getByTestId('bulk-answer-btn').filter({ hasText: 'Approve' }).click();
		await page.getByTestId('bulk-confirm-submit').click();

		await expect(page.getByTestId('bulk-undo')).toHaveCount(0, { timeout: 10_000 });
		await expect(page.getByTestId('bulk-bar')).toHaveCount(0);
		await expect(page.getByTestId('question-error')).toContainText('#E-101');
		await expect(page.getByTestId('question-decision-row').first()).toHaveAttribute(
			'data-status',
			'open'
		);
		await expect(page.getByTestId('question-subtitle')).toContainText('3 waiting');
	});
});
