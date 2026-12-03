// For unit specs: answer `core.evaluateExpression` with the mock engine's evaluator, without a
// mock server. The console evaluates every pure expression on the engine (runtara 14.0.1+);
// a spec that previews a binding or seeds a REPL local calls this in a `beforeEach`.
import { vi } from 'vitest';
import { core } from '#lib/api/client.js';
import { evaluateMockExpression } from './expressions';

export function evaluateOnMockEngine() {
	return vi
		.spyOn(core, 'evaluateExpression')
		.mockImplementation((req) => Promise.resolve(evaluateMockExpression(req)));
}
