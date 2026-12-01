import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveBus } from './bus';

async function readEvent(reader: ReadableStreamDefaultReader<Uint8Array>) {
	const dec = new TextDecoder();
	let buf = '';
	while (!buf.includes('\n\n')) {
		const { value, done } = await reader.read();
		if (done) throw new Error('stream closed');
		buf += dec.decode(value, { stream: true });
	}
	return buf;
}

interface ReadyEnvelope {
	data: {
		clientId: string;
		cursor: string;
		resumed: boolean;
		topics: string[];
	};
}

function parseReady(chunk: string): ReadyEnvelope['data'] {
	const dataLine = chunk.split('\n').find((l) => l.startsWith('data: '))!;
	return (JSON.parse(dataLine.slice(6)) as ReadyEnvelope).data;
}

describe('LiveBus publishPerClient deduplication', () => {
	it('delivers at most one event per client across overlapping matched topics', async () => {
		const bus = new LiveBus();
		const stream = bus.openStream('tab_1', null);
		const reader = stream.getReader();
		await readEvent(reader); // retry: 2000
		await readEvent(reader); // ready

		bus.setTopics('tab_1', ['contents:sp_marketing', 'contents-deep:sp_top']);

		const builtFor: string[][] = [];
		bus.publishPerClient(
			'workflow.changed',
			(t) => t === 'contents:sp_marketing' || t === 'contents-deep:sp_top',
			(matched) => {
				builtFor.push(matched);
				return {
					workflow: { id: 'wf_1', name: 'Test' } as never
				};
			}
		);

		const chunk = await readEvent(reader);
		expect(chunk).toContain('event: workflow.changed');
		expect(chunk).toContain('"topics":["contents:sp_marketing","contents-deep:sp_top"]');
		expect(builtFor).toHaveLength(2); // once for log, once for client

		await reader.cancel();
		bus.reset();
	});
});

