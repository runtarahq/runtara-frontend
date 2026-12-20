import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../../routes/layout.css';
import { management } from '#lib/api/client.js';
import type { ApiKey } from '#lib/api/types.js';
import ApiKeysSection from './ApiKeysSection.svelte';

function makeKey(over: Partial<ApiKey> = {}): ApiKey {
	return {
		id: 'k1',
		org_id: 't1',
		name: 'Claude Desktop MCP',
		key_prefix: 'rnt_live_8a4c',
		created_at: '2026-12-01T00:00:00Z',
		last_used_at: '2026-12-19T23:40:00Z',
		scope: 'full',
		expires_at: null,
		is_revoked: false,
		...over
	};
}

describe('ApiKeysSection (F4)', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('renders scope & expiry subtitles and opens the MCP config snippet modal', async () => {
		const future = new Date(Date.now() + 26 * 24 * 60 * 60 * 1000).toISOString();
		const past = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
		vi.spyOn(management, 'apiKeys').mockResolvedValue([
			makeKey({
				id: 'k1',
				name: 'Claude Desktop MCP',
				scope: JSON.stringify([
					'workflow:read',
					'workflow:create',
					'workflow:update',
					'connection:read',
					'invocation_history:read'
				]),
				expires_at: future
			}),
			makeKey({
				id: 'k2',
				name: 'Expired Runner',
				scope: 'read_only',
				expires_at: past
			}),
			makeKey({
				id: 'k3',
				name: 'Legacy Unknown',
				scope: 'mystery_scope',
				expires_at: null
			})
		]);

		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText }
		});

		const screen = await render(ApiKeysSection, {
			admin: true,
			mcpAddress: 'http://localhost:7001/mcp'
		});

		await expect
			.element(screen.getByText('Scope each key to only what it needs.', { exact: false }))
			.toBeVisible();
		const rows = screen.getByTestId('api-key');
		await expect.poll(() => rows.elements().length).toBe(3);

		await expect
			.element(rows.nth(0).getByTestId('api-key-scope'))
			.toHaveTextContent('Authoring (no deploy) · read, draft, dry-run');
		await expect
			.element(rows.nth(0).getByTestId('api-key-expiry'))
			.toMatchTextContent(/expires in \d+ days/);

		await expect
			.element(rows.nth(1).getByTestId('api-key-scope'))
			.toHaveTextContent('Read-only · inspect only');
		await expect.element(rows.nth(1).getByTestId('api-key-expiry')).toHaveTextContent('expired');

		await expect
			.element(rows.nth(2).getByTestId('api-key-scope'))
			.toHaveTextContent('Unknown scope (mystery_scope)');

		await rows.nth(0).getByTestId('open-mcp-config').click();
		await expect.element(screen.getByTestId('mcp-config-snippet')).toBeVisible();
		expect(screen.getByTestId('mcp-config-snippet').element().textContent).toContain(
			'http://localhost:7001/mcp'
		);
		await screen.getByTestId('copy-modal-mcp-config').click();
		expect(writeText).toHaveBeenCalledTimes(1);
		expect(writeText.mock.calls[0][0]).toContain('"mcpServers"');
		await screen.unmount();
	});

	it('creates keys with Authoring preset + 30 days expiry and supports copying MCP config', async () => {
		vi.spyOn(management, 'apiKeys').mockResolvedValue([]);
		const createSpy = vi.spyOn(management, 'createApiKey').mockResolvedValue({
			...makeKey({ id: 'k_new', name: 'Cursor MCP' }),
			key: 'rnt_live_secret_xyz'
		});
		const writeText = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText }
		});

		const screen = await render(ApiKeysSection, {
			admin: true,
			mcpAddress: 'http://localhost:7001/mcp'
		});

		await screen.getByTestId('key-name').fill('Cursor MCP');
		await screen.getByTestId('key-scope').selectOptions('authoring');
		await screen.getByTestId('key-expiry').selectOptions('30d');
		await screen.getByTestId('make-key').click();

		await expect.poll(() => createSpy.mock.calls.length).toBe(1);
		const payload = createSpy.mock.calls[0][0] as {
			name: string;
			scope: string[];
			expires_at: string;
		};
		expect(payload.name).toBe('Cursor MCP');
		expect(payload.scope).toEqual([
			'workflow:read',
			'workflow:create',
			'workflow:update',
			'connection:read',
			'invocation_history:read'
		]);
		expect(Date.parse(payload.expires_at)).toBeGreaterThan(Date.now() + 25 * 24 * 60 * 60 * 1000);

		await screen.getByTestId('copy-mcp-config').click();
		expect(writeText).toHaveBeenCalledTimes(1);
		const copiedJson = JSON.parse(writeText.mock.calls[0][0] as string) as {
			mcpServers: { runtara: { headers: { Authorization: string } } };
		};
		expect(copiedJson.mcpServers.runtara.headers.Authorization).toBe('Bearer rnt_live_secret_xyz');
		await screen.unmount();
	});

	it('supports Restricted custom permission checkboxes and Read-only preset', async () => {
		vi.spyOn(management, 'apiKeys').mockResolvedValue([]);
		const createSpy = vi.spyOn(management, 'createApiKey').mockResolvedValue({
			...makeKey({ id: 'k_custom', name: 'Custom' }),
			key: 'rnt_live_custom'
		});

		const screen = await render(ApiKeysSection, { admin: true });
		await screen.getByTestId('key-name').fill('Custom Agent');
		await screen.getByTestId('key-scope').selectOptions('custom');
		await expect.element(screen.getByTestId('key-custom-permissions')).toBeVisible();

		await screen.getByTestId('perm-workflow:execute').click();
		await screen.getByTestId('make-key').click();

		await expect.poll(() => createSpy.mock.calls.length).toBe(1);
		expect(createSpy.mock.calls[0][0]).toMatchObject({
			name: 'Custom Agent',
			expires_at: null
		});
		const sentScope = (createSpy.mock.calls[0][0] as { scope: string[] }).scope;
		expect(sentScope).toContain('workflow:execute');
		expect(sentScope).toContain('workflow:read');
		await screen.unmount();
	});
});
