import { describe, expect, it, vi } from 'vitest';
import { setupServer } from 'msw/node';
import {
	ApiRequestError,
	apiBase,
	configureRequests,
	core,
	management,
	setApiBase,
	sourceConflictOf
} from '#lib/api/client.js';
import type { LimitRefusal } from '#lib/api/types.js';
import { availableValuesAt } from '#lib/domain/editor/graph.js';
import { CARD_HEIGHT_BASE, CARD_WIDTH, layoutExecutionPlan } from '#lib/domain/editor/layout.js';
import { startOfDay } from './db';
import { handlers } from './handlers';
import { evaluateMockRepl } from './repl';
import { createEngine } from './runtime';
import { createSimulator } from './simulator';

describe('mock fixtures', () => {
	it('acme is the busy company from the spec', () => {
		const e = createEngine('acme');
		const top = e.tree().top;
		const r = e.rollup({ spaceId: top.id });
		expect(e.visibleChildren(top.id)).toHaveLength(5);
		expect(r.spaces).toBe(5);
		expect(r.workflows).toBe(68);
		expect(r.waiting).toBe(6);
		const rows = e.visibleChildren(top.id).map((s) => e.spaceRow(s));
		expect(rows.filter((x) => x.rollup.failing + x.rollup.waiting > 0)).toHaveLength(4);
		const sales = rows.find((x) => x.space.name === 'Sales')!;
		expect(sales.rollup.handsWorkTo[0]).toMatchObject({
			toSpaceName: 'Finance',
			workflowName: 'Create invoice'
		});
	});

	it('fresh has only the top space and setup is not finished', () => {
		const e = createEngine('fresh');
		expect(e.db.spaces).toHaveLength(1);
		expect(e.setup().finished).toBe(false);
	});
});

