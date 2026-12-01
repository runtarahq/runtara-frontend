/// <reference types="vite/client" />

interface ImportMetaEnv {
	/**
	 * "mock": include and start the in-page mock server (src/mocks). "live": in dev, use the
	 * real server through the dev proxy (RUNTARA_API_PROXY). Unset: mock in dev, real in builds.
	 */
	readonly VITE_API_MODE?: 'mock' | 'live';
	/** The mock's default fixture: "acme" or "fresh". */
	readonly VITE_MOCK_FIXTURE?: string;
	/** Origin of the API when it is not the console's own (e.g. https://api.example.com). */
	readonly VITE_API_BASE?: string;
}
