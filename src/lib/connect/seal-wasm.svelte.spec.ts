import { describe, expect, it } from 'vitest';
import { wasmSeal } from './seal-wasm';

function toBase64Url(bytes: Uint8Array): string {
	let bin = '';
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generateX25519PublicKeyBase64Url(): Promise<string> {
	const kp = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
	const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
	expect(raw).toHaveLength(32);
	return toBase64Url(raw);
}

describe('seal-wasm in the browser', () => {
	it('loads, refuses an offer that is not a real key, and never echoes the secret', async () => {
		const offer = {
			public_key: 'not-a-key',
			kid: 'k1',
			keyset: 'connections',
			item: 'new',
			field: 'secrets',
			policy: null
		};
		const err = await wasmSeal(offer, { token: 'super-secret-value' }).then(
			() => null,
			(e: unknown) => e
		);
		expect(err).not.toBeNull();
		expect(String(err)).not.toContain('super-secret-value');
	});

	it('seals secrets under a valid 32-byte X25519 key and policy into a fresh HPKE envelope without leaking plaintext', async () => {
		const publicKey = await generateX25519PublicKeyBase64Url();
		const secretValue = 'sk_live_very_secret_token_987654';
		const offer = {
			public_key: publicKey,
			kid: 'k1',
			keyset: 'connections',
			item: 'conn_1',
			field: 'secrets',
			policy: {
				rules: [
					{
						destination: { scheme: 'https', host: 'api.example.com' },
						inject: { header: { name: 'Authorization', format: 'Bearer {}' } }
					}
				]
			}
		};

		const env1 = await wasmSeal(offer, { token: secretValue });
		const env2 = await wasmSeal(offer, { token: secretValue });

		expect(env1).toMatchObject({
			v: 1,
			kid: 'k1',
			keyset: 'connections'
		});
		expect(typeof env1.enc).toBe('string');
		expect((env1.enc as string).length).toBeGreaterThan(0);
		expect(typeof env1.ct).toBe('string');
		expect((env1.ct as string).length).toBeGreaterThan(0);

		expect(env1.enc).not.toBe(env2.enc);
		expect(env1.ct).not.toBe(env2.ct);

		const serialized = JSON.stringify(env1);
		expect(serialized).not.toContain(secretValue);
		expect(serialized).not.toContain('"token"');
	});
});
