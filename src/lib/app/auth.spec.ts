import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentBackPath, startAuth } from './auth';
import { resolveConfig } from './config';

const hoisted = vi.hoisted(() => ({
	instances: [] as {
		settings: Record<string, unknown>;
	}[],
	next: {
		getUser: vi.fn<() => Promise<unknown>>(),
		signinSilent: vi.fn<() => Promise<unknown>>(),
		signinRedirect: vi.fn<(opts?: unknown) => Promise<void>>(),
		signinRedirectCallback: vi.fn<() => Promise<unknown>>(),
		removeUser: vi.fn<() => Promise<void>>(),
		signoutRedirect: vi.fn<() => Promise<void>>(),
		addUserLoaded: vi.fn<(cb: (u: unknown) => void) => void>()
	}
}));

vi.mock('oidc-client-ts', () => {
	class WebStorageStateStore {
		constructor(public opts: { store: unknown }) {}
	}
	class UserManager {
		settings: Record<string, unknown>;
		getUser = () => hoisted.next.getUser();
		signinSilent = () => hoisted.next.signinSilent();
		signinRedirect = (opts?: unknown) => hoisted.next.signinRedirect(opts);
		signinRedirectCallback = () => hoisted.next.signinRedirectCallback();
		removeUser = () => hoisted.next.removeUser();
		signoutRedirect = () => hoisted.next.signoutRedirect();
		events = { addUserLoaded: (cb: (u: unknown) => void) => hoisted.next.addUserLoaded(cb) };
		constructor(settings: Record<string, unknown>) {
			this.settings = settings;
			hoisted.instances.push(this);
		}
	}
	return { UserManager, WebStorageStateStore };
});

