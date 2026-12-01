// The mock's stand-in for seal: an envelope that names the sealed fields and their
// lengths, never their values, so nothing readable reaches the mock server either.
import type { Sealer } from '#lib/connect/seal.js';

export const mockSealer: Sealer = (offer, secrets) =>
	Promise.resolve({
		mock: true,
		kid: offer.kid,
		fields: Object.fromEntries(Object.entries(secrets).map(([k, v]) => [k, v.length]))
	});
