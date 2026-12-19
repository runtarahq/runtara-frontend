// A run's steps as far as they go. A run that was just started is listed before its steps are:
// with a separate executor the steps endpoint answers 404 until the run is registered there
// (seen for 250-1500 ms, longer while a new version builds). That is not "this run does not
// exist", only "no steps yet" (SYN-978). `pending` says so, and the caller asks again shortly:
// live step events are not enough, since steps taken before the page subscribed are not sent.
import { ApiRequestError, core } from '#lib/api/client.js';
import type { RunStep } from '#lib/api/types.js';

export async function stepsSoFar(
	workflowId: string,
	runId: string
): Promise<{ data: { steps: RunStep[] }; cursor: string | null; pending: boolean }> {
	try {
		const res = await core.steps(workflowId, runId);
		return { ...res, pending: false };
	} catch (e) {
		if (e instanceof ApiRequestError && e.status === 404)
			return { data: { steps: [] }, cursor: null, pending: true };
		throw e;
	}
}

/** How often, and how many times, to ask again while a new run's steps are not listed yet. */
export const STEPS_PENDING_RETRY_MS = 500;
export const STEPS_PENDING_MAX_RETRIES = 40;
