import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { core, setApiBase } from '#lib/api/client.js';
import type { LiveEvent, RunSummary } from '#lib/api/types.js';
import { topics } from '#lib/domain/topics.js';
import { startNodeMocks } from '../../mocks/node';
import { createLiveClient, type LiveClient } from './live';
import { LiveResource } from './resource';

const mocks = startNodeMocks('acme');
setApiBase('http://localhost');

const until = async (fn: () => boolean, ms = 3000) => {
	const t0 = Date.now();
	while (!fn()) {
		if (Date.now() - t0 > ms) throw new Error('timed out');
		await new Promise((r) => setTimeout(r, 10));
	}
};

let client: LiveClient;
beforeAll(() => {
	client = createLiveClient({ clientId: 'test-tab', backoffMs: [20, 40], debounceMs: 5 });
	client.start();
});
afterEach(() => mocks.engine.bus.restore());
afterAll(() => {
	client.stop();
	mocks.close();
});

const top = () => mocks.engine.db.workspace.topSpaceId;
const payables = 'sp_payables';

describe('live events against the mock server', () => {
	it('connects and holds only the topics on screen', async () => {
		await until(() => client.connection.state === 'live');
		const stop = client.manager.subscribe([topics.rollup({ spaceId: top() })], {
			onEvent: () => {},
			onResync: () => {}
		});
		await until(() => (mocks.sim.subscriptions()['test-tab'] ?? []).length === 1);
		expect(mocks.sim.subscriptions()['test-tab']).toEqual([`rollup:${top()}`]);
		stop();
		await until(() => (mocks.sim.subscriptions()['test-tab'] ?? []).length === 0);
		expect(mocks.sim.subscriptions()['test-tab']).toEqual([]);
	});

	it('a run deep in a space updates every visible ancestor and their activity', async () => {
		const seen: LiveEvent[] = [];
		const watched = [top(), 'sp_finance', payables].flatMap((id) => [
			topics.rollup({ spaceId: id }),
			topics.activity({ spaceId: id })
		]);
		const stop = client.manager.subscribe(watched, {
			onEvent: (e) => seen.push(e),
			onResync: () => {}
		});
		await until(() => (mocks.sim.subscriptions()['test-tab'] ?? []).length === watched.length);

		const before = mocks.engine.rollup({ spaceId: payables }).runsToday;
		const runId = mocks.sim.newRun(); // a workflow in Finance › Payables › Vendor bills
		await until(() => seen.filter((e) => e.type === 'rollup.changed').length >= 3);

		const started = seen.find((e) => e.type === 'run.started');
		expect(started?.topics.sort()).toEqual(watched.filter((t) => t.startsWith('activity')).sort());
		expect((started?.data as { run: RunSummary }).run.id).toBe(runId);
		const rollups = seen.filter((e) => e.type === 'rollup.changed');
		const payablesRollup = rollups.find(
			(e) => e.topics[0] === topics.rollup({ spaceId: payables })
		);
		expect(
			payablesRollup && 'rollup' in payablesRollup.data && payablesRollup.data.rollup.runsToday
		).toBe(before + 1);
		// Cursors increase in delivery order.
		const cursors = seen.map((e) => e.cursor);
		expect([...cursors].sort()).toEqual(cursors);
		stop();
	});

	it('resumes after a short drop and replays what it missed', async () => {
		const seen: LiveEvent[] = [];
		const resyncs = vi.fn();
		const stop = client.manager.subscribe([topics.activity({ spaceId: top() })], {
			onEvent: (e) => seen.push(e),
			onResync: resyncs
		});
		await until(() => (mocks.sim.subscriptions()['test-tab'] ?? []).length === 1);
		mocks.sim.dropConnection();
		await until(() => client.connection.state === 'reconnecting');
		const runId = mocks.sim.newRun();
		mocks.sim.restoreConnection();
		await until(() => client.connection.state === 'live');
		await until(() => seen.some((e) => e.type === 'run.started' && e.data.run.id === runId));
		expect(resyncs).not.toHaveBeenCalled();
		stop();
	});

	it('refetches its scope when the server lost its subscriptions', async () => {
		const loads = vi.fn();
		const data: number[] = [];
		const r = new LiveResource<number>(client.manager, {
			topics: [topics.rollup({ spaceId: top() })],
			load: async () => {
				loads();
				const res = await core.rollup({ spaceId: top() });
				return { data: res.data.self.runsToday, cursor: res.cursor };
			},
			apply: (_d, e) => (e.type === 'rollup.changed' ? e.data.rollup.runsToday : _d),
			onData: (d) => data.push(d)
		});
		r.start();
		await until(() => data.length === 1);
		mocks.sim.dropConnection({ forget: true });
		await until(() => client.connection.state === 'reconnecting');
		mocks.sim.newRun(); // missed for good: the log is gone
		mocks.sim.restoreConnection();
		await until(() => loads.mock.calls.length === 2);
		await until(() => data.length === 2);
		expect(data[1]).toBe(data[0] + 1);
		r.stop();
	});

	it('stop() notifies manager.handleDisconnect() and releases synced() waiters', async () => {
		const c = createLiveClient({ clientId: 'stop-test', backoffMs: [20, 40], debounceMs: 5 });
		const disconnectSpy = vi.spyOn(c.manager, 'handleDisconnect');
		c.start();
		await until(() => c.connection.state === 'live');
		c.stop();
		expect(disconnectSpy).toHaveBeenCalledTimes(1);
		await expect(c.manager.synced([topics.rollup({ spaceId: top() })])).resolves.toBeUndefined();
	});
});
