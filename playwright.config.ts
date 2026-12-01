import { defineConfig, devices } from '@playwright/test';

// End-to-end flows against the built static SPA, with the mock server running in the page.
export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.{ts,js}',
	fullyParallel: true,
	// Each page runs its own mock server; more workers than this starve the browsers of CPU.
	workers: 4,
	retries: process.env.CI ? 1 : 0,
	use: {
		baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4173',
		viewport: { width: 1360, height: 900 },
		trace: 'retain-on-failure'
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } }
		},
		{
			name: 'firefox',
			use: { ...devices['Desktop Firefox'], viewport: { width: 1360, height: 900 } }
		},
		{
			name: 'webkit',
			use: { ...devices['Desktop Safari'], viewport: { width: 1360, height: 900 } }
		}
	],
	// E2E_BASE_URL runs the suites against a server that is already up (Docker, wrangler dev).
	webServer: process.env.E2E_BASE_URL
		? undefined
		: {
				command: 'npm run build:mock && npm run preview',
				port: 4173,
				reuseExistingServer: !process.env.CI
			}
});
