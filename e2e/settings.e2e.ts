import { expect, test } from '@playwright/test';
import { interceptApiStatus, open, reload, sim } from './helpers';

test.describe('Baseline', () => {
	test('rename the workspace and change its time zone', async ({ page }) => {
		await open(page, '/settings');
		await expect(page.getByTestId('save-workspace')).toBeDisabled();
		await page.getByTestId('workspace-name').fill('Acme GmbH');
		await page.getByTestId('time-zone').fill('Europe/Lisbon');
		await page.getByTestId('save-workspace').click();
		await expect(page.getByTestId('saved')).toHaveText('Saved.');
		await page.goto('/');
		await expect(page.getByTestId('space-heading')).toHaveText('Acme GmbH');
	});

	test('make an API key, see it once, and revoke one', async ({ page }) => {
		await open(page, '/settings');
		await expect(page.getByTestId('api-key')).toHaveCount(3);
		await page.getByTestId('key-name').fill('Billing export');
		await page.getByTestId('make-key').click();
		await expect(page.getByTestId('new-key')).toContainText('Billing export is ready');
		await expect(page.getByTestId('new-key-value')).toHaveText(/^rt_[a-z0-9]{32}$/);
		await expect(page.getByTestId('api-key')).toHaveCount(4);
		await page.getByRole('button', { name: 'Done' }).click();
		await expect(page.getByTestId('new-key')).toHaveCount(0);

		await page
			.getByTestId('api-key')
			.filter({ hasText: 'Old reporting script' })
			.getByTestId('revoke-key')
			.click();
		await expect(page.getByTestId('confirm-text')).toContainText(
			'Anything using it stops working at once.'
		);
		await page.getByTestId('confirm').click();
		await expect(page.getByTestId('api-key')).toHaveCount(3);
		await expect(page.getByText('1 revoked key not shown.')).toBeVisible();
	});

	test('invite people; addresses that cannot be invited are explained and kept', async ({
		page
	}) => {
		await open(page, '/settings/members');
		await expect(page.getByTestId('team-line')).toHaveText('38 members · 2 invitations waiting');
		await page
			.getByTestId('invite-emails')
			.fill('new.person@acme.example, lena.fischer@acme.example, nope');
		await page.getByTestId('invite-role').selectOption('viewer');
		await page.getByTestId('send-invites').click();
		await expect(page.getByTestId('invite-result')).toHaveText(
			'Invited 1 person. lena.fischer@acme.example is already in.'
		);
		// What is not an address stays to be fixed, and says so; who is already in does not.
		await expect(page.getByTestId('invite-emails')).toHaveValue('nope');
		await expect(page.getByTestId('not-emails')).toHaveText('nope is not an email address.');
		await expect(page.getByTestId('invitation').first()).toContainText('new.person@acme.example');
		await expect(page.getByTestId('invitation').first()).toContainText('Viewer');
		await page.getByTestId('invitation').first().getByTestId('revoke-invitation').click();
		await page.getByTestId('confirm-action').click();
		await expect(page.getByTestId('invitation')).toHaveCount(2);
	});

	test('a read-only role sees settings and the team but changes nothing', async ({ page }) => {
		await open(page, '/');
		await sim(page, 'setPermissions', 'viewer');
		await reload(page);
		await page.goto('/settings');
		await expect(page.getByText('You can see these settings but not change them.')).toBeVisible();
		await expect(page.getByTestId('workspace-name')).toBeDisabled();
		await expect(page.getByTestId('make-key')).toHaveCount(0);
		await page.goto('/settings/members');
		await expect(page.getByTestId('invite')).toHaveCount(0);
		await expect(page.getByTestId('member').first()).toContainText('(you)');
	});

	// Tier 1 additions (F06)
	test('ProfileMenu Settings link, 28px page-heading on Settings & Your team, and Workspace.description persistence', async ({
		page
	}) => {
		await open(page, '/');
		await page.getByTestId('avatar').click();
		await expect(page.getByTestId('profile-menu')).toBeVisible();
		await page.getByTestId('settings-link').click();
		await expect(page).toHaveURL('/settings');

		const settingsHeading = page.getByRole('heading', { name: 'Settings' });
		await expect(settingsHeading).toBeVisible();
		expect(await settingsHeading.evaluate((el) => getComputedStyle(el).fontSize)).toBe('28px');

		await expect(page.getByTestId('workspace-description')).toHaveValue(
			'We sell outdoor gear online and in 12 stores across Germany and Austria.'
		);
		await page.getByTestId('workspace-name').fill('Nordic Gear');
		await expect(page.getByText('What Nordic Gear does')).toBeVisible();
		await page.getByTestId('workspace-description').fill('We build outdoor gear.');
		await page.getByTestId('save-workspace').click();
		await expect(page.getByTestId('saved')).toHaveText('Saved.');

		await reload(page);
		await expect(page.getByTestId('workspace-name')).toHaveValue('Nordic Gear');
		await expect(page.getByTestId('workspace-description')).toHaveValue('We build outdoor gear.');

		await page.goto('/settings/members');
		const teamHeading = page.getByRole('heading', { name: 'Your team' });
		await expect(teamHeading).toBeVisible();
		expect(await teamHeading.evaluate((el) => getComputedStyle(el).fontSize)).toBe('28px');
		await expect(
			page.getByTestId('breadcrumb').getByRole('link', { name: 'Settings' })
		).toHaveAttribute('href', '/settings');
	});

	test('Settings API key Copy, AI tool section details, and /welcome?page=7&back=/settings link', async ({
		page
	}) => {
		await open(page, '/settings');
		await page.getByTestId('key-name').fill('CI deploy');
		await page.getByTestId('make-key').click();
		await expect(page.getByTestId('new-key-value')).toHaveText(/^rt_[a-z0-9]{32}$/);
		await page.getByTestId('new-key').getByRole('button', { name: 'Copy' }).click();
		await expect(page.getByTestId('new-key').getByRole('button', { name: 'Copied' })).toBeVisible();
		await page.getByRole('button', { name: 'Done' }).click();
		await expect(page.getByTestId('new-key')).toHaveCount(0);

		await expect(page.getByTestId('ai-status')).toContainText('Claude is connected');
		await expect(page.getByTestId('settings-ai')).toContainText('https://acme.runtara.com/mcp');
		await expect(page.getByRole('link', { name: 'Connect another' })).toHaveAttribute(
			'href',
			'/welcome?page=7&back=/settings'
		);
	});

	test('TeamView displays Role label, helper text, Works in spaceId on existing & new invites, and member (you)', async ({
		page
	}) => {
		await open(page, '/settings/members');
		await expect(page.getByText('Separate them with commas, spaces or new lines.')).toBeVisible();
		await expect(page.getByRole('combobox', { name: 'Role', exact: true })).toBeVisible();

		await expect(
			page.getByTestId('invitation').filter({ hasText: 'priya.shah@acme.example' })
		).toContainText('Member · Operations');
		await expect(
			page.getByTestId('invitation').filter({ hasText: 'm.kovac@partner-logistics.example' })
		).toContainText('Viewer');
		await expect(page.getByTestId('member').first()).toContainText('Lena Fischer (you)');

		await page.getByTestId('invite-emails').fill('finance.lead@acme.example');
		await page.getByTestId('invite-role').selectOption('admin');
		await page.getByTestId('invite-space').selectOption({ label: 'Finance' });
		await expect(page.getByTestId('send-invites')).toHaveText('Send invitation');
		await page.getByTestId('send-invites').click();

		await expect(page.getByTestId('invite-result')).toHaveText('Invited 1 person.');
		await expect(page.getByTestId('invitation').first()).toContainText('finance.lead@acme.example');
		await expect(page.getByTestId('invitation').first()).toContainText('Admin · Finance');

		await reload(page);
		await expect(page.getByTestId('team-line')).toHaveText('38 members · 3 invitations waiting');
		await expect(
			page.getByTestId('invitation').filter({ hasText: 'finance.lead@acme.example' })
		).toContainText('Admin · Finance');
	});

	test('Settings People link and TeamView role help copy updates per selected Role', async ({
		page
	}) => {
		await open(page, '/settings');
		await expect(page.getByTestId('settings-people')).toContainText(
			'38 members · 2 invitations waiting'
		);
		await page.getByTestId('open-team').click();
		await expect(page).toHaveURL('/settings/members');

		await page.getByTestId('invite-role').selectOption('member');
		await expect(page.getByText('Builds, runs and answers.')).toBeVisible();
		await page.getByTestId('invite-role').selectOption('viewer');
		await expect(page.getByText('Sees everything, changes nothing.')).toBeVisible();
		await page.getByTestId('invite-role').selectOption('admin');
		await expect(page.getByText('Everything, including people and keys.')).toBeVisible();
		await page.getByTestId('invite-role').selectOption('owner');
		await expect(page.getByText('Everything, and the workspace itself.')).toBeVisible();
	});

	// Tier 2 additions (F06)
	test('clearing Workspace Name keeps input empty (no snap-back), disables Save, and 422 invalid_time_zone shows alert', async ({
		page
	}) => {
		await open(page, '/settings');
		await page.getByTestId('workspace-name').fill('');
		await expect(page.getByTestId('workspace-name')).toHaveValue('');
		await expect(page.getByTestId('save-workspace')).toBeDisabled();

		await page.getByTestId('workspace-name').fill('Acme');
		await page.getByTestId('time-zone').fill('Europe/London');
		await interceptApiStatus(
			page,
			'/api/runtime/workspace',
			422,
			{ success: false, error: 'invalid_time_zone', message: 'That is not a time zone.' },
			'PATCH'
		);
		await page.getByTestId('save-workspace').click();
		await expect(page.getByTestId('settings-workspace').getByRole('alert')).toHaveText(
			'That is not a time zone.'
		);
	});

	test('Revoke API key dialog supports Escape + reopen cleanly without revoking', async ({
		page
	}) => {
		await open(page, '/settings');
		await expect(page.getByTestId('api-key')).toHaveCount(3);

		const row = page.getByTestId('api-key').filter({ hasText: 'Warehouse scanner' });
		await row.getByTestId('revoke-key').click();
		const dialog = page.getByRole('dialog', { name: 'Revoke Warehouse scanner?' });
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toHaveCount(0);
		await expect(page.getByTestId('api-key')).toHaveCount(3);

		await row.getByTestId('revoke-key').click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toHaveCount(0);
		await expect(page.getByTestId('api-key')).toHaveCount(3);
	});

	test('permissions enforcement off (role: null, permissions: {}) keeps Settings & Team editable', async ({
		page
	}) => {
		await interceptApiStatus(
			page,
			'/api/runtime/me',
			200,
			{
				org_id: 'acme',
				tenant_slug: 'acme',
				user_id: 'u_me',
				email: 'lena.fischer@acme.example',
				name: 'Lena Fischer',
				role: null,
				scope: 'full',
				permissions: {}
			},
			'GET'
		);
		await open(page, '/settings');
		await expect(page.getByText('You can see these settings but not change them.')).toHaveCount(0);
		await expect(page.getByTestId('workspace-name')).toBeEnabled();
		await expect(page.getByTestId('make-key')).toBeVisible();
		await expect(page.getByTestId('open-team')).toHaveText('Invite people');

		await page.goto('/settings/members');
		await expect(page.getByTestId('invite')).toBeVisible();
		await expect(page.getByTestId('send-invites')).toBeVisible();
	});

	test('!enabled(api) and !enabled(mcp) render inline disabled messages in Settings', async ({
		page
	}) => {
		await interceptApiStatus(
			page,
			'/api/runtime/entitlements',
			200,
			{
				tenantId: 'acme',
				pricingTier: 'free',
				features: { database: true, api: false, mcp: false },
				agents: [],
				limits: {}
			},
			'GET'
		);
		await open(page, '/settings');
		await expect(page.getByTestId('settings-keys')).toContainText(
			'API keys are not enabled for this workspace.'
		);
		await expect(page.getByTestId('api-key')).toHaveCount(0);
		await expect(page.getByTestId('make-key')).toHaveCount(0);
		await expect(page.getByTestId('settings-ai')).toContainText(
			'MCP is not enabled for this workspace.'
		);
		await expect(page.getByTestId('ai-status')).toHaveCount(0);
	});

	test('TeamView mixed 4-type batch: only real addresses are sent, the rest explained', async ({
		page
	}) => {
		await open(page, '/settings/members');
		await page
			.getByTestId('invite-emails')
			.fill('good@acme.example, lena.fischer@acme.example, priya.shah@acme.example, bad-addr');
		// The button counts only what can be sent; what is not an address is said at once.
		await expect(page.getByTestId('send-invites')).toHaveText('Send 3 invitations');
		await expect(page.getByTestId('not-emails')).toHaveText('bad-addr is not an email address.');
		await page.getByTestId('send-invites').click();
		await expect(page.getByTestId('invite-result')).toHaveText(
			'Invited 1 person. lena.fischer@acme.example is already in. priya.shah@acme.example was already invited.'
		);
		await expect(page.getByTestId('invite-emails')).toHaveValue('bad-addr');
	});
});

