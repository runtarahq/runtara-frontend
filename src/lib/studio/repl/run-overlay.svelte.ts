import { ApiRequestError, core } from '#lib/api/client.js';
import type { LiveEvent, RunDetail, RunStep } from '#lib/api/types.js';
import { topics } from '#lib/domain/topics.js';
import type { LiveClient } from '#lib/live/live.js';
import { minCursor, LiveResource, REFETCH } from '#lib/live/resource.js';
import { liveClient } from '#lib/live/use-live.svelte.js';
import {
	STEPS_PENDING_MAX_RETRIES,
	STEPS_PENDING_RETRY_MS,
	stepsSoFar
} from '#lib/run/steps-so-far.js';

interface RunOverlaySnapshot {
	run: RunDetail;
	steps: RunStep[];
	/** The run's steps are not listed yet (a just-started run): ask again shortly. */
	stepsPending?: boolean;
}

export interface RunOverlayOptions {
	pollIntervalMs?: number;
	maxPollAttempts?: number;
	freshStartDelayMs?: number;
	freshNotFoundRetryIntervalMs?: number;
	maxFreshNotFoundRetries?: number;
}

export interface SetRunIdOptions {
	freshlyStarted?: boolean;
}

const DEFAULT_POLL_INTERVAL_MS = 500;
const DEFAULT_MAX_POLL_ATTEMPTS = 60;
const DEFAULT_FRESH_START_DELAY_MS = 400;
const DEFAULT_FRESH_NOT_FOUND_RETRY_INTERVAL_MS = 400;
const DEFAULT_MAX_FRESH_NOT_FOUND_RETRIES = 5;

const TERMINAL_RUN_STATUSES = new Set(['failed', 'cancelled', 'canceled', 'completed', 'sample']);

function isNonTerminalRunStatus(status: string | null | undefined): boolean {
	if (!status) return false;
	return !TERMINAL_RUN_STATUSES.has(status.toLowerCase());
}

/** The run's steps by id; ids are never parsed. */
function indexSteps(steps: RunStep[]): Record<string, RunStep> {
	const map: Record<string, RunStep> = {};
	for (const step of steps) {
		map[step.stepId] = step;
	}
	return map;
}

function upsertStep(steps: RunStep[], next: RunStep): RunStep[] {
	let found = false;
	const updated = steps.map((s) => {
		if (s.stepId === next.stepId) {
			found = true;
			return next;
		}
		return s;
	});
	return found ? updated : [...updated, next];
}

export class RunOverlayController {
	runId = $state<string | null>(null);
	runDetail = $state.raw<RunDetail | null>(null);
	stepsById = $state.raw<Record<string, RunStep> | null>(null);
	loading = $state<boolean>(false);
	notFound = $state<boolean>(false);
	error = $state<string | null>(null);

	private resource: LiveResource<RunOverlaySnapshot> | null = null;
	private live: LiveClient | null = null;
	private unsubscribeLiveState: (() => void) | null = null;
	private pollTimer: ReturnType<typeof setTimeout> | null = null;
	private initialDelayTimer: ReturnType<typeof setTimeout> | null = null;
	private notFoundRetryTimer: ReturnType<typeof setTimeout> | null = null;
	private pollAttempts = 0;
	private pollInFlight = false;
	private isFreshRun = false;
	private freshNotFoundRetries = 0;
	private activeRunKey: string | null = null;
	private seq = 0;
	private snapshotGen = 0;
	private readonly pollIntervalMs: number;
	private readonly maxPollAttempts: number;
	private readonly freshStartDelayMs: number;
	private readonly freshNotFoundRetryIntervalMs: number;
	private readonly maxFreshNotFoundRetries: number;