describe('LiveBus stream lifecycle, resume, grace, and cleanup', () => {
	let bus: LiveBus;

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(1_000_000);
		bus = new LiveBus();
	});

	afterEach(() => {
		bus.reset();
		vi.useRealTimers();
	});

	it('emits retry: 2000 and initial ready frame on openStream', async () => {
		const reader = bus.openStream('tab_1', null).getReader();
		const retry = await readEvent(reader);
		expect(retry).toBe('retry: 2000\n\n');

		const readyChunk = await readEvent(reader);
		expect(readyChunk).toContain('event: ready');
		expect(parseReady(readyChunk)).toEqual({
			clientId: 'tab_1',
			cursor: '000000000000',
			resumed: false,
			topics: []
		});

		await reader.cancel();
	});

	it('handles setTopics when disconnected vs connected and drops unsubscribed publishes', async () => {
		expect(bus.setTopics('missing', ['a'])).toBeNull();

		const reader = bus.openStream('tab_1', null).getReader();
		await readEvent(reader); // retry
		await readEvent(reader); // ready

		const updated = bus.setTopics('tab_1', ['b', 'a']);
		expect(updated).toEqual({
			topics: ['a', 'b'],
			cursor: '000000000000'
		});
		expect(bus.subscriptions()).toEqual({ tab_1: ['a', 'b'] });
		expect([...bus.subscribedTopics()].sort()).toEqual(['a', 'b']);

		// Publish on unsubscribed topic does not advance cursor
		bus.publish('run.changed', { run: { id: 'r1' } } as never, (t) => t === 'unsubscribed');
		expect(bus.cursor()).toBe('000000000000');

		await reader.cancel();
		expect(bus.setTopics('tab_1', ['c'])).toBeNull();
		expect(bus.subscriptions()).toEqual({});
	});

	it('resumes with Last-Event-ID within GRACE_MS and replays only cursor > last matching topics', async () => {
		const reader1 = bus.openStream('tab_1', null).getReader();
		await readEvent(reader1); // retry
		await readEvent(reader1); // ready
		bus.setTopics('tab_1', ['t1', 't2']);

		const reader2 = bus.openStream('tab_2', null).getReader();
		await readEvent(reader2); // retry
		await readEvent(reader2); // ready
		bus.setTopics('tab_2', ['other']);

		bus.publish('run.started', { run: { id: 'r1' } } as never, (t) => t === 't1');
		const first = await readEvent(reader1);
		expect(first).toContain('id: 000000000001');

		bus.drop({ forget: false });
		expect(bus.down).toBe(true);
		await expect(reader1.read()).rejects.toThrow('connection dropped');
		await expect(reader2.read()).rejects.toThrow('connection dropped');

		// Within GRACE_MS (60_000 ms), publish one matching event and one unrelated event
		vi.advanceTimersByTime(10_000);
		bus.publish('run.changed', { run: { id: 'r2' } } as never, (t) => t === 't1');
		bus.publish('run.changed', { run: { id: 'r3' } } as never, (t) => t === 'other');
		expect(bus.cursor()).toBe('000000000003');

		bus.restore();
		expect(bus.down).toBe(false);

		const resumedReader = bus.openStream('tab_1', '000000000001').getReader();
		await readEvent(resumedReader); // retry
		const readyData = parseReady(await readEvent(resumedReader));
		expect(readyData.resumed).toBe(true);
		expect(readyData.topics.sort()).toEqual(['t1', 't2']);

		// Replays only cursor 000000000002 (matching t1), followed by any newly published matching event
		const replayed = await readEvent(resumedReader);
		expect(replayed).toContain('id: 000000000002');
		expect(replayed).toContain('"id":"r2"');

		bus.publish('run.changed', { run: { id: 'r4' } } as never, (t) => t === 't2');
		const liveAfter = await readEvent(resumedReader);
		expect(liveAfter).toContain('id: 000000000004');
		expect(liveAfter).toContain('"id":"r4"');

		await resumedReader.cancel();
	});

	it('forces resumed: false after expired GRACE_MS, drop({ forget: true }), or pruned KEEP_MS log', async () => {
		// 1. Expired GRACE_MS (> 60_000 ms)
		const r1 = bus.openStream('tab_1', null).getReader();
		await readEvent(r1);
		await readEvent(r1);
		bus.setTopics('tab_1', ['t1']);
		bus.publish('run.started', { run: { id: 'r1' } } as never, (t) => t === 't1');
		await readEvent(r1);
		await r1.cancel();

		vi.advanceTimersByTime(60_001);
		const rGraceExpired = bus.openStream('tab_1', '000000000001').getReader();
		await readEvent(rGraceExpired);
		const graceReady = parseReady(await readEvent(rGraceExpired));
		expect(graceReady.resumed).toBe(false);
		expect(graceReady.topics).toEqual([]);

		// 2. drop({ forget: true }) forgets client and clears log
		bus.setTopics('tab_1', ['t1']);
		bus.publish('run.started', { run: { id: 'r2' } } as never, (t) => t === 't1');
		await readEvent(rGraceExpired);
		bus.drop({ forget: true });
		await expect(rGraceExpired.read()).rejects.toThrow('connection dropped');
		bus.restore();

		const rForgotten = bus.openStream('tab_1', '000000000002').getReader();
		await readEvent(rForgotten);
		const forgottenReady = parseReady(await readEvent(rForgotten));
		expect(forgottenReady.resumed).toBe(false);
		await rForgotten.cancel();

		// 3. Pruned KEEP_MS (> 300_000 ms) log with client still inside GRACE_MS
		bus.reset();
		const tab1 = bus.openStream('tab_keep', null).getReader();
		await readEvent(tab1);
		await readEvent(tab1);
		bus.setTopics('tab_keep', ['t1']);

		const tab2 = bus.openStream('tab_other', null).getReader();
		await readEvent(tab2);
		await readEvent(tab2);
		bus.setTopics('tab_other', ['t2']);

		// Event at t=0 (cursor 1), wait 295_000 ms, disconnect tab_keep, wait 6_000 ms (> KEEP_MS=300_000, <= GRACE_MS=60_000)
		bus.publish('run.started', { run: { id: 'old' } } as never, (t) => t === 't1');
		await readEvent(tab1);
		vi.advanceTimersByTime(295_000);
		await tab1.cancel();
		vi.advanceTimersByTime(6_000);
		bus.publish('run.started', { run: { id: 'newer' } } as never, (t) => t === 't2');
		await readEvent(tab2);

		// Reconnecting with cursor 000000000000 cannot resume because event 1 was pruned (oldest is 2)
		const rPruned = bus.openStream('tab_keep', '000000000000').getReader();
		await readEvent(rPruned);
		const prunedReady = parseReady(await readEvent(rPruned));
		expect(prunedReady.resumed).toBe(false);
		await rPruned.cancel();
		await tab2.cancel();
	});

	it('sends : ping heartbeats and cleans up interval on cancel() and reset()', async () => {
		const reader = bus.openStream('tab_hb', null).getReader();
		await readEvent(reader); // retry
		await readEvent(reader); // ready

		await vi.advanceTimersByTimeAsync(bus.heartbeatMs);
		const ping = await readEvent(reader);
		expect(ping).toBe(': ping\n\n');

		await reader.cancel();
		const state = bus.clients.get('tab_hb');
		expect(state?.controller).toBeNull();
		expect(state?.heartbeat).toBeNull();

		// Advancing past another heartbeat interval after cancel does not throw or reattach
		await vi.advanceTimersByTimeAsync(bus.heartbeatMs);
		expect(bus.clients.get('tab_hb')?.heartbeat).toBeNull();

		// reset() closes open streams, clears clients/log, and clears down flag
		const rOpen = bus.openStream('tab_open', null).getReader();
		await readEvent(rOpen);
		await readEvent(rOpen);
		bus.down = true;
		bus.reset();
		expect(bus.down).toBe(false);
		expect(bus.clients.size).toBe(0);
		const next = await rOpen.read();
		expect(next.done).toBe(true);
	});
});
