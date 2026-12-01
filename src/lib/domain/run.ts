// Run detail (10): the plain sentence under the header, and timeline geometry.
import type { RunDetail, RunStep } from '#lib/api/types.js';

function range(a: number, b: number): string {
	return a === b ? `Step ${a}` : `Steps ${a}${b - a === 1 ? ' and ' : '–'}${b}`;
}

/** The explanation line, or null when there is nothing to explain. */
export function explanation(
	run: RunDetail,
	steps: RunStep[],
	clock: (iso: string) => string
): { text: string; tone: 'plain' | 'ok' } | null {
	const total = steps.length;
	if (run.status === 'failed' && run.failedStep) {
		const n = run.failedStep;
		const saved = n > 1 ? `${range(1, n - 1)} ${n - 1 === 1 ? 'is' : 'are'} saved. ` : '';
		const tail = n > 1 ? '; nothing before it runs again.' : '.';
		return {
			text: `${saved}Retrying starts at step ${n} with exactly the same data${tail}`,
			tone: 'plain'
		};
	}
	if (run.status === 'paused') {
		return { text: 'Paused before its next step. Resume carries on from there.', tone: 'plain' };
	}
	if (run.status === 'retrying' && run.retriedFromStep) {
		return {
			text: `Retrying from step ${run.retriedFromStep} with exactly the same data.`,
			tone: 'plain'
		};
	}
	if (run.status === 'completed' && run.retriedFromStep && run.retriedAt) {
		const n = run.retriedFromStep;
		const first = steps.find((s) => s.number === 1)?.startedAt ?? run.startedAt;
		const before = n > 1 ? `${range(1, n - 1)} ran once, at ${clock(first)}. ` : '';
		const after = `${range(n, total)} ran when you retried at ${clock(run.retriedAt)}`;
		const note = n > 1 ? ` — nothing before step ${n} ran again.` : '.';
		return { text: `Finished. ${before}${after}${note}`, tone: 'ok' };
	}
	return null;
}

/** Bar position and length as fractions of the run's span (start and duration). */
export function timeline(steps: RunStep[]): Map<string, { left: number; width: number }> {
	const ran = steps.filter((s) => s.startedAt);
	const out = new Map<string, { left: number; width: number }>();
	if (!ran.length) return out;
	const start = Math.min(...ran.map((s) => Date.parse(s.startedAt!)));
	const end = Math.max(...ran.map((s) => Date.parse(s.startedAt!) + (s.durationMs ?? 0)));
	const span = Math.max(1, end - start);
	for (const s of ran) {
		const left = (Date.parse(s.startedAt!) - start) / span;
		const width = Math.max(0.015, (s.durationMs ?? 0) / span);
		out.set(s.stepId, {
			left: Math.min(left, 0.985),
			width: Math.min(width, 1 - Math.min(left, 0.985))
		});
	}
	return out;
}

/** The failed step is selected by default; otherwise the running or waiting one, else the first. */
export function defaultStep(steps: RunStep[]): RunStep | undefined {
	return (
		steps.find((s) => s.status === 'failed') ??
		steps.find((s) => s.status === 'running' || s.status === 'suspended') ??
		steps[0]
	);
}

// ---------------------------------------------------------------- controls (10)

export interface RunActions {
	retry: boolean;
	runAgain: boolean;
	pause: boolean;
	resume: boolean;
	stop: boolean;
	answer: boolean;
	openWorkflow: boolean;
}

/** Which controls a run offers in its state. */
export function runActions(
	run: Pick<RunDetail, 'status' | 'failedStep' | 'decisionId'>
): RunActions {
	const s = run.status;
	const live = s === 'running' || s === 'retrying' || s === 'suspended';
	return {
		retry: s === 'failed' && run.failedStep !== null,
		runAgain: s === 'failed' || s === 'completed' || s === 'cancelled',
		pause: live,
		resume: s === 'paused',
		stop: live || s === 'paused',
		answer: s === 'suspended' && run.decisionId !== null,
		openWorkflow: s === 'completed'
	};
}

/**
 * Why a run ended, in words (10). A failed run "completes normally" on the platform: the
 * status already says how it failed, so the reason adds nothing and is left out.
 */
export function endReason(
	t: RunDetail['terminationType'],
	status?: RunDetail['status']
): string | null {
	switch (t) {
		case 'normal_completion':
			return status === undefined || status === 'completed' ? 'Finished' : null;
		case 'user_initiated':
			return 'Stopped by a person';
		case 'queue_timeout':
			return 'Gave up waiting to start';
		case 'execution_timeout':
			return 'Ran out of time';
		case 'system_error':
			return 'Stopped by a system error';
		default:
			return null;
	}
}

/**
 * Why the run itself stopped (the instance's own error, set when no step reported it), in
 * words; the server's text as it is when it is not one the console knows.
 */
export function stopReason(error: string | null | undefined): string | null {
	const e = error?.trim();
	if (!e) return null;
	if (/max-lifetime/.test(e))
		return 'It ran longer than its workflow lets a run live, so it was stopped';
	if (/memory limit/i.test(e)) return 'It ran out of memory';
	return e.charAt(0).toUpperCase() + e.slice(1);
}

/** What a waiting or paused run is waiting for, in words (10). */
export function waitReason(r: RunDetail['suspensionReason']): string | null {
	switch (r) {
		case 'paused':
			return 'Paused by a person';
		case 'waiting_signal':
			return 'Waiting for an answer';
		case 'waiting_instances':
			return 'Waiting for the runs it started';
		case 'sleeping':
			return 'Waiting until a set time';
		case 'shutdown':
			return 'Waiting for the server to restart';
		default:
			return null;
	}
}