	constructor(options: RunOverlayOptions = {}) {
		this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
		this.maxPollAttempts = options.maxPollAttempts ?? DEFAULT_MAX_POLL_ATTEMPTS;
		this.freshStartDelayMs = options.freshStartDelayMs ?? DEFAULT_FRESH_START_DELAY_MS;
		this.freshNotFoundRetryIntervalMs =
			options.freshNotFoundRetryIntervalMs ?? DEFAULT_FRESH_NOT_FOUND_RETRY_INTERVAL_MS;
		this.maxFreshNotFoundRetries =
			options.maxFreshNotFoundRetries ?? DEFAULT_MAX_FRESH_NOT_FOUND_RETRIES;
	}

	setRunId(nextRunId: string | null, options: SetRunIdOptions = {}): void {
		const normalized = nextRunId?.trim() || null;
		if (normalized === this.runId && (normalized === null || this.activeRunKey === normalized)) {
			return;
		}

		this.stopSubscription();
		this.seq += 1;
		const mySeq = this.seq;
		this.runId = normalized;
		this.activeRunKey = normalized;
		this.runDetail = null;
		this.stepsById = null;
		this.notFound = false;
		this.error = null;

		if (!normalized) {
			this.loading = false;
			return;
		}

		this.isFreshRun = Boolean(options.freshlyStarted);
		this.loading = true;

		const client = (() => {
			try {
				return liveClient();
			} catch {
				return null;
			}
		})();

		if (client) {
			this.live = client;
			this.unsubscribeLiveState = client.onState((state) => {
				if (mySeq !== this.seq) return;
				if (state === 'live') {
					this.clearPollTimer();
				} else {
					this.maybeScheduleFallbackPoll(normalized, mySeq);
				}
			});
			const res = new LiveResource<RunOverlaySnapshot>(client.manager, {
				topics: [topics.run(normalized)],
				load: async () => {
					const run = await core.run(normalized);
					const steps = await stepsSoFar(run.data.workflowId, normalized);
					return {
						data: { run: run.data, steps: steps.data.steps, stepsPending: steps.pending },
						cursor: minCursor(run.cursor, steps.cursor)
					};
				},
				apply: (d: RunOverlaySnapshot, e: LiveEvent): RunOverlaySnapshot | typeof REFETCH => {
					if (e.type === 'run.changed' && e.data.run.id === normalized) {
						if (e.data.run.status !== d.run.status) {
							return REFETCH;
						}
						return {
							...d,
							run: {
								...d.run,
								...e.data.run
							}
						};
					}
					if (e.type === 'run.step' && e.data.runId === normalized) {
						return {
							...d,
							steps: upsertStep(d.steps, e.data.step)
						};
					}
					return d;
				},
				onData: (snapshot) => {
					if (mySeq !== this.seq) return;
					this.clearNotFoundRetryTimer();
					this.freshNotFoundRetries = 0;
					this.snapshotGen += 1;
					this.runDetail = snapshot.run;
					this.stepsById = indexSteps(snapshot.steps);
					this.notFound = false;
					this.error = null;
					this.maybeScheduleFallbackPoll(normalized, mySeq);
					if (snapshot.stepsPending) this.scheduleStepsPendingRetry(normalized, mySeq);
					else this.stepsPendingRetries = 0;
				},
				onError: (err) => {
					if (mySeq !== this.seq) return;
					if (
						this.isFreshRun &&
						err instanceof ApiRequestError &&
						err.status === 404 &&
						this.freshNotFoundRetries < this.maxFreshNotFoundRetries
					) {
						this.scheduleFreshNotFoundRetry(normalized, mySeq);
						return;
					}
					this.clearNotFoundRetryTimer();
					this.snapshotGen += 1;
					this.clearPollTimer();
					this.runDetail = null;
					this.stepsById = null;
					this.notFound = err instanceof ApiRequestError && err.status === 404;
					this.error = err instanceof Error ? err.message : String(err);
				},
				onLoading: (isLoading) => {
					if (mySeq !== this.seq) return;
					if (!isLoading && (this.initialDelayTimer !== null || this.notFoundRetryTimer !== null)) {
						this.loading = true;
						return;
					}
					this.loading = isLoading;
				}
			});
			this.resource = res;
			if (this.isFreshRun && this.freshStartDelayMs > 0) {
				this.initialDelayTimer = setTimeout(() => {
					this.initialDelayTimer = null;
					if (mySeq !== this.seq || this.activeRunKey !== normalized || this.resource !== res) {
						return;
					}
					res.start();
				}, this.freshStartDelayMs);
			} else {
				res.start();
			}
			return;
		}

		if (this.isFreshRun && this.freshStartDelayMs > 0) {
			this.initialDelayTimer = setTimeout(() => {
				this.initialDelayTimer = null;
				if (mySeq !== this.seq || this.activeRunKey !== normalized) return;
				void this.loadDirectly(normalized, mySeq);
			}, this.freshStartDelayMs);
		} else {
			void this.loadDirectly(normalized, mySeq);
		}
	}