test('UTC can always be picked again, an unknown zone or an empty name is said, and leaving unsaved asks', async ({
	page
}) => {
	await open(page, '/settings');
	const zone = page.getByTestId('time-zone');
	await zone.fill('Europe/Lisbon');
	await page.getByTestId('save-workspace').click();
	await expect(page.getByTestId('saved')).toHaveText('Saved.');
	await zone.fill('UTC');
	await expect(page.getByTestId('save-workspace')).toBeEnabled();
	await zone.fill('Mars/Olympus');
	await expect(page.getByText('Pick a time zone from the list')).toBeVisible();
	await expect(page.getByTestId('save-workspace')).toBeDisabled();
	await zone.fill('UTC');
	await page.getByTestId('workspace-name').fill('');
	await expect(page.getByTestId('name-problem')).toHaveText('Give the workspace a name.');
	await page.getByTestId('workspace-name').fill('Acme Two');
	await page.getByTestId('open-team').click();
	await expect(page.getByTestId('unsaved-settings')).toBeVisible();
	await page.getByTestId('leave-unsaved').click();
	await expect(page).toHaveURL('/settings/members');
});

test('a viewer is told API keys are for owners and admins, not shown an empty list', async ({
	page
}) => {
	await open(page, '/');
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	await page.goto('/settings');
	await expect(page.getByTestId('keys-admin-only')).toBeVisible();
	await expect(page.getByText('No keys yet.')).toHaveCount(0);
});
