import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ApiRequestError, core, live as liveApi } from '#lib/api/client.js';
import type { ConnectionType, Dimension, Space } from '#lib/api/types.js';
import { reloadSpaces } from '#lib/app/app.svelte.js';
import { session } from '#lib/app/session.svelte.js';
import { createLiveClient } from '#lib/live/live.js';
import { installLiveClient } from '#lib/live/use-live.svelte.js';
import ConnectView from './ConnectView.svelte';

const mockGoto = vi.fn<(...args: unknown[]) => Promise<void>>().mockResolvedValue(undefined);
const mockPageUrl = {
	current: new URL('http://localhost/connect?app=stripe&space=sp_fin&return=%2Fnew%3Fstart%3Dst_1'),
	getUrl: null as (() => URL) | null
};

vi.mock('$app/navigation', () => ({
	goto: (...args: unknown[]) => mockGoto(...args)
}));

vi.mock('$app/state', () => ({
	page: {
		get url() {
			return mockPageUrl.getUrl ? mockPageUrl.getUrl() : mockPageUrl.current;
		},
		params: {}
	}
}));

const DIMENSIONS: Dimension[] = [
	{
		id: 'dim_fn',
		key: 'function',
		name: 'Function',
		noun: 'function',
		noneLabel: 'No function',
		position: 0
	},
	{
		id: 'dim_reg',
		key: 'region',
		name: 'Region',
		noun: 'region',
		noneLabel: 'No region',
		position: 1
	}
];

const SPACES: Space[] = [
	{
		id: 'sp_top',
		name: 'Acme',
		slug: 'acme',
		parentId: null,
		dimensionId: null,
		path: [],
		icon: null,
		createdAt: '2026-01-01T00:00:00Z'
	},
	{
		id: 'sp_fin',
		name: 'Finance',
		slug: 'finance',
		parentId: 'sp_top',
		dimensionId: 'dim_fn',
		path: [{ id: 'sp_top', name: 'Acme', slug: 'acme' }],
		icon: null,
		createdAt: '2026-01-01T00:00:00Z'
	},
	{
		id: 'sp_emea',
		name: 'EMEA',
		slug: 'emea',
		parentId: 'sp_top',
		dimensionId: 'dim_reg',
		path: [{ id: 'sp_top', name: 'Acme', slug: 'acme' }],
		icon: null,
		createdAt: '2026-01-01T00:00:00Z'
	}
];

const STRIPE: ConnectionType = {
	integrationId: 'stripe',
	displayName: 'Stripe',
	category: 'Payments',
	description: 'Payments API',
	formDefinition: {
		fields: {
			apiKey: { label: 'API key', required: true, secret: false, placeholder: 'rk_test_...' }
		}
	}
};

