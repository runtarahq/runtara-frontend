// Setup copy (04), kept in one place so pages and tests agree.
import type { AiTool, HelpArea, MemberRole, Structure } from '#lib/api/types.js';

export const AREAS: { key: HelpArea; name: string; line: string; icon: string }[] = [
	{ key: 'orders', name: 'Order handling', line: 'Route and release orders.', icon: '▦' },
	{ key: 'documents', name: 'Document processing', line: 'Read invoices and forms.', icon: '▤' },
	{ key: 'reconciliation', name: 'Reconciliation', line: 'Match payments to books.', icon: '⇄' },
	{ key: 'approvals', name: 'Approvals', line: 'Ask before money moves.', icon: '✓' },
	{ key: 'support', name: 'Support triage', line: 'Sort and route requests.', icon: '↳' },
	{ key: 'other', name: 'Something else', line: 'Tell us in a sentence.', icon: '…' }
];

export const PROMISES: { name: string; line: string; icon: string }[] = [
	{
		name: 'Keys stay sealed',
		line: 'Workflows use your credentials but can never see them.',
		icon: '◉'
	},
	{ name: 'Failures are handled', line: 'Failed steps retry on their own.', icon: '↻' },
	{ name: 'You see everything', line: 'Every run, every step, every answer, kept.', icon: '◎' },
	{ name: 'Workflows are reusable', line: 'Build once, call it from other workflows.', icon: '⧉' },
	{ name: 'AI and autonomy', line: 'Workflows can think with AI and act on their own.', icon: '✦' },
	{
		name: 'People stay in charge',
		line: 'Workflows ask a person when a decision is needed.',
		icon: '☺'
	}
];

export const STRUCTURES: { key: Structure; name: string; line: string }[] = [
	{ key: 'team', name: 'By team', line: 'Marketing, Sales, Operations, Finance…' },
	{ key: 'region', name: 'By region or country', line: 'DACH, Nordics, UK, Americas…' },
	{
		key: 'team_region',
		name: 'By team and region',
		line: 'for companies working across several countries'
	},
	{ key: 'client', name: 'By client or brand', line: 'agencies, multi-brand companies' },
	{
		key: 'clean',
		name: 'Start clean',
		line: 'one space for everything; add structure whenever you want'
	}
];

export const TOOLS: { key: AiTool; name: string; maker: string }[] = [
	{ key: 'claude', name: 'Claude', maker: 'by Anthropic' },
	{ key: 'chatgpt', name: 'ChatGPT', maker: 'by OpenAI' },
	{ key: 'grok', name: 'Grok', maker: 'by xAI' },
	{ key: 'mistral', name: 'Mistral', maker: 'by Mistral AI' },
	{ key: 'gemini', name: 'Gemini', maker: 'by Google' },
	{ key: 'other', name: 'Other', maker: 'Any app that supports MCP' }
];

export function toolName(t: AiTool): string {
	return TOOLS.find((x) => x.key === t)?.name ?? 'your AI tool';
}

/** Where to paste the address. The exact in-tool path per vendor must be verified before shipping (04). */
export function connectHow(t: AiTool): string {
	if (t === 'other') return 'In your AI tool, add an MCP server and paste this address.';
	return `In ${toolName(t)}, open Settings › Connectors, add a custom connector and paste this address.`;
}

export const INVITE_ROLES: { id: MemberRole; name: string; help: string }[] = [
	{ id: 'member', name: 'Member', help: 'Builds, runs and answers.' },
	{ id: 'viewer', name: 'Viewer', help: 'Sees everything, changes nothing.' },
	{ id: 'admin', name: 'Admin', help: 'Everything, including people and keys.' },
	{ id: 'owner', name: 'Owner', help: 'Everything, and the workspace itself.' }
];

export function roleName(r: MemberRole): string {
	return INVITE_ROLES.find((x) => x.id === r)?.name ?? r;
}

export function inviteInitials(name: string | null, email: string): string {
	return (name ?? email)
		.split(/[\s.@]+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0])
		.join('')
		.toUpperCase();
}

/** The addresses typed, each once (case does not make another address). */
export function parseInviteTokens(raw: string): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const t of raw.split(/[\s,;]+/)) {
		const e = t.trim();
		if (!e || seen.has(e.toLowerCase())) continue;
		seen.add(e.toLowerCase());
		out.push(e);
	}
	return out;
}

/** Looks like an email address (the server has the last word). */
export function looksLikeEmail(s: string): boolean {
	return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}
