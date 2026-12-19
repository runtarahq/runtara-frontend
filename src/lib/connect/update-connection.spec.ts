import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError, core } from '#lib/api/client.js';
import type {
	ConnectionDetail,
	ConnectionEditProjection,
	ConnectionType,
	SealOffer
} from '#lib/api/types.js';
import {
	buildUpdate,
	editFields,
	fieldOfError,
	initialValues,
	isConflict,
	missingFields,
	saveUpdate,
	settingsOf,
	type EditDraft
} from './update-connection';

// The http_basic and s3_compatible types as the server describes them.
const BASIC: ConnectionType = {
	integrationId: 'http_basic',
	displayName: 'HTTP Basic Auth',
	formDefinition: {
		fields: {
			username: {
				type: 'string',
				label: 'Username',
				required: true,
				order: 0,
				access: 'read_write'
			},
			password: {
				type: 'string',
				label: 'Password',
				required: true,
				order: 1,
				secret: true,
				access: 'write',
				control: { kind: 'password' }
			},
			base_url: {
				type: 'string',
				label: 'Base URL',
				required: true,
				order: 2,
				access: 'read_write'
			},
			port: { type: 'number', label: 'Port', order: 3, access: 'read_write' },
			hosts: { type: 'array', label: 'Hosts', order: 4, access: 'read_write' },
			verify: { type: 'boolean', label: 'Verify TLS', order: 5, access: 'read_write' },
			token: { type: 'string', label: 'Token', order: 6, secret: true, access: 'write' },
			account: { type: 'string', label: 'Account', order: 7, access: 'read' }
		}
	},
	sealedFields: ['password', 'token'],
	trimmedFields: ['token']
};

const PROJECTION: ConnectionEditProjection = {
	values: {
		username: 'runtara',
		base_url: 'https://mail.example',
		port: 8026,
		hosts: ['a.example', 'b.example'],
		verify: true,
		account: 'acme'
	},
	secretState: {
		password: { configured: true, clearable: false },
		token: { configured: true, clearable: true }
	},
	version: '2026-12-17T17:40:55.003721+00:00'
};

function draft(over: Partial<EditDraft> = {}): EditDraft {
	const fields = editFields(BASIC);
	const original = initialValues(fields, PROJECTION);
	return {
		version: PROJECTION.version,
		title: 'Demo mailbox',
		originalTitle: 'Demo mailbox',
		fields,
		original,
		values: { ...original },
		secrets: {},
		clearing: [],
		secretState: PROJECTION.secretState,
		...over
	};
}

const offer = (notAfter: number | null = null) => ({
	connectionId: 'c1',
	fields: { password: 'password', token: 'token' },
	notAfter,
	offer: {
		public_key: 'pk',
		kid: 'k',
		keyset: 'ks',
		item: 'i',
		field: 'f',
		policy: {}
	} as SealOffer
});

const saved: ConnectionDetail = {
	id: 'c1',
	title: 'Demo mailbox',
	status: 'ACTIVE',
	updatedAt: 'later'
};

describe('editFields', () => {
	it('treats sealed and write-only fields as secrets, read fields as shown only', () => {
		const kinds = Object.fromEntries(editFields(BASIC).map((f) => [f.name, [f.kind, f.control]]));
		expect(kinds).toEqual({
			username: ['value', 'text'],
			password: ['secret', 'password'],
			base_url: ['value', 'text'],
			port: ['value', 'number'],
			hosts: ['value', 'textarea'],
			verify: ['value', 'checkbox'],
			token: ['secret', 'password'],
			account: ['shown', 'text']
		});
	});

	it('prefills what is not secret, and never a secret', () => {
		expect(initialValues(editFields(BASIC), PROJECTION)).toEqual({
			username: 'runtara',
			base_url: 'https://mail.example',
			port: '8026',
			hosts: 'a.example\nb.example',
			verify: true,
			account: 'acme'
		});
	});
});

