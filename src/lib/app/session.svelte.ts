// The session (13, Part 0): server health, which workspace, who the person is
// and what the workspace may use. Runs before anything loads data.
import { access, ApiRequestError, configureRequests, management } from '#lib/api/client.js';
import type {
	EntitlementDenial,
	Entitlements,
	FeatureKey,
	Me,
	MyTenants,
	Permission
} from '#lib/api/types.js';
import type { Auth } from './auth';
import {
	can as canWith,
	canOn as canOnWith,
	canManageWorkspace as canManageWorkspaceWith,
	chooseWorkspace,
	invitationIn,
	isCompatibleServer
} from './access';
import type { ConsoleConfig } from './config';
import { notify } from './notices.svelte';

export type Phase =
	| 'starting'
	| 'maintenance'
	| 'pick'
	| 'no-access'
	| 'lookup-failed'
	| 'invitation-failed'
	| 'misconfigured'
	| 'ready';

export const session = $state<{
	phase: Phase;
	me: Me | null;
	entitlements: Entitlements | null;
	tenants: MyTenants['tenants'];
	tenant: string | null;
	serverVersion: string | null;
	/** Why an invitation could not be accepted. */
	invitationError: string | null;
	/** Where someone who just accepted an invitation starts: the space it said they work in. */
	startSpaceId: string | null;
}>({
	phase: 'starting',
	me: null,
	entitlements: null,
	tenants: [],
	tenant: null,
	serverVersion: null,
	invitationError: null,
	startSpaceId: null
});

let auth = $state.raw<Auth | null>(null);
let config = $state.raw<ConsoleConfig | null>(null);
const REMEMBER = 'runtara.workspace';

export function sessionAuth(): Auth | null {
	return auth;
}
export function sessionConfig(): ConsoleConfig | null {
	return config;
}

/** True when the person may do it (13, 0.5): hiding is for clarity, the server enforces. */
export function can(permission: Permission): boolean {
	return canWith(session.me, permission);
}

/** May do `permission` to something `ownerId` owns (a member may delete only their own). */
export function canOn(permission: Permission, ownerId: string | null | undefined): boolean {
	return canOnWith(session.me, permission, ownerId);
}

/**
 * May change the workspace, its people and keys (Settings): an owner or admin by role,
 * anyone granted user management explicitly, or anyone when permission enforcement is off.
 */
export function canManageWorkspace(): boolean {
	return canManageWorkspaceWith(session.me);
}

/** Features count as enabled until the server says otherwise (13, 0.6). */
export function enabled(feature: FeatureKey): boolean {
	return session.entitlements?.features[feature] !== false;
}

const FEATURE_LABELS: Record<string, string> = {
	database: 'Database',
	api: 'API access',
	mcp: 'MCP'
};

export function denialNotice(d: EntitlementDenial): { title: string; text: string } {
	switch (d.code) {
		case 'ENTITLEMENT_REQUIRED': {
			const label = FEATURE_LABELS[d.feature ?? ''] ?? d.feature ?? 'This feature';
			return {
				title: `${label} not enabled`,
				text: d.message ?? `${label} is not enabled for this workspace.`
			};
		}
		case 'AGENT_NOT_ENABLED': {
			const agent = d.agent ?? 'This app';
			return {
				title: `${agent} not enabled`,
				text: d.message ?? `${agent} is not enabled for this workspace.`
			};
		}
		default: {
			const limit = d.limit ?? 'A limit';
			return {
				title: 'Limit reached',
				text:
					d.message ??
					(d.maximum !== undefined
						? `${limit}: at most ${d.maximum}.`
						: `${limit} has been reached.`)
			};
		}
	}
}

let polling: ReturnType<typeof setInterval> | null = null;

function enterMaintenance() {
	if (session.phase === 'maintenance') return;
	session.phase = 'maintenance';
	if (polling) return;
	const recheck = async () => {
		const h = await access.health().catch(() => ({ status: 0, body: null }));
		if (h.status === 200) {
			if (polling) clearInterval(polling);
			polling = null;
			location.reload();
		}
	};
	polling = setInterval(() => void recheck(), 30_000);
	addEventListener('online', () => void recheck());
	document.addEventListener(
		'visibilitychange',
		() => document.visibilityState === 'visible' && void recheck()
	);
}

