// The mock server in Node (Vitest): same handlers, intercepting fetch.
import { setupServer } from 'msw/node';
import { handlers } from './handlers';
import { createEngine, type FixtureName } from './runtime';
import { createSimulator } from './simulator';

export function startNodeMocks(fixture: FixtureName = 'acme') {
	const engine = createEngine(fixture);
	const server = setupServer(...handlers(engine));
	server.listen({ onUnhandledFrame: 'error' });
	return { engine, server, sim: createSimulator(engine), close: () => server.close() };
}
