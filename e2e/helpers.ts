import { expect, type Locator, type Page } from '@playwright/test';
import type { Simulator } from '../src/mocks/simulator';

/** Opens a path with a fresh copy of a fixture ("acme" or "fresh") and waits for the app. */
export async function open(page: Page, path: string, fixture: 'acme' | 'fresh' = 'acme') {
	const sep = path.includes('?') ? '&' : '?';
	await page.goto(`${path}${sep}fixture=${fixture}`);
	await page.waitForFunction(() => !!window.__mock);
	await page.locator('main, [data-testid="setup-page"]').first().waitFor({ state: 'visible' });
}

type SimFns = {
	[K in keyof Simulator]: Simulator[K] extends (...a: infer A) => infer R ? (...a: A) => R : never;
};

/** Calls the simulator in the page (window.__mock): sim(page, 'newRun'). */
export async function sim<K extends keyof SimFns>(
	page: Page,
	name: K,
	...args: Parameters<SimFns[K]>
): Promise<Awaited<ReturnType<SimFns[K]>>> {
	return page.evaluate(
		([n, a]) => {
			const m = window.__mock as unknown as Record<string, (...x: unknown[]) => unknown>;
			return m[n](...a);
		},
		[name as string, args as unknown[]] as const
	) as Promise<Awaited<ReturnType<SimFns[K]>>>;
}

/** The live topics the page holds on the server right now. */
export async function topicsHeld(page: Page): Promise<string[]> {
	return Object.values(await sim(page, 'subscriptions')).flat();
}

export async function number(page: Page, testid: string): Promise<number> {
	return Number(await page.getByTestId(testid).locator('[data-value]').getAttribute('data-value'));
}

/** Reloads the page keeping the mock's state (a URL with ?fixture= would reset it). */
export async function reload(page: Page) {
	const u = new URL(page.url());
	u.searchParams.delete('fixture');
	await page.goto(u.pathname + u.search);
	await page.waitForFunction(() => !!window.__mock);
}

/**
 * Opens the New space dialog. A click that lands before the page is ready does nothing,
 * so it clicks again until the dialog is there.
 */
export async function openNewSpace(page: Page) {
	const dialog = page.getByRole('dialog', { name: 'New space' });
	await expect(async () => {
		if (!(await dialog.isVisible())) await page.getByTestId('new-space').click();
		await expect(dialog).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 15_000 });
	return dialog;
}

/** Waits until a route's content locator is visible, no busy indicators remain, and fonts are ready. */
export async function waitForRouteReady(page: Page, ready: Locator): Promise<void> {
	await ready.first().waitFor({ state: 'visible' });
	await page.waitForFunction(() => document.querySelectorAll('[aria-busy="true"]').length === 0);
	await page.evaluate(async () => {
		await document.fonts.ready;
	});
}

/** Injects runtime console config (`window.__RUNTARA_CONFIG__`) before `config.js` and Svelte boot. */
export async function withRuntimeConfig(
	page: Page,
	config: Record<string, unknown>
): Promise<void> {
	await page.addInitScript((cfg) => {
		const w = window as unknown as { __RUNTARA_CONFIG__?: Record<string, unknown> };
		w.__RUNTARA_CONFIG__ = Object.assign(w.__RUNTARA_CONFIG__ ?? {}, cfg);
	}, config);
}

interface InterceptRule {
	id: string;
	urlPart: string;
	status: number;
	body: unknown;
	method?: string;
}

const pageInterceptIds = new WeakMap<Page, string[]>();
let nextInterceptSeq = 0;

/**
 * Intercepts matching `window.fetch` calls (bypassing MSW Service Worker shadowing of `page.route`).
 * Safe to call both before `open()` and mid-session; persists across `reload()` until `clearApiIntercepts()`.
 */
export async function interceptApiStatus(
	page: Page,
	urlPart: string,
	status: number,
	body?: unknown,
	method?: string
): Promise<void> {
	const rule: InterceptRule = {
		id: `intercept_${++nextInterceptSeq}`,
		urlPart,
		status,
		body:
			body === undefined
				? { success: false, error: 'simulated', message: 'Simulated error.' }
				: body,
		method: method?.toUpperCase()
	};
	const ids = pageInterceptIds.get(page) ?? [];
	ids.push(rule.id);
	pageInterceptIds.set(page, ids);

	const installRule = (r: InterceptRule) => {
		const CLEARED_KEY = '__runtara_cleared_intercepts';
		const w = window as unknown as {
			__runtaraIntercepts?: InterceptRule[];
			__runtaraFetchPatched?: boolean;
			__runtaraOrigFetch?: typeof window.fetch;
		};
		let cleared: string[];
		try {
			cleared = JSON.parse(sessionStorage.getItem(CLEARED_KEY) ?? '[]') as string[];
		} catch {
			cleared = [];
		}
		if (!w.__runtaraFetchPatched) {
			const orig = window.fetch.bind(window);
			w.__runtaraOrigFetch = orig;
			w.__runtaraIntercepts = w.__runtaraIntercepts ?? [];
			w.__runtaraFetchPatched = true;
			window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
				const rules = w.__runtaraIntercepts ?? [];
				const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
				const m = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
				let pathname: string;
				try {
					pathname = new URL(u, window.location.origin).pathname;
				} catch {
					pathname = u;
				}
				for (let i = rules.length - 1; i >= 0; i--) {
					const candidate = rules[i];
					const urlMatches =
						candidate.urlPart === '/api/runtime/me'
							? pathname === '/api/runtime/me'
							: u.includes(candidate.urlPart);
					const methodMatches = !candidate.method || candidate.method === m;
					if (urlMatches && methodMatches) {
						if (candidate.status === 204) {
							return new Response(null, { status: 204 });
						}
						return new Response(JSON.stringify(candidate.body), {
							status: candidate.status,
							headers: { 'Content-Type': 'application/json' }
						});
					}
				}
				return orig(input, init);
			};
		}
		if (!cleared.includes(r.id)) {
			const list = (w.__runtaraIntercepts = w.__runtaraIntercepts ?? []);
			if (!list.some((existing) => existing.id === r.id)) {
				list.push(r);
			}
		}
	};

	await page.addInitScript(installRule, rule);
	if (page.url() && page.url() !== 'about:blank') {
		await page.evaluate(installRule, rule);
	}
}

/** Clears all active `interceptApiStatus` rules for the page and persists the clear across reloads. */
export async function clearApiIntercepts(page: Page): Promise<void> {
	const ids = pageInterceptIds.get(page) ?? [];
	const clearRules = (toClear: string[]) => {
		const CLEARED_KEY = '__runtara_cleared_intercepts';
		const w = window as unknown as {
			__runtaraIntercepts?: InterceptRule[];
		};
		let cleared: string[];
		try {
			cleared = JSON.parse(sessionStorage.getItem(CLEARED_KEY) ?? '[]') as string[];
		} catch {
			cleared = [];
		}
		const merged = Array.from(new Set([...cleared, ...toClear]));
		try {
			sessionStorage.setItem(CLEARED_KEY, JSON.stringify(merged));
		} catch {
			/* ignore storage errors */
		}
		if (w.__runtaraIntercepts) {
			w.__runtaraIntercepts = [];
		}
	};
	await page.addInitScript(clearRules, ids);
	if (page.url() && page.url() !== 'about:blank') {
		await page.evaluate(clearRules, ids);
	}
}