/** Starts the session. Resolves when the workspace is known (phase 'ready') or the person must act. */
export async function startSession(a: Auth, c: ConsoleConfig): Promise<void> {
	auth = a;
	config = c;
	configureRequests({
		...(c.apiBaseUrl ? { base: c.apiBaseUrl } : {}),
		strip: c.stripOrgId,
		token: () => a.token(),
		onUnavailable: enterMaintenance,
		onUnauthorized: () => a.recoverUnauthorized(),
		// Removed while signed in: forget this workspace and look again at which are left.
		onNotMember: () => {
			if (session.phase !== 'ready') return;
			if (c.tenantId) {
				// A console pinned to one workspace has nowhere else to go.
				session.phase = 'no-access';
				return;
			}
			localStorage.removeItem(REMEMBER);
			session.phase = 'starting';
			void resolveWorkspace();
		},
		onDenied: (d) =>
			notify({
				tone: 'error',
				...denialNotice(d),
				key: `denial:${d.code}:${d.feature ?? d.agent ?? d.limit ?? ''}`
			})
	});

	const health = await access.health().catch(() => ({ status: 0, body: null }));
	if (health.status === 503) return enterMaintenance();
	if (health.body) {
		session.serverVersion = health.body.version;
		if (isCompatibleServer(c.version, health.body.version) === false) {
			notify({
				tone: 'warning',
				sticky: true,
				key: 'version',
				title: 'This console was not built for this server',
				text: `Console ${c.version}, server ${health.body.version}. Some pages may not work.`
			});
		}
	}
	await resolveWorkspace();
}

/** Which workspace (13, 0.3–0.4). */
export async function resolveWorkspace(): Promise<void> {
	const a = auth!;
	const c = config!;
	session.phase = 'starting';
	let tenant: string | null = c.tenantId;
	// An invitation link: accept it first, then open the workspace it was to.
	const invitation = a.mode === 'oidc' ? invitationIn(location.href) : null;
	if (invitation) {
		try {
			const accepted = await management.acceptInvitation(invitation.tenant, invitation.token);
			session.startSpaceId = accepted.spaceId ?? null;
			localStorage.setItem(REMEMBER, invitation.tenant);
			history.replaceState(null, '', '/');
		} catch (err) {
			session.invitationError =
				err instanceof ApiRequestError ? err.message : 'The invitation could not be accepted.';
			session.phase = 'invitation-failed';
			return;
		}
	}
	// Which workspaces someone belongs to is the server's to say, not the token's.
	if (!tenant && a.mode === 'oidc') {
		let tenants: MyTenants['tenants'];
		try {
			tenants = (await access.myTenants()).tenants;
		} catch {
			session.phase = 'lookup-failed';
			return;
		}
		session.tenants = tenants;
		const choice = chooseWorkspace(tenants, localStorage.getItem(REMEMBER));
		if (choice.kind === 'none') {
			session.phase = 'no-access';
			return;
		}
		if (choice.kind === 'pick') {
			session.phase = 'pick';
			return;
		}
		tenant = choice.id;
	}
	await openWorkspace(tenant);
}

async function openWorkspace(tenant: string | null) {
	if (tenant !== session.tenant) {
		session.me = null;
		session.entitlements = null;
	}
	session.tenant = tenant;
	configureRequests({ tenant });
	const [meRes, entRes] = await Promise.allSettled([access.me(), access.entitlements()]);
	if (meRes.status === 'fulfilled') session.me = meRes.value;
	if (entRes.status === 'fulfilled') session.entitlements = entRes.value;
	if (session.phase !== 'maintenance') session.phase = 'ready';
}

/** The person picked a workspace (or switches to another). */
export function pickWorkspace(id: string) {
	localStorage.setItem(REMEMBER, id);
	// The token is no one workspace's: switching needs no new sign-in.
	location.href = '/';
}

/** Shows the workspace picker again (from the menu). */
export async function chooseAgain() {
	try {
		session.tenants = (await access.myTenants()).tenants;
		session.phase = 'pick';
	} catch {
		session.phase = 'lookup-failed';
	}
}

export async function signOut() {
	localStorage.removeItem(REMEMBER);
	await auth?.signOut();
}
