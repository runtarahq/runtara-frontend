import '../../../routes/layout.css';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ApiRequestError, core, live as liveApi } from '#lib/api/client.js';
import type { RunDetail, RunStep } from '#lib/api/types.js';
import { createLiveClient } from '#lib/live/live.js';
import { installLiveClient } from '#lib/live/use-live.svelte.js';
import StudioCanvas from '../canvas/StudioCanvas.svelte';
import { formatRunBadgeText } from '../canvas/run-badge';
import { ensureWasmLoaded, projectLispFlowGraph, setAgentCatalog } from '../wasm';
import { RunOverlayController } from './run-overlay.svelte';

function makeRunDetail(over: Partial<RunDetail> = {}): RunDetail {
	return {
		id: 'run_1',
		workflowId: 'wf_1',
		workflowName: 'Smoke',
		spaceId: 'sp_1',
		spacePath: 'Ops',
		startedBy: 'Manual',
		startedByAt: 'Manual · 10:00',
		startedAt: '2026-11-28T00:00:00Z',
		durationMs: null,
		status: 'running',
		statusText: 'Running',
		decisionId: null,
		runLabel: null,
		version: 1,
		inputs: { orderId: 'ord-1' },
		state: {},
		stateUpdatedAt: null,
		failedStep: null,
		retriedAt: null,
		retriedFromStep: null,
		parentInstanceId: null,
		executionPhase: 'running',
		terminationType: null,
		suspensionReason: null,
		queueDurationSeconds: 0,
		processingOverheadSeconds: 0,
		maxMemoryMb: 32,
		guestOutput: null,
		...over
	};
}

function makeStep(stepId: string, over: Partial<RunStep> = {}): RunStep {
	return {
		stepId,
		number: 1,
		stepName: stepId,
		stepType: 'Log',
		kindLabel: 'Log',
		status: 'running',
		startedAt: '2026-11-28T00:00:00Z',
		durationMs: null,
		inputs: { message: 'hello' },
		outputs: null,
		error: null,
		connection: null,
		attempts: [],
		named: true,
		continuationOf: null,
		...over
	};
}