describe('mock engine P0/P1/P2 contracts', () => {
	it('supports creating nested Region spaces (EMEA > DACH) and rejects cross-dimension nesting', () => {
		const e = createEngine('acme');
		const created = e.createSpace({ name: 'Austria', parentId: 'sp_emea' });
		expect(created.dimensionId).toBe('dim_region');
		expect(created.parentId).toBe('sp_emea');
		expect(() =>
			e.createSpace({ name: 'Bad', parentId: 'sp_emea', dimensionId: 'dim_function' })
		).toThrow('A region is always top level.');
	});

	it('supports 7-page onboarding, invites sent at once, and GettingStarted.invite.detail', () => {
		const e = createEngine('fresh');
		e.patchSetup({ page: 3, company: { name: 'Nordic Gear', description: 'Outdoor gear' } });
		expect(e.db.workspace.name).toBe('Nordic Gear');
		expect(e.db.workspace.description).toBe('Outdoor gear');

		const sent = e.invite({ emails: ['a@nordic.example', 'b@nordic.example'], role: 'member' });
		expect(sent.invitations.map((i) => i.link?.includes('/invitations/accept?tenant='))).toEqual([
			true,
			true
		]);
		expect(e.people.invitations).toHaveLength(2);

		const finished = e.finishSetup();
		expect(finished.finished).toBe(true);
		expect(e.gettingStarted().items.find((i) => i.key === 'invite')?.state).toBe('done');
	});

	it('supports Spec 11/13 §1.9 By question, filtering/sorting, answerMany, operationId idempotency', () => {
		const e = createEngine('acme');
		const sim = createSimulator(e);
		// Add a second decision for the same questionKey to test grouping & bulk answer
		const existing = e
			.decisions('me', 'open')
			.items.find((d) => d.question.startsWith('Ship order'))!;
		const d2 = sim.newDecision({
			workflowId: existing.workflowId,
			actionKey: 'ask_split',
			question: 'Ship order #1043 in two parts?',
			questionTemplate: 'Ship order [Order] in two parts?',
			context: [
				['Order', '#1043'],
				['Extra shipping', '€12.50']
			]
		});

		const questions = e.decisionQuestions('me');
		const splitQ = questions.items.find((q) => q.key === existing.questionKey)!;
		expect(splitQ.open).toBe(2);
		expect(splitQ.question).toBe('Ship order … in two parts?');

		const filtered = e.decisions('me', 'open', {
			question: existing.questionKey,
			filters: { 'f.Extra shipping.min': 10 }
		});
		expect(filtered.items.map((x) => x.id)).toEqual([d2]);

		// Idempotent single submit
		const s1 = e.submitDecision(
			existing.workflowId,
			existing.runId,
			existing.id,
			{ decision: 'split' },
			undefined,
			'op_single_1'
		);
		const s2 = e.submitDecision(
			existing.workflowId,
			existing.runId,
			existing.id,
			{ decision: 'split' },
			undefined,
			'op_single_1'
		);
		expect(s2).toEqual(s1);

		// Bulk answer + idempotency
		const b1 = e.answerMany({
			operationId: 'op_bulk_1',
			answers: [
				{ decisionId: existing.id, value: 'split' },
				{ decisionId: d2, value: 'approve' }
			]
		});
		expect(b1.alreadyAnswered).toHaveLength(1);
		expect(b1.answered).toHaveLength(1);
		const b2 = e.answerMany({
			operationId: 'op_bulk_1',
			answers: [{ decisionId: d2, value: 'approve' }]
		});
		expect(b2).toEqual(b1);
	});

	it('emits missing broadcasts (connection.changed, space.changed, space.created) and enforces permissions & limits', async () => {
		const e = createEngine('acme');
		const sim = createSimulator(e);
		const stream = e.bus.openStream('tab_x', null);
		const events: string[] = [];
		const reader = stream.getReader();
		const pump = (async () => {
			const dec = new TextDecoder();
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				events.push(dec.decode(value));
			}
		})();

		e.bus.setTopics('tab_x', ['contents:sp_top', 'contents:sp_marketing', 'rollup:sp_marketing']);
		e.updateWorkspace({ name: 'Acme Updated' });
		e.createConnection({
			title: 'Acme Stripe',
			integrationId: 'stripe_api_key',
			connectionId: 'c_new',
			connectionParameters: { api_key: { $entered: true } },
			sealedSecrets: { api_key: 'sealed' }
		});
		e.createSpace({ name: 'Email', parentId: 'sp_marketing' });

		await new Promise((r) => setTimeout(r, 10));
		const combined = events.join('');
		expect(combined).toContain('event: space.changed');
		expect(combined).toContain('event: connection.changed');
		expect(combined).toContain('event: space.created');
		expect(combined).toContain('event: rollup.changed');

		// Enforcement checks
		sim.setPermissions('viewer');
		expect(() => e.updateWorkspace({ name: 'Nope' })).toThrow('Only an admin or owner');
		expect(() => e.createSpace({ name: 'Nope', parentId: 'sp_top' })).toThrow('permission');

		sim.setPermissions('owner');
		const active = e.apiKeys.filter((k) => !k.is_revoked).length;
		sim.setLimit('maxApiKeys', active);
		expect(() => e.createApiKey({ name: 'CI' })).toThrow('maxApiKeys limit');
		sim.setLimit('maxApiKeys', null);
		expect(e.createApiKey({ name: 'CI' }).name).toBe('CI');

		void reader.cancel();
		void pump;
	});

	it('decisions .max/.min exclude missing facts and ignore whitespace-only bounds', () => {
		const e = createEngine('acme');
		const maxRes = e.decisions('me', 'open', { filters: { 'f.Amount.max': 1000 } });
		expect(maxRes.items).toHaveLength(0);

		const minRes = e.decisions('me', 'open', { filters: { 'f.Amount.min': 1000 } });
		expect(minRes.items).toHaveLength(1);

		// Whitespace-only filter values must be ignored rather than coerced to 0
		const wsRes = e.decisions('me', 'open', {
			filters: { 'f.Amount.max': '   ', 'f.Amount.min': '   ' }
		});
		expect(wsRes.items).toHaveLength(3);
	});

	it('patchSetup validates all fields before mutating setup.page or workspace', () => {
		const e = createEngine('fresh');
		const initialPage = e.setup().page;
		const initialName = e.db.workspace.name;

		expect(() =>
			e.patchSetup({
				page: 5,
				company: { name: '   ', description: 'Bad' }
			})
		).toThrow('Give your company a name.');
		expect(e.setup().page).toBe(initialPage);
		expect(e.db.workspace.name).toBe(initialName);
	});

	it('refuses going over a limit with LIMIT_EXCEEDED, its limit and maximum, over MSW', async () => {
		const e = createEngine('acme');
		const sim = createSimulator(e);
		sim.setLimit('maxApiKeys', e.apiKeys.filter((k) => !k.is_revoked).length);
		sim.setLimit('maxWorkflows', e.db.workflows.length);

		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		const refused: LimitRefusal[] = [];
		setApiBase('https://api.test.invalid');
		configureRequests({
			tenant: 'org_acme',
			strip: true,
			token: () => Promise.resolve(null),
			onLimit: (r) => refused.push(r)
		});
		try {
			// The management API (plain body) and the runtime API (envelope) carry the same fields.
			await expect(management.createApiKey('My Key')).rejects.toMatchObject({
				status: 403,
				code: 'LIMIT_EXCEEDED'
			});
			await expect(core.createWorkflow({ name: 'One more' })).rejects.toMatchObject({
				status: 403,
				code: 'LIMIT_EXCEEDED',
				message: `This workspace has reached its limit of ${e.db.workflows.length} workflows.`
			});
			expect(refused).toHaveLength(2);
			expect(refused[0]).toMatchObject({
				code: 'LIMIT_EXCEEDED',
				limit: 'maxApiKeys',
				maximum: e.apiKeys.filter((k) => !k.is_revoked).length
			});
			expect(refused[1]).toMatchObject({
				code: 'LIMIT_EXCEEDED',
				limit: 'maxWorkflows',
				maximum: e.db.workflows.length
			});
			// Revoking is not limited.
			await expect(management.revokeApiKey(e.apiKeys[0].id)).resolves.toBeUndefined();
		} finally {
			configureRequests({ onLimit: undefined });
			setApiBase(prevBase);
			server.close();
		}
	});
});

