import { expect, test } from '@playwright/test';
import { interceptApiStatus, open, openNewSpace, reload, sim, waitForRouteReady } from './helpers';

test('cards show an icon or the letters', async ({ page }) => {
	await open(page, '/');
	const mark = (space: string) =>
		page.locator(`[data-testid="space-card"][data-space="${space}"]`).getByTestId('space-mark');
	await expect(mark('Operations')).toHaveText('📦');
	await expect(mark('Support')).toHaveText('Su');
});

test('pick an icon when creating a space', async ({ page }) => {
	await open(page, '/s/sales');
	await openNewSpace(page);
	await page.getByTestId('space-name').fill('Partnerships');
	await page.getByRole('dialog', { name: 'New space' }).getByTestId('icon-button').click();
	await page.getByTestId('icon-picker').getByRole('button', { name: '🎯' }).click();
	await page.getByTestId('create-space').click();
	await expect(page.getByTestId('space-heading')).toHaveText('Partnerships');
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('🎯');
});

test('change the icon from the header, type any emoji, or go back to letters', async ({ page }) => {
	await open(page, '/s/support');
	const header = page.getByTestId('icon-button').getByTestId('space-mark');
	await expect(header).toHaveText('Su');
	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-input').fill('ab');
	await expect(page.getByTestId('icon-picker').getByRole('alert')).toHaveText(
		'An icon is one emoji.'
	);
	await page.getByTestId('icon-input').fill('🛟');
	await page.getByTestId('icon-input').press('Enter');
	await expect(header).toHaveText('🛟');

	// Kept, and shown on the card at the top.
	await reload(page);
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('🛟');
	await page.goto('/');
	await expect(
		page.locator('[data-testid="space-card"][data-space="Support"]').getByTestId('space-mark')
	).toHaveText('🛟');

	await page.goto('/s/support');
	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-clear').click();
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('Su');
});

test('a read-only role sees the icon but cannot change it', async ({ page }) => {
	await open(page, '/');
	await sim(page, 'setPermissions', 'viewer');
	await reload(page);
	await page.goto('/s/operations');
	await expect(page.getByTestId('space-mark').first()).toHaveText('📦');
	await expect(page.getByTestId('icon-button')).toHaveCount(0);
});

test('IconPicker rejects multi-emoji, accepts flag and ZWJ emojis, and persists Use letters instead', async ({
	page
}) => {
	await open(page, '/s/support');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	const header = page.getByTestId('icon-button').getByTestId('space-mark');
	const picker = page.getByTestId('icon-picker');

	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-input').fill('🎉🎊');
	await expect(picker.getByRole('alert')).toHaveText('An icon is one emoji.');
	await expect(picker.getByRole('button', { name: 'Use', exact: true })).toBeDisabled();

	await page.getByTestId('icon-input').fill('🇩🇪');
	await expect(picker.getByRole('alert')).toHaveCount(0);
	await picker.getByRole('button', { name: 'Use', exact: true }).click();
	await expect(header).toHaveText('🇩🇪');

	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-input').fill('👩‍💻');
	await expect(picker.getByRole('alert')).toHaveCount(0);
	await page.getByTestId('icon-input').press('Enter');
	await expect(header).toHaveText('👩‍💻');

	await reload(page);
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('👩‍💻');

	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-clear').click();
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('Su');
	await reload(page);
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('Su');
});

test('failed PATCH reverts space icon and shows error notice', async ({ page }) => {
	await open(page, '/s/support');
	await waitForRouteReady(page, page.getByTestId('space-heading'));
	await interceptApiStatus(
		page,
		'/api/runtime/spaces/sp_support',
		500,
		{ success: false, error: 'server_error', message: 'Failed' },
		'PATCH'
	);

	await page.getByTestId('icon-button').click();
	await page.getByTestId('icon-picker').getByRole('button', { name: '🎯' }).click();
	await expect(page.getByTestId('notice')).toContainText('The icon was not changed');
	await expect(page.getByTestId('icon-button').getByTestId('space-mark')).toHaveText('Su');
});
