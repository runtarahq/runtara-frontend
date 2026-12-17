import '../../routes/layout.css';
import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ApiRequestError, core } from '#lib/api/client.js';
import type { ConnectionDetail, ConnectionType, SealOffer } from '#lib/api/types.js';
import EditConnectionDialog from './EditConnectionDialog.svelte';
import { installSealer } from './seal';

const TYPE: ConnectionType = {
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
				access: 'write'
			},
			base_url: {
				type: 'string',
				label: 'Base URL',
				required: true,
				order: 2,
				access: 'read_write'
			}
		}
	},
	sealedFields: ['password'],
	trimmedFields: []
};

function detail(version = 'v1', status = 'ACTIVE'): ConnectionDetail {
	return {
		id: 'cn_1',
		title: 'Demo mailbox',
		integrationId: 'http_basic',
		status: status as ConnectionDetail['status'],
		updatedAt: version,
		editProjection: {
			values: { username: 'runtara', base_url: 'https://mail.example' },
			secretState: { password: { configured: true, clearable: false } },
			version
		}
	};
}

const OFFER = {
	connectionId: 'cn_1',
	fields: { password: 'password' },
	notAfter: null,
	offer: {
		public_key: 'pk',
		kid: 'k',
		keyset: 'ks',
		item: 'i',
		field: 'f',
		policy: {}
	} as SealOffer
};

describe('EditConnectionDialog', () => {
	let sealed: Record<string, string>[];

	beforeEach(() => {
		vi.restoreAllMocks();
		sealed = [];
		installSealer((_offer, secrets) => {
			sealed.push(secrets);
			return Promise.resolve({ sealed: 'blob' });
		});
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [TYPE],
			count: 1,
			success: true
		});
	});

	afterEach(() => vi.restoreAllMocks());

	it('replaces a key in place: Set · Replace, then offer, seal and save the same request', async () => {
		vi.spyOn(core, 'connection').mockResolvedValue({ connection: detail(), success: true });
		const offerSpy = vi.spyOn(core, 'connectionUpdateOffer').mockResolvedValue(OFFER);
		const putSpy = vi
			.spyOn(core, 'updateConnection')
			.mockResolvedValue({ connection: detail('v2'), success: true });
		const onsaved = vi.fn();
		await render(EditConnectionDialog, { open: true, connectionId: 'cn_1', onsaved });

		// Settings are prefilled; the secret shows only that it is set.
		await expect.element(page.getByLabelText('Username')).toHaveValue('runtara');
		await expect.element(page.getByTestId('secret-set')).toBeVisible();
		expect(page.getByTestId('secret-set').element().textContent).toMatch(/Set\s*Replace/);
		await expect.element(page.getByTestId('secret-password')).not.toBeInTheDocument();

		await page.getByTestId('replace-password').click();
		await page.getByTestId('secret-password').fill('new-secret');
		await page.getByTestId('edit-save').click();

		await vi.waitFor(() => expect(putSpy).toHaveBeenCalledTimes(1));
		const offerReq = offerSpy.mock.calls[0][1];
		expect(offerSpy.mock.calls[0][0]).toBe('cn_1');
		expect(offerReq).toEqual({
			version: 'v1',
			connectionParameterPatch: { write: { password: { $entered: true } } }
		});
		expect(sealed).toEqual([{ password: 'new-secret' }]);
		expect(putSpy.mock.calls[0][0]).toBe('cn_1');
		expect(putSpy.mock.calls[0][1]).toEqual({ ...offerReq, sealedSecrets: { sealed: 'blob' } });
		expect(JSON.stringify(putSpy.mock.calls[0][1])).not.toContain('new-secret');
		expect(offerSpy.mock.invocationCallOrder[0]).toBeLessThan(putSpy.mock.invocationCallOrder[0]);
		await vi.waitFor(() => expect(onsaved).toHaveBeenCalled());
	});

	it('keeps an untouched secret: a settings change sends no offer and no secret', async () => {
		vi.spyOn(core, 'connection').mockResolvedValue({ connection: detail(), success: true });
		const offerSpy = vi.spyOn(core, 'connectionUpdateOffer');
		const putSpy = vi
			.spyOn(core, 'updateConnection')
			.mockResolvedValue({ connection: detail('v2'), success: true });
		await render(EditConnectionDialog, { open: true, connectionId: 'cn_1' });

		await page.getByLabelText('Base URL').fill('https://mail2.example');
		await page.getByTestId('edit-save').click();

		await vi.waitFor(() => expect(putSpy).toHaveBeenCalledTimes(1));
		expect(offerSpy).not.toHaveBeenCalled();
		expect(putSpy.mock.calls[0][1]).toEqual({
			version: 'v1',
			connectionParameterPatch: { set: { base_url: 'https://mail2.example' } }
		});
	});

	it('on a version conflict, reloads what was saved and asks for the key again', async () => {
		const load = vi
			.spyOn(core, 'connection')
			.mockResolvedValueOnce({ connection: detail('v1'), success: true })
			.mockResolvedValueOnce({ connection: detail('v2'), success: true });
		vi.spyOn(core, 'connectionUpdateOffer').mockResolvedValue(OFFER);
		const putSpy = vi
			.spyOn(core, 'updateConnection')
			.mockRejectedValueOnce(
				new ApiRequestError(409, 'conflict', 'Connection changed since it was opened')
			)
			.mockResolvedValueOnce({ connection: detail('v3'), success: true });
		await render(EditConnectionDialog, { open: true, connectionId: 'cn_1' });

		await page.getByTestId('replace-password').click();
		await page.getByTestId('secret-password').fill('first-try');
		await page.getByTestId('edit-save').click();

		await expect.element(page.getByTestId('edit-conflict')).toBeVisible();
		expect(load).toHaveBeenCalledTimes(2);
		// The sealed value is not reused, and the typed one is gone.
		await expect.element(page.getByTestId('secret-password')).not.toBeInTheDocument();

		await page.getByTestId('replace-password').click();
		await page.getByTestId('secret-password').fill('second-try');
		await page.getByTestId('edit-save').click();
		await vi.waitFor(() => expect(putSpy).toHaveBeenCalledTimes(2));
		expect(putSpy.mock.calls[1][1].version).toBe('v2');
		expect(sealed.at(-1)).toEqual({ password: 'second-try' });
	});

	it('shows a validation error on the field it names', async () => {
		vi.spyOn(core, 'connection').mockResolvedValue({ connection: detail(), success: true });
		// The server says 422 when the stored settings break its policy (as a real one does).
		vi.spyOn(core, 'updateConnection').mockRejectedValue(
			new ApiRequestError(422, 'invalid_parameter', 'base_url must use https')
		);
		await render(EditConnectionDialog, { open: true, connectionId: 'cn_1' });
		await page.getByLabelText('Base URL').fill('http://insecure.example');
		await page.getByTestId('edit-save').click();
		await expect
			.element(page.getByTestId('edit-field-error'))
			.toHaveTextContent('base_url must use https');
	});

	it('on Reconnect, opens the secrets ready for the new key', async () => {
		vi.spyOn(core, 'connection').mockResolvedValue({
			connection: detail('v1', 'INVALID_CREDENTIALS'),
			success: true
		});
		await render(EditConnectionDialog, { open: true, connectionId: 'cn_1', reconnect: true });
		await expect.element(page.getByTestId('secret-password')).toBeVisible();
		await expect.element(page.getByText('Reconnect Demo mailbox')).toBeVisible();
	});
});
