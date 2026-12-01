// Signing in (13, 0.2). In `oidc` mode people sign in on the IdP's own pages
// (Auth0 Universal Login); the console only redirects, handles the callback and
// attaches the access token. Other modes have no sign-in at all.
import { UserManager, WebStorageStateStore, type User } from 'oidc-client-ts';
import { safePath } from './access';
import type { ConsoleConfig } from './config';

export interface Auth {
	readonly mode: ConsoleConfig['authMode'];
	/** The signed-in person, if any. */
	user(): { name: string | null; email: string | null; orgId: string | null } | null;
	token(): Promise<string | null>;
	recoverUnauthorized(): Promise<boolean>;
	signOut(): Promise<void>;
}

const none = (mode: ConsoleConfig['authMode']): Auth => ({
	mode,
	user: () => null,
	token: () => Promise.resolve(null),
	recoverUnauthorized: () => Promise.resolve(false),
	signOut: () => Promise.resolve()
});

export function currentBackPath(href: string): string {
	const u = new URL(href, 'https://runtara.invalid');
	u.searchParams.delete('code');
	u.searchParams.delete('state');
	u.searchParams.delete('workspace');
	const qs = u.searchParams.toString();
	return safePath(`${u.pathname}${qs ? `?${qs}` : ''}${u.hash}`) ?? '/';
}

/**
 * Signs in before the app starts. Returns null when the page is being sent to
 * the IdP (nothing else should run).
 */
export async function startAuth(config: ConsoleConfig): Promise<Auth | null> {
	if (config.authMode !== 'oidc') return none(config.authMode);
	const rawAuthority = config.oidc.authority;
	const { clientId, audience, organizations } = config.oidc;
	const authority = rawAuthority?.replace(/\/+$/, '');
	if (!authority || !clientId || !audience)
		throw new Error('Sign-in is not configured: set oidcAuthority, oidcClientId and oidcAudience.');

	const returnTo = `${location.origin}/`;
	const wantedOrg = new URL(location.href).searchParams.get('workspace');
	const manager = new UserManager({
		authority,
		client_id: clientId,
		redirect_uri: returnTo,
		post_logout_redirect_uri: returnTo,
		response_type: 'code',
		scope: 'openid email profile org_id',
		extraQueryParams: {
			audience,
			...(organizations && wantedOrg ? { organization: wantedOrg } : {})
		},
		extraTokenParams: { audience },
		automaticSilentRenew: true,
		userStore: new WebStorageStateStore({ store: window.sessionStorage }),
		metadata: {
			issuer: `${authority}/`,
			authorization_endpoint: `${authority}/authorize`,
			token_endpoint: `${authority}/oauth/token`,
			userinfo_endpoint: `${authority}/userinfo`,
			jwks_uri: `${authority}/.well-known/jwks.json`,
			end_session_endpoint: `${authority}/v2/logout?client_id=${encodeURIComponent(clientId)}&returnTo=${encodeURIComponent(returnTo)}`
		}
	});

	const url = new URL(location.href);
	if (url.searchParams.has('code') && url.searchParams.has('state')) {
		const signedIn = await manager.signinRedirectCallback();
		const back = (signedIn.state as { back?: string } | undefined)?.back;
		history.replaceState(null, '', safePath(back) ?? '/');
	}
	let user: User | null = await manager.getUser();
	if (!user || user.expired) {
		try {
			user = await manager.signinSilent();
		} catch {
			user = null;
		}
	}
	// A token for another workspace than the one asked for: sign in to that one
	// (with Auth0 Organizations a token is bound to one workspace).
	const orgOf = (u: User) => (u.profile.org_id as string | undefined) ?? null;
	if (!user || (organizations && wantedOrg && orgOf(user) !== wantedOrg)) {
		await manager.signinRedirect({ state: { back: currentBackPath(location.href) } });
		return null;
	}
	if (wantedOrg) {
		const clean = new URL(location.href);
		clean.searchParams.delete('workspace');
		history.replaceState(null, '', clean);
	}
	let current: User = user;
	manager.events.addUserLoaded((u) => {
		current = u;
	});

	let silentPromise: Promise<User | null> | null = null;
	let redirectPromise: Promise<void> | null = null;
	let recoverPromise: Promise<boolean> | null = null;

	function silentRenew(): Promise<User | null> {
		if (!silentPromise) {
			silentPromise = manager
				.signinSilent()
				.then((u) => {
					if (u) current = u;
					return u ?? null;
				})
				.catch(() => null)
				.finally(() => {
					silentPromise = null;
				});
		}
		return silentPromise;
	}

	function redirectToSignIn(): Promise<void> {
		if (!redirectPromise) {
			redirectPromise = manager
				.signinRedirect({ state: { back: currentBackPath(location.href) } })
				.catch(() => {
					redirectPromise = null;
				});
		}
		return redirectPromise;
	}

	return {
		mode: 'oidc',
		user: () => ({
			name: current.profile.name ?? null,
			email: current.profile.email ?? null,
			orgId: (current.profile.org_id as string | undefined) ?? null
		}),
		token: async () => {
			if (current.expired) {
				const refreshed = await silentRenew();
				if (!refreshed || refreshed.expired) return null;
				current = refreshed;
			}
			return current.access_token;
		},
		recoverUnauthorized: () => {
			if (!recoverPromise) {
				recoverPromise = (async () => {
					const refreshed = await silentRenew();
					if (refreshed && !refreshed.expired && refreshed.access_token) {
						current = refreshed;
						return true;
					}
					await manager.removeUser().catch(() => {});
					await redirectToSignIn();
					return false;
				})().finally(() => {
					recoverPromise = null;
				});
			}
			return recoverPromise;
		},
		signOut: () => manager.signoutRedirect()
	};
}
