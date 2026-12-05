import { describe, expect, it } from 'vitest';
import type { AgentInfo } from '#lib/api/types.js';
import {
	agentCapabilitiesPage,
	CatalogQueryError,
	capabilitySchemas,
	fold,
	listAgentsPage,
	rank,
	searchCapabilities
} from './catalog';
import { AGENT_CATALOG_MOCK } from './repl';

function cap(id: string, extra: Partial<AgentInfo['capabilities'][number]> = {}) {
	return {
		id,
		name: id,
		inputType: 'In',
		inputs: [],
		output: { type: 'object' },
		hasSideEffects: false,
		isIdempotent: true,
		rateLimited: false,
		trusted: true,
		...extra
	};
}

function agent(id: string, name: string, description: string, caps: string[]): AgentInfo {
	return {
		id,
		name,
		description,
		hasSideEffects: false,
		supportsConnections: false,
		integrationIds: [],
		capabilities: caps.map((c) => cap(c))
	};
}

const AGENTS: AgentInfo[] = [
	agent('xero', 'Xero', 'Accounting', [
		'create-invoice',
		'get-invoice',
		'list-invoices',
		'create-contact',
		'list-contacts',
		'void-invoice',
		'email-invoice'
	]),
	agent('slack', 'Slack', 'Team chat', ['post-message', 'list-channels']),
	agent('http', 'HTTP', 'Calls web services and invoice portals', ['http-request']),
	agent('csv', 'CSV', 'Parse files', ['parse'])
];

describe('the mock agent catalog (as runtara-server answers it)', () => {
	it('folds case, diacritics, punctuation and camelCase alike', () => {
		expect(fold('createInvoice')).toBe('create invoice');
		expect(fold('Create-INVOICE')).toBe('create invoice');
		expect(fold('Crème  brûlée!')).toBe('creme brulee');
	});

	it('ranks exact, prefix, word prefix, within a name, then the description', () => {
		expect(rank('xero', ['xero'])).toBe(0);
		expect(rank('cre', ['create invoice'])).toBe(1);
		expect(rank('inv', ['create invoice'])).toBe(2);
		expect(rank('voic', ['create invoice'])).toBe(3);
		expect(rank('portal', ['http'], 'Calls invoice portals')).toBe(4);
		expect(rank('nothing', ['http'], 'Calls')).toBeNull();
	});

	it('pages agents by id with an opaque cursor, and without one ends', () => {
		const first = listAgentsPage(AGENTS, { limit: 3 });
		expect(first.agents.map((a) => a.id)).toEqual(['csv', 'http', 'slack']);
		expect(first.agents[0]).toMatchObject({ capabilityCount: 1, published: false });
		expect(first.agents[0]).not.toHaveProperty('capabilities');
		expect(first.nextCursor).toBeTruthy();
		const second = listAgentsPage(AGENTS, { limit: 3, cursor: first.nextCursor });
		expect(second.agents.map((a) => a.id)).toEqual(['xero']);
		expect(second.nextCursor).toBeNull();
		expect(() => listAgentsPage(AGENTS, { cursor: '%%%' })).toThrow(CatalogQueryError);
		expect(() => listAgentsPage(AGENTS, { q: 'x'.repeat(201) })).toThrow(CatalogQueryError);
	});

	it('searches grouped by agent, best match first, with a per-agent cursor for more', () => {
		const found = searchCapabilities(AGENTS, { q: 'invoice', perAgent: 3 });
		// Xero's capabilities are named for invoices; HTTP only mentions them in its description.
		expect(found.groups.map((g) => g.agent.id)).toEqual(['xero', 'http']);
		const xero = found.groups[0];
		expect(xero.capabilities.map((c) => c.id)).toEqual([
			'create-invoice',
			'email-invoice',
			'get-invoice'
		]);
		expect(xero.nextCursor).toBeTruthy();

		// The group's cursor continues with the agent's own list, for the same q.
		const more = agentCapabilitiesPage(AGENTS[0], { q: 'invoice', cursor: xero.nextCursor });
		expect(more.capabilities.map((c) => c.id)).toEqual(['list-invoices', 'void-invoice']);
		expect(more.nextCursor).toBeNull();
	});

	it("answers an agent's capabilities for a search for the agent's name", () => {
		const found = searchCapabilities(AGENTS, { q: 'slack' });
		expect(found.groups.map((g) => g.agent.id)).toEqual(['slack']);
		expect(found.groups[0].capabilities.map((c) => c.id)).toEqual([
			'list-channels',
			'post-message'
		]);
	});

	it('pages search groups', () => {
		const first = searchCapabilities(AGENTS, { limit: 2, perAgent: 1 });
		expect(first.groups.map((g) => g.agent.id)).toEqual(['csv', 'http']);
		const second = searchCapabilities(AGENTS, { limit: 2, perAgent: 1, cursor: first.nextCursor });
		expect(second.groups.map((g) => g.agent.id)).toEqual(['slack', 'xero']);
		expect(second.nextCursor).toBeNull();
	});

	it('answers the schemas asked for, under their agents, and lists the rest as not found', () => {
		const res = capabilitySchemas(AGENT_CATALOG_MOCK, [
			{ agentId: 'http', capabilityId: 'http-request' },
			{ agentId: 'slack', capabilityId: 'post-message' },
			{ agentId: 'http', capabilityId: 'http-request' },
			{ agentId: 'nope', capabilityId: 'x' },
			{ agentId: 'http', capabilityId: 'nope' }
		]);
		expect(res.agents.map((a) => [a.id, a.capabilities.map((c) => c.id)])).toEqual([
			['http', ['http-request']],
			['slack', ['post-message']]
		]);
		expect(res.agents[0].capabilities[0].inputs.length).toBeGreaterThan(0);
		expect(res.notFound).toEqual([
			{ agentId: 'nope', capabilityId: 'x' },
			{ agentId: 'http', capabilityId: 'nope' }
		]);
		const tooMany = Array.from({ length: 101 }, () => ({ agentId: 'http', capabilityId: 'x' }));
		expect(() => capabilitySchemas(AGENT_CATALOG_MOCK, tooMany)).toThrow(CatalogQueryError);
	});
});
