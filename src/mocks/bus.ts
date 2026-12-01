// The mock's live event bus (13-api.md Part 3): one SSE stream per client,
// a topic set per client, a 5-minute event log for resume, heartbeats, and
// controls to drop and restore the connection for tests.
import type { Cursor, LiveEventMap, LiveEventType, TopicsResponse } from '#lib/api/types.js';

interface StoredEvent {
	cursor: Cursor;
	type: LiveEventType;
	at: string;
	data: unknown;
	topics: string[]; // every topic it was published on
	time: number;
}

interface ClientState {
	topics: Set<string>;
	controller: ReadableStreamDefaultController<Uint8Array> | null;
	disconnectedAt: number | null;
	heartbeat: ReturnType<typeof setInterval> | null;
}

const KEEP_MS = 5 * 60_000;
const GRACE_MS = 60_000;
const enc = new TextEncoder();

export function formatCursor(n: number): Cursor {
	return n.toString().padStart(12, '0');
}

export class LiveBus {
	private n = 0;
	private log: StoredEvent[] = [];
	readonly clients = new Map<string, ClientState>();
	/** While down, streams are refused and open ones are cut (tests). */
	down = false;
	/** Heartbeat interval; tests may shorten it. */
	heartbeatMs = 15_000;

	cursor(): Cursor {
		return formatCursor(this.n);
	}

	/** Every topic some client holds now. */
	subscribedTopics(): Set<string> {
		const all = new Set<string>();
		for (const c of this.clients.values()) for (const t of c.topics) all.add(t);
		return all;
	}

	/** For the simulator and tests: who holds which topics. */
	subscriptions(): Record<string, string[]> {
		const out: Record<string, string[]> = {};
		for (const [id, c] of this.clients) if (c.controller) out[id] = [...c.topics].sort();
		return out;
	}

	openStream(clientId: string, lastEventId: string | null): ReadableStream<Uint8Array> {
		const now = Date.now();
		this.prune(now);
		const existing = this.clients.get(clientId);
		const last = lastEventId ? Number(lastEventId) : null;
		const oldest = this.log[0] ? Number(this.log[0].cursor) : this.n + 1;
		const canResume =
			existing !== undefined &&
			last !== null &&
			(existing.controller !== null ||
				(existing.disconnectedAt !== null && now - existing.disconnectedAt <= GRACE_MS)) &&
			(last >= this.n || last + 1 >= oldest);

		if (existing?.controller) this.detach(existing, false);
		const state: ClientState = canResume
			? existing
			: { topics: new Set(), controller: null, disconnectedAt: null, heartbeat: null };
		this.clients.set(clientId, state);

		return new ReadableStream<Uint8Array>({
			start: (controller) => {
				state.controller = controller;
				state.disconnectedAt = null;
				controller.enqueue(enc.encode('retry: 2000\n\n'));
				const ready: LiveEventMap['ready'] = {
					clientId,
					cursor: this.cursor(),
					resumed: canResume,
					topics: [...state.topics]
				};
				this.write(state, {
					cursor: this.cursor(),
					type: 'ready',
					at: new Date().toISOString(),
					data: ready,
					topics: [],
					time: now
				});
				if (canResume && last !== null) {
					for (const e of this.log) {
						if (Number(e.cursor) <= last) continue;
						const matched = e.topics.filter((t) => state.topics.has(t));
						if (matched.length) this.write(state, { ...e, topics: matched });
					}
				}
				state.heartbeat = setInterval(() => {
					try {
						controller.enqueue(enc.encode(': ping\n\n'));
					} catch {
						this.detach(state, false);
					}
				}, this.heartbeatMs);
			},
			cancel: () => {
				if (state.controller) this.detach(state, false);
			}
		});
	}

	setTopics(clientId: string, topics: string[]): TopicsResponse | null {
		const state = this.clients.get(clientId);
		if (!state || !state.controller) return null;
		state.topics = new Set(topics);
		return { topics: [...state.topics].sort(), cursor: this.cursor() };
	}