	private isSseConnected(): boolean {
		return this.live?.manager.isConnected ?? false;
	}

	private shouldPollFallback(): boolean {
		if (!this.runDetail) return false;
		return isNonTerminalRunStatus(this.runDetail.status);
	}

	private clearPollTimer(): void {
		if (this.pollTimer !== null) {
			clearTimeout(this.pollTimer);
			this.pollTimer = null;
		}
	}

	private clearInitialDelayTimer(): void {
		if (this.initialDelayTimer !== null) {
			clearTimeout(this.initialDelayTimer);
			this.initialDelayTimer = null;
		}
	}

	private clearNotFoundRetryTimer(): void {
		if (this.notFoundRetryTimer !== null) {
			clearTimeout(this.notFoundRetryTimer);
			this.notFoundRetryTimer = null;
		}
	}

	private stepsPendingRetries = 0;
	private stepsPendingTimer: ReturnType<typeof setTimeout> | null = null;

	/** A run listed before its steps (SYN-978): refetch shortly, a bounded number of times. */
	private scheduleStepsPendingRetry(targetRunId: string, mySeq: number): void {
		if (this.stepsPendingTimer !== null || this.stepsPendingRetries >= STEPS_PENDING_MAX_RETRIES) {
			return;
		}
		this.stepsPendingRetries += 1;
		this.stepsPendingTimer = setTimeout(() => {
			this.stepsPendingTimer = null;
			if (mySeq !== this.seq || this.activeRunKey !== targetRunId) return;
			void this.resource?.refresh();
		}, STEPS_PENDING_RETRY_MS);
	}

	private scheduleFreshNotFoundRetry(targetRunId: string, mySeq: number): void {
		if (
			mySeq !== this.seq ||
			this.activeRunKey !== targetRunId ||
			this.notFoundRetryTimer !== null ||
			this.freshNotFoundRetries >= this.maxFreshNotFoundRetries
		) {
			return;
		}
		this.freshNotFoundRetries += 1;
		this.notFound = false;
		this.error = null;
		this.loading = true;
		this.notFoundRetryTimer = setTimeout(() => {
			this.notFoundRetryTimer = null;
			if (mySeq !== this.seq || this.activeRunKey !== targetRunId) return;
			if (this.resource) {
				void this.resource.refresh();
			} else {
				void this.loadDirectly(targetRunId, mySeq);
			}
		}, this.freshNotFoundRetryIntervalMs);
	}

	private maybeScheduleFallbackPoll(targetRunId: string, mySeq: number): void {
		if (
			mySeq !== this.seq ||
			this.activeRunKey !== targetRunId ||
			this.isSseConnected() ||
			!this.shouldPollFallback() ||
			this.pollTimer !== null ||
			this.pollInFlight ||
			this.pollAttempts >= this.maxPollAttempts
		) {
			return;
		}
		this.pollTimer = setTimeout(() => {
			this.pollTimer = null;
			void this.pollOnce(targetRunId, mySeq);
		}, this.pollIntervalMs);
	}