describe('ConnectView (M2)', () => {
	let liveClient: ReturnType<typeof createLiveClient>;

	beforeEach(async () => {
		vi.restoreAllMocks();
		mockGoto.mockClear();
		mockGoto.mockResolvedValue(undefined);
		mockPageUrl.getUrl = null;
		mockPageUrl.current = new URL(
			'http://localhost/connect?app=stripe&space=sp_fin&return=%2Fnew%3Fstart%3Dst_1'
		);
		session.me = {
			org_id: 'org_acme',
			user_id: 'u1',
			email: 'ada@acme.example',
			name: 'Ada',
			role: 'owner',
			scope: 'all',
			permissions: {}
		};
		vi.spyOn(core, 'spaces').mockResolvedValue({
			data: { spaces: SPACES, dimensions: DIMENSIONS },
			cursor: '1'
		});
		await reloadSpaces();
		vi.spyOn(liveApi, 'setTopics').mockResolvedValue({
			data: { topics: [], cursor: '1' },
			cursor: '1'
		});
		liveClient = createLiveClient({ fetch: () => new Promise(() => {}) });
		installLiveClient(liveClient);
	});

	afterEach(() => {
		liveClient.stop();
	});

	it('renders required attributes/indicators, Back to workflow link, and navigates to safe ?return= after connecting', async () => {
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 1000,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		vi.spyOn(core, 'createConnection').mockResolvedValue({
			connectionId: 'cn_new',
			message: 'ok',
			success: true
		});

		const screen = await render(ConnectView);
		await expect
			.element(screen.getByTestId('back-return'))
			.toHaveAttribute('href', '/new?start=st_1');
		await expect
			.element(screen.getByTestId('connection-title'))
			.toHaveAttribute('aria-required', 'true');
		await expect
			.element(screen.getByTestId('field-apiKey'))
			.toHaveAttribute('aria-required', 'true');

		await screen.getByTestId('field-apiKey').fill('rk_test_123');
		await screen.getByTestId('save-connection').click();
		await expect.poll(() => mockGoto.mock.calls.length).toBe(1);
		expect(mockGoto).toHaveBeenCalledWith('/new?start=st_1');
		await screen.unmount();
	});

	it('renders integration picker when ?app= is omitted, filters apps, and switches to/from form', async () => {
		const urlBox = $state({ current: new URL('http://localhost/connect?space=sp_fin') });
		mockPageUrl.getUrl = () => urlBox.current;
		mockGoto.mockImplementation((u) => {
			if (u instanceof URL) urlBox.current = u;
			return Promise.resolve();
		});
		const hubspot: ConnectionType = {
			integrationId: 'hubspot',
			displayName: 'HubSpot',
			category: 'CRM',
			description: 'CRM contacts and deals',
			formDefinition: {
				fields: {
					token: { label: 'Private app token', required: true, secret: true }
				}
			}
		};
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE, hubspot],
			count: 2,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [
					{
						id: 'cn_existing',
						title: 'Stripe EU',
						app: 'Stripe',
						spaceId: 'sp_fin',
						spacePath: 'Finance',
						tags: [],
						shares: [],
						owner: null,
						usedBy: 1,
						credentials: 'API key',
						health: { tone: 'ok', text: 'Healthy' },
						needsAttention: false,
						status: 'ACTIVE',
						validUntil: null
					}
				],
				number: 0,
				size: 1000,
				totalElements: 1,
				totalPages: 1,
				first: true,
				last: true,
				numberOfElements: 1
			},
			cursor: '1'
		});

		const screen = await render(ConnectView);
		await expect.element(screen.getByRole('heading', { name: 'Connect an app' })).toBeVisible();
		await expect.element(screen.getByTestId('app-picker')).toBeVisible();
		await expect.element(screen.getByText('APPS · 2')).toBeVisible();
		await expect.element(screen.getByText('1 already connected')).toBeVisible();

		const search = screen.getByTestId('app-search');
		await search.fill('hub');
		expect(screen.container.querySelectorAll('[data-testid="app"]')).toHaveLength(1);
		await expect.element(screen.getByText('HubSpot')).toBeVisible();

		await search.fill('zzz-none');
		await expect
			.element(
				screen.getByText(
					'No app like that. Try "HTTP API Key" or "HTTP Bearer Token" for any HTTP API that takes a key.'
				)
			)
			.toBeVisible();

		await search.fill('');
		await screen.getByTestId('app').first().click();
		expect(urlBox.current.searchParams.get('app')).toBe('stripe');
		await expect.element(screen.getByRole('heading', { name: 'Connect Stripe' })).toBeVisible();

		await screen.getByTestId('change-app').click();
		expect(urlBox.current.searchParams.has('app')).toBe(false);
		await expect.element(screen.getByRole('heading', { name: 'Connect an app' })).toBeVisible();
		await screen.unmount();
	});

	it('rejects unsafe ?return=//evil.com and navigates to /connections/:id on submit', async () => {
		mockPageUrl.current = new URL(
			'http://localhost/connect?app=stripe&space=sp_fin&return=//evil.com'
		);
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 1000,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		vi.spyOn(core, 'createConnection').mockResolvedValue({
			connectionId: 'cn_new',
			message: 'ok',
			success: true
		});

		const screen = await render(ConnectView);
		await expect.element(screen.getByTestId('connection-title')).toBeVisible();
		await expect.element(screen.getByTestId('back-return')).not.toBeInTheDocument();

		await screen.getByTestId('field-apiKey').fill('rk_test_123');
		await screen.getByTestId('save-connection').click();
		await expect.poll(() => mockGoto.mock.calls.length).toBe(1);
		expect(mockGoto).toHaveBeenCalledWith('/connections/cn_new');
		await screen.unmount();
	});

	it('shows text-failed-text alert and re-enables save button when secret sealing fails', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=secret-app&space=sp_fin');
		const secretApp: ConnectionType = {
			integrationId: 'secret-app',
			displayName: 'Secret App',
			category: 'API',
			description: 'Sealed token API',
			formDefinition: {
				fields: {
					token: { label: 'API token', required: true, secret: true }
				}
			}
		};
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [secretApp],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 1000,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		vi.spyOn(core, 'connectionOffer').mockResolvedValue({
			connectionId: 'cn_sec_1',
			offer: {
				kid: 'k1',
				keyset: 'ks1',
				item: 'cn_sec_1',
				field: 'token',
				public_key: 'invalid-base64',
				policy: {}
			},
			fields: { token: 'token' }
		});
		const createSpy = vi.spyOn(core, 'createConnection');

		const screen = await render(ConnectView);
		await screen.getByTestId('field-token').fill('super-secret-token');
		const saveBtn = screen.getByTestId('save-connection');
		await saveBtn.click();

		const alert = screen.getByRole('alert');
		await expect.element(alert).toBeVisible();
		await expect.element(alert).toHaveTextContent('The connection could not be saved.');
		expect(alert.element().classList.contains('text-failed-text')).toBe(true);
		await expect.element(saveBtn).toBeEnabled();
		expect(createSpy).not.toHaveBeenCalled();
		expect(mockGoto).not.toHaveBeenCalled();
		await screen.unmount();
	});

	it('falls back to top-level space when ?space= names a Region space or unknown space ID', async () => {
		const urlBox = $state({
			current: new URL('http://localhost/connect?app=stripe&space=sp_emea')
		});
		mockPageUrl.getUrl = () => urlBox.current;

		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 1000,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const createSpy = vi.spyOn(core, 'createConnection').mockResolvedValue({
			connectionId: 'cn_region_fallback',
			message: 'ok',
			success: true
		});

		const screen = await render(ConnectView);
		const selectEl = screen.getByTestId('connection-space').element() as HTMLSelectElement;
		await expect.poll(() => selectEl.value).toBe('sp_top');
		expect(selectEl.selectedIndex).toBe(0);

		// Unknown space ID also falls back cleanly to top-level space
		urlBox.current = new URL('http://localhost/connect?app=stripe&space=sp_unknown_999');
		await expect.poll(() => selectEl.value).toBe('sp_top');
		expect(selectEl.selectedIndex).toBe(0);

		await screen.getByTestId('field-apiKey').fill('rk_test_123');
		await screen.getByTestId('save-connection').click();
		await expect.poll(() => createSpy.mock.calls.length).toBe(1);
		expect(createSpy.mock.calls[0]?.[0]).toMatchObject({ spaceId: 'sp_top' });
		await screen.unmount();
	});

	it('scans SFTP host keys, trusts fingerprint into host_keys, and switches auth_method fields', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=sftp&space=sp_fin');
		const sftpType: ConnectionType = {
			integrationId: 'sftp',
			displayName: 'SFTP',
			category: 'Files',
			description: 'SSH File Transfer Protocol',
			sealedFields: ['private_key', 'password'],
			formDefinition: {
				fields: {
					host: { type: 'string', label: 'Host', required: true, order: 1 },
					port: { type: 'number', label: 'Port', default: 22, order: 2 },
					username: { type: 'string', label: 'Username', required: true, order: 3 },
					host_keys: { type: 'array', label: 'Pinned Host Keys', required: true, order: 4 },
					auth_method: {
						type: 'string',
						label: 'Auth Method',
						default: 'private_key',
						required: true,
						order: 5,
						control: {
							kind: 'select',
							options: [
								{ value: 'private_key', label: 'Private Key' },
								{ value: 'password', label: 'Password' }
							]
						}
					},
					private_key: {
						type: 'string',
						label: 'Private Key',
						secret: true,
						order: 6,
						control: { kind: 'secret_textarea' },
						conditions: {
							visible: { op: 'eq', field: 'auth_method', value: 'private_key' },
							required: { op: 'eq', field: 'auth_method', value: 'private_key' }
						}
					},
					password: {
						type: 'string',
						label: 'Password',
						secret: true,
						order: 7,
						control: { kind: 'password' },
						conditions: {
							visible: { op: 'eq', field: 'auth_method', value: 'password' },
							required: { op: 'eq', field: 'auth_method', value: 'password' }
						}
					}
				}
			}
		};
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [sftpType],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const keyscanSpy = vi.spyOn(core, 'sshKeyscan').mockResolvedValue({
			host: 'sftp.partner.example',
			port: 2222,
			keys: [
				{
					algorithm: 'ssh-ed25519',
					publicKey:
						'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl',
					fingerprint: 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU'
				}
			]
		});
		const offerSpy = vi.spyOn(core, 'connectionOffer').mockResolvedValue({
			connectionId: 'cn_sftp_1',
			offer: {
				kid: 'k1',
				keyset: 'ks1',
				item: 'cn_sftp_1',
				field: 'password',
				public_key: 'invalid-base64',
				policy: {}
			},
			fields: { password: 'password' }
		});

		const screen = await render(ConnectView);
		await expect.element(screen.getByTestId('field-private_key')).toBeVisible();
		await expect.element(screen.getByTestId('field-password')).not.toBeInTheDocument();

		await screen.getByTestId('field-host').fill('sftp.partner.example');
		await screen.getByTestId('field-port').fill('2222');
		await screen.getByTestId('field-username').fill('etl');

		await screen.getByTestId('sftp-keyscan-btn').click();
		await expect.poll(() => keyscanSpy.mock.calls.length).toBe(1);
		expect(keyscanSpy).toHaveBeenCalledWith({ host: 'sftp.partner.example', port: 2222 });
		await expect.element(screen.getByTestId('sftp-keyscan-results')).toBeVisible();
		expect(screen.getByTestId('sftp-keyscan-results').element().textContent).toContain(
			'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU'
		);

		await screen.getByTestId('sftp-trust-key').click();
		const hostKeysEl = screen.getByTestId('field-host_keys').element() as HTMLTextAreaElement;
		expect(hostKeysEl.value).toContain('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5');

		// Switch auth_method to password: password field appears, private_key disappears.
		await screen.getByTestId('field-auth_method').selectOptions('password');
		await expect.element(screen.getByTestId('field-password')).toBeVisible();
		await expect.element(screen.getByTestId('field-private_key')).not.toBeInTheDocument();

		await screen.getByTestId('field-password').fill('s3cr3t!');
		await screen.getByTestId('save-connection').click();
		await expect.poll(() => offerSpy.mock.calls.length).toBe(1);
		expect(offerSpy.mock.calls[0]?.[0]).toMatchObject({
			integrationId: 'sftp',
			connectionParameters: {
				host: 'sftp.partner.example',
				port: 2222,
				username: 'etl',
				host_keys: [
					'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl'
				],
				auth_method: 'password',
				password: { $entered: true }
			}
		});
		// Inactive private_key field must NOT be sent when auth_method is password.
		expect(offerSpy.mock.calls[0]?.[0].connectionParameters).not.toHaveProperty('private_key');
		await screen.unmount();
	});

	it('filters catalog by category pills, and offers sign-in apps with a badge (SYN-982)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect');
		const oauthApp: ConnectionType = {
			integrationId: 'google_drive',
			displayName: 'Google Drive',
			category: 'Storage',
			description: 'Cloud files',
			formDefinition: { fields: {} },
			oauthConfig: {
				authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
				tokenUrl: 'https://oauth2.googleapis.com/token',
				scopes: ['drive.readonly']
			}
		};
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE, oauthApp],
			count: 2,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});

		const screen = await render(ConnectView);
		await expect.element(screen.getByTestId('app-categories')).toBeVisible();
		await expect
			.element(screen.getByTestId('app-oauth-badge'))
			.toHaveTextContent('Sign in to connect');

		await screen.getByRole('button', { name: 'Storage' }).click();
		expect(screen.container.querySelectorAll('[data-testid="app"]')).toHaveLength(1);
		await expect.element(screen.getByText('Google Drive')).toBeVisible();

		await screen.getByRole('button', { name: 'All' }).click();
		expect(screen.container.querySelectorAll('[data-testid="app"]')).toHaveLength(2);

		// A sign-in app is offered like any other.
		const cards = [...screen.container.querySelectorAll<HTMLButtonElement>('[data-testid="app"]')];
		expect(cards.every((c) => !c.disabled)).toBe(true);

		// Cancel leads back to the workspace's connections.
		await expect
			.element(screen.getByTestId('connect-cancel'))
			.toHaveAttribute('href', '/library/connections');
		await screen.unmount();
	});

	it('saves a sign-in app, then signs in to it in a popup and opens the connection (SYN-982)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=acme_oauth');
		const acme: ConnectionType = {
			integrationId: 'acme_oauth',
			displayName: 'Acme',
			summary: 'Read and write your Acme records.',
			description: 'Acme REST API with OAuth2 authorization code grant',
			formDefinition: {
				fields: {
					client_id: {
						type: 'string',
						label: 'Client ID',
						required: true,
						summary: 'From the app you registered with Acme.'
					}
				}
			},
			oauthConfig: { authUrl: 'https://acme.example/authorize' }
		};
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [acme],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const create = vi.spyOn(core, 'createConnection').mockResolvedValue({
			success: true,
			connectionId: 'cn_acme'
		} as Awaited<ReturnType<typeof core.createConnection>>);
		vi.spyOn(core, 'oauthAuthorize').mockResolvedValue({
			authorizationUrl: 'https://acme.example/authorize?state=s1',
			redirectUri: 'https://api.example/api/oauth/t1/callback'
		});
		// The popup: opened empty at the click, then sent to the app.
		const popup = { closed: false, close: vi.fn(), location: { href: 'about:blank' } };
		const open = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

		const screen = await render(ConnectView);
		await expect.element(screen.getByText('From the app you registered with Acme.')).toBeVisible();
		await screen.getByTestId('field-client_id').fill('acme-client');
		const save = screen.getByTestId('save-connection');
		await expect.element(save).toHaveTextContent('Sign in to Acme');
		await save.click();

		await expect.poll(() => popup.location.href).toBe('https://acme.example/authorize?state=s1');
		expect(open).toHaveBeenCalledTimes(1);
		expect(create).toHaveBeenCalledWith(
			expect.objectContaining({
				integrationId: 'acme_oauth',
				connectionParameters: { client_id: 'acme-client' }
			})
		);
		await expect.element(screen.getByTestId('sign-in-waiting')).toBeVisible();

		// The landing page reports the sign-in done.
		const channel = new BroadcastChannel('runtara-oauth');
		channel.postMessage({
			type: 'oauth-complete',
			flow: sessionStorage.getItem('runtara-oauth-flow'),
			success: true,
			pending: false,
			connectionId: 'cn_acme',
			error: ''
		});
		channel.close();
		await expect.poll(() => mockGoto.mock.calls.at(-1)?.[0]).toBe('/connections/cn_acme');
		await screen.unmount();
	});

	it('says what to fix when the app refuses the sign-in, and signs in again without saving twice (SYN-982)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=acme_oauth');
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [
				{
					integrationId: 'acme_oauth',
					displayName: 'Acme',
					formDefinition: { fields: {} },
					oauthConfig: {}
				}
			],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const create = vi.spyOn(core, 'createConnection').mockResolvedValue({
			success: true,
			connectionId: 'cn_acme'
		} as Awaited<ReturnType<typeof core.createConnection>>);
		vi.spyOn(core, 'oauthAuthorize').mockResolvedValue({
			authorizationUrl: 'https://acme.example/authorize?state=s1',
			redirectUri: 'https://api.example/api/oauth/t1/callback'
		});
		const popup = { closed: false, close: vi.fn(), location: { href: 'about:blank' } };
		vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);

		const screen = await render(ConnectView);
		await screen.getByTestId('save-connection').click();
		await expect.poll(() => popup.location.href).toContain('acme.example');
		const channel = new BroadcastChannel('runtara-oauth');
		channel.postMessage({
			type: 'oauth-complete',
			flow: sessionStorage.getItem('runtara-oauth-flow'),
			success: false,
			connectionId: '',
			error: 'access_denied'
		});
		channel.close();
		await expect
			.element(screen.getByTestId('sign-in-error'))
			.toHaveTextContent('Access was not given.');
		await expect
			.element(screen.getByText('https://api.example/api/oauth/t1/callback'))
			.toBeVisible();
		await expect.element(screen.getByTestId('sign-in-saved')).toBeVisible();
		await expect
			.element(screen.getByTestId('save-connection'))
			.toHaveTextContent('Sign in to Acme again');
		await screen.getByTestId('save-connection').click();
		await expect
			.poll(() => (core.oauthAuthorize as ReturnType<typeof vi.fn>).mock.calls.length)
			.toBe(2);
		expect(create).toHaveBeenCalledTimes(1);
		await screen.unmount();
	});

	it('tests a connection before it is saved, sending what Save would, and says when it must be saved first (SYN-981)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=acme_key');
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [
				{
					integrationId: 'acme_key',
					displayName: 'Acme',
					testable: true,
					testableBeforeSave: true,
					formDefinition: {
						fields: { base_url: { type: 'string', label: 'Base URL', required: true } }
					}
				}
			],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const test = vi
			.spyOn(core, 'testUnsavedConnection')
			.mockResolvedValueOnce({
				result: 'ok',
				message: 'Acme accepted the key.',
				checkedAt: '2026-12-19T10:00:00Z',
				durationMs: 90
			})
			.mockRejectedValueOnce(
				new ApiRequestError(400, 'not_testable', 'This connection cannot be tested: no.')
			);
		const create = vi.spyOn(core, 'createConnection');

		const screen = await render(ConnectView);
		await screen.getByTestId('field-base_url').fill('https://api.acme.example');
		await screen.getByTestId('test-unsaved-connection').click();
		await expect
			.element(screen.getByTestId('test-result-message'))
			.toHaveTextContent('Acme accepted the key.');
		expect(test).toHaveBeenCalledWith(
			expect.objectContaining({
				integrationId: 'acme_key',
				connectionParameters: { base_url: 'https://api.acme.example' }
			})
		);
		expect(create).not.toHaveBeenCalled();

		await screen.getByTestId('test-unsaved-connection').click();
		await expect
			.element(screen.getByTestId('test-result-error'))
			.toHaveTextContent('Acme is tested once it is saved: save it, then test it on its page.');
		await screen.unmount();
	});

	it('offers no test before saving for a type runtara tests only once it is saved (SYN-981)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?app=pg');
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [
				{
					integrationId: 'pg',
					displayName: 'PostgreSQL',
					testable: true,
					testableBeforeSave: false,
					formDefinition: {
						fields: { host: { type: 'string', label: 'Host', required: true } }
					}
				}
			],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const screen = await render(ConnectView);
		await expect.element(screen.getByTestId('field-host')).toBeVisible();
		expect(screen.container.querySelector('[data-testid="test-unsaved-connection"]')).toBeNull();
		await screen.unmount();
	});

	it('offers Back to the workflow when Connect was opened from one (SYN-982)', async () => {
		mockPageUrl.current = new URL('http://localhost/connect?return=%2Fworkflows%2Fwf_1%2Fedit');
		vi.spyOn(core, 'connectionTypes').mockResolvedValue({
			connectionTypes: [STRIPE],
			count: 1,
			success: true
		});
		vi.spyOn(core, 'connections').mockResolvedValue({
			data: {
				content: [],
				number: 0,
				size: 200,
				totalElements: 0,
				totalPages: 0,
				first: true,
				last: true,
				numberOfElements: 0
			},
			cursor: '1'
		});
		const screen = await render(ConnectView);
		const back = screen.getByTestId('connect-cancel');
		await expect.element(back).toHaveTextContent('Back');
		await expect.element(back).toHaveAttribute('href', '/workflows/wf_1/edit');
		await screen.unmount();
	});
});