	/**
	 * Publishes one event to every client topic that `match` accepts. A client
	 * gets it once, with the topics it matched. Nothing is sent when no client
	 * holds a matching topic, but the event is still logged for resume when it
	 * matched a topic of a client inside its grace period.
	 */
	publish<K extends LiveEventType>(
		type: K,
		data: LiveEventMap[K],
		match: (topic: string) => boolean
	): void {
		const matchedAll = new Set<string>();
		const perClient: [ClientState, string[]][] = [];
		for (const c of this.clients.values()) {
			const matched = [...c.topics].filter(match);
			if (!matched.length) continue;
			matched.forEach((t) => matchedAll.add(t));
			perClient.push([c, matched]);
		}
		if (!matchedAll.size) return;
		this.n += 1;
		const e: StoredEvent = {
			cursor: this.cursor(),
			type,
			at: new Date().toISOString(),
			data,
			topics: [...matchedAll],
			time: Date.now()
		};
		this.log.push(e);
		for (const [c, matched] of perClient) {
			if (c.controller) this.write(c, { ...e, topics: matched });
		}
	}

	/**
	 * Like `publish`, but builds the event payload from each client's matched topics
	 * so a client subscribed to overlapping scopes gets a single deduplicated event.
	 */
	publishPerClient<K extends LiveEventType>(
		type: K,
		match: (topic: string) => boolean,
		build: (matched: string[]) => LiveEventMap[K]
	): void {
		const matchedAll = new Set<string>();
		const perClient: [ClientState, string[]][] = [];
		for (const c of this.clients.values()) {
			const matched = [...c.topics].filter(match);
			if (!matched.length) continue;
			matched.forEach((t) => matchedAll.add(t));
			perClient.push([c, matched]);
		}
		if (!matchedAll.size) return;
		this.n += 1;
		const all = [...matchedAll];
		const e: StoredEvent = {
			cursor: this.cursor(),
			type,
			at: new Date().toISOString(),
			data: build(all),
			topics: all,
			time: Date.now()
		};
		this.log.push(e);
		for (const [c, matched] of perClient) {
			if (c.controller) this.write(c, { ...e, data: build(matched), topics: matched });
		}
	}

	/** Cuts every open stream. With `forget`, the server also loses all subscriptions (no resume). */
	drop(opts: { forget?: boolean } = {}): void {
		this.down = true;
		for (const c of this.clients.values()) {
			if (c.controller) this.detach(c, true);
		}
		if (opts.forget) {
			this.clients.clear();
			this.log = [];
		}
	}

	restore(): void {
		this.down = false;
	}

	/** Closes open SSE streams cleanly (EOF) without wiping client logs/subscriptions. */
	closeStreams(): number {
		let count = 0;
		for (const c of this.clients.values()) {
			if (c.controller) {
				this.detach(c, false);
				count += 1;
			}
		}
		return count;
	}

	reset(): void {
		for (const c of this.clients.values()) if (c.controller) this.detach(c, false);
		this.clients.clear();
		this.log = [];
		this.down = false;
	}

	private write(state: ClientState, e: StoredEvent) {
		if (!state.controller) return;
		const payload = {
			cursor: e.cursor,
			type: e.type,
			at: e.at,
			topics: e.topics,
			data: e.data
		};
		try {
			state.controller.enqueue(
				enc.encode(`id: ${e.cursor}\nevent: ${e.type}\ndata: ${JSON.stringify(payload)}\n\n`)
			);
		} catch {
			this.detach(state, false);
		}
	}

	private detach(state: ClientState, error: boolean) {
		if (state.heartbeat) clearInterval(state.heartbeat);
		state.heartbeat = null;
		const c = state.controller;
		state.controller = null;
		state.disconnectedAt = Date.now();
		try {
			if (error) c?.error(new Error('connection dropped'));
			else c?.close();
		} catch {
			/* already closed */
		}
	}

	private prune(now: number) {
		while (this.log.length && now - this.log[0].time > KEEP_MS) this.log.shift();
		for (const [id, c] of this.clients) {
			if (!c.controller && c.disconnectedAt !== null && now - c.disconnectedAt > GRACE_MS) {
				this.clients.delete(id);
			}
		}
	}
}