describe('buildUpdate: the request shape', () => {
	it('sends nothing but the version when nothing changed', () => {
		const b = buildUpdate(draft());
		expect(b.changes).toBe(false);
		expect(b.request).toEqual({ version: PROJECTION.version });
	});

	it('puts only $entered markers under write, never a secret’s value', () => {
		const b = buildUpdate(draft({ secrets: { password: 'new-pass' } }));
		expect(b.request).toEqual({
			version: PROJECTION.version,
			connectionParameterPatch: { write: { password: { $entered: true } } }
		});
		expect(JSON.stringify(b.request)).not.toContain('new-pass');
		expect(b.request.sealedSecrets).toBeUndefined();
		expect(b.toSeal).toEqual(['password']);
	});

	it('leaves untouched and blank secrets out: they keep their value', () => {
		const b = buildUpdate(draft({ secrets: { password: '', token: '   ' } }));
		expect(b.request.connectionParameterPatch).toBeUndefined();
		expect(b.toSeal).toEqual([]);
	});

	it('sets only the values that changed, typed as the connection stores them', () => {
		const d = draft();
		d.values = {
			...d.values,
			base_url: ' https://mail2.example ',
			port: '9000',
			hosts: 'a.example\n\nc.example',
			verify: false
		};
		expect(buildUpdate(d).request.connectionParameterPatch).toEqual({
			set: {
				base_url: 'https://mail2.example',
				port: 9000,
				hosts: ['a.example', 'c.example'],
				verify: false
			}
		});
	});

	it('clears only a secret the person cleared, and only when it is clearable', () => {
		expect(
			buildUpdate(draft({ clearing: ['token', 'password'] })).request.connectionParameterPatch
		).toEqual({ clear: ['token'] });
	});

	it('renames when the name changed', () => {
		expect(buildUpdate(draft({ title: ' Mailbox ' })).request).toEqual({
			version: PROJECTION.version,
			title: 'Mailbox'
		});
	});
});

describe('missingFields', () => {
	it('accepts a required secret that is already set, and flags one being cleared', () => {
		expect(missingFields(draft())).toEqual([]);
		const d = draft({ clearing: ['password'] });
		expect(missingFields(d)).toEqual(['password']);
		d.values = { ...d.values, username: '' };
		expect(missingFields(d)).toEqual(['username', 'password']);
	});
});

