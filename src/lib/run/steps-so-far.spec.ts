import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, core } from '#lib/api/client.js';
import { stepsSoFar } from './steps-so-far';

describe('stepsSoFar (SYN-978)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('reads a just-started run whose steps are not listed yet as no steps', async () => {
		vi.spyOn(core, 'steps').mockRejectedValue(new ApiRequestError(404, 'not_found', 'Not found'));
		expect(await stepsSoFar('wf_1', 'run_1')).toEqual({
			data: { steps: [] },
			cursor: null,
			pending: true
		});
	});

	it('passes other failures on', async () => {
		vi.spyOn(core, 'steps').mockRejectedValue(new ApiRequestError(500, 'boom', 'Server error'));
		await expect(stepsSoFar('wf_1', 'run_1')).rejects.toBeInstanceOf(ApiRequestError);
	});
});