describe('RunOverlayController (Chromium browser)', () => {
	let activeLiveClient: ReturnType<typeof createLiveClient> | null = null;

	beforeAll(async () => {
		await ensureWasmLoaded();
		await setAgentCatalog([
			{
				id: 'http',
				name: 'HTTP',
				description: 'HTTP requests',
				hasSideEffects: true,
				supportsConnections: true,
				integrationIds: [],
				capabilities: [
					{
						id: 'http-request',
						name: 'HTTP Request',
						description: 'HTTP request',
						inputType: 'HttpRequestInput',
						inputs: [{ name: 'url', type: 'string', required: true }],
						output: { type: 'object' },
						hasSideEffects: true,
						isIdempotent: false,
						rateLimited: false,
						trusted: false
					}
				]
			}
		]);
	});

	afterEach(() => {
		activeLiveClient?.stop();
		activeLiveClient = null;
		vi.restoreAllMocks();
	});

	it('avoids duplicate reloads on identical runId in direct-fallback mode and handles undefined durationMs in formatRunBadgeText', async () => {
		const runSpy = vi.spyOn(core, 'run').mockResolvedValue({
			data: makeRunDetail({ id: 'run_direct', status: 'completed' }),
			cursor: '1'
		});
		const stepsSpy = vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 1,
				instanceId: 'run_direct',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 1,
				steps: [makeStep('s1', { status: 'completed', durationMs: 10 })]
			},
			cursor: '1'
		});

		const controller = new RunOverlayController();
		controller.setRunId('run_direct');
		await vi.waitFor(() => {
			expect(controller.stepsById?.['s1']?.status).toBe('completed');
		});
		expect(runSpy).toHaveBeenCalledTimes(1);
		expect(stepsSpy).toHaveBeenCalledTimes(1);

		// Calling setRunId with the same runId in direct mode must be a no-op
		controller.setRunId('run_direct');
		expect(runSpy).toHaveBeenCalledTimes(1);
		expect(controller.stepsById?.['s1']?.status).toBe('completed');

		controller.destroy();

		// formatRunBadgeText with undefined durationMs must not render "undefinedms"
		expect(
			formatRunBadgeText(
				makeStep('s_undef', {
					status: 'failed',
					durationMs: undefined as unknown as null
				})
			)
		).toBe('Failed');
		expect(
			formatRunBadgeText(
				makeStep('s_undef_w', {
					status: 'suspended',
					durationMs: undefined as unknown as null
				})
			)
		).toBe('Waiting');
		expect(
			formatRunBadgeText(
				makeStep('s_undef_f', {
					status: 'completed',
					durationMs: undefined as unknown as null
				})
			)
		).toBe('Finished');
	});

	it('regression (T4-S01 live 404 race): defers initial fetch and retries transient 404s for freshlyStarted runs in direct-fallback mode', async () => {
		const runSpy = vi
			.spyOn(core, 'run')
			.mockRejectedValueOnce(new ApiRequestError(404, 'not_found', 'Instance not committed yet'))
			.mockRejectedValueOnce(new ApiRequestError(404, 'not_found', 'Still committing'))
			.mockResolvedValueOnce({
				data: makeRunDetail({
					id: 'run_fresh_direct',
					status: 'completed',
					statusText: 'Finished'
				}),
				cursor: '1'
			});
		const stepsSpy = vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 1,
				instanceId: 'run_fresh_direct',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 1,
				steps: [makeStep('log-total', { status: 'completed', durationMs: 11 })]
			},
			cursor: '1'
		});

		const controller = new RunOverlayController({
			freshStartDelayMs: 40,
			freshNotFoundRetryIntervalMs: 25,
			maxFreshNotFoundRetries: 3
		});

		controller.setRunId('run_fresh_direct', { freshlyStarted: true });
		expect(controller.runId).toBe('run_fresh_direct');
		expect(controller.loading).toBe(true);
		expect(controller.notFound).toBe(false);

		// Must NOT fire GET immediately before initial settle delay
		await new Promise((r) => setTimeout(r, 15));
		expect(runSpy).toHaveBeenCalledTimes(0);

		// After delay + 2 transient 404s, transitions cleanly to finished steps without locking notFound
		await vi.waitFor(() => {
			expect(controller.stepsById?.['log-total']?.status).toBe('completed');
		});
		expect(runSpy).toHaveBeenCalledTimes(3);
		expect(stepsSpy).toHaveBeenCalledTimes(1);
		expect(controller.notFound).toBe(false);
		expect(controller.loading).toBe(false);
		expect(controller.error).toBeNull();
		controller.destroy();

		// Exhausting maxFreshNotFoundRetries eventually sets notFound = true
		runSpy.mockReset();
		runSpy.mockRejectedValue(new ApiRequestError(404, 'not_found', 'Never appeared'));
		const bounded = new RunOverlayController({
			freshStartDelayMs: 15,
			freshNotFoundRetryIntervalMs: 15,
			maxFreshNotFoundRetries: 2
		});
		bounded.setRunId('run_never_commits', { freshlyStarted: true });
		await vi.waitFor(() => {
			expect(bounded.notFound).toBe(true);
		});
		expect(bounded.loading).toBe(false);
		expect(runSpy).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
		bounded.destroy();

		// Switching/clearing setRunId during initial settle delay or retry backoff leaks zero stale fetches
		runSpy.mockReset();
		runSpy.mockResolvedValue({
			data: makeRunDetail({ id: 'run_replacement', status: 'completed' }),
			cursor: '2'
		});
		const cancelController = new RunOverlayController({
			freshStartDelayMs: 45,
			freshNotFoundRetryIntervalMs: 45,
			maxFreshNotFoundRetries: 3
		});
		cancelController.setRunId('run_cancelled_before_delay', { freshlyStarted: true });
		await new Promise((r) => setTimeout(r, 10));
		cancelController.setRunId(null);
		await new Promise((r) => setTimeout(r, 60));
		expect(runSpy).toHaveBeenCalledTimes(0);
		expect(cancelController.loading).toBe(false);

		// Also verify switching from one fresh run to another during delay only fetches the second
		cancelController.setRunId('run_stale_first', { freshlyStarted: true });
		await new Promise((r) => setTimeout(r, 10));
		cancelController.setRunId('run_replacement', { freshlyStarted: true });
		await vi.waitFor(() => {
			expect(cancelController.runDetail?.id).toBe('run_replacement');
		});
		expect(runSpy).toHaveBeenCalledTimes(1);
		expect(runSpy).toHaveBeenCalledWith('run_replacement');
		cancelController.destroy();
	});

	it('regression (T2-F13-04): non-fresh setRunId fetches immediately and sets notFound = true on first 404 without retries', async () => {
		const runSpy = vi
			.spyOn(core, 'run')
			.mockRejectedValueOnce(new ApiRequestError(404, 'not_found', 'Missing historical run'));

		const controller = new RunOverlayController({
			freshStartDelayMs: 100,
			freshNotFoundRetryIntervalMs: 50,
			maxFreshNotFoundRetries: 5
		});
		controller.setRunId('run_missing_immediate');

		await vi.waitFor(() => {
			expect(controller.notFound).toBe(true);
		});
		expect(controller.loading).toBe(false);
		expect(runSpy).toHaveBeenCalledTimes(1);
		await new Promise((r) => setTimeout(r, 80));
		expect(runSpy).toHaveBeenCalledTimes(1);
		controller.destroy();
	});

	it('loads steps, applies live SSE run.step and run.changed refetch, and degrades cleanly on 404', async () => {
		vi.spyOn(liveApi, 'setTopics').mockResolvedValue({
			data: { topics: ['run:run_1'], cursor: '1' },
			cursor: '1'
		});
		activeLiveClient = createLiveClient({ fetch: () => new Promise(() => {}) });
		installLiveClient(activeLiveClient);
		activeLiveClient.manager.handleReady({
			clientId: 'c1',
			cursor: '1',
			resumed: false,
			topics: []
		});

		const runSpy = vi
			.spyOn(core, 'run')
			.mockResolvedValueOnce({ data: makeRunDetail(), cursor: '1' })
			.mockResolvedValueOnce({
				data: makeRunDetail({ status: 'completed', statusText: 'Finished', state: { done: true } }),
				cursor: '3'
			});

		const stepsSpy = vi
			.spyOn(core, 'steps')
			.mockResolvedValueOnce({
				data: {
					count: 1,
					instanceId: 'run_1',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 1,
					steps: [makeStep('log-total', { status: 'running', durationMs: null })]
				},
				cursor: '1'
			})
			.mockResolvedValueOnce({
				data: {
					count: 2,
					instanceId: 'run_1',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 2,
					steps: [
						makeStep('log-total', { status: 'completed', durationMs: 14, outputs: { ok: true } }),
						makeStep('mark-processed', { number: 2, status: 'completed', durationMs: 9 })
					]
				},
				cursor: '3'
			});

		const controller = new RunOverlayController();
		controller.setRunId('run_1');

		await vi.waitFor(() => {
			expect(controller.stepsById?.['log-total']?.status).toBe('running');
		});

		// Live SSE run.step updates in-place
		activeLiveClient.manager.handleEvent({
			cursor: '2',
			type: 'run.step',
			at: '2026-11-28T00:00:01Z',
			topics: ['run:run_1'],
			data: {
				runId: 'run_1',
				step: makeStep('log-total', { status: 'completed', durationMs: 12 })
			}
		});
		expect(controller.stepsById?.['log-total']?.status).toBe('completed');
		expect(controller.stepsById?.['log-total']?.durationMs).toBe(12);

		// Live SSE run.changed with status transition triggers refetch
		activeLiveClient.manager.handleEvent({
			cursor: '3',
			type: 'run.changed',
			at: '2026-11-28T00:00:02Z',
			topics: ['run:run_1'],
			data: {
				run: {
					id: 'run_1',
					workflowId: 'wf_1',
					workflowName: 'Smoke',
					spaceId: 'sp_1',
					spacePath: 'Ops',
					startedBy: 'Manual',
					startedAt: '2026-11-28T00:00:00Z',
					durationMs: 25,
					status: 'completed',
					statusText: 'Finished',
					decisionId: null,
					runLabel: null
				}
			}
		});

		await vi.waitFor(() => {
			expect(controller.stepsById?.['mark-processed']?.status).toBe('completed');
		});
		expect(runSpy).toHaveBeenCalledTimes(2);
		expect(stepsSpy).toHaveBeenCalledTimes(2);
		expect(controller.runDetail?.state).toEqual({ done: true });

		// 404 degrades gracefully
		vi.spyOn(core, 'run').mockRejectedValueOnce(
			new ApiRequestError(404, 'not_found', 'Run not found')
		);
		controller.setRunId('run_missing_999');

		await vi.waitFor(() => {
			expect(controller.notFound).toBe(true);
		});
		expect(controller.stepsById).toBeNull();
		expect(controller.runDetail).toBeNull();

		controller.destroy();
	});

	it('polls boundedly when SSE is unavailable/stopped for non-terminal runs and stops on terminal or destroy', async () => {
		activeLiveClient = createLiveClient({
			fetch: () => Promise.resolve(new Response('Not Found', { status: 404 }))
		});
		installLiveClient(activeLiveClient);
		// SSE not started / unavailable (headless or 404) -> manager.isConnected is false
		expect(activeLiveClient.manager.isConnected).toBe(false);

		const runSpy = vi
			.spyOn(core, 'run')
			.mockResolvedValueOnce({
				data: makeRunDetail({ id: 'run_poll', status: 'queued' as RunDetail['status'] }),
				cursor: ''
			})
			.mockResolvedValueOnce({
				data: makeRunDetail({ id: 'run_poll', status: 'running' }),
				cursor: ''
			})
			.mockResolvedValueOnce({
				data: makeRunDetail({ id: 'run_poll', status: 'completed', statusText: 'Finished' }),
				cursor: ''
			});

		const stepsSpy = vi
			.spyOn(core, 'steps')
			.mockResolvedValueOnce({
				data: {
					count: 0,
					instanceId: 'run_poll',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 0,
					steps: []
				},
				cursor: ''
			})
			.mockResolvedValueOnce({
				data: {
					count: 0,
					instanceId: 'run_poll',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 0,
					steps: []
				},
				cursor: ''
			})
			.mockResolvedValueOnce({
				data: {
					count: 1,
					instanceId: 'run_poll',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 1,
					steps: [makeStep('mark-processed', { status: 'completed', durationMs: 7 })]
				},
				cursor: ''
			});

		const controller = new RunOverlayController({ pollIntervalMs: 15, maxPollAttempts: 10 });
		controller.setRunId('run_poll');

		await vi.waitFor(() => {
			expect(controller.runDetail?.status).toBe('completed');
			expect(controller.stepsById?.['mark-processed']?.status).toBe('completed');
		});
		expect(controller.loading).toBe(false);
		expect(runSpy).toHaveBeenCalledTimes(3);
		expect(stepsSpy).toHaveBeenCalledTimes(3);

		// Wait past another poll interval to confirm polling stopped once terminal
		await new Promise((r) => setTimeout(r, 45));
		expect(runSpy).toHaveBeenCalledTimes(3);
		controller.destroy();
	});

	it('respects maxPollAttempts bound and cleans up pending poll timer on destroy/clear', async () => {
		const runSpy = vi.spyOn(core, 'run').mockResolvedValue({
			data: makeRunDetail({ id: 'run_bounded', status: 'running' }),
			cursor: ''
		});
		const stepsSpy = vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 0,
				instanceId: 'run_bounded',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 0,
				steps: []
			},
			cursor: ''
		});

		const boundedController = new RunOverlayController({ pollIntervalMs: 15, maxPollAttempts: 2 });
		boundedController.setRunId('run_bounded');

		// 1 initial load + 2 fallback polls = 3 total calls
		await vi.waitFor(() => {
			expect(runSpy).toHaveBeenCalledTimes(3);
		});
		await new Promise((r) => setTimeout(r, 45));
		expect(runSpy).toHaveBeenCalledTimes(3);
		expect(stepsSpy).toHaveBeenCalledTimes(3);
		boundedController.destroy();

		// Verify destroy() / clear() cancels pending poll timer immediately
		runSpy.mockClear();
		const cancelController = new RunOverlayController({ pollIntervalMs: 60, maxPollAttempts: 5 });
		cancelController.setRunId('run_cancel');
		await vi.waitFor(() => {
			expect(runSpy).toHaveBeenCalledTimes(1);
		});
		cancelController.destroy();
		await new Promise((r) => setTimeout(r, 90));
		expect(runSpy).toHaveBeenCalledTimes(1);
	});

	it('does not let a stale pollOnce finally clobber pollInFlight across setRunId switches', async () => {
		activeLiveClient = createLiveClient({
			fetch: () => new Promise(() => {})
		});
		installLiveClient(activeLiveClient);
		activeLiveClient.start();

		let runACalls = 0;
		let runBCalls = 0;
		let runBInFlight = 0;
		let maxRunBInFlight = 0;
		let resolveRunAPoll!: (v: { data: RunDetail; cursor: string }) => void;
		let resolveRunBPoll!: (v: { data: RunDetail; cursor: string }) => void;

		vi.spyOn(core, 'run').mockImplementation((id: string) => {
			if (id === 'run_A') {
				runACalls += 1;
				if (runACalls === 1) {
					return Promise.resolve({
						data: makeRunDetail({ id: 'run_A', status: 'running' }),
						cursor: ''
					});
				}
				return new Promise((resolve) => {
					resolveRunAPoll = resolve;
				});
			}
			runBCalls += 1;
			if (runBCalls === 1) {
				return Promise.resolve({
					data: makeRunDetail({ id: 'run_B', status: 'running' }),
					cursor: ''
				});
			}
			runBInFlight += 1;
			maxRunBInFlight = Math.max(maxRunBInFlight, runBInFlight);
			return new Promise((resolve) => {
				resolveRunBPoll = (val) => {
					runBInFlight -= 1;
					resolve(val);
				};
			});
		});

		vi.spyOn(core, 'steps').mockImplementation((_wfId: string, id: string) =>
			Promise.resolve({
				data: {
					count: 0,
					instanceId: id,
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 0,
					steps: []
				},
				cursor: ''
			})
		);

		const controller = new RunOverlayController({ pollIntervalMs: 10, maxPollAttempts: 10 });
		controller.setRunId('run_A');
		await vi.waitFor(() => {
			expect(resolveRunAPoll).toBeDefined();
		});

		controller.setRunId('run_B');
		await vi.waitFor(() => {
			expect(resolveRunBPoll).toBeDefined();
		});
		expect(maxRunBInFlight).toBe(1);

		// Settle the stale run_A poll while run_B poll is still in flight
		resolveRunAPoll({
			data: makeRunDetail({ id: 'run_A', status: 'running' }),
			cursor: ''
		});
		await Promise.resolve();
		await Promise.resolve();

		// Trigger onState('reconnecting') -> maybeScheduleFallbackPoll('run_B')
		activeLiveClient.connection.drop();
		await new Promise((r) => setTimeout(r, 30));

		expect(maxRunBInFlight).toBe(1);
		expect(runBCalls).toBe(2);

		resolveRunBPoll({
			data: makeRunDetail({ id: 'run_B', status: 'completed', statusText: 'Finished' }),
			cursor: ''
		});
		await vi.waitFor(() => {
			expect(controller.runDetail?.status).toBe('completed');
		});
		controller.destroy();
	});

	it('discards stale in-flight pollOnce after SSE onResync delivers newer state even if SSE drops again', async () => {
		vi.spyOn(liveApi, 'setTopics').mockResolvedValue({
			data: { topics: ['run:run_race'], cursor: '2' },
			cursor: '2'
		});
		activeLiveClient = createLiveClient({
			fetch: () => new Promise(() => {})
		});
		installLiveClient(activeLiveClient);

		let runCalls = 0;
		vi.spyOn(core, 'run').mockImplementation(() => {
			runCalls += 1;
			if (runCalls <= 2) {
				// 1: initial load, 2: fallback pollOnce (stale)
				return Promise.resolve({
					data: makeRunDetail({ id: 'run_race', status: 'running' }),
					cursor: '1'
				});
			}
			// 3: SSE onResync refresh
			return Promise.resolve({
				data: makeRunDetail({ id: 'run_race', status: 'completed', statusText: 'Finished' }),
				cursor: '2'
			});
		});

		let stepsCalls = 0;
		let resolveStalePollSteps!: (v: Awaited<ReturnType<typeof core.steps>>) => void;
		vi.spyOn(core, 'steps').mockImplementation(() => {
			stepsCalls += 1;
			if (stepsCalls === 1) {
				return Promise.resolve({
					data: {
						count: 0,
						instanceId: 'run_race',
						workflowId: 'wf_1',
						limit: 100,
						offset: 0,
						totalCount: 0,
						steps: []
					},
					cursor: '1'
				});
			}
			if (stepsCalls === 2) {
				return new Promise((resolve) => {
					resolveStalePollSteps = resolve;
				});
			}
			return Promise.resolve({
				data: {
					count: 1,
					instanceId: 'run_race',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 1,
					steps: [makeStep('mark-processed', { status: 'completed', durationMs: 8 })]
				},
				cursor: '2'
			});
		});

		const controller = new RunOverlayController({ pollIntervalMs: 10, maxPollAttempts: 10 });
		controller.setRunId('run_race');
		await vi.waitFor(() => {
			expect(resolveStalePollSteps).toBeDefined();
		});

		activeLiveClient.manager.handleReady({
			clientId: 'c1',
			cursor: '2',
			resumed: false,
			topics: []
		});
		await vi.waitFor(() => {
			expect(controller.runDetail?.status).toBe('completed');
			expect(controller.stepsById?.['mark-processed']?.status).toBe('completed');
		});

		// Drop SSE back to disconnected so only snapshotGen guards against stale poll commit
		activeLiveClient.manager.handleDisconnect();
		expect(activeLiveClient.manager.isConnected).toBe(false);

		resolveStalePollSteps({
			data: {
				count: 0,
				instanceId: 'run_race',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 0,
				steps: []
			},
			cursor: '1'
		});
		await Promise.resolve();
		await Promise.resolve();

		expect(controller.runDetail?.status).toBe('completed');
		expect(controller.stepsById?.['mark-processed']?.status).toBe('completed');

		await new Promise((r) => setTimeout(r, 25));

		expect(controller.runDetail?.status).toBe('completed');
		expect(controller.stepsById?.['mark-processed']?.status).toBe('completed');
		expect(runCalls).toBe(3);
		expect(stepsCalls).toBe(3);
		controller.destroy();
	});

	it('discards stale in-flight pollOnce if SSE becomes connected before onResync completes', async () => {
		vi.spyOn(liveApi, 'setTopics').mockResolvedValue({
			data: { topics: ['run:run_live_race'], cursor: '2' },
			cursor: '2'
		});
		activeLiveClient = createLiveClient({
			fetch: () => new Promise(() => {})
		});
		installLiveClient(activeLiveClient);

		let runCalls = 0;
		let resolveResyncRun!: (v: { data: RunDetail; cursor: string }) => void;
		vi.spyOn(core, 'run').mockImplementation(() => {
			runCalls += 1;
			if (runCalls <= 2) {
				return Promise.resolve({
					data: makeRunDetail({ id: 'run_live_race', status: 'running' }),
					cursor: '1'
				});
			}
			return new Promise((resolve) => {
				resolveResyncRun = resolve;
			});
		});

		let stepsCalls = 0;
		let resolveStalePollSteps!: (v: Awaited<ReturnType<typeof core.steps>>) => void;
		vi.spyOn(core, 'steps').mockImplementation(() => {
			stepsCalls += 1;
			if (stepsCalls === 1) {
				return Promise.resolve({
					data: {
						count: 1,
						instanceId: 'run_live_race',
						workflowId: 'wf_1',
						limit: 100,
						offset: 0,
						totalCount: 1,
						steps: [makeStep('s1', { status: 'running' })]
					},
					cursor: '1'
				});
			}
			if (stepsCalls === 2) {
				return new Promise((resolve) => {
					resolveStalePollSteps = resolve;
				});
			}
			return Promise.resolve({
				data: {
					count: 1,
					instanceId: 'run_live_race',
					workflowId: 'wf_1',
					limit: 100,
					offset: 0,
					totalCount: 1,
					steps: [makeStep('s1', { status: 'completed', durationMs: 12 })]
				},
				cursor: '2'
			});
		});

		const controller = new RunOverlayController({ pollIntervalMs: 10, maxPollAttempts: 10 });
		controller.setRunId('run_live_race');
		await vi.waitFor(() => {
			expect(resolveStalePollSteps).toBeDefined();
		});

		// SSE connects; onResync starts refresh() and suspends on resolveResyncRun
		activeLiveClient.manager.handleReady({
			clientId: 'c1',
			cursor: '2',
			resumed: false,
			topics: []
		});
		await vi.waitFor(() => {
			expect(resolveResyncRun).toBeDefined();
		});
		expect(activeLiveClient.manager.isConnected).toBe(true);

		// Stale poll resolves while SSE is live and before onResync calls onData:
		// must NOT wipe existing s1 step via empty stale snapshot
		resolveStalePollSteps({
			data: {
				count: 0,
				instanceId: 'run_live_race',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 0,
				steps: []
			},
			cursor: '1'
		});
		await Promise.resolve();
		await Promise.resolve();

		expect(controller.stepsById?.['s1']?.status).toBe('running');

		resolveResyncRun({
			data: makeRunDetail({ id: 'run_live_race', status: 'completed', statusText: 'Finished' }),
			cursor: '2'
		});
		await vi.waitFor(() => {
			expect(controller.runDetail?.status).toBe('completed');
			expect(controller.stepsById?.['s1']?.status).toBe('completed');
		});
		controller.destroy();
	});

	it('regression (Finding 4): maps catch-arm continuation clones (continuationOf) and nested split steps onto canvas nodes without overwriting primary steps', async () => {
		const trySplitSource = `(ns p.p1
  (:require [runtara.core :as wf]
            [http :as http]))

(defn run [data]
  (let [a (try
            (fn [] (http/http-request {:url "https://a"}))
            (fn [err] (wf/log :warning "c" {:id "catch-log"}) {:fb true}))
        b (map-indexed (fn [idx item] (wf/log :info (str item) {:id "in-split"})) (:items data))]
    {:a a :b b}))`;

		const proj = await projectLispFlowGraph(trySplitSource, null, {
			includePureBindings: true,
			includeHelpers: true
		});
		expect(proj.success).toBe(true);
		if (!proj.success) return;

		const splitFlowNode = proj.flowGraph.nodes.find((n) => n.id === 'b');
		expect(splitFlowNode?.runtimeStepId).toBe('b');
		const inSplitNode = proj.flowGraph.nodes.find((n) => n.id === 'in-split');
		expect(inSplitNode?.runtimeStepId).toBe('in-split');

		vi.spyOn(core, 'run').mockResolvedValue({
			data: makeRunDetail({ id: 'run_try_cont', status: 'completed', statusText: 'Finished' }),
			cursor: '1'
		});
		vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 4,
				instanceId: 'run_try_cont',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 4,
				steps: [
					makeStep('a', { number: 1, status: 'failed' }),
					makeStep('catch-log', { number: 2, status: 'completed', durationMs: 3 }),
					makeStep('b-continued', {
						continuationOf: 'b',
						number: 3,
						stepType: 'Split',
						kindLabel: 'Split',
						status: 'completed',
						durationMs: 18
					}),
					makeStep('in-split', {
						number: 4,
						stepType: 'Log',
						kindLabel: 'Log',
						status: 'completed',
						durationMs: 5
					})
				]
			},
			cursor: '1'
		});

		const controller = new RunOverlayController();
		controller.setRunId('run_try_cont');

		await vi.waitFor(() => {
			expect(controller.stepsById?.['b-continued']?.status).toBe('completed');
			expect(controller.stepsById?.['b']?.status).toBe('completed');
			expect(controller.stepsById?.['in-split']?.status).toBe('completed');
		});

		// Render StudioCanvas with controller.stepsById and confirm both b and in-split render badges
		const canvasScreen = await render(StudioCanvas, {
			flowGraph: proj.flowGraph,
			runSteps: controller.stepsById,
			height: 640
		});

		const splitEl = canvasScreen.container.querySelector('[data-node-id="b"]') as HTMLElement;
		expect(splitEl).not.toBeNull();
		expect(splitEl.getAttribute('data-run-status')).toBe('completed');
		const splitBadge = splitEl.querySelector('[data-testid="studio-node-run-badge"]');
		expect(splitBadge?.getAttribute('data-status')).toBe('completed');

		const inSplitEl = canvasScreen.container.querySelector(
			'[data-node-id="in-split"]'
		) as HTMLElement;
		expect(inSplitEl).not.toBeNull();
		expect(inSplitEl.getAttribute('data-run-status')).toBe('completed');
		const inSplitBadge = inSplitEl.querySelector('[data-testid="studio-node-run-badge"]');
		expect(inSplitBadge?.getAttribute('data-status')).toBe('completed');

		await canvasScreen.unmount();
		controller.destroy();

		// Also verify primary step is NOT overwritten when both primary `b` and its clone `b-continued` exist
		vi.spyOn(core, 'run').mockResolvedValue({
			data: makeRunDetail({ id: 'run_primary_wins', status: 'completed' }),
			cursor: '2'
		});
		vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 2,
				instanceId: 'run_primary_wins',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 2,
				steps: [
					makeStep('b', { number: 1, status: 'failed', durationMs: 4 }),
					makeStep('b-continued', {
						continuationOf: 'b',
						number: 2,
						status: 'completed',
						durationMs: 9
					}),
					// An id shaped like a clone's is not one: only `continuationOf` says so.
					makeStep('c-2', { number: 3, status: 'completed', durationMs: 2 })
				]
			},
			cursor: '2'
		});

		const primaryController = new RunOverlayController();
		primaryController.setRunId('run_primary_wins');
		await vi.waitFor(() => {
			expect(primaryController.stepsById?.['b']?.status).toBe('failed');
			expect(primaryController.stepsById?.['b-continued']?.status).toBe('completed');
			expect(primaryController.stepsById?.['c']).toBeUndefined();
		});
		primaryController.destroy();
	});

	it('regression (T4-S01 live 404 race): defers initial fetch, retries transient 404s, and applies SSE in LiveResource mode', async () => {
		vi.spyOn(liveApi, 'setTopics').mockResolvedValue({
			data: { topics: ['run:run_fresh_sse'], cursor: '1' },
			cursor: '1'
		});
		activeLiveClient = createLiveClient({ fetch: () => new Promise(() => {}) });
		installLiveClient(activeLiveClient);
		activeLiveClient.manager.handleReady({
			clientId: 'c1',
			cursor: '1',
			resumed: false,
			topics: []
		});

		const runSpy = vi
			.spyOn(core, 'run')
			.mockRejectedValueOnce(new ApiRequestError(404, 'not_found', 'Not visible yet'))
			.mockResolvedValueOnce({
				data: makeRunDetail({ id: 'run_fresh_sse', status: 'running' }),
				cursor: '2'
			});
		vi.spyOn(core, 'steps').mockResolvedValue({
			data: {
				count: 1,
				instanceId: 'run_fresh_sse',
				workflowId: 'wf_1',
				limit: 100,
				offset: 0,
				totalCount: 1,
				steps: [makeStep('log-total', { status: 'running', durationMs: null })]
			},
			cursor: '2'
		});

		const controller = new RunOverlayController({
			freshStartDelayMs: 35,
			freshNotFoundRetryIntervalMs: 25,
			maxFreshNotFoundRetries: 3
		});
		controller.setRunId('run_fresh_sse', { freshlyStarted: true });
		expect(controller.loading).toBe(true);
		expect(controller.notFound).toBe(false);

		await new Promise((r) => setTimeout(r, 15));
		expect(runSpy).toHaveBeenCalledTimes(0);

		await vi.waitFor(() => {
			expect(controller.stepsById?.['log-total']?.status).toBe('running');
		});
		expect(runSpy).toHaveBeenCalledTimes(2);
		expect(controller.notFound).toBe(false);
		expect(controller.loading).toBe(false);

		// Subsequent SSE event still updates step in place
		activeLiveClient.manager.handleEvent({
			cursor: '3',
			type: 'run.step',
			at: '2026-11-28T00:00:01Z',
			topics: ['run:run_fresh_sse'],
			data: {
				runId: 'run_fresh_sse',
				step: makeStep('log-total', { status: 'completed', durationMs: 19 })
			}
		});
		expect(controller.stepsById?.['log-total']?.status).toBe('completed');
		controller.destroy();
	});
});
