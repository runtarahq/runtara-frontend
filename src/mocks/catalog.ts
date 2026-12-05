// The agent catalog's summaries, paged and searched, as runtara-server answers them
// (crates/runtara-server/src/api/services/agent_catalog.rs): ranked exact, prefix, word
// prefix, within a name, within the description; ordered by rank then id; an opaque cursor
// over (rank, id). Pure, so component tests answer the console's catalog calls with it too.
import type {
	AgentCapabilitiesPage,
	AgentInfo,
	AgentsPage,
	CapabilityRef,
	CapabilitySchemasResponse,
	CapabilitySearchResponse,
	CapabilitySummary,
	CatalogAgentSummary
} from '#lib/api/types.js';

export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;
export const DEFAULT_PER_AGENT = 5;
export const MAX_PER_AGENT = 50;
export const MAX_QUERY_CHARS = 200;
export const MAX_SCHEMA_BATCH = 100;

export class CatalogQueryError extends Error {}

/** Text as it is matched: words split at punctuation and camelCase, lowercase, no diacritics. */
export function fold(text: string): string {
	let out = '';
	let previousLower = false;
	let pendingSpace = false;
	for (const c of text.normalize('NFD').replace(/\p{M}/gu, '')) {
		if (/[\p{L}\p{N}]/u.test(c)) {
			const upper = c !== c.toLowerCase();
			if (upper && previousLower) pendingSpace = true;
			if (pendingSpace && out) out += ' ';
			pendingSpace = false;
			previousLower = !upper;
			out += c.toLowerCase();
		} else {
			pendingSpace = true;
			previousLower = false;
		}
	}
	return out;
}

function parseQuery(q: string | null | undefined): string | null {
	if (q === null || q === undefined) return null;
	if ([...q].length > MAX_QUERY_CHARS) throw new CatalogQueryError('The query is too long.');
	const folded = fold(q);
	return folded || null;
}

/** 0 exact name, 1 a name's prefix, 2 a word's prefix, 3 within a name, 4 the description. */
export function rank(query: string, names: string[], description?: string | null): number | null {
	const folded = names.map(fold);
	if (folded.some((n) => n === query)) return 0;
	if (folded.some((n) => n.startsWith(query))) return 1;
	// A word's prefix: what follows any space in a name starts with the query.
	const fromAWord = (n: string) =>
		n.split(' ').some((_, i, words) => i > 0 && words.slice(i).join(' ').startsWith(query));
	if (folded.some(fromAWord)) return 2;
	if (folded.some((n) => n.includes(query))) return 3;
	if (description && fold(description).includes(query)) return 4;
	return null;
}

export function agentSummary(agent: AgentInfo, published = false): CatalogAgentSummary {
	return {
		id: agent.id,
		name: agent.name,
		description: agent.description,
		supportsConnections: agent.supportsConnections,
		integrationIds: [...agent.integrationIds],
		hasSideEffects: agent.hasSideEffects,
		capabilityCount: agent.capabilities.length,
		published
	};
}

export function capabilitySummary(cap: AgentInfo['capabilities'][number]): CapabilitySummary {
	return {
		id: cap.id,
		name: cap.name,
		...(cap.displayName ? { displayName: cap.displayName } : {}),
		...(cap.description ? { description: cap.description } : {}),
		tags: [...(cap.tags ?? [])],
		hasSideEffects: cap.hasSideEffects
	};
}

interface Position {
	rank: number;
	id: string;
}

