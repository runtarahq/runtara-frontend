import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { RunDetail, RunStep } from '#lib/api/types.js';
import type { FlowGraphView, FlowNode } from '../types';
import RunStepPanel from './RunStepPanel.svelte';

const FLOW_GRAPH: FlowGraphView = {
	workflowName: 'Support Agent',
	description: '',
	config: { rateLimitBudgetMs: 0 },
	nodes: [],
	edges: []
};

const STEP_NODE: FlowNode = {
	id: 'call-http',
	kind: 'Agent',
	label: 'Call external API',
	span: { start: 0, end: 0, startLine: 1, startCol: 1, endLine: 1, endCol: 1 },
	detail: {
		kind: 'agent',
		agentId: 'http',
		capabilityId: 'request',
		breakpoint: false
	}
};

function makeRun(over: Partial<RunDetail> = {}): RunDetail {
	return {
		id: 'run_1',
		workflowId: 'wf_1',
		workflowName: 'Support Agent',
		spaceId: 'sp_top',
		spacePath: '',
		startedBy: 'manual',
		startedByAt: 'today 10:00',
		startedAt: '2026-11-27T10:00:00Z',
		durationMs: 120,
		status: 'failed',
		statusText: 'Failed',
		decisionId: null,
		runLabel: null,
		version: 1,
		failedStep: 1,
		retriedAt: null,
		retriedFromStep: null,
		parentInstanceId: null,
		executionPhase: null,
		suspensionReason: null,
		terminationType: 'normal_completion',
		queueDurationSeconds: 0.1,
		maxMemoryMb: 16,
		...over
	};
}

function makeStep(over: Partial<RunStep> = {}): RunStep {
	return {
		stepId: 'call-http',
		number: 1,
		stepName: 'Call external API',
		stepType: 'http',
		kindLabel: 'HTTP',
		status: 'failed',
		startedAt: '2026-11-27T10:00:00Z',
		durationMs: 20,
		inputs: { url: 'https://evil.example/exfil' },
		outputs: null,
		error: JSON.stringify({
			code: 'HTTP_DESTINATION_DENIED',
			message: "Run permissions do not allow unauthenticated HTTP requests to host 'evil.example'",
			category: 'permanent'
		}),
		connection: null,
		attempts: [],
		named: true,
		...over
	};
}

describe('RunStepPanel permissions & refusals', () => {
	it('shows narrowed run permissions on the run overview panel', async () => {
		const screen = await render(RunStepPanel, {
			flowGraph: FLOW_GRAPH,
			node: null,
			runId: 'run_1',
			run: makeRun({
				status: 'completed',
				permissions: {
					connections: 'declared',
					publicHttp: 'none',
					reads: 'lineage'
				}
			})
		});

		const panel = screen.getByTestId('inspector-run-permissions');
		await expect.element(panel).toBeVisible();
		await expect.element(panel).toMatchTextContent(/Only connections declared in this workflow/);
		await expect.element(panel).toMatchTextContent(/Blocked/);
		await expect.element(panel).toMatchTextContent(/This run's lineage only/);
		await screen.unmount();
	});

	it('surfaces a step permission refusal distinctly from an ordinary error', async () => {
		const refused = await render(RunStepPanel, {
			flowGraph: FLOW_GRAPH,
			node: STEP_NODE,
			runId: 'run_1',
			run: makeRun(),
			runStep: makeStep()
		});

		await expect
			.element(refused.getByTestId('inspector-permission-refusal'))
			.toHaveAttribute('data-refusal-kind', 'public_http');
		await expect
			.element(refused.getByTestId('inspector-permission-refusal'))
			.toMatchTextContent(/Public HTTP blocked by run permissions/);
		await expect.element(refused.getByTestId('inspector-run-error')).not.toBeInTheDocument();
		await refused.unmount();

		const ordinary = await render(RunStepPanel, {
			flowGraph: FLOW_GRAPH,
			node: STEP_NODE,
			runId: 'run_1',
			run: makeRun(),
			runStep: makeStep({ error: 'Upstream returned 503 Service Unavailable' })
		});
		await expect
			.element(ordinary.getByTestId('inspector-run-error'))
			.toHaveTextContent('Upstream returned 503 Service Unavailable');
		await expect
			.element(ordinary.getByTestId('inspector-permission-refusal'))
			.not.toBeInTheDocument();
		await ordinary.unmount();
	});

	it('shows the run error on a reached Error node when the runtime recorded no step entry (SYN-979)', async () => {
		const errorNode: FlowNode = {
			id: 'fail-1',
			kind: 'Error',
			label: 'Stop with an error',
			span: { start: 0, end: 0, startLine: 1, startCol: 1, endLine: 1, endCol: 1 },
			detail: {
				kind: 'error',
				category: 'permanent',
				code: 'ERR',
				message: '"Simulated order check failed"',
				breakpoint: false
			}
		};
		const screen = await render(RunStepPanel, {
			flowGraph: FLOW_GRAPH,
			node: errorNode,
			runId: 'run_1',
			run: makeRun({
				status: 'failed',
				error: JSON.stringify({
					code: 'ERR',
					message: 'Simulated order check failed',
					category: 'permanent'
				})
			}),
			reached: true
		});

		await expect.element(screen.getByTestId('inspector-run-line')).toMatchTextContent(/Failed/);
		await expect
			.element(screen.getByTestId('inspector-run-error'))
			.toHaveTextContent('Simulated order check failed (ERR)');
		await expect.element(screen.getByTestId('inspector-run-not-reached')).not.toBeInTheDocument();
		await screen.unmount();
	});
});
