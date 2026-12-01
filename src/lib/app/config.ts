// Runtime configuration (13, 0.1): window.__RUNTARA_CONFIG__ from a deployment's
// config.js, else build-time VITE_* values. The mock server always runs unauthenticated.
export type AuthMode = 'oidc' | 'local' | 'trust_proxy';

export interface RuntimeConfig {
	authMode?: string;
	oidcAuthority?: string;
	oidcClientId?: string;
	oidcAudience?: string;
	oidcOrganizations?: string;
	apiBaseUrl?: string;
	tenantId?: string;
	stripOrgId?: string;
	userManagementUrl?: string;
	version?: string;
	headless?: string;
}

declare global {
	interface Window {
		__RUNTARA_CONFIG__?: RuntimeConfig;
	}
}

/**
 * Whether the in-page mock server (src/mocks) answers the API: in builds made with
 * VITE_API_MODE=mock, and in dev unless VITE_API_MODE=live (`npm run dev:live`).
 */
export function isMockMode(
	env: { DEV?: boolean; VITE_API_MODE?: string } = import.meta.env
): boolean {
	if (env.VITE_API_MODE === 'mock') return true;
	return Boolean(env.DEV) && env.VITE_API_MODE !== 'live';
}

const clean = (v: string | undefined) => (v?.trim() ? v.trim() : undefined);

export function resolveConfig(
	runtime: RuntimeConfig,
	env: Record<string, string | undefined>,
	mock: boolean
) {
	const pick = (r: string | undefined, e: string | undefined) => clean(r) ?? clean(e);
	const mode = pick(runtime.authMode, env.VITE_RUNTARA_AUTH_MODE);
	const authMode: AuthMode = mock
		? 'local'
		: mode === 'local'
			? 'local'
			: mode === 'trust_proxy' || mode === 'trust-proxy'
				? 'trust_proxy'
				: 'oidc';
	return {
		authMode,
		oidc: {
			authority: pick(runtime.oidcAuthority, env.VITE_OIDC_AUTHORITY)?.replace(/\/+$/, ''),
			clientId: pick(runtime.oidcClientId, env.VITE_OIDC_CLIENT_ID),
			audience: pick(runtime.oidcAudience, env.VITE_OIDC_AUDIENCE),
			organizations: pick(runtime.oidcOrganizations, env.VITE_OIDC_ORGANIZATIONS) !== 'false'
		},
		apiBaseUrl: (pick(runtime.apiBaseUrl, env.VITE_API_BASE) ?? '').replace(/\/$/, ''),
		tenantId: pick(runtime.tenantId, env.VITE_RUNTARA_TENANT_ID) ?? null,
		stripOrgId: mock || pick(runtime.stripOrgId, env.VITE_STRIP_ORG_ID) === 'true',
		userManagementUrl:
			pick(runtime.userManagementUrl, env.VITE_USER_MANAGEMENT_URL) ?? '/ui/management/',
		version: pick(runtime.version, env.VITE_RUNTARA_VERSION) ?? 'dev',
		headless: !mock && pick(runtime.headless, env.VITE_RUNTARA_HEADLESS) === 'true'
	};
}

export type ConsoleConfig = ReturnType<typeof resolveConfig>;