function compare(a: Position, b: Position): number {
	return a.rank - b.rank || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function cursorOf(p: Position): string {
	return btoa(`${p.rank}:${p.id}`).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function parseCursor(cursor: string | null | undefined): Position | null {
	if (!cursor || !cursor.trim()) return null;
	let text: string;
	try {
		text = atob(cursor.trim().replace(/-/g, '+').replace(/_/g, '/'));
	} catch {
		throw new CatalogQueryError('The cursor is not one this server gave.');
	}
	const at = text.indexOf(':');
	const rankPart = Number(text.slice(0, at));
	const id = text.slice(at + 1);
	if (at < 0 || !Number.isInteger(rankPart) || !id) {
		throw new CatalogQueryError('The cursor is not one this server gave.');
	}
	return { rank: rankPart, id };
}

function clamp(value: number | null | undefined, fallback: number, max: number): number {
	const n = value === null || value === undefined || !Number.isFinite(value) ? fallback : value;
	return Math.min(Math.max(Math.trunc(n), 1), max);
}

function page<T>(
	ordered: Array<[Position, T]>,
	after: Position | null,
	size: number
): [T[], string | null] {
	const rest = ordered.filter(([p]) => !after || compare(p, after) > 0);
	const items = rest.slice(0, size);
	const last = items.length ? items[items.length - 1][0] : null;
	return [items.map(([, t]) => t), rest.length > size && last ? cursorOf(last) : null];
}

function agentRank(query: string, agent: AgentInfo): number | null {
	return rank(query, [agent.id, agent.name], agent.description);
}

function capabilityRank(query: string, cap: AgentInfo['capabilities'][number]): number | null {
	const names = [cap.id, cap.name, ...(cap.displayName ? [cap.displayName] : [])];
	return rank(query, names, cap.description);
}

function minOf(a: number | null, b: number | null): number | null {
	if (a === null) return b;
	if (b === null) return a;
	return Math.min(a, b);
}

function rankedCapabilities(
	query: string | null,
	agent: AgentInfo
): Array<[Position, CapabilitySummary]> {
	const own = query ? agentRank(query, agent) : null;
	const ranked: Array<[Position, CapabilitySummary]> = [];
	for (const cap of agent.capabilities) {
		const r = query === null ? 0 : minOf(capabilityRank(query, cap), own);
		if (r !== null) ranked.push([{ rank: r, id: cap.id }, capabilitySummary(cap)]);
	}
	return ranked.sort((a, b) => compare(a[0], b[0]));
}

function bestRank(query: string | null, agent: AgentInfo): number | null {
	if (query === null) return 0;
	let best = agentRank(query, agent);
	for (const cap of agent.capabilities) best = minOf(best, capabilityRank(query, cap));
	return best;
}

function rankedAgents(query: string | null, agents: AgentInfo[]): Array<[Position, AgentInfo]> {
	const ordered: Array<[Position, AgentInfo]> = [];
	for (const agent of agents) {
		const r = bestRank(query, agent);
		if (r !== null) ordered.push([{ rank: r, id: agent.id }, agent]);
	}
	return ordered.sort((a, b) => compare(a[0], b[0]));
}

export interface PageArgs {
	q?: string | null;
	limit?: number | null;
	cursor?: string | null;
}

export function listAgentsPage(agents: AgentInfo[], args: PageArgs): AgentsPage {
	const query = parseQuery(args.q);
	const [items, nextCursor] = page(
		rankedAgents(query, agents),
		parseCursor(args.cursor),
		clamp(args.limit, DEFAULT_LIMIT, MAX_LIMIT)
	);
	return { agents: items.map((a) => agentSummary(a)), nextCursor };
}

export function findAgent(agents: AgentInfo[], id: string): AgentInfo | null {
	const canonical = (s: string) => s.toLowerCase().replace(/_/g, '-');
	return agents.find((a) => canonical(a.id) === canonical(id)) ?? null;
}

export function agentCapabilitiesPage(agent: AgentInfo, args: PageArgs): AgentCapabilitiesPage {
	const query = parseQuery(args.q);
	const [capabilities, nextCursor] = page(
		rankedCapabilities(query, agent),
		parseCursor(args.cursor),
		clamp(args.limit, DEFAULT_LIMIT, MAX_LIMIT)
	);
	return { agent: agentSummary(agent), capabilities, nextCursor };
}

export function searchCapabilities(
	agents: AgentInfo[],
	args: PageArgs & { perAgent?: number | null }
): CapabilitySearchResponse {
	const query = parseQuery(args.q);
	const perAgent = clamp(args.perAgent, DEFAULT_PER_AGENT, MAX_PER_AGENT);
	const [matched, nextCursor] = page(
		rankedAgents(query, agents),
		parseCursor(args.cursor),
		clamp(args.limit, DEFAULT_LIMIT, MAX_LIMIT)
	);
	return {
		groups: matched.map((agent) => {
			const [capabilities, more] = page(rankedCapabilities(query, agent), null, perAgent);
			return { agent: agentSummary(agent), capabilities, nextCursor: more };
		}),
		nextCursor
	};
}

/** Each agent with only the capabilities asked for (full schemas); the rest as not found. */
export function capabilitySchemas(
	agents: AgentInfo[],
	refs: CapabilityRef[]
): CapabilitySchemasResponse {
	if (refs.length > MAX_SCHEMA_BATCH) {
		throw new CatalogQueryError(`At most ${MAX_SCHEMA_BATCH} capabilities at a time.`);
	}
	const out: AgentInfo[] = [];
	const notFound: CapabilityRef[] = [];
	for (const ref of refs) {
		const agent = findAgent(agents, ref.agentId);
		const cap = agent?.capabilities.find((c) => c.id === ref.capabilityId);
		if (!agent || !cap) {
			notFound.push(ref);
			continue;
		}
		let held = out.find((a) => a.id === agent.id);
		if (!held) {
			held = { ...agent, capabilities: [] };
			out.push(held);
		}
		if (!held.capabilities.some((c) => c.id === cap.id)) held.capabilities.push(cap);
	}
	return { agents: out, notFound };
}
