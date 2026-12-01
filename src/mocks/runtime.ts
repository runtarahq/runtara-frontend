// Which fixture the mock serves, and keeping its state across reloads.
import type { Db } from './db';
import { Engine } from './engine';
import { acmeFixture } from './fixtures/acme';
import { freshFixture } from './fixtures/fresh';

export type FixtureName = Db['fixture'];

export function isFixture(x: unknown): x is FixtureName {
	return x === 'acme' || x === 'fresh';
}

export function buildFixture(name: FixtureName): Db {
	return name === 'fresh' ? freshFixture() : acmeFixture();
}

export function createEngine(name: FixtureName): Engine {
	return new Engine(buildFixture(name));
}

const KEY = 'runtara.mock';

interface Stored {
	fixture: FixtureName;
	savedAt: number;
	db: Db;
}

/** Restores the browser's saved mock state, unless a fixture is asked for explicitly. */
export function loadBrowserDb(requested: FixtureName | null, fallback: FixtureName): Db {
	if (requested) {
		try {
			sessionStorage.removeItem('runtara.pendingBulkAnswers');
		} catch {
			/* ignore storage unavailability */
		}
	}
	if (!requested) {
		try {
			const raw = sessionStorage.getItem(KEY);
			if (raw) {
				const stored = JSON.parse(raw) as Stored;
				// Runs are relative to "now"; state older than an hour is rebuilt.
				if (isFixture(stored.fixture) && Date.now() - stored.savedAt < 3_600_000) return stored.db;
				return buildFixture(stored.fixture);
			}
		} catch {
			/* ignore broken state */
		}
	}
	return buildFixture(requested ?? fallback);
}

export function persistBrowser(engine: Engine): () => void {
	let timer: ReturnType<typeof setTimeout> | null = null;
	const save = () => {
		timer = null;
		try {
			const stored: Stored = { fixture: engine.db.fixture, savedAt: Date.now(), db: engine.db };
			sessionStorage.setItem(KEY, JSON.stringify(stored));
		} catch {
			/* storage full: state lasts until reload */
		}
	};
	// A reload must not lose the last change: save at once when the page goes away.
	addEventListener('pagehide', () => {
		if (timer) clearTimeout(timer);
		save();
	});
	return () => {
		if (!timer) timer = setTimeout(save, 250);
	};
}
