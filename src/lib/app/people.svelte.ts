// Who a subject is, by name: the workspace's members (the server keeps them), read once per
// workspace and looked up wherever something says who did it (a run, an answer, a key).
import { management } from '#lib/api/client.js';
import { session } from './session.svelte';

let names = $state<Record<string, string>>({});
let loadedFor: string | null | undefined;

/** The name (or email) of the member whose subject is `id`, once the members are read. */
export function personName(id: string | null | undefined): string | null {
	if (!id) return null;
	if (loadedFor !== session.tenant) {
		loadedFor = session.tenant;
		void management.people().then(
			(p) => (names = Object.fromEntries(p.members.map((m) => [m.id, m.name ?? m.email]))),
			() => {}
		);
	}
	return names[id] ?? null;
}