describe('mock engine Spec 14/15 editor foundations', () => {
	it('seeds rich ExecutionPlans, aligns RunStep.stepId, handles WaitForSignal & emits iterationStats', () => {
		const e = createEngine('acme');

		// wf_reorder runs 5 steps (its conditional is none) and fails at step 2 with aligned stepId
		const reorderSteps = e.steps('run_8f2c41');
		expect(reorderSteps).toHaveLength(5);
		expect(reorderSteps[1]).toMatchObject({
			stepId: 'step-3',
			number: 2,
			stepName: 'Order from supplier',
			status: 'failed'
		});
		// Every step says whether it was named and what it continues; every id is a step id (D1).
		for (const s of reorderSteps) {
			expect(s.stepId).toMatch(/^[a-z0-9-]{1,64}$/);
			expect(s.named).toBe(true);
			expect(s.continuationOf).toBeNull();
		}
		const reorderDetail = e.runDetail('run_8f2c41');
		expect(reorderDetail.runLabel).toBe('hourly reorder');
		expect(reorderDetail.inputs).toMatchObject({ warehouse: 'Leipzig' });

		// Split shipments waiting run stops at WaitForSignal step-ask-split
		const splitDecision = e
			.decisions('me', 'open')
			.items.find((d) => d.question.includes('#1042'))!;
		const splitSteps = e.steps(splitDecision.runId);
		const waitStep = splitSteps.find((s) => s.stepId === 'step-ask-split');
		expect(waitStep?.status).toBe('suspended');
		expect(splitSteps.find((s) => s.stepId === 'step-route')?.status).toBe('not_run');

		// Translate articles for DACH emits iterationStats on Split step
		const wfTranslate = e.db.workflows.find((w) => w.name === 'Translate articles for DACH')!;
		const translateRun = e.db.runs.find(
			(r) => r.workflowId === wfTranslate.id && r.status === 'completed'
		)!;
		const translateSteps = e.steps(translateRun.id);
		const loopStep = translateSteps.find((s) => s.stepId === 'step-for-each');
		expect(loopStep?.iterationStats).toBeDefined();
		expect(loopStep?.iterationStats?.total).toBe(5);
	});

	it('lays out every seeded acme plan with zero overlaps, fades wf_reorder run_8f2c41 untaken Done, and scopes wf_005 step-ai-translate', () => {
		const e = createEngine('acme');

		// Every seeded acme plan has 0 bounding-box overlaps
		for (const [wfId, rec] of Object.entries(e.db.plans ?? {})) {
			if (!rec.live) continue;
			const { nodes } = layoutExecutionPlan(rec.live);
			const checkable = nodes.filter(
				(n) => n.type !== 'box' && n.type !== 'orphanGroup' && n.type !== 'spacer'
			);
			for (let i = 0; i < checkable.length; i++) {
				const a = checkable[i];
				const aw = a.width ?? CARD_WIDTH;
				const ah = a.height ?? CARD_HEIGHT_BASE;
				for (let j = i + 1; j < checkable.length; j++) {
					const b = checkable[j];
					const bw = b.width ?? CARD_WIDTH;
					const bh = b.height ?? CARD_HEIGHT_BASE;
					const ox = a.position.x < b.position.x + bw && a.position.x + aw > b.position.x;
					const oy = a.position.y < b.position.y + bh && a.position.y + ah > b.position.y;
					expect(ox && oy, `Overlap in ${wfId}: ${a.id} vs ${b.id}`).toBe(false);
				}
			}
		}

		// wf_reorder run_8f2c41 fades untaken No -> Done end pill
		const reorderPlan = e.db.plans!.wf_reorder.live!;
		const reorderLayout = layoutExecutionPlan(reorderPlan, {
			runMode: true,
			runSteps: e.steps('run_8f2c41')
		});
		const noDone = reorderLayout.nodes.find((n) => n.id === 'end:finish-done#1');
		expect(noDone?.type === 'endPill' && noDone.data.faded).toBe(true);
		expect(noDone?.type === 'endPill' && noDone.data.runStatus).toBeUndefined();

		// wf_005 step-ai-translate receives step-fetch-articles (guaranteed: true)
		const wf005 = e.db.workflows.find((w) => w.name === 'Translate articles for DACH')!;
		const wf005Plan = e.db.plans![wf005.id].live!;
		const toolScope = availableValuesAt(wf005Plan, 'step-ai-translate');
		expect(toolScope.entries.find((x) => x.stepId === 'step-fetch-articles')?.guaranteed).toBe(
			true
		);
	});

	it('includes paused runs in listRuns({ show: "waiting" }) (A1)', () => {
		const e = createEngine('acme');
		const top = e.tree().top;
		const running = e.listRuns({
			spaceId: top.id,
			range: 'today',
			show: 'running',
			page: 0,
			size: 50
		}).content[0];
		expect(running).toBeDefined();
		e.pauseRun(running.id);

		const waitingPage = e.listRuns({
			spaceId: top.id,
			range: 'today',
			show: 'suspended',
			page: 0,
			size: 50
		});
		const found = waitingPage.content.find((r) => r.id === running.id);
		expect(found).toBeDefined();
		expect(found?.status).toBe('paused');
	});

	it('preserves today handoffs and running offsets without future-dated runs immediately after midnight Europe/Berlin', () => {
		for (const stamp of [
			'2026-11-28T00:00:00.000+01:00',
			'2026-11-28T00:00:01.000+01:00',
			'2026-11-28T00:00:02+01:00',
			'2026-11-28T00:06:30+01:00'
		]) {
			vi.useFakeTimers();
			try {
				const nowMs = new Date(stamp).getTime();
				vi.setSystemTime(nowMs);
				const e = createEngine('acme');
				const top = e.tree().top;
				const rows = e.visibleChildren(top.id).map((s) => e.spaceRow(s));

				// Zero future-dated runs (including Issue refunds child runs)
				const futureRuns = e.db.runs.filter((r) => Date.parse(r.startedAt) > nowMs);
				expect(futureRuns).toEqual([]);

				const sales = rows.find((x) => x.space.name === 'Sales')!;
				expect(sales.rollup.handoffsToday).toBeGreaterThan(0);
				expect(sales.rollup.handsWorkTo[0]).toMatchObject({
					toSpaceName: 'Finance',
					workflowName: 'Create invoice'
				});

				const marketing = rows.find((x) => x.space.name === 'Marketing')!;
				expect(marketing.rollup.handoffsToday).toBeGreaterThan(0);
				expect(marketing.rollup.handsWorkTo[0]).toMatchObject({
					toSpaceName: 'Sales',
					workflowName: 'Qualify lead'
				});

				const operations = rows.find((x) => x.space.name === 'Operations')!;
				expect(operations.rollup.handoffsToday).toBeGreaterThan(0);
				expect(operations.rollup.handsWorkTo).toHaveLength(2);
				expect(operations.rollup.handsWorkTo.map((h) => h.workflowName).sort()).toEqual([
					'Create invoice',
					'Issue refunds'
				]);

				const topRollup = e.rollup({ spaceId: top.id });
				expect(topRollup.running).toBeGreaterThanOrEqual(4);
				expect(topRollup.runsToday).toBeGreaterThanOrEqual(4);
			} finally {
				vi.useRealTimers();
			}
		}
	});

	it('keeps wf_reorder latest run as failed run_8f2c41 and prevents FAILING workflows from turning running at top-of-hour', () => {
		const failingNames = [
			'Re-order stock below threshold',
			'Sync ad spend to the books',
			'Import bank statements'
		];
		for (const stamp of [
			'2026-11-28T08:00:02Z',
			'2026-11-28T08:00:30Z',
			'2026-11-28T08:01:44Z',
			'2026-11-28T08:03:00Z',
			'2026-11-28T08:30:00Z'
		]) {
			vi.useFakeTimers();
			try {
				vi.setSystemTime(new Date(stamp).getTime());
				const e = createEngine('acme');

				const reorderRuns = e.listRuns({
					workflowId: 'wf_reorder',
					range: '7d',
					page: 0,
					size: 10
				}).content;
				expect(reorderRuns[0]).toMatchObject({
					id: 'run_8f2c41',
					status: 'failed'
				});
				expect(e.workflowOverview('wf_reorder').workflow.lastRun).toMatchObject({
					id: 'run_8f2c41',
					status: 'failed'
				});

				for (const name of failingNames) {
					const wf = e.db.workflows.find((w) => w.name === name)!;
					const wfRuns = e.listRuns({
						workflowId: wf.id,
						range: '7d',
						page: 0,
						size: 10
					}).content;
					expect(wfRuns.length).toBeGreaterThan(0);
					expect(wfRuns[0].status).toBe('failed');
					expect(wfRuns.some((r) => r.status === 'running')).toBe(false);
				}

				const topRollup = e.rollup({ spaceId: e.tree().top.id });
				expect(topRollup.running).toBeGreaterThanOrEqual(4);
				expect(topRollup.failing).toBe(3);
			} finally {
				vi.useRealTimers();
			}
		}
	});

	it('startOfDay computes exact local midnight across spring-forward and fall-back DST days', () => {
		// Europe/Berlin spring-forward: 2026-03-29 (midnight is 2026-03-28T23:00:00.000Z)
		expect(
			new Date(startOfDay('Europe/Berlin', Date.parse('2026-03-29T14:00:00+02:00'))).toISOString()
		).toBe('2026-03-28T23:00:00.000Z');
		expect(
			new Date(startOfDay('Europe/Berlin', Date.parse('2026-03-29T00:30:00+01:00'))).toISOString()
		).toBe('2026-03-28T23:00:00.000Z');

		// Europe/Berlin fall-back: 2026-10-25 (midnight is 2026-10-24T22:00:00.000Z)
		expect(
			new Date(startOfDay('Europe/Berlin', Date.parse('2026-10-25T14:00:00+01:00'))).toISOString()
		).toBe('2026-10-24T22:00:00.000Z');
		expect(
			new Date(startOfDay('Europe/Berlin', Date.parse('2026-10-25T02:30:00+02:00'))).toISOString()
		).toBe('2026-10-24T22:00:00.000Z');
		expect(
			new Date(startOfDay('Europe/Berlin', Date.parse('2026-10-25T02:30:00+01:00'))).toISOString()
		).toBe('2026-10-24T22:00:00.000Z');

		// America/Los_Angeles spring-forward (2026-03-08) & fall-back (2026-11-01)
		expect(
			new Date(
				startOfDay('America/Los_Angeles', Date.parse('2026-03-08T14:00:00-07:00'))
			).toISOString()
		).toBe('2026-03-08T08:00:00.000Z');
		expect(
			new Date(
				startOfDay('America/Los_Angeles', Date.parse('2026-11-01T14:00:00-08:00'))
			).toISOString()
		).toBe('2026-11-01T07:00:00.000Z');
	});
});

