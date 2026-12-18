import { afterEach, describe, expect, it, vi } from 'vitest';
import { core } from '#lib/api/client.js';
import type { WorkflowDetail } from '#lib/api/types.js';
import { isUnbuiltWorkflowError, loadRunPlan } from './run-plan';

function makeDetail(over: Partial<WorkflowDetail> = {}): WorkflowDetail {
	return {
		id: 'wf_1',
		name: 'Order sync',
		description: '',
		created: '2026-01-01T00:00:00Z',
		updated: '2026-01-01T00:00:00Z',
		currentVersionNumber: 1,
		lastVersionNumber: 1,
		inputSchema: {},
		executionGraph: null,
		...over
	};
}

describe('run-plan (SYN-978)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('marks plan.compiled = false when the live version is not compiled yet', async () => {
		vi.spyOn(core, 'workflowDetail').mockResolvedValue(makeDetail());
		vi.spyOn(core, 'workflowVersions').mockResolvedValue({
			data: [
				{
					versionId: 'wf_1-v1',
					workflowId: 'wf_1',
					versionNumber: 1,
					compiled: false,
					isActive: true,
					createdAt: '2026-01-01T00:00:00Z',
					updatedAt: '2026-01-01T00:00:00Z'
				}
			],
			cursor: '1'
		});

		const plan = await loadRunPlan('wf_1');
		expect(plan.compiled).toBe(false);
	});

	it('recognizes both 422 workflow_not_runnable and uncompiled error messages', () => {
		expect(isUnbuiltWorkflowError('anything', 'workflow_not_runnable')).toBe(true);
		expect(isUnbuiltWorkflowError('version 1 has no compiled image')).toBe(true);
		expect(isUnbuiltWorkflowError('text is too long', 'validation_error')).toBe(false);
	});
});
