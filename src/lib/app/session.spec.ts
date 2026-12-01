import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access } from '#lib/api/client.js';
import type { Entitlements, Me } from '#lib/api/types.js';
import type { Auth } from './auth';
import { resolveConfig } from './config';
import { notices } from './notices.svelte';
import {
	chooseAgain,
	denialNotice,
	resolveWorkspace,
	session,
	startSession
} from './session.svelte';

function makeAuth(overrides: Partial<Auth> = {}): Auth {
	return {
		mode: 'oidc',
		user: () => ({ name: 'Lena', email: 'lena@acme.example', orgId: null }),
		token: () => Promise.resolve('tok'),
		recoverUnauthorized: () => Promise.resolve(false),
		signOut: () => Promise.resolve(),
		...overrides
	};
}

function makeMe(orgId: string, name = 'Lena'): Me {
	return {
		org_id: orgId,
		tenant_slug: orgId,
		user_id: 'u_1',
		email: 'lena@acme.example',
		name,
		role: 'owner',
		scope: 'all',
		permissions: {}
	};
}

function makeEntitlements(tenantId: string): Entitlements {
	return {
		tenantId,
		pricingTier: 'pro',
		features: { database: true, api: true, mcp: true },
		agents: [],
		limits: {}
	};
}

describe('notices for what the plan refuses (13, 0.6)', () => {
	it('name the feature, the app or the limit', () => {
		expect(denialNotice({ code: 'ENTITLEMENT_REQUIRED', feature: 'database' })).toEqual({
			title: 'Database not enabled',
			text: 'Database is not enabled for this workspace.'
		});
		expect(denialNotice({ code: 'AGENT_NOT_ENABLED', agent: 'openai' }).title).toBe(
			'openai not enabled'
		);
		expect(
			denialNotice({ code: 'ENTITLEMENT_LIMIT_EXCEEDED', limit: 'maxWorkflows', maximum: 50 })
		).toEqual({
			title: 'Limit reached',
			text: 'maxWorkflows: at most 50.'
		});
	});
	it("prefer the server's own words", () => {
		expect(
			denialNotice({ code: 'ENTITLEMENT_REQUIRED', feature: 'mcp', message: 'Upgrade to use MCP.' })
				.text
		).toBe('Upgrade to use MCP.');
	});
});

