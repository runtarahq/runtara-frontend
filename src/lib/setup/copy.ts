// Setup copy (04), kept in one place so pages and tests agree.
import type { Component } from 'svelte';
import type { AiTool, HelpArea, MemberRole, Structure } from '#lib/api/types.js';
import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
import BadgeCheck from '@lucide/svelte/icons/badge-check';
import Eye from '@lucide/svelte/icons/eye';
import FileText from '@lucide/svelte/icons/file-text';
import Inbox from '@lucide/svelte/icons/inbox';
import Layers from '@lucide/svelte/icons/layers';
import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
import MessageSquarePlus from '@lucide/svelte/icons/message-square-plus';
import Package from '@lucide/svelte/icons/package';
import RotateCw from '@lucide/svelte/icons/rotate-cw';
import Sparkles from '@lucide/svelte/icons/sparkles';
import UserCheck from '@lucide/svelte/icons/user-check';
import { siClaude, siGooglegemini, siMistralai, siModelcontextprotocol } from 'simple-icons';
import { OPENAI_BLOSSOM, SPACEXSI_SYMBOL, type BrandMark } from './brand-marks';

/** A tile's picture: a line icon, or a brand's own mark (path in a 24×24 box, and its colour). */
export type TileIcon = Component | BrandMark;

export const AREAS: { key: HelpArea; name: string; line: string; icon: TileIcon }[] = [
	{ key: 'orders', name: 'Order handling', line: 'Route and release orders.', icon: Package },
	{
		key: 'documents',
		name: 'Document processing',
		line: 'Read invoices and forms.',
		icon: FileText
	},
	{
		key: 'reconciliation',
		name: 'Reconciliation',
		line: 'Match payments to books.',
		icon: ArrowLeftRight
	},
	{ key: 'approvals', name: 'Approvals', line: 'Ask before money moves.', icon: BadgeCheck },
	{ key: 'support', name: 'Support triage', line: 'Sort and route requests.', icon: Inbox },
	{ key: 'other', name: 'Something else', line: 'Tell us in a sentence.', icon: MessageSquarePlus }
];

export const PROMISES: { name: string; line: string; icon: TileIcon }[] = [
	{
		name: 'Keys stay sealed',
		line: 'Workflows use your credentials but can never see them.',
		icon: LockKeyhole
	},
	{ name: 'Failures are handled', line: 'Failed steps retry on their own.', icon: RotateCw },
	{ name: 'You see everything', line: 'Every run, every step, every answer, kept.', icon: Eye },
	{
		name: 'Workflows are reusable',
		line: 'Build once, call it from other workflows.',
		icon: Layers
	},
	{
		name: 'AI and autonomy',
		line: 'Workflows can think with AI and act on their own.',
		icon: Sparkles
	},
	{
		name: 'People stay in charge',
		line: 'Workflows ask a person when a decision is needed.',
		icon: UserCheck
	}
];

export const STRUCTURES: { key: Structure; name: string; line: string }[] = [
	{ key: 'team', name: 'By team', line: 'Marketing, Sales, Operations, Finance…' },
	{ key: 'region', name: 'By region or country', line: 'DACH, Nordics, UK, Americas…' },
	{
		key: 'team_region',
		name: 'By team and region',
		line: 'For companies working across several countries.'
	},
	{ key: 'client', name: 'By client or brand', line: 'Agencies, multi-brand companies.' },
	{
		key: 'clean',
		name: 'Start clean',
		line: 'One space for everything; add structure whenever you want.'
	}
];

const mark = (i: { path: string; hex: string; title: string }): BrandMark => ({
	path: i.path,
	hex: `#${i.hex}`,
	title: i.title,
	viewBox: '0 0 24 24'
});

// Each tool by its maker's own mark: from simple-icons (CC0), or from the maker's brand page.
export const TOOLS: { key: AiTool; name: string; maker: string; icon: TileIcon }[] = [
	{ key: 'claude', name: 'Claude', maker: 'by Anthropic', icon: mark(siClaude) },
	{ key: 'chatgpt', name: 'ChatGPT', maker: 'by OpenAI', icon: OPENAI_BLOSSOM },
	{ key: 'grok', name: 'Grok', maker: 'by SpaceXSI', icon: SPACEXSI_SYMBOL },
	{ key: 'mistral', name: 'Mistral', maker: 'by Mistral AI', icon: mark(siMistralai) },
	{ key: 'gemini', name: 'Gemini', maker: 'by Google', icon: mark(siGooglegemini) },
	{
		key: 'other',
		name: 'Other',
		maker: 'Any app that supports MCP',
		icon: mark(siModelcontextprotocol)
	}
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