describe('saveUpdate: offer, seal, save', () => {
	afterEach(() => vi.restoreAllMocks());

	it('asks for the offer, seals, then saves the same request with sealedSecrets', async () => {
		const order: string[] = [];
		const offerSpy = vi.spyOn(core, 'connectionUpdateOffer').mockImplementation(() => {
			order.push('offer');
			return Promise.resolve(offer());
		});
		const putSpy = vi.spyOn(core, 'updateConnection').mockImplementation(() => {
			order.push('save');
			return Promise.resolve({ connection: saved, success: true });
		});
		const seal = vi.fn((_o: SealOffer, secrets: Record<string, string>) => {
			order.push('seal');
			return Promise.resolve({ sealed: Object.keys(secrets) });
		});
		const built = buildUpdate(draft({ secrets: { password: 'p', token: ' t ' } }));

		const out = await saveUpdate('c1', built, (n) => ({ password: 'p', token: 't' })[n]!, {
			seal
		});

		expect(out).toEqual(saved);
		expect(order).toEqual(['offer', 'seal', 'save']);
		const offerReq = offerSpy.mock.calls[0][1];
		expect(offerReq.sealedSecrets).toBeUndefined();
		expect(seal).toHaveBeenCalledWith(offer().offer, { password: 'p', token: 't' });
		const putReq = putSpy.mock.calls[0][1];
		expect(putReq).toEqual({ ...offerReq, sealedSecrets: { sealed: ['password', 'token'] } });
	});

	it('saves without an offer when no secret is entered', async () => {
		const offerSpy = vi.spyOn(core, 'connectionUpdateOffer');
		const putSpy = vi
			.spyOn(core, 'updateConnection')
			.mockResolvedValue({ connection: saved, success: true });
		const built = buildUpdate(draft({ title: 'Renamed' }));
		await saveUpdate('c1', built, () => '');
		expect(offerSpy).not.toHaveBeenCalled();
		expect(putSpy.mock.calls[0][1]).toEqual({ version: PROJECTION.version, title: 'Renamed' });
		expect(putSpy.mock.calls[0][1].sealedSecrets).toBeUndefined();
	});

	it('asks for a fresh offer when the first has already expired', async () => {
		const now = 1_800_000_000_000;
		const offerSpy = vi
			.spyOn(core, 'connectionUpdateOffer')
			.mockResolvedValueOnce(offer(now / 1000 - 1))
			.mockResolvedValueOnce(offer(now / 1000 + 600));
		vi.spyOn(core, 'updateConnection').mockResolvedValue({ connection: saved, success: true });
		await saveUpdate('c1', buildUpdate(draft({ secrets: { password: 'p' } })), () => 'p', {
			now: () => now,
			seal: () => Promise.resolve({ s: 1 })
		});
		expect(offerSpy).toHaveBeenCalledTimes(2);
	});

	it('starts over once when the save says the offer expired', async () => {
		const offerSpy = vi.spyOn(core, 'connectionUpdateOffer').mockResolvedValue(offer());
		const putSpy = vi
			.spyOn(core, 'updateConnection')
			.mockRejectedValueOnce(new ApiRequestError(400, 'offer_expired', 'The seal offer expired'))
			.mockResolvedValueOnce({ connection: saved, success: true });
		const seal = vi.fn(() => Promise.resolve({ s: 1 }));
		await saveUpdate('c1', buildUpdate(draft({ secrets: { password: 'p' } })), () => 'p', {
			seal
		});
		expect(offerSpy).toHaveBeenCalledTimes(2);
		expect(seal).toHaveBeenCalledTimes(2);
		expect(putSpy).toHaveBeenCalledTimes(2);
	});

	it('passes a version conflict through untouched', async () => {
		vi.spyOn(core, 'connectionUpdateOffer').mockResolvedValue(offer());
		vi.spyOn(core, 'updateConnection').mockRejectedValue(
			new ApiRequestError(409, 'conflict', 'Connection changed since it was opened')
		);
		const err = await saveUpdate(
			'c1',
			buildUpdate(draft({ secrets: { password: 'p' } })),
			() => 'p',
			{ seal: () => Promise.resolve({}) }
		).catch((e: unknown) => e);
		expect(isConflict(err)).toBe(true);
	});
});

describe('fieldOfError', () => {
	it('finds the field a validation message names, by name or label', () => {
		const fields = editFields(BASIC);
		expect(fieldOfError('base_url must be https', fields)).toBe('base_url');
		expect(fieldOfError('Base URL is not valid', fields)).toBe('base_url');
		expect(fieldOfError('Something else went wrong', fields)).toBeNull();
	});
});

describe('settingsOf (SYN-981)', () => {
	it('lists the settings in order, secrets only as Set or Not set', () => {
		const lines = settingsOf(editFields(BASIC), {
			...PROJECTION,
			secretState: { ...PROJECTION.secretState, token: { configured: false, clearable: true } }
		});
		expect(lines.map((l) => [l.label, l.value, l.secret])).toEqual([
			['Username', 'runtara', false],
			['Password', 'Set', true],
			['Base URL', 'https://mail.example', false],
			['Port', '8026', false],
			['Hosts', 'a.example, b.example', false],
			['Verify TLS', 'Yes', false],
			['Token', 'Not set', true],
			['Account', 'acme', false]
		]);
	});

	it('leaves out empty values and never carries a secret value', () => {
		const lines = settingsOf(editFields(BASIC), {
			values: { base_url: 'https://httpbin.org', password: 'leaked?' },
			secretState: { password: { configured: true, clearable: false } },
			version: 'v'
		});
		expect(lines.map((l) => l.name)).toEqual(['password', 'base_url', 'verify', 'token']);
		expect(lines.find((l) => l.name === 'password')?.value).toBe('Set');
		expect(JSON.stringify(lines)).not.toContain('leaked?');
	});
});
