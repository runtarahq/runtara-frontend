// MSW handlers: the runtara-server API, answered by the Engine.
import { http, HttpResponse, type HttpResponseResolver } from 'msw';
import type {
	AiTool,
	AnswerManyRequest,
	CapabilityRef,
	CreateOrganisationRequest,
	CreateWorkflowRequest,
	ExecuteWorkflowPayload,
	IssueStartRequest,
	MemberRole,
	OperationsRequestsQuery,
	ReplEvalRequest,
	RunFilter,
	RunRange,
	SetupPatch,
	Structure,
	SubmitDecisionRequest,
	UpdateWorkflowPayload,
	SaveSourceRequest
} from '#lib/api/types.js';
import { ApiFailure, type Engine, type ListParams } from './engine';
import { evaluateMockExpression, type MockEvaluateRequest } from './expressions';

const RT = '*/api/runtime';
const OB = '*/api/onboarding';
const LIVE = '*/api/live';

function ok<T>(engine: Engine, data: T, status = 200) {
	return HttpResponse.json(
		{ success: true, data },
		{ status, headers: { 'Live-Cursor': engine.bus.cursor() } }
	);
}

function fail(e: unknown) {
	if (e instanceof ApiFailure) {
		return HttpResponse.json(
			{ success: false, error: e.code, code: e.code, message: e.message, ...e.extra },
			{ status: e.status }
		);
	}
	console.error('[mock]', e);
	return HttpResponse.json(
		{ success: false, error: 'internal', message: String(e) },
		{ status: 500 }
	);
}

/** The management API's errors: plain { error, message } (a LIMIT_EXCEEDED also its code, limit and maximum). */
async function plainSafe(fn: () => Response | Promise<Response>): Promise<Response> {
	try {
		return await fn();
	} catch (e) {
		if (e instanceof ApiFailure && e.code === 'LIMIT_EXCEEDED') {
			return HttpResponse.json(
				{ error: 'Limit exceeded', code: e.code, message: e.message, ...e.extra },
				{ status: e.status }
			);
		}
		if (e instanceof ApiFailure)
			return HttpResponse.json({ error: e.code, message: e.message }, { status: e.status });
		throw e;
	}
}

/** Wraps a resolver so ApiFailure becomes the existing ErrorResponse. */
function safe<P extends Record<string, string | readonly string[]>>(
	fn: (info: Parameters<HttpResponseResolver<P>>[0]) => Response | Promise<Response>
): HttpResponseResolver<P> {
	return async (info) => {
		try {
			return await fn(info);
		} catch (e) {
			return fail(e);
		}
	};
}

function listParams(url: URL): ListParams {
	const q = url.searchParams;
	return {
		spaceId: q.get('spaceId') ?? undefined,
		cut: q.get('cut') ?? undefined,
		deep: q.get('deep') === 'true',
		q: q.get('q') ?? undefined,
		flag: q.get('flag') ?? undefined,
		sort: q.get('sort') ?? undefined,
		page: Number(q.get('page') ?? 0),
		size: Number(q.get('size') ?? 50)
	};
}

function pageArgs(q: URLSearchParams): {
	q: string | null;
	limit: number | null;
	cursor: string | null;
} {
	const limit = q.get('limit');
	return { q: q.get('q'), limit: limit === null ? null : Number(limit), cursor: q.get('cursor') };
}

async function body<T>(request: Request): Promise<T> {
	try {
		return (await request.json()) as T;
	} catch {
		throw new ApiFailure(400, 'invalid_request', 'The request body is not JSON.');
	}
}

