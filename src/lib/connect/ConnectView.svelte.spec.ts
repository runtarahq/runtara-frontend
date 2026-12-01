import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { core, live as liveApi } from '#lib/api/client.js';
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
			tenant_slug: 'acme',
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
				screen.getByText('No app like that. Try "Another API" for any HTTP API that takes a key.')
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
});
