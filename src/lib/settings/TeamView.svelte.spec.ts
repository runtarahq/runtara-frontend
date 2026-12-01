import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { ApiRequestError, core, management } from '#lib/api/client.js';
import { reloadSpaces } from '#lib/app/app.svelte.js';
import { session } from '#lib/app/session.svelte.js';
import TeamView from './TeamView.svelte';

describe('TeamView (M3.2)', () => {
	beforeEach(async () => {
		vi.restoreAllMocks();
		session.me = {
			org_id: 't1',
			user_id: 'u1',
			email: 'owner@acme.example',
			name: 'Owner',
			role: 'owner',
			scope: 'full',
			permissions: {}
		};
		vi.spyOn(core, 'spaces').mockResolvedValue({
			data: {
				spaces: [
					{
						id: 'sp_top',
						name: 'Acme',
						slug: 'acme',
						parentId: null,
						dimensionId: null,
						path: [],
						icon: null,
						createdAt: '2026-11-27T00:00:00Z'
					},
					{
						id: 'sp_ops',
						name: 'Operations',
						slug: 'operations',
						parentId: 'sp_top',
						dimensionId: 'dim_fn',
						path: [],
						icon: null,
						createdAt: '2026-11-27T00:00:00Z'
					}
				],
				dimensions: [
					{
						id: 'dim_fn',
						key: 'function',
						name: 'Function',
						noun: 'team',
						noneLabel: 'No function',
						position: 0
					}
				]
			},
			cursor: '1'
		});
		await reloadSpaces();
		vi.spyOn(management, 'people').mockResolvedValue({ members: [], invitations: [] });
	});

	it('uses page-heading, "Role" label, helper text, Works in spaceId, and keeps all skipped emails', async () => {
		const inviteSpy = vi.spyOn(management, 'invite').mockResolvedValue({
			invitations: [
				{
					id: 'inv_1',
					email: 'new@acme.example',
					role: 'member',
					spaceId: 'sp_ops',
					invitedAt: '2026-11-27T00:00:00Z',
					invitedBy: 'Owner',
					expiresAt: '2026-12-04T00:00:00Z'
				}
			],
			skipped: [
				{ email: 'lena@acme.example', reason: 'member' },
				{ email: 'bad-email', reason: 'invalid' }
			]
		});

		const screen = await render(TeamView);
		const heading = screen.getByRole('heading', { name: 'Your team' });
		expect(heading.element().classList.contains('page-heading')).toBe(true);
		await expect
			.element(screen.getByText('Separate them with commas, spaces or new lines.'))
			.toBeVisible();
		await expect.element(screen.getByRole('combobox', { name: 'Role' })).toBeVisible();

		const spaceSelect = screen.getByTestId('invite-space');
		await expect.element(spaceSelect).toHaveValue('');
		await spaceSelect.selectOptions('sp_ops');

		const emails = screen.getByTestId('invite-emails');
		await emails.fill('new@acme.example, lena@acme.example, bad-email');
		await screen.getByTestId('send-invites').click();

		expect(inviteSpy).toHaveBeenCalledWith({
			emails: ['new@acme.example', 'lena@acme.example', 'bad-email'],
			role: 'member',
			spaceId: 'sp_ops'
		});
		await expect.element(emails).toHaveValue('lena@acme.example, bad-email');
		await screen.unmount();
	});

	it('hides invite form and revoke buttons for viewer role while showing lists', async () => {
		session.me = {
			...session.me!,
			role: 'viewer',
			permissions: { 'workflow:read': 'allow' }
		};
		vi.spyOn(management, 'people').mockResolvedValue({
			members: [
				{
					id: 'u1',
					name: 'Owner',
					email: 'owner@acme.example',
					role: 'owner',
					joinedAt: '2026-11-26T00:00:00Z',
					you: false
				}
			],
			invitations: [
				{
					id: 'inv_1',
					email: 'pending@acme.example',
					role: 'member',
					spaceId: 'sp_ops',
					invitedAt: '2026-11-26T00:00:00Z',
					invitedBy: 'Owner',
					expiresAt: '2026-12-03T00:00:00Z'
				}
			]
		});

		const screen = await render(TeamView);
		await expect.element(screen.getByTestId('invitations')).toBeVisible();
		await expect.element(screen.getByText('pending@acme.example')).toBeVisible();
		await expect.element(screen.getByTestId('members')).toBeVisible();
		await expect.element(screen.getByTestId('invite')).not.toBeInTheDocument();
		await expect.element(screen.getByTestId('revoke-invitation')).not.toBeInTheDocument();
		await screen.unmount();
	});

	it('updates helper text on invite role selection, revokes invitation directly, and renders LoadError / alert errors', async () => {
		const peopleSpy = vi
			.spyOn(management, 'people')
			.mockRejectedValueOnce(new Error('Failed to load'))
			.mockResolvedValueOnce({
				members: [],
				invitations: [
					{
						id: 'inv_1',
						email: 'pending@acme.example',
						role: 'member',
						spaceId: null,
						invitedAt: '2026-11-26T00:00:00Z',
						invitedBy: 'Owner',
						expiresAt: '2026-12-03T00:00:00Z'
					}
				]
			})
			.mockResolvedValueOnce({ members: [], invitations: [] });
		const revokeSpy = vi.spyOn(management, 'revokeInvitation').mockResolvedValue(undefined);
		const inviteSpy = vi
			.spyOn(management, 'invite')
			.mockRejectedValueOnce(new ApiRequestError(400, 'BAD_INVITE', 'Cannot invite this address.'))
			.mockResolvedValueOnce({ invitations: [], skipped: [] });

		const screen = await render(TeamView);
		await expect
			.element(screen.getByText('Your team could not be loaded right now.'))
			.toBeVisible();

		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.poll(() => peopleSpy.mock.calls.length).toBe(2);
		await expect.element(screen.getByText('pending@acme.example')).toBeVisible();

		// Direct invitation revoke without confirmation dialog
		await screen.getByTestId('revoke-invitation').click();
		expect(revokeSpy).toHaveBeenCalledWith('inv_1');
		await expect.poll(() => peopleSpy.mock.calls.length).toBe(3);
		await expect.element(screen.getByText('pending@acme.example')).not.toBeInTheDocument();

		// Role select updates helper text and payload role
		const roleSelect = screen.getByTestId('invite-role');
		await roleSelect.selectOptions('viewer');
		await expect.element(screen.getByText('Sees everything, changes nothing.')).toBeVisible();
		await roleSelect.selectOptions('admin');
		await expect.element(screen.getByText('Everything, including people and keys.')).toBeVisible();

		await screen.getByTestId('invite-emails').fill('admin@acme.example');
		await screen.getByTestId('send-invites').click();
		expect(inviteSpy).toHaveBeenCalledWith({
			emails: ['admin@acme.example'],
			role: 'admin',
			spaceId: null
		});
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Cannot invite this address.');

		await screen.getByTestId('send-invites').click();
		await expect.poll(() => inviteSpy.mock.calls.length).toBe(2);
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
		await screen.unmount();
	});

	it('an owner changes a role, removes a member, and copies a new invitation link once', async () => {
		const people = {
			members: [
				{
					id: 'u1',
					name: 'Owner',
					email: 'owner@acme.example',
					role: 'owner' as const,
					joinedAt: '2026-11-27T00:00:00Z',
					you: true
				},
				{
					id: 'u2',
					name: 'Bob',
					email: 'bob@acme.example',
					role: 'member' as const,
					joinedAt: '2026-11-27T00:00:00Z',
					you: false
				}
			],
			invitations: []
		};
		vi.spyOn(management, 'people').mockResolvedValue(people);
		const setRole = vi.spyOn(management, 'setRole').mockResolvedValue(undefined);
		const remove = vi
			.spyOn(management, 'removeMember')
			.mockRejectedValueOnce(
				new ApiRequestError(409, 'last_owner', 'A workspace keeps at least one owner.')
			)
			.mockResolvedValue(undefined);
		vi.spyOn(management, 'invite').mockResolvedValue({
			invitations: [
				{
					id: 'inv_9',
					email: 'cy@acme.example',
					role: 'member',
					spaceId: null,
					invitedAt: '2026-11-27T00:00:00Z',
					invitedBy: 'u1',
					expiresAt: '2026-12-04T00:00:00Z',
					link: 'https://app.example/invitations/accept?tenant=t1&token=abc',
					emailed: false
				}
			],
			skipped: []
		});
		const write = vi.fn().mockResolvedValue(undefined);
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText: write },
			configurable: true
		});

		const screen = await render(TeamView);
		const roles = screen.getByTestId('member-role');
		await expect.element(roles.nth(1)).toHaveValue('member');
		await roles.nth(1).selectOptions('viewer');
		expect(setRole).toHaveBeenCalledWith('u2', 'viewer');

		await screen.getByTestId('remove-member').nth(0).click();
		await expect
			.element(screen.getByTestId('member-error'))
			.toHaveTextContent('A workspace keeps at least one owner.');
		await screen.getByTestId('remove-member').nth(1).click();
		expect(remove).toHaveBeenLastCalledWith('u2');

		await screen.getByTestId('invite-emails').fill('cy@acme.example');
		await screen.getByTestId('send-invites').click();
		await screen.getByTestId('copy-invite-link').click();
		expect(write).toHaveBeenCalledWith(
			'https://app.example/invitations/accept?tenant=t1&token=abc'
		);
		await expect.element(screen.getByTestId('copy-invite-link')).toHaveTextContent('Copied');
	});
});