	private async pollOnce(targetRunId: string, mySeq: number): Promise<void> {
		if (
			mySeq !== this.seq ||
			this.activeRunKey !== targetRunId ||
			this.isSseConnected() ||
			!this.shouldPollFallback() ||
			this.pollInFlight ||
			this.pollAttempts >= this.maxPollAttempts
		) {
			return;
		}
		const mySnapshotGen = this.snapshotGen;
		this.pollInFlight = true;
		this.pollAttempts += 1;
		try {
			const runRes = await core.run(targetRunId);
			if (mySeq !== this.seq || this.isSseConnected() || mySnapshotGen !== this.snapshotGen) {
				return;
			}
			const stepsRes = await stepsSoFar(runRes.data.workflowId, targetRunId);
			if (mySeq !== this.seq || this.isSseConnected() || mySnapshotGen !== this.snapshotGen) {
				return;
			}
			this.snapshotGen += 1;
			this.runDetail = runRes.data;
			this.stepsById = indexSteps(stepsRes.data.steps);
			this.notFound = false;
			this.error = null;
		} catch (err) {
			if (mySeq !== this.seq || this.isSseConnected() || mySnapshotGen !== this.snapshotGen) {
				return;
			}
			if (err instanceof ApiRequestError && err.status === 404) {
				this.snapshotGen += 1;
				this.runDetail = null;
				this.stepsById = null;
				this.notFound = true;
				this.error = err.message;
				return;
			}
			// Preserve existing snapshot on transient polling error; bounded retries continue.
		} finally {
			if (mySeq === this.seq) {
				this.pollInFlight = false;
				this.maybeScheduleFallbackPoll(targetRunId, mySeq);
			}
		}
	}

	private async loadDirectly(targetRunId: string, mySeq: number): Promise<void> {
		try {
			const runRes = await core.run(targetRunId);
			if (mySeq !== this.seq) return;
			const stepsRes = await stepsSoFar(runRes.data.workflowId, targetRunId);
			if (mySeq !== this.seq) return;
			this.clearNotFoundRetryTimer();
			this.freshNotFoundRetries = 0;
			this.snapshotGen += 1;
			this.runDetail = runRes.data;
			this.stepsById = indexSteps(stepsRes.data.steps);
			this.notFound = false;
			this.error = null;
			this.maybeScheduleFallbackPoll(targetRunId, mySeq);
		} catch (err) {
			if (mySeq !== this.seq) return;
			if (
				this.isFreshRun &&
				err instanceof ApiRequestError &&
				err.status === 404 &&
				this.freshNotFoundRetries < this.maxFreshNotFoundRetries
			) {
				this.scheduleFreshNotFoundRetry(targetRunId, mySeq);
				return;
			}
			this.clearNotFoundRetryTimer();
			this.snapshotGen += 1;
			this.runDetail = null;
			this.stepsById = null;
			this.notFound = err instanceof ApiRequestError && err.status === 404;
			this.error = err instanceof Error ? err.message : String(err);
		} finally {
			if (mySeq === this.seq && this.notFoundRetryTimer === null) {
				this.loading = false;
			}
		}
	}

	private stopSubscription(): void {
		this.clearInitialDelayTimer();
		this.clearNotFoundRetryTimer();
		this.clearPollTimer();
		this.pollAttempts = 0;
		this.pollInFlight = false;
		this.isFreshRun = false;
		this.freshNotFoundRetries = 0;
		if (this.stepsPendingTimer !== null) clearTimeout(this.stepsPendingTimer);
		this.stepsPendingTimer = null;
		this.stepsPendingRetries = 0;
		this.snapshotGen += 1;
		if (this.unsubscribeLiveState) {
			this.unsubscribeLiveState();
			this.unsubscribeLiveState = null;
		}
		this.live = null;
		if (this.resource) {
			this.resource.stop();
			this.resource = null;
		}
		this.activeRunKey = null;
	}

	clear(): void {
		this.setRunId(null);
	}

	destroy(): void {
		this.stopSubscription();
		this.seq += 1;
	}
}
