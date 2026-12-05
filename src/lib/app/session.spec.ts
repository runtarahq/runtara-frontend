import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { access, requestContext } from '#lib/api/client.js';
import type { Me } from '#lib/api/types.js';
import type { Auth } from './auth';
import { resolveConfig } from './config';
import { notices } from './notices.svelte';
import { limitNotice } from './limits';
import { chooseAgain, resolveWorkspace, session, startSession } from './session.svelte';

function makeAuth(overrides: Partial<Auth> = {}): Auth {
	return {
		mode: 'oidc',
		user: () => ({ name: 'Lena', email: 'lena@acme.example' }),
		token: () => Promise.resolve('tok'),
		recoverUnauthorized: () => Promise.resolve(false),
		signOut: () => Promise.resolve(),
		...overrides
	};
}

function makeMe(orgId: string, name = 'Lena'): Me {
	return {
		org_id: orgId,
		user_id: 'u_1',
		email: 'lena@acme.example',
		name,
		role: 'owner',
		scope: 'all',
		permissions: {}
	};
}

describe('notices for a limit the workspace reached (LIMIT_EXCEEDED)', () => {
	it('name a count limit in words, with its maximum', () => {
		expect(limitNotice({ limit: 'maxWorkflows', maximum: 5 })).toEqual({
			title: 'Limit reached',
			text: 'This workspace has reached its limit of 5 workflows.'
		});
		expect(limitNotice({ limit: 'maxObjectSchemas', maximum: 20 }).text).toBe(
			'This workspace has reached its limit of 20 tables.'
		);
		expect(limitNotice({ limit: 'maxApiKeys', maximum: 3 }).text).toBe(
			'This workspace has reached its limit of 3 API keys.'
		);
	});
	it('say when to try a rate or concurrency limit again', () => {
		expect(
			limitNotice({ limit: 'apiRequestsPerMinute', maximum: 600, retryAfterSeconds: 12 })
		).toEqual({
			title: 'Too many API requests',
			text: 'This workspace may make at most 600 API requests a minute. Try again in 12 s.'
		});
		expect(limitNotice({ limit: 'compilationsPerHour', maximum: 30 }).text).toBe(
			'This workspace may make at most 30 workflow builds an hour. Try again shortly.'
		);
		expect(limitNotice({ limit: 'workflowCallsPerMinute', maximum: 100 }).title).toBe(
			'Too many workflow calls'
		);
		expect(
			limitNotice({ limit: 'maxConcurrentExecutions', maximum: 4, retryAfterSeconds: 1 })
		).toEqual({
			title: 'Too many runs at once',
			text: 'This workspace may run at most 4 workflows at the same time. Try again in 1 s.'
		});
	});
	it('name the bulk size, and a limit it does not know by its name', () => {
		expect(limitNotice({ limit: 'objectModelBulkRequestLimit', maximum: 1000 }).text).toBe(
			'One request may change at most 1000 records.'
		);
		expect(limitNotice({ limit: 'maxSomethingNew', maximum: 7 }).text).toBe(
			'This workspace has reached its maxSomethingNew limit (7).'
		);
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

	it('shows a LIMIT_EXCEEDED refusal as an error notice naming the limit, once per limit', async () => {
		vi.spyOn(access, 'health').mockResolvedValue({
			status: 200,
			body: { status: 'ok', version: '1.0.0' }
		});
		vi.spyOn(access, 'me').mockResolvedValue(makeMe('org_acme'));
		const cfg = resolveConfig({ tenantId: 'org_acme', version: '1.0.0' }, {}, false);
		await startSession(makeAuth({ mode: 'local' }), cfg);
		expect(notices).toHaveLength(0);

		const refusal = {
			code: 'LIMIT_EXCEEDED' as const,
			message: 'This tenant has reached its maxWorkflows limit (5).',
			limit: 'maxWorkflows',
			maximum: 5
		};
		requestContext().onLimit?.(refusal);
		requestContext().onLimit?.(refusal);
		expect(notices).toHaveLength(1);
		expect(notices[0]).toMatchObject({
			tone: 'error',
			key: 'limit:maxWorkflows',
			title: 'Limit reached',
			text: 'This workspace has reached its limit of 5 workflows.'
		});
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
		vi.spyOn(access, 'health').mockResolvedValue({
			status: 200,
			body: { status: 'ok', version: '1.0.0' }
		});
		const meSpy = vi.spyOn(access, 'me').mockResolvedValueOnce(meAcme);

		const cfgAcme = resolveConfig({ tenantId: 'org_acme', version: '1.0.0' }, {}, false);
		await startSession(makeAuth({ mode: 'local' }), cfgAcme);
		expect(session.tenant).toBe('org_acme');
		expect(session.me).toEqual(meAcme);

		// Same tenant reload where access.me fails: keeps existing session.me
		meSpy.mockRejectedValueOnce(new Error('network blip'));
		await resolveWorkspace();
		expect(session.phase).toBe('ready');
		expect(session.tenant).toBe('org_acme');
		expect(session.me).toEqual(meAcme);

		// Switching to a different tenant resets session.me when access.me fails
		const cfgBeta = resolveConfig({ tenantId: 'org_beta', version: '1.0.0' }, {}, false);
		meSpy.mockRejectedValueOnce(new Error('network blip'));
		await startSession(makeAuth({ mode: 'local' }), cfgBeta);
		expect(session.tenant).toBe('org_beta');
		expect(session.me).toBeNull();
	});

	it('chooseAgain sets pick on success and lookup-failed on error', async () => {
		const tenants = [
			{ id: 'org_acme', name: null, role: 'owner' },
			{ id: 'org_beta', name: null, role: 'member' }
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