describe('mock engine DSL 4.0 Studio, Agent catalog, and ephemeral REPL parity', () => {
	it('serves agents catalog, Lisp workflow CRUD/compile/execute, and runtimeStepId step parity over MSW', async () => {
		const e = createEngine('acme');
		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		setApiBase('https://api.test.invalid');
		configureRequests({ tenant: 'org_acme', strip: true, token: () => Promise.resolve(null) });
		try {
			// The old full list still answers without q, limit or cursor (API clients).
			const agentsList = await core.agents();
			expect(agentsList.agents.length).toBeGreaterThanOrEqual(5);

			// The catalog the console uses: pages and a grouped search of summaries…
			const first = await core.agentsPage({ limit: 3 });
			expect(first.agents).toHaveLength(3);
			expect(first.agents[0]).not.toHaveProperty('capabilities');
			const second = await core.agentsPage({ limit: 3, cursor: first.nextCursor });
			expect(second.agents.map((a) => a.id)).not.toContain(first.agents[0].id);
			const found = await core.searchCapabilities({ q: 'rows', perAgent: 1 });
			// Named for rows first; an app whose description mentions rows after it.
			expect(found.groups[0].agent.id).toBe('tables');
			expect(found.groups[0].capabilities).toHaveLength(1);
			const more = await core.agentCapabilities('tables', {
				q: 'rows',
				cursor: found.groups[0].nextCursor
			});
			// The rest of tables' matches: by name, then insert-row (by the app's description).
			expect(more.capabilities.map((c) => c.id)).toEqual(['update-rows', 'insert-row']);
			// …and schemas only for the capabilities asked for.
			const schemas = await core.capabilitySchemas([
				{ agentId: 'http', capabilityId: 'http-request' },
				{ agentId: 'http', capabilityId: 'nope' }
			]);
			expect(schemas.agents.map((a) => [a.id, a.capabilities.map((c) => c.id)])).toEqual([
				['http', ['http-request']]
			]);
			expect(schemas.notFound).toEqual([{ agentId: 'http', capabilityId: 'nope' }]);
			await expect(core.agentCapabilities('nope')).rejects.toMatchObject({ status: 404 });

			// Create workflow without spaceId (live server parity)
			const created = await core.createWorkflow({
				name: 'MSW Lisp Smoke',
				description: 'Parity test'
			});
			expect(created.id).toBeTruthy();

			const lispSource = `(ns msw.smoke
  (:require [runtara.core :as wf]
            [runtara.string :as str]))

(def config
  {:name "MSW Lisp Smoke"
   :durable true
   :state {:stage {:type :string}}})

(defn- format-tag [s]
  (str/upper-case (str/trim s)))

(defn run [data]
  (let [tag (format-tag (:orderId data))
        _ (wf/log :info tag {:id "log-total"})
        _ (wf/set-state {:stage "processed"} {:id "mark-processed"})]
    {:tag tag}))
`;
			const sidecar = {
				schemaVersion: 1,
				nodes: { 'log-total': { collapsed: false } }
			};
			const updated = await core.updateWorkflow(created.id, {
				lispSource,
				layoutSidecar: sidecar
			});
			expect(updated.success).toBe(true);
			expect(Number(updated.version)).toBe(2);

			const detail = await core.workflowDetail(created.id);
			expect(detail.lispSource).toBe(lispSource);
			expect(detail.layoutSidecar?.nodes['log-total']).toBeDefined();
			expect(detail.currentVersionNumber).toBe(2);

			// Source editing with optimistic concurrency: save against the base that was read.
			const read = await core.workflowSource(created.id, { includeSidecar: true });
			expect(read.source).toBe(lispSource);
			expect(read.version).toBe(2);
			const edited = lispSource.replace('"MSW Lisp Smoke"', '"MSW Lisp Smoke 2"');
			const saved = await core.saveWorkflowSource(created.id, {
				source: edited,
				base: { version: read.version, checksum: read.checksum }
			});
			expect(saved).toMatchObject({ saved: true, version: 3 });
			expect(saved.checksum).not.toBe(read.checksum);

			// A writer still holding the old base is refused with what is stored now.
			const stale = await core
				.saveWorkflowSource(created.id, {
					source: lispSource,
					base: { version: read.version, checksum: read.checksum }
				})
				.catch((e: unknown) => e);
			expect(stale).toBeInstanceOf(ApiRequestError);
			expect((stale as ApiRequestError).status).toBe(409);
			expect(sourceConflictOf(stale)).toEqual({
				version: 3,
				checksum: saved.checksum,
				source: edited
			});
			const missingBase = await core
				.saveWorkflowSource(created.id, { source: edited })
				.catch((e: unknown) => e);
			expect((missingBase as ApiRequestError).code).toBe('validation_error');

			const compiled = await core.compileWorkflow(created.id, updated.version);
			expect(compiled.success).toBe(true);
			expect(compiled.recompiled).toBe(true);

			const execRes = await core.executeWorkflow(created.id, {
				inputs: { data: { orderId: ' ord-1 ' }, variables: {} }
			});
			expect(execRes.instanceId).toBeTruthy();

			const stepsRes = await core.steps(created.id, execRes.instanceId);
			expect(stepsRes.data.steps.map((s) => s.stepId)).toEqual(['log-total', 'mark-processed']);

			await core.deleteWorkflow(created.id);
			await expect(core.workflowDetail(created.id)).rejects.toMatchObject({ status: 404 });

			const foldersRes = await fetch('https://api.test.invalid/api/runtime/workflows/folders');
			expect(foldersRes.status).toBe(200);
			const foldersJson = (await foldersRes.json()) as {
				folders: string[];
				counts: Array<{ path: string; workflowCount: number }>;
			};
			expect(foldersJson.folders).toContain('/');
			expect(foldersJson.counts[0]).toMatchObject({
				path: '/',
				workflowCount: e.db.workflows.length
			});
		} finally {
			setApiBase(prevBase);
			server.close();
		}
	});

	it('keeps the live version apart from the draft: set-current, save in place, read by version', async () => {
		const e = createEngine('acme');
		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		setApiBase('https://api.test.invalid');
		configureRequests({ tenant: 'org_acme', strip: true, token: () => Promise.resolve(null) });
		try {
			const created = await core.createWorkflow({ name: 'Draft Rule', description: '' });
			const v1 = `(ns draft.rule
  (:require [runtara.core :as wf]))

(def config {:name "Draft Rule"})

(defn run [data]
  (wf/log :info "one" {:id "log-one"}))
`;
			const v2 = v1.replace('"one"', '"two"');
			const v3 = v1.replace('"one"', '"three"');
			await core.updateWorkflow(created.id, { lispSource: v1 });
			const first = await core.workflowSource(created.id);
			expect(first).toMatchObject({ version: 2, latestVersion: 2, currentVersion: 2 });

			// No current version set: the latest is live, so a save makes a new live version.
			const goesLive = await core.saveWorkflowSource(created.id, {
				source: v2,
				base: { version: 2, checksum: first.checksum }
			});
			expect(goesLive).toMatchObject({ version: 3, createdVersion: true });
			expect((await core.workflowSource(created.id)).currentVersion).toBe(3);

			// Pin v3: the next save is a draft (v4); the one after rewrites v4 in place.
			await core.setCurrentVersion(created.id, 3);
			const draft = await core.saveWorkflowSource(created.id, {
				source: v3,
				base: { version: 3, checksum: goesLive.checksum }
			});
			expect(draft).toMatchObject({ version: 4, createdVersion: true });
			const again = await core.saveWorkflowSource(created.id, {
				source: v3.replace('three', 'three!'),
				base: { version: 4, checksum: draft.checksum }
			});
			expect(again).toMatchObject({ version: 4, createdVersion: false });

			const latest = await core.workflowSource(created.id);
			expect(latest).toMatchObject({
				version: 4,
				latestVersion: 4,
				currentVersion: 3,
				isLatest: true,
				isCurrent: false
			});
			expect(latest.source).toContain('three!');
			const live = await core.workflowSource(created.id, { version: 3 });
			expect(live).toMatchObject({ version: 3, isCurrent: true, isLatest: false, source: v2 });
			expect((await core.workflowDetail(created.id)).currentVersionNumber).toBe(3);
			await expect(core.workflowSource(created.id, { version: 99 })).rejects.toMatchObject({
				status: 404
			});

			// Publish: v4 becomes live, and the next save makes v5.
			await core.setCurrentVersion(created.id, 4);
			expect((await core.workflowSource(created.id)).currentVersion).toBe(4);
			const next = await core.saveWorkflowSource(created.id, {
				source: v1,
				base: { version: 4, checksum: again.checksum }
			});
			expect(next).toMatchObject({ version: 5, createdVersion: true });
			await expect(core.setCurrentVersion(created.id, 9)).rejects.toMatchObject({ status: 404 });
		} finally {
			setApiBase(prevBase);
			server.close();
		}
	});

	it('expands helpers safely against parameter shadowing and handles ; comments in REPL forms', async () => {
		const e = createEngine('acme');
		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		setApiBase('https://api.test.invalid');
		configureRequests({ tenant: 'org_acme', strip: true, token: () => Promise.resolve(null) });
		try {
			const swapHelper = '(defn- swap-sub [a b] (- a b))';
			const swapped = await core.replEval({
				source: '(swap-sub b a)',
				helpers: [swapHelper],
				locals: { a: 10, b: 3 }
			});
			expect(swapped.success).toBe(true);
			expect(swapped.value).toBe(-7);

			const nestedSwap = await core.replEval({
				source: '(swap-sub (swap-sub a b) a)',
				helpers: [swapHelper],
				locals: { a: 10, b: 3 }
			});
			expect(nestedSwap.success).toBe(true);
			expect(nestedSwap.value).toBe(-3);

			const commentedDef = await core.replEval({
				source: ';; define answer\n(def answer 42) ; trailing comment'
			});
			expect(commentedDef.success).toBe(true);
			expect(commentedDef.binding).toEqual({ name: 'answer', value: 42 });

			const stringSemiDef = await core.replEval({
				source: '(def msg "keep ; semicolon") ; comment'
			});
			expect(stringSemiDef.success).toBe(true);
			expect(stringSemiDef.binding).toEqual({ name: 'msg', value: 'keep ; semicolon' });

			const commentedDefn = await core.replEval({
				source: ';; helper\n(defn- inc-it [n] (+ n 1)) ; add one'
			});
			expect(commentedDefn.success).toBe(true);
			expect(commentedDefn.helperAdded).toBe('inc-it');

			const commentedWf = await core.replEval({
				source: ';; read state\n(wf/get-state) ; check',
				state: { stage: 'ready' }
			});
			expect(commentedWf.success).toBe(true);
			expect(commentedWf.value).toEqual({ stage: 'ready' });
		} finally {
			setApiBase(prevBase);
			server.close();
		}
	});

	it('evaluates one pure expression at POST /api/runtime/expressions/evaluate', async () => {
		const e = createEngine('acme');
		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		setApiBase('https://api.test.invalid');
		configureRequests({ tenant: 'org_acme', strip: true, token: () => Promise.resolve(null) });
		try {
			const runsBefore = e.db.runs.length;
			const tax = await core.evaluateExpression({
				source: '(* (:amount data) (:taxRate variables))',
				data: { amount: 100 },
				variables: { taxRate: 0.1 }
			});
			expect(tax).toMatchObject({ success: true, value: 10 });

			const visible = await core.evaluateExpression({
				source: '(= (:role form) "admin")',
				form: { role: 'admin' }
			});
			expect(visible).toMatchObject({ success: true, value: true });

			const unresolved = await core.evaluateExpression({ source: '(+ nope 1)' });
			expect(unresolved.success).toBe(false);
			expect(unresolved.error).toContain('nope');
			expect(e.db.runs.length).toBe(runsBefore);
		} finally {
			setApiBase(prevBase);
			server.close();
		}
	});

	it('evaluates POST /api/runtime/repl/eval and creates ZERO persisted runs, steps, or decisions', async () => {
		const e = createEngine('acme');
		const server = setupServer(...handlers(e));
		server.listen();
		const prevBase = apiBase();
		setApiBase('https://api.test.invalid');
		configureRequests({ tenant: 'org_acme', strip: true, token: () => Promise.resolve(null) });
		try {
			const runsBefore = e.db.runs.length;
			const stepsKeysBefore = Object.keys(e.db.steps).length;
			const decisionsBefore = e.db.decisions.length;

			const addRes = await core.replEval({ source: '(+ 10 32)' });
			expect(addRes.success).toBe(true);
			expect(addRes.value).toBe(42);

			const defRes = await core.replEval({ source: '(def x 7)' });
			expect(defRes.success).toBe(true);
			expect(defRes.binding).toEqual({ name: 'x', value: 7 });

			const mulRes = await core.replEval({ source: '(* x 6)', locals: { x: 7 } });
			expect(mulRes.success).toBe(true);
			expect(mulRes.value).toBe(42);

			const helperDef = '(defn- dbl [n] (* n 2))';
			const defnRes = await core.replEval({ source: helperDef });
			expect(defnRes.success).toBe(true);
			expect(defnRes.helperAdded).toBe('dbl');

			const callHelper = await core.replEval({ source: '(dbl 21)', helpers: [helperDef] });
			expect(callHelper.success).toBe(true);
			expect(callHelper.value).toBe(42);

			const setStateRes = await core.replEval({
				source: '(wf/set-state {:stage "processed"})',
				state: {},
				trace: true
			});
			expect(setStateRes.success).toBe(true);
			expect(setStateRes.state).toEqual({ stage: 'processed' });
			expect((setStateRes.trace ?? []).length).toBeGreaterThan(0);

			const getStateRes = await core.replEval({
				source: '(wf/get-state)',
				state: setStateRes.state ?? {}
			});
			expect(getStateRes.success).toBe(true);
			expect(getStateRes.value).toEqual({ stage: 'processed' });

			const parkRes = await core.replEval({
				source: '(wf/wait-for-signal {:id "g" :timeout-ms 1000})'
			});
			expect(parkRes.success).toBe(false);
			expect(parkRes.error).toContain('wait-for-signal');

			const synErr = await core.replEval({ source: '(+ 1' });
			expect(synErr.success).toBe(false);
			expect((synErr.diagnostics ?? []).length).toBeGreaterThan(0);

			const undefErr = await core.replEval({ source: '(+ undefined-repl-symbol 1)' });
			expect(undefErr.success).toBe(false);

			expect(e.db.runs).toHaveLength(runsBefore);
			expect(Object.keys(e.db.steps)).toHaveLength(stepsKeysBefore);
			expect(e.db.decisions).toHaveLength(decisionsBefore);
		} finally {
			setApiBase(prevBase);
			server.close();
		}
	});

	it('handles multi-form inputs, stray closing delimiters, and trailing ; comments in evaluateMockRepl without hanging or misparsing', async () => {
		const multiForm = await evaluateMockRepl({ source: '(+ 1 2) (+ 3 4)' });
		expect(multiForm.success).toBe(false);
		expect(multiForm.error).toBeTruthy();

		const multiFormComment = await evaluateMockRepl({ source: '(+ 1 2) ; c\n(+ 3 4)' });
		expect(multiFormComment.success).toBe(false);
		expect(multiFormComment.error).toBeTruthy();

		const strayParen = await evaluateMockRepl({ source: ')' });
		expect(strayParen.success).toBe(false);
		expect(strayParen.error).toBeTruthy();

		const multiVecWithHelper = await evaluateMockRepl({
			source: '[1 2] [3 4]',
			helpers: ['(defn- id [x] x)']
		});
		expect(multiVecWithHelper.success).toBe(false);
		expect(multiVecWithHelper.error).toBeTruthy();

		const multiMapWithHelper = await evaluateMockRepl({
			source: '{:a 1} {:b 2}',
			helpers: ['(defn- id [x] x)']
		});
		expect(multiMapWithHelper.success).toBe(false);
		expect(multiMapWithHelper.error).toBeTruthy();

		const trailingCommentAdd = await evaluateMockRepl({
			source: '(+ 1 2) ; trailing comment'
		});
		expect(trailingCommentAdd).toMatchObject({ success: true, value: 3 });

		const trailingCommentWithLocals = await evaluateMockRepl({
			source: '(+ a 2) ; trailing comment',
			locals: { a: 1 }
		});
		expect(trailingCommentWithLocals).toMatchObject({ success: true, value: 3 });

		const trailingCommentStr = await evaluateMockRepl({
			source: '(str "a; \\"b\\" ;c") ; trailing comment'
		});
		expect(trailingCommentStr).toMatchObject({ success: true, value: 'a; "b" ;c' });

		const setLiteralWithHelpers = await evaluateMockRepl({
			source: '#{(add1 1) (add1 2)}',
			helpers: ['(defn- add1 [x] (+ x 1))']
		});
		expect(setLiteralWithHelpers.success).toBe(true);
		expect(
			Array.isArray(setLiteralWithHelpers.value)
				? [...(setLiteralWithHelpers.value as number[])].sort()
				: setLiteralWithHelpers.value
		).toEqual([2, 3]);
	});

	it('createFromStart initializes valid lispSource and returns /workflows/{id} editorUrl', () => {
		const e = createEngine('acme');
		const start = e.issueStart({
			spaceId: 'sp_operations',
			source: 'request',
			name: 'Order Intake'
		});
		e.receive(start.id, 'sample');
		const created = e.createFromStart(start.id, 'Order Intake Flow', true);
		expect(created.editorUrl).toBe(`/workflows/${created.workflow.id}`);

		const detail = e.getWorkflowDetail(created.workflow.id);
		expect(typeof detail.lispSource).toBe('string');
		expect(detail.lispSource).toContain('Order Intake Flow');
		expect(detail.lispSource).toContain('(defn run');
	});
});
