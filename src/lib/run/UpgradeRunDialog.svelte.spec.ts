import '../../routes/layout.css';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { core } from '#lib/api/client.js';
import type { UpgradeCheck } from '#lib/api/types.js';
import UpgradeRunDialog from './UpgradeRunDialog.svelte';

function makeCheck(over: Partial<UpgradeCheck> = {}): UpgradeCheck {
	return {
		decisions: [],
		fingerprint: 'fp_abc123',
		fromImageId: 'img_1',
		fromImageName: 'wf_1:1',
		instanceId: 'run_1',
		orphaned: [],
		paused: true,
		reasons: [],
		toImageId: 'img_3',
		toImageName: 'wf_1:3',
		verdict: 'pass',
		target: { ended: 'parked', steps: ['fetch-order', 'approval-wait'], wakes: [] },
		...over
	};
}

describe('UpgradeRunDialog', () => {
	beforeEach(() => {
		vi.restoreAllMocks();
	});

	it('checks compatibility on open and upgrades when verdict is pass', async () => {
		const checkSpy = vi.spyOn(core, 'checkInstanceUpgrade').mockResolvedValue(makeCheck());
		const upgradeSpy = vi.spyOn(core, 'upgradeInstance').mockResolvedValue({
			fromImageId: 'img_1',
			instanceId: 'run_1',
			rebindId: 42,
			toImageId: 'img_3',
			woken: false
		});
		const onupgraded = vi.fn();

		const screen = await render(UpgradeRunDialog, {
			open: true,
			runId: 'run_1',
			currentVersion: 1,
			targetVersion: 3,
			workflowName: 'AI agent',
			onupgraded
		});

		await expect.poll(() => checkSpy.mock.calls.length).toBe(1);
		expect(checkSpy).toHaveBeenCalledWith('run_1', { version: 3 });

		await expect
			.element(page.getByTestId('upgrade-check-summary'))
			.toMatchTextContent(/Compatible with v3/);
		await expect
			.element(page.getByTestId('upgrade-check-summary'))
			.toMatchTextContent(/Stays paused after upgrade/);

		const btn = page.getByTestId('confirm-upgrade-run');
		await expect.element(btn).toBeEnabled();
		await btn.click();

		await expect.poll(() => upgradeSpy.mock.calls.length).toBe(1);
		expect(upgradeSpy).toHaveBeenCalledWith('run_1', {
			fingerprint: 'fp_abc123',
			version: 3
		});
		expect(onupgraded).toHaveBeenCalledTimes(1);
		await screen.unmount();
	});

	it('disables upgrade and displays incompatibility reasons when verdict is fail', async () => {
		vi.spyOn(core, 'checkInstanceUpgrade').mockResolvedValue(
			makeCheck({
				verdict: 'fail',
				reasons: ['Step approval-wait changed its response schema incompatibly.'],
				target: null
			})
		);

		const screen = await render(UpgradeRunDialog, {
			open: true,
			runId: 'run_1',
			currentVersion: 1,
			targetVersion: 3
		});

		await expect
			.element(page.getByTestId('upgrade-check-summary'))
			.toMatchTextContent(/Incompatible with v3/);
		await expect
			.element(page.getByTestId('upgrade-reasons'))
			.toMatchTextContent(/Step approval-wait changed its response schema incompatibly\./);
		await expect.element(page.getByTestId('confirm-upgrade-run')).toBeDisabled();
		await screen.unmount();
	});

	it('lets operator resolve a NeededDecision and re-check compatibility', async () => {
		const checkSpy = vi
			.spyOn(core, 'checkInstanceUpgrade')
			.mockResolvedValueOnce(
				makeCheck({
					verdict: 'decision',
					decisions: [
						{
							key: 'rec_new_audit',
							stepId: 'audit-log',
							stepName: 'Write audit log',
							capability: 'postgres/query',
							choices: ['run', 'skip', 'stay'],
							input: {}
						}
					]
				})
			)
			.mockResolvedValueOnce(
				makeCheck({
					verdict: 'pass',
					fingerprint: 'fp_resolved'
				})
			);
		const upgradeSpy = vi.spyOn(core, 'upgradeInstance').mockResolvedValue({
			fromImageId: 'img_1',
			instanceId: 'run_1',
			rebindId: 43,
			toImageId: 'img_3',
			woken: false
		});

		const screen = await render(UpgradeRunDialog, {
			open: true,
			runId: 'run_1',
			currentVersion: 1,
			targetVersion: 3
		});

		await expect.element(page.getByTestId('upgrade-decisions')).toBeVisible();
		await expect.element(page.getByTestId('confirm-upgrade-run')).toBeDisabled();

		await page.getByRole('radio', { name: 'Skip this step' }).click();
		await page.getByTestId('upgrade-recheck').click();

		await expect.poll(() => checkSpy.mock.calls.length).toBe(2);
		expect(checkSpy.mock.calls[1][1]).toEqual({
			version: 3,
			decisions: { rec_new_audit: { action: 'skip' } }
		});

		await expect.element(page.getByTestId('confirm-upgrade-run')).toBeEnabled();
		await page.getByTestId('confirm-upgrade-run').click();
		await expect.poll(() => upgradeSpy.mock.calls.length).toBe(1);
		expect(upgradeSpy).toHaveBeenCalledWith('run_1', {
			fingerprint: 'fp_resolved',
			version: 3,
			decisions: { rec_new_audit: { action: 'skip' } }
		});
		await screen.unmount();
	});
});