describe('session lifecycle (13, Part 0)', () => {
	let reloadMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		const store = new Map<string, string>();
		reloadMock = vi.fn();
		vi.stubGlobal('localStorage', {
			getItem: (k: string) => store.get(k) ?? null,
			setItem: (k: string, v: string) => void store.set(k, v),
			removeItem: (k: string) => void store.delete(k),
			clear: () => store.clear()
		});
		vi.stubGlobal('addEventListener', vi.fn());
		vi.stubGlobal('document', { addEventListener: vi.fn(), visibilityState: 'visible' });
		vi.stubGlobal('location', { reload: reloadMock, href: 'https://app.example/' });

		notices.length = 0;
		session.phase = 'starting';
		session.me = null;
		session.entitlements = null;
		session.tenants = [];
		session.tenant = null;
		session.serverVersion = null;
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		notices.length = 0;
	});

	it('warns once via notify on server version mismatch and skips dev console version', async () => {
		vi.spyOn(access, 'health').mockResolvedValue({
			status: 200,
			body: { status: 'ok', version: '2.0.0' }
		});
		vi.spyOn(access, 'me').mockResolvedValue(makeMe('org_acme'));
		vi.spyOn(access, 'entitlements').mockResolvedValue(makeEntitlements('org_acme'));

		const cfg = resolveConfig({ tenantId: 'org_acme', version: '1.0.0' }, {}, false);
		await startSession(makeAuth({ mode: 'local' }), cfg);

		expect(session.serverVersion).toBe('2.0.0');
		expect(session.phase).toBe('ready');
		expect(notices).toHaveLength(1);
		expect(notices[0]).toMatchObject({
			tone: 'warning',
			sticky: true,
			key: 'version',
			title: 'This console was not built for this server',
			text: 'Console 1.0.0, server 2.0.0. Some pages may not work.'
		});

		// Second startSession with same key does not duplicate the notice
		await startSession(makeAuth({ mode: 'local' }), cfg);
		expect(notices).toHaveLength(1);

		// 'dev' console version skips compatibility warning
		notices.length = 0;
		const devCfg = resolveConfig({ tenantId: 'org_acme', version: 'dev' }, {}, false);
		await startSession(makeAuth({ mode: 'local' }), devCfg);
		expect(notices).toHaveLength(0);
	});

	it('enters maintenance on 503 health and cleans up polling on 200 recovery', async () => {
		vi.useFakeTimers();
		const healthSpy = vi.spyOn(access, 'health').mockResolvedValueOnce({ status: 503, body: null });
		const tenantsSpy = vi.spyOn(access, 'myTenants');
		const meSpy = vi.spyOn(access, 'me');

		const cfg = resolveConfig({ tenantId: 'org_acme', version: '1.0.0' }, {}, false);
		await startSession(makeAuth(), cfg);

		expect(session.phase).toBe('maintenance');
		expect(tenantsSpy).not.toHaveBeenCalled();
		expect(meSpy).not.toHaveBeenCalled();
		expect(reloadMock).not.toHaveBeenCalled();

		healthSpy.mockResolvedValueOnce({
			status: 200,
			body: { status: 'ok', version: '1.0.0' }
		});
		await vi.advanceTimersByTimeAsync(30_000);
		expect(reloadMock).toHaveBeenCalledTimes(1);

		// Polling was cleared on 200 recovery; advancing further does not poll again
		await vi.advanceTimersByTimeAsync(60_000);
		expect(healthSpy).toHaveBeenCalledTimes(2);
	});

	it('openWorkspace preserves existing session.me when same-tenant access.me fails, but resets on tenant change', async () => {
		const meAcme = makeMe('org_acme', 'Lena Acme');
		const entAcme = makeEntitlements('org_acme');
		vi.spyOn(access, 'health').mockResolvedValue({
			status: 200,
			body: { status: 'ok', version: '1.0.0' }
		});
		const meSpy = vi.spyOn(access, 'me').mockResolvedValueOnce(meAcme);
		const entSpy = vi.spyOn(access, 'entitlements').mockResolvedValueOnce(entAcme);

		const cfgAcme = resolveConfig({ tenantId: 'org_acme', version: '1.0.0' }, {}, false);
		await startSession(makeAuth({ mode: 'local' }), cfgAcme);
		expect(session.tenant).toBe('org_acme');
		expect(session.me).toEqual(meAcme);
		expect(session.entitlements).toEqual(entAcme);

		// Same tenant reload where access.me fails: keeps existing session.me
		meSpy.mockRejectedValueOnce(new Error('network blip'));
		entSpy.mockResolvedValueOnce(entAcme);
		await resolveWorkspace();
		expect(session.phase).toBe('ready');
		expect(session.tenant).toBe('org_acme');
		expect(session.me).toEqual(meAcme);

		// Switching to a different tenant resets session.me when access.me fails
		const cfgBeta = resolveConfig({ tenantId: 'org_beta', version: '1.0.0' }, {}, false);
		meSpy.mockRejectedValueOnce(new Error('network blip'));
		entSpy.mockRejectedValueOnce(new Error('network blip'));
		await startSession(makeAuth({ mode: 'local' }), cfgBeta);
		expect(session.tenant).toBe('org_beta');
		expect(session.me).toBeNull();
		expect(session.entitlements).toBeNull();
	});

	it('chooseAgain sets pick on success and lookup-failed on error', async () => {
		const tenants = [
			{ id: 'org_acme', role: 'owner' },
			{ id: 'org_beta', role: 'member' }
		];
		const tenantsSpy = vi
			.spyOn(access, 'myTenants')
			.mockResolvedValueOnce({ tenants })
			.mockRejectedValueOnce(new Error('boom'));

		await chooseAgain();
		expect(session.tenants).toEqual(tenants);
		expect(session.phase).toBe('pick');

		await chooseAgain();
		expect(session.phase).toBe('lookup-failed');
		expect(tenantsSpy).toHaveBeenCalledTimes(2);
	});
});
