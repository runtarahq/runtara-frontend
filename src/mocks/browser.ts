// Starts the mock server in the browser (MSW service worker).
// Fixture: ?fixture=acme|fresh (resets to it), else the saved state, else VITE_MOCK_FIXTURE, else acme.
import { setupWorker } from 'msw/browser';
import { liveClient } from '#lib/live/use-live.svelte.js';
import { ensureWasmLoaded, isAgentCatalogLoaded, setAgentCatalog } from '#lib/studio/wasm.js';
import { Engine } from './engine';
import { handlers } from './handlers';
import { AGENT_CATALOG_MOCK } from './repl';
import { isFixture, loadBrowserDb, persistBrowser } from './runtime';
import { createSimulator, type Simulator } from './simulator';

declare global {
	interface Window {
		__mock?: Simulator & {
			engine: Engine;
			fixture: string;
			reset(fixture: string): void;
			closeStreams(): number;
			stopWorker?(): Promise<void>;
		};
	}
}

export async function startMocks(): Promise<void> {
	const url = new URL(location.href);
	const asked = url.searchParams.get('fixture');
	const requested = isFixture(asked) ? asked : null;
	const envFixture: unknown = import.meta.env.VITE_MOCK_FIXTURE;
	const engine = new Engine(loadBrowserDb(requested, isFixture(envFixture) ? envFixture : 'acme'));
	engine.onChange = persistBrowser(engine);
	engine.onChange();

	const worker = setupWorker(...handlers(engine));
	await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
	await ensureWasmLoaded()
		.then(async () => {
			if (!isAgentCatalogLoaded()) {
				await setAgentCatalog(AGENT_CATALOG_MOCK);
			}
		})
		.catch(() => {
			/* ignore preload failure; callers retry lazily */
		});

	window.__mock = Object.assign(createSimulator(engine), {
		engine,
		get fixture() {
			return engine.db.fixture;
		},
		reset(fixture: string) {
			const u = new URL(location.href);
			u.searchParams.set('fixture', fixture);
			location.href = u.toString();
		},
		closeStreams(): number {
			try {
				liveClient().stop();
			} catch {
				// Live client may not be installed yet.
			}
			return engine.bus.closeStreams();
		},
		async stopWorker(): Promise<void> {
			await worker.stop();
		}
	});
}
