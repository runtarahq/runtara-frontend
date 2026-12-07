// Who a subject is, by name: the workspace's members (the server keeps them), read once per
// workspace and looked up wherever something says who did it (a run, an answer, a key).
import { management } from '#lib/api/client.js';
import { session } from './session.svelte';

let names = $state<Record<string, string>>({});
let members = $state<{ id: string; name: string | null; email: string }[]>([]);
let loadedFor: string | null | undefined;
let loadingFor: string | null | undefined;
let hasLoadedTenant = false;

function load() {
	const tenant = session.tenant;
	if (hasLoadedTenant && loadedFor !== tenant) {
		// Switching workspaces drops the previous tenant's cached directory immediately.
		names = {};
		members = [];
		hasLoadedTenant = false;
		loadedFor = undefined;
	}
	if (loadedFor === tenant || loadingFor === tenant) return;
	loadingFor = tenant;
	void management.people().then(
		(p) => {
			if (session.tenant !== tenant) return;
			loadingFor = undefined;
			loadedFor = tenant;
			hasLoadedTenant = true;
			members = p.members.map((m) => ({ id: m.id, name: m.name ?? null, email: m.email }));
			names = Object.fromEntries(p.members.map((m) => [m.id, m.name ?? m.email]));
		},
		() => {
			if (loadingFor === tenant) loadingFor = undefined;
		}
	);
}

/** The name (or email) of the member whose subject is `id`, once the members are read. */
export function personName(id: string | null | undefined): string | null {
	if (!id) return null;
	load();
	return names[id] ?? null;
}

/** Members whose name or email contains `query` (case-insensitive), at most `limit`. */
export function peopleMatching(query: string, limit = 5) {
	load();
	const needle = query.trim().toLowerCase();
	if (!needle) return [];
	return members
		.filter(
			(m) => (m.name ?? '').toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle)
		)
		.slice(0, limit);
}