describe('auth and OIDC hardening', () => {
	afterEach(() => {
		hoisted.instances.length = 0;
		Object.values(hoisted.next).forEach((fn) => fn.mockReset());
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it('strips trailing slashes from oidc authority in resolveConfig', () => {
		const c = resolveConfig(
			{ oidcAuthority: 'https://auth.example.com///', oidcClientId: 'c', oidcAudience: 'a' },
			{},
			false
		);
		expect(c.oidc.authority).toBe('https://auth.example.com');
	});

	it('preserves deep link path/query/hash while stripping transient auth params', () => {
		expect(
			currentBackPath(
				'https://app.example/s/finance?region=dach&code=abc&state=xyz&workspace=org_1#tab'
			)
		).toBe('/s/finance?region=dach#tab');
		expect(currentBackPath('https://app.example//evil.com')).toBe('/');
	});

	it('uses sessionStorage, strips authority slashes, blocks open redirect callback, and handles 401 recovery', async () => {
		const sessionStore = {} as Storage;
		const replaceState = vi.fn();
		vi.stubGlobal('window', { sessionStorage: sessionStore });
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/waiting?d=act_1&code=c1&state=s1'
		});
		vi.stubGlobal('history', { replaceState });

		const expiredUser = {
			expired: true,
			access_token: 'old_tok',
			profile: { name: 'Lena', email: 'lena@acme.example', org_id: 'org_acme' }
		};
		const freshUser = {
			expired: false,
			access_token: 'fresh_tok',
			profile: { name: 'Lena', email: 'lena@acme.example', org_id: 'org_acme' }
		};

		hoisted.next.signinRedirectCallback.mockResolvedValue({ state: { back: '//evil.com' } });
		hoisted.next.getUser.mockResolvedValue(freshUser);
		hoisted.next.signinSilent.mockReset();
		hoisted.next.signinRedirect.mockResolvedValue(undefined);
		hoisted.next.removeUser.mockResolvedValue(undefined);
		hoisted.next.addUserLoaded.mockReset();

		const config = resolveConfig(
			{
				authMode: 'oidc',
				oidcAuthority: 'https://idp.example.com///',
				oidcClientId: 'cid',
				oidcAudience: 'aud'
			},
			{},
			false
		);

		const auth = await startAuth(config);
		expect(auth).not.toBeNull();
		expect(replaceState).toHaveBeenCalledWith(null, '', '/');
		const settings = hoisted.instances[0].settings as {
			authority: string;
			userStore: { opts: { store: unknown } };
			metadata: { issuer: string; token_endpoint: string };
		};
		expect(settings.authority).toBe('https://idp.example.com');
		expect(settings.metadata.issuer).toBe('https://idp.example.com/');
		expect(settings.metadata.token_endpoint).toBe('https://idp.example.com/oauth/token');
		expect(settings.userStore.opts.store).toBe(sessionStore);

		// Simulate user becoming expired and signinSilent failing -> token() returns null, never expired token
		const loadedCb = hoisted.next.addUserLoaded.mock.calls[0][0] as (u: typeof expiredUser) => void;
		loadedCb(expiredUser);
		hoisted.next.signinSilent.mockRejectedValueOnce(new Error('login_required'));
		expect(await auth!.token()).toBeNull();

		// recoverUnauthorized() deduplicates concurrent calls, calls removeUser + signinRedirect when silent fails
		hoisted.next.signinSilent.mockRejectedValueOnce(new Error('login_required'));
		const [r1, r2] = await Promise.all([auth!.recoverUnauthorized(), auth!.recoverUnauthorized()]);
		expect([r1, r2]).toEqual([false, false]);
		expect(hoisted.next.removeUser).toHaveBeenCalledTimes(1);
		expect(hoisted.next.signinRedirect).toHaveBeenCalledTimes(1);

		// When silent renew succeeds, recoverUnauthorized() returns true and updates token
		hoisted.next.signinSilent.mockResolvedValueOnce(freshUser);
		expect(await auth!.recoverUnauthorized()).toBe(true);
		expect(await auth!.token()).toBe('fresh_tok');
	});

	it('returns the none() stub for local and trust_proxy modes without constructing UserManager', async () => {
		for (const mode of ['local', 'trust_proxy'] as const) {
			const config = resolveConfig({ authMode: mode }, {}, false);
			const auth = await startAuth(config);
			expect(auth).not.toBeNull();
			expect(auth!.mode).toBe(mode);
			expect(auth!.user()).toBeNull();
			expect(await auth!.token()).toBeNull();
			expect(await auth!.recoverUnauthorized()).toBe(false);
			await expect(auth!.signOut()).resolves.toBeUndefined();
		}
		expect(hoisted.instances).toHaveLength(0);
	});

	it('throws when OIDC settings are missing or authority strips to empty', async () => {
		const missingCases = [
			{ authMode: 'oidc', oidcClientId: 'cid', oidcAudience: 'aud' },
			{ authMode: 'oidc', oidcAuthority: '///', oidcClientId: 'cid', oidcAudience: 'aud' },
			{ authMode: 'oidc', oidcAuthority: 'https://idp.example', oidcAudience: 'aud' },
			{ authMode: 'oidc', oidcAuthority: 'https://idp.example', oidcClientId: 'cid' }
		];
		for (const raw of missingCases) {
			const config = resolveConfig(raw, {}, false);
			await expect(startAuth(config)).rejects.toThrow(
				'Sign-in is not configured: set oidcAuthority, oidcClientId and oidcAudience.'
			);
		}
	});

	it('preserves valid deep-link state.back on callback and skips callback when code/state absent', async () => {
		const replaceState = vi.fn();
		vi.stubGlobal('window', { sessionStorage: {} as Storage });
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/?code=c1&state=s1'
		});
		vi.stubGlobal('history', { replaceState });

		const validUser = {
			expired: false,
			access_token: 'tok',
			profile: { name: 'Lena', email: 'lena@acme.example', org_id: 'org_acme' }
		};
		hoisted.next.signinRedirectCallback.mockResolvedValueOnce({
			state: { back: '/s/finance/payables?view=grouped#section' }
		});
		hoisted.next.getUser.mockResolvedValueOnce(validUser);

		const config = resolveConfig(
			{
				authMode: 'oidc',
				oidcAuthority: 'https://idp.example',
				oidcClientId: 'cid',
				oidcAudience: 'aud'
			},
			{},
			false
		);
		const auth = await startAuth(config);
		expect(auth).not.toBeNull();
		expect(hoisted.next.signinRedirectCallback).toHaveBeenCalledTimes(1);
		expect(replaceState).toHaveBeenCalledWith(null, '', '/s/finance/payables?view=grouped#section');

		// Without code/state, signinRedirectCallback is not called
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/s/finance'
		});
		hoisted.next.getUser.mockResolvedValueOnce(validUser);
		await startAuth(config);
		expect(hoisted.next.signinRedirectCallback).toHaveBeenCalledTimes(1);
	});

	it('tries signinSilent when getUser() is null and falls back to signinRedirect', async () => {
		vi.stubGlobal('window', { sessionStorage: {} as Storage });
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/s/marketing?tab=activity'
		});
		vi.stubGlobal('history', { replaceState: vi.fn() });

		const config = resolveConfig(
			{
				authMode: 'oidc',
				oidcAuthority: 'https://idp.example',
				oidcClientId: 'cid',
				oidcAudience: 'aud'
			},
			{},
			false
		);

		// Case A: silent sign-in succeeds
		const silentUser = {
			expired: false,
			access_token: 'silent_tok',
			profile: { name: 'Sam', email: 'sam@acme.example', org_id: 'org_acme' }
		};
		hoisted.next.getUser.mockResolvedValueOnce(null);
		hoisted.next.signinSilent.mockResolvedValueOnce(silentUser);
		const authSilent = await startAuth(config);
		expect(authSilent).not.toBeNull();
		expect(authSilent!.user()).toEqual({
			name: 'Sam',
			email: 'sam@acme.example',
			orgId: 'org_acme'
		});
		expect(await authSilent!.token()).toBe('silent_tok');
		expect(hoisted.next.signinRedirect).not.toHaveBeenCalled();

		// Case B: silent sign-in fails -> redirects with back path and returns null
		hoisted.next.getUser.mockResolvedValueOnce(null);
		hoisted.next.signinSilent.mockRejectedValueOnce(new Error('login_required'));
		hoisted.next.signinRedirect.mockResolvedValueOnce(undefined);
		const authRedirect = await startAuth(config);
		expect(authRedirect).toBeNull();
		expect(hoisted.next.signinRedirect).toHaveBeenCalledWith({
			state: { back: '/s/marketing?tab=activity' }
		});
	});

	it('handles Auth0 Organizations ?workspace mismatch redirect vs match stripping', async () => {
		const replaceState = vi.fn();
		vi.stubGlobal('window', { sessionStorage: {} as Storage });
		vi.stubGlobal('history', { replaceState });

		const config = resolveConfig(
			{
				authMode: 'oidc',
				oidcAuthority: 'https://idp.example',
				oidcClientId: 'cid',
				oidcAudience: 'aud',
				oidcOrganizations: 'true'
			},
			{},
			false
		);
		const acmeUser = {
			expired: false,
			access_token: 'tok_acme',
			profile: { name: 'Lena', email: 'lena@acme.example', org_id: 'org_acme' }
		};

		// Mismatch: ?workspace=org_other while token org_id is org_acme -> signinRedirect + null
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/s/finance?workspace=org_other&tab=runs'
		});
		hoisted.next.getUser.mockResolvedValueOnce(acmeUser);
		hoisted.next.signinRedirect.mockResolvedValueOnce(undefined);

		const mismatchRes = await startAuth(config);
		expect(mismatchRes).toBeNull();
		expect(hoisted.instances[0].settings.extraQueryParams).toEqual({
			audience: 'aud',
			organization: 'org_other'
		});
		expect(hoisted.next.signinRedirect).toHaveBeenCalledWith({
			state: { back: '/s/finance?tab=runs' }
		});
		expect(replaceState).not.toHaveBeenCalled();

		// Match: ?workspace=org_acme matches token org_id -> strips ?workspace and returns Auth
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/s/finance?workspace=org_acme&tab=runs'
		});
		hoisted.next.getUser.mockResolvedValueOnce(acmeUser);

		const matchRes = await startAuth(config);
		expect(matchRes).not.toBeNull();
		expect(replaceState).toHaveBeenCalledTimes(1);
		const cleanedUrl = replaceState.mock.calls[0][2] as URL;
		expect(cleanedUrl.toString()).toBe('https://app.example/s/finance?tab=runs');
	});

	it('signOut() calls signoutRedirect() and configures end_session_endpoint', async () => {
		vi.stubGlobal('window', { sessionStorage: {} as Storage });
		vi.stubGlobal('location', {
			origin: 'https://app.example',
			href: 'https://app.example/'
		});
		vi.stubGlobal('history', { replaceState: vi.fn() });

		hoisted.next.getUser.mockResolvedValueOnce({
			expired: false,
			access_token: 'tok',
			profile: { name: 'Lena', email: 'lena@acme.example', org_id: 'org_acme' }
		});
		hoisted.next.signoutRedirect.mockResolvedValueOnce(undefined);

		const config = resolveConfig(
			{
				authMode: 'oidc',
				oidcAuthority: 'https://idp.example',
				oidcClientId: 'cid_1',
				oidcAudience: 'aud'
			},
			{},
			false
		);
		const auth = await startAuth(config);
		expect(auth).not.toBeNull();

		const settings = hoisted.instances[0].settings as {
			metadata: { end_session_endpoint: string };
		};
		expect(settings.metadata.end_session_endpoint).toBe(
			'https://idp.example/v2/logout?client_id=cid_1&returnTo=https%3A%2F%2Fapp.example%2F'
		);

		await auth!.signOut();
		expect(hoisted.next.signoutRedirect).toHaveBeenCalledTimes(1);
	});
});