export function handlers(engine: Engine) {
	return [
		// The simulator can make requests fail, to show error states.
		http.all(/\/(api\/.*|health)$/, ({ request }) => {
			const path = new URL(request.url).pathname;
			if (engine.access.maintenance)
				return HttpResponse.json({ status: 'maintenance' }, { status: 503 });
			if (engine.failing && path.includes(engine.failing.part))
				return HttpResponse.json(
					(engine.failing.body ?? {
						success: false,
						error: 'internal',
						message: 'Simulated failure.'
					}) as Record<string, unknown>,
					{ status: engine.failing.status }
				);
			return undefined;
		}),

		// ------------------------------------------------------------ access (Part 0, existing)
		http.get('*/health', () =>
			HttpResponse.json({ status: 'healthy', version: engine.access.serverVersion, commit: 'mock' })
		),
		http.get(`${RT}/me/tenants`, () => HttpResponse.json({ tenants: engine.access.tenants })),
		http.get(`${RT}/me`, () => HttpResponse.json(engine.access.me)),

		// ------------------------------------------------------------ live (Part 3)
		http.get(
			`${LIVE}/stream`,
			safe(({ request }) => {
				const url = new URL(request.url);
				const clientId = url.searchParams.get('clientId');
				if (!clientId) throw new ApiFailure(400, 'invalid_request', 'clientId is required.');
				if (engine.bus.down) return HttpResponse.error();
				const last = request.headers.get('Last-Event-ID') ?? url.searchParams.get('lastEventId');
				const stream = engine.bus.openStream(clientId, last);
				return new HttpResponse(stream, {
					headers: {
						'Content-Type': 'text/event-stream',
						'Cache-Control': 'no-cache',
						Connection: 'keep-alive'
					}
				});
			})
		),
		http.put<{ id: string }>(
			`${LIVE}/clients/:id/topics`,
			safe(async ({ request, params }) => {
				if (engine.bus.down) return HttpResponse.error();
				const { topics } = await body<{ topics: string[] }>(request);
				const res = engine.bus.setTopics(params.id, Array.isArray(topics) ? topics : []);
				if (!res) throw new ApiFailure(404, 'unknown_client', 'No open stream for this client.');
				return ok(engine, res);
			})
		),

		// ------------------------------------------------------------ core 1.1–1.4
		http.get(`${RT}/workspace`, () => ok(engine, engine.db.workspace)),
		http.get(`${RT}/spaces`, () => ok(engine, engine.spacesResponse())),
		http.post(
			/\/api\/runtime\/spaces:batch$/,
			safe(async ({ request }) => ok(engine, engine.batchCreateSpaces(await body(request)), 201))
		),
		http.post(
			`${RT}/spaces`,
			safe(async ({ request }) => ok(engine, engine.createSpace(await body(request)), 201))
		),
		http.get(
			`${RT}/workflows/:id/overview`,
			safe(({ params }) => ok(engine, engine.workflowOverview(String(params.id))))
		),
		http.get(
			`${RT}/connections/:id/overview`,
			safe(({ params }) => ok(engine, engine.connectionOverview(String(params.id))))
		),
		http.patch(
			`${RT}/spaces/:spaceId`,
			safe(async ({ request, params }) =>
				ok(engine, engine.updateSpace(String(params.spaceId), await body(request)))
			)
		),
		http.delete(
			`${RT}/spaces/:spaceId`,
			safe(({ request, params }) =>
				ok(
					engine,
					engine.removeSpace(
						String(params.spaceId),
						new URL(request.url).searchParams.get('dryRun') === 'true'
					)
				)
			)
		),
		http.patch(
			`${RT}/workspace`,
			safe(async ({ request }) => ok(engine, engine.updateWorkspace(await body(request))))
		),
		// Connecting an app (existing endpoints, plain JSON).
		http.get(`${RT}/connections/types`, () => HttpResponse.json(engine.connectionTypes())),
		http.post(`${RT}/connections/offer`, async ({ request }) =>
			plainSafe(async () => HttpResponse.json(engine.connectionOffer(await body(request))))
		),
		http.post(`${RT}/connections`, async ({ request }) =>
			plainSafe(async () =>
				HttpResponse.json(engine.createConnection(await body(request)), { status: 201 })
			)
		),
		// Settings (existing /api/runtime/api-keys; people & invitations under /api/runtime/people/*).
		http.get(`${RT}/api-keys`, () => HttpResponse.json(engine.apiKeys)),
		http.post(`${RT}/api-keys`, async ({ request }) =>
			plainSafe(async () =>
				HttpResponse.json(engine.createApiKey(await body(request)), { status: 201 })
			)
		),
		http.delete(`${RT}/api-keys/:id`, ({ params }) =>
			plainSafe(() => {
				engine.revokeApiKey(String(params.id));
				return new HttpResponse(null, { status: 204 });
			})
		),
		http.get(`${RT}/people`, () => HttpResponse.json(engine.people)),
		http.post(`${RT}/people/invitations`, async ({ request }) =>
			plainSafe(async () => HttpResponse.json(engine.invite(await body(request)), { status: 201 }))
		),
		http.delete(`${RT}/people/invitations/:id`, ({ params }) =>
			plainSafe(() => {
				engine.revokeInvitation(String(params.id));
				return new HttpResponse(null, { status: 204 });
			})
		),
		http.patch(`${RT}/people/:userId`, async ({ params, request }) =>
			plainSafe(async () => {
				const { role } = await body<{ role: MemberRole }>(request);
				engine.setRole(String(params.userId), role);
				return new HttpResponse(null, { status: 204 });
			})
		),
		http.post(`${RT}/people/leave`, () =>
			plainSafe(() => {
				engine.leave();
				return new HttpResponse(null, { status: 204 });
			})
		),
		http.delete(`${RT}/people/:userId`, ({ params }) =>
			plainSafe(() => {
				engine.removeMember(String(params.userId));
				return new HttpResponse(null, { status: 204 });
			})
		),
		http.post(
			`${RT}/dimensions`,
			safe(async ({ request }) => ok(engine, engine.createDimension(await body(request)), 201))
		),
		http.get<{ id: string }>(
			`${RT}/spaces/:id/rollup`,
			safe(({ request, params }) => {
				const q = new URL(request.url).searchParams;
				return ok(
					engine,
					engine.rollupResponse(
						{ spaceId: params.id, cut: q.get('cut') ?? undefined },
						q.get('children') === 'true'
					)
				);
			})
		),
		http.get<{ id: string }>(
			`${RT}/spaces/:id/groups`,
			safe(({ request, params }) => {
				const by = new URL(request.url).searchParams.get('by');
				if (!by) throw new ApiFailure(400, 'invalid_request', 'by is required.');
				return ok(engine, engine.groups(params.id, by));
			})
		),
		http.get<{ id: string }>(
			`${RT}/spaces/:id/overview`,
			safe(({ request, params }) => {
				const cut = new URL(request.url).searchParams.get('cut') ?? undefined;
				return ok(engine, engine.overview({ spaceId: params.id, cut }));
			})
		),

		// ------------------------------------------------------------ 1.5–1.6 library
		http.get(
			`${RT}/workflows`,
			safe(({ request }) => ok(engine, engine.listWorkflows(listParams(new URL(request.url)))))
		),
		http.post(
			`${RT}/workflows/create`,
			safe(async ({ request }) => {
				const req = await body<CreateWorkflowRequest>(request);
				return ok(engine, engine.createWorkflow(req), 201);
			})
		),
		http.get(`${RT}/workflows/folders`, () =>
			plainSafe(() => HttpResponse.json(engine.listWorkflowFolders()))
		),
		// The agent catalog: without q, limit or cursor the full list (as before); with any, a page.
		http.get(`${RT}/agents`, ({ request }) =>
			plainSafe(() => {
				const q = new URL(request.url).searchParams;
				if (!q.has('q') && !q.has('limit') && !q.has('cursor')) {
					return HttpResponse.json(engine.listAgents());
				}
				return HttpResponse.json(engine.agentsPage(pageArgs(q)));
			})
		),
		http.get<{ name: string }>(`${RT}/agents/:name/capabilities`, ({ params, request }) =>
			plainSafe(() =>
				HttpResponse.json(
					engine.agentCapabilities(String(params.name), pageArgs(new URL(request.url).searchParams))
				)
			)
		),
		http.get<{ name: string }>(`${RT}/agents/:name`, ({ params }) =>
			plainSafe(() => HttpResponse.json(engine.getAgent(String(params.name))))
		),
		http.get(`${RT}/capabilities/search`, ({ request }) =>
			plainSafe(() => {
				const q = new URL(request.url).searchParams;
				const perAgent = q.get('per_agent');
				return HttpResponse.json(
					engine.searchCapabilities({
						...pageArgs(q),
						perAgent: perAgent === null ? null : Number(perAgent)
					})
				);
			})
		),
		http.post(`${RT}/capabilities/schemas`, ({ request }) =>
			plainSafe(async () => {
				const req = await body<{ capabilities?: CapabilityRef[] }>(request);
				return HttpResponse.json(engine.capabilitySchemas(req.capabilities ?? []));
			})
		),
		http.get(
			`${RT}/connections`,
			safe(({ request }) => ok(engine, engine.listConnections(listParams(new URL(request.url)))))
		),

		// ------------------------------------------------------------ 1.8 runs
		http.get(
			`${RT}/executions`,
			safe(({ request }) => {
				const url = new URL(request.url);
				const q = url.searchParams;
				return ok(
					engine,
					engine.listRuns({
						spaceId: q.get('spaceId') ?? undefined,
						cut: q.get('cut') ?? undefined,
						show: (q.get('show') ?? 'all') as RunFilter,
						range: (q.get('range') ?? 'today') as RunRange,
						workflowId: q.get('workflowId') ?? undefined,
						search: q.get('search') ?? undefined,
						runLabel: q.get('runLabel') ?? undefined,
						parentInstanceId: q.get('parentInstanceId') ?? undefined,
						createdFrom: q.get('createdFrom') ?? undefined,
						createdTo: q.get('createdTo') ?? undefined,
						page: Number(q.get('page') ?? 0),
						size: Number(q.get('size') ?? 50)
					})
				);
			})
		),
		http.post(
			`${RT}/executions/summary`,
			safe(async ({ request }) => ok(engine, engine.executionSummary(await body(request))))
		),
		http.get<{ id: string }>(
			`${RT}/workflows/instances/:id`,
			safe(({ params }) => ok(engine, engine.runDetail(params.id)))
		),
		http.get<{ wid: string; iid: string }>(
			`${RT}/workflows/:wid/instances/:iid/steps`,
			safe(({ params }) => {
				const steps = engine.steps(params.iid);
				return ok(engine, {
					count: steps.length,
					instanceId: params.iid,
					workflowId: params.wid,
					limit: 100,
					offset: 0,
					totalCount: steps.length,
					steps
				});
			})
		),
		http.post<{ id: string }>(
			`${RT}/workflows/instances/:id/retry`,
			safe(async ({ request, params }) => {
				const { fromStep } = await body<{ fromStep: number }>(request);
				return ok(engine, engine.retry(params.id, fromStep), 202);
			})
		),
		http.post<{ id: string }>(
			`${RT}/workflows/instances/:id/pause`,
			safe(({ params }) => ok(engine, engine.pauseRun(params.id)))
		),
		http.post<{ id: string }>(
			`${RT}/workflows/instances/:id/resume`,
			safe(({ params }) => {
				engine.resumeRun(params.id);
				return ok(engine, null);
			})
		),
		http.post<{ id: string }>(
			`${RT}/workflows/instances/:id/stop`,
			safe(({ params }) => {
				engine.stopRun(params.id);
				return ok(engine, null);
			})
		),
		http.post<{ id: string }>(
			`${RT}/workflows/instances/:id/replay`,
			safe(({ params }) => {
				const r = engine.replay(params.id);
				return ok(engine, { instanceId: r.id, status: 'running' });
			})
		),

		// ------------------------------------------------------------ 1.12 records (16)
		http.get(
			`${RT}/runs/state`,
			safe(() => ok(engine, engine.runStates()))
		),
		http.post(
			`${RT}/runs/query`,
			safe(async ({ request }) => ok(engine, engine.queryRuns(await body(request))))
		),

		// ------------------------------------------------------------ 1.9 operations / decisions
		http.get(
			`${RT}/operations/queues`,
			safe(({ request }) => {
				const q = new URL(request.url).searchParams;
				const f = q.get('for');
				const who = f === 'team' ? 'team' : f === 'all' ? 'all' : 'me';
				return ok(engine, engine.decisionQuestions(who));
			})
		),
		http.post(
			`${RT}/operations/requests/query`,
			safe(async ({ request }) => {
				const req = await body<Partial<OperationsRequestsQuery>>(request);
				const who = req.for === 'team' ? 'team' : req.for === 'all' ? 'all' : 'me';
				const status = req.status === 'all' ? 'all' : 'open';
				const filters: Record<string, string> = {};
				for (const [k, v] of Object.entries(req.filters ?? {})) {
					if (k.startsWith('f.') && v !== undefined && v !== null && v !== '') {
						filters[k] = String(v);
					}
				}
				return ok(
					engine,
					engine.decisions(who, status, {
						question: req.question,
						sort: req.sort,
						filters
					})
				);
			})
		),
		http.post(
			`${RT}/operations/requests/submit-batch`,
			safe(async ({ request }) =>
				ok(engine, engine.answerMany(await body<AnswerManyRequest>(request)))
			)
		),
		http.get<{ id: string }>(
			`${RT}/operations/requests/:id`,
			safe(({ params }) => ok(engine, engine.decision(params.id)))
		),
		http.post<{ wid: string; iid: string; aid: string }>(
			`${RT}/workflows/:wid/instances/:iid/actions/:aid/submit`,
			safe(async ({ request, params }) => {
				const req = await body<SubmitDecisionRequest>(request);
				return ok(
					engine,
					engine.submitDecision(
						params.wid,
						params.iid,
						params.aid,
						req.payload ?? {},
						typeof req.note === 'string' ? req.note : undefined,
						req.operationId,
						req.requestId
					)
				);
			})
		),

		// DSL 4.0 Studio workflow & REPL routes (kept after specific /workflows/... routes)
		http.get<{ id: string }>(
			`${RT}/workflows/:id`,
			safe(({ params }) => ok(engine, engine.getWorkflowDetail(String(params.id))))
		),
		http.get<{ id: string }>(
			`${RT}/workflows/:id/source`,
			safe(({ request, params }) => {
				const raw = new URL(request.url).searchParams.get('version');
				const version = raw === null || raw === '' ? null : Number(raw);
				return ok(engine, engine.readWorkflowSource(String(params.id), version));
			})
		),
		http.put<{ id: string }>(
			`${RT}/workflows/:id/source`,
			safe(async ({ request, params }) =>
				ok(
					engine,
					await engine.saveWorkflowSource(String(params.id), await body<SaveSourceRequest>(request))
				)
			)
		),
		http.post<{ id: string }>(`${RT}/workflows/:id/update`, async ({ request, params }) =>
			plainSafe(async () =>
				HttpResponse.json(
					await engine.updateWorkflow(String(params.id), await body<UpdateWorkflowPayload>(request))
				)
			)
		),
		http.post<{ id: string }>(
			`${RT}/workflows/:id/delete`,
			safe(({ params }) => {
				engine.deleteWorkflow(String(params.id));
				return ok(engine, { deleted: true });
			})
		),
		http.patch<{ id: string }>(
			`${RT}/workflows/:id/placement`,
			safe(async ({ request, params }) =>
				ok(
					engine,
					engine.placeWorkflow(
						params.id,
						await body<{ spaceId?: string; tags?: string[] }>(request)
					)
				)
			)
		),
		http.get<{ id: string }>(
			`${RT}/workflows/:id/versions`,
			safe(({ params }) => ok(engine, engine.listVersions(params.id)))
		),
		http.post<{ id: string; version: string }>(
			`${RT}/workflows/:id/versions/:version/compile`,
			async ({ params }) =>
				plainSafe(async () =>
					HttpResponse.json(await engine.compileWorkflow(String(params.id), String(params.version)))
				)
		),
		http.post<{ id: string; version: string }>(
			`${RT}/workflows/:id/versions/:version/set-current`,
			({ params }) =>
				plainSafe(() =>
					HttpResponse.json(engine.setCurrentVersion(String(params.id), Number(params.version)))
				)
		),
		http.post<{ id: string }>(
			`${RT}/workflows/:id/execute`,
			safe(async ({ request, params }) =>
				ok(
					engine,
					engine.executeWorkflow(String(params.id), await body<ExecuteWorkflowPayload>(request))
				)
			)
		),
		http.post(`${RT}/expressions/evaluate`, async ({ request }) =>
			plainSafe(async () =>
				HttpResponse.json(evaluateMockExpression(await body<MockEvaluateRequest>(request)), {
					status: 200
				})
			)
		),
		http.post(`${RT}/repl/eval`, async ({ request }) =>
			plainSafe(async () =>
				HttpResponse.json(await engine.evalRepl(await body<ReplEvalRequest>(request)), {
					status: 200
				})
			)
		),

		// ------------------------------------------------------------ 1.10 search
		http.get(
			`${RT}/search`,
			safe(({ request }) =>
				ok(engine, engine.search(new URL(request.url).searchParams.get('q') ?? ''))
			)
		),

		// ------------------------------------------------------------ 1.11 triggers / starts
		http.get(
			`${RT}/triggers`,
			safe(() => ok(engine, engine.listTriggers()))
		),
		http.put<{ id: string }>(
			`${RT}/triggers/:id`,
			safe(async ({ request, params }) =>
				ok(
					engine,
					engine.updateTrigger(
						params.id,
						await body<{
							configuration?: object | null;
							active?: boolean | null;
							name?: string | null;
							single_instance?: boolean | null;
						}>(request)
					)
				)
			)
		),
		http.post(
			`${RT}/triggers`,
			safe(async ({ request }) => {
				const req = await body<IssueStartRequest & Parameters<typeof engine.addTrigger>[0]>(
					request
				);
				// With a workflow it is another start for that workflow; without, a pending start.
				return 'workflow_id' in req && req.workflow_id
					? ok(engine, engine.addTrigger(req), 201)
					: ok(engine, engine.issueStart(req), 201);
			})
		),
		http.post<{ id: string }>(
			`${RT}/triggers/:id/address`,
			safe(({ params }) => ok(engine, engine.newStartAddress(params.id)))
		),
		http.get<{ id: string }>(
			`${RT}/triggers/:id`,
			safe(({ params }) => ok(engine, engine.pendingStart(params.id)))
		),
		http.post<{ id: string }>(
			`${RT}/triggers/:id/sample`,
			safe(({ params }) => {
				engine.pendingStart(params.id);
				// Delivered through the same path a real payload takes, a moment later.
				setTimeout(() => {
					try {
						engine.receive(params.id, 'sample');
					} catch {
						/* cancelled meanwhile */
					}
				}, 400);
				return new HttpResponse(null, { status: 202 });
			})
		),
		http.post<{ id: string }>(
			`${RT}/triggers/:id/workflow`,
			safe(async ({ request, params }) => {
				const req = await body<{ name?: string; open: boolean }>(request);
				return ok(engine, engine.createFromStart(params.id, req.name, req.open), 201);
			})
		),
		http.delete<{ id: string }>(
			`${RT}/triggers/:id`,
			safe(({ params }) => {
				engine.cancelStart(params.id);
				return new HttpResponse(null, { status: 204 });
			})
		),

		// ------------------------------------------------------------ onboarding (Part 2)
		http.get(`${OB}/setup`, () => ok(engine, engine.setup())),
		http.patch(
			`${OB}/setup`,
			safe(async ({ request }) => ok(engine, engine.patchSetup(await body<SetupPatch>(request))))
		),
		http.post(`${OB}/setup/finish`, () => ok(engine, engine.finishSetup())),
		http.get<{ s: string }>(
			`${OB}/structures/:s/suggestion`,
			safe(({ params }) => ok(engine, engine.organisationSuggestion(params.s as Structure)))
		),
		http.post(
			`${OB}/organisation`,
			safe(async ({ request }) =>
				ok(engine, engine.createOrganisation(await body<CreateOrganisationRequest>(request)), 201)
			)
		),
		http.get(`${OB}/ai-tool`, () => ok(engine, engine.aiToolState())),
		http.put(
			`${OB}/ai-tool`,
			safe(async ({ request }) =>
				ok(engine, engine.setAiTool((await body<{ tool: AiTool }>(request)).tool))
			)
		),
		http.get(`${OB}/getting-started`, () => ok(engine, engine.gettingStarted())),
		http.post(`${OB}/getting-started/dismiss`, () => ok(engine, engine.dismissGettingStarted())),
		http.get(`${OB}/suggestions`, () => ok(engine, engine.suggestions()))
	];
}
