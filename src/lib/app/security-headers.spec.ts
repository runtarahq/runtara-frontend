import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The console image renders config.js and its security headers at start
// (docker/render-config.sh); these run the script as the image does.
const SCRIPT = path.join(process.cwd(), 'docker/render-config.sh');

function render(env: Record<string, string>) {
	const dir = mkdtempSync(path.join(tmpdir(), 'runtara-ui-'));
	const hashes = path.join(dir, 'inline-script-hashes');
	writeFileSync(hashes, '');
	const run = spawnSync('sh', [SCRIPT], {
		env: {
			PATH: process.env.PATH ?? '',
			RUNTARA_UI_RUNTIME_DIR: dir,
			RUNTARA_UI_SCRIPT_HASHES: hashes,
			...env
		},
		encoding: 'utf8'
	});
	const read = (f: string) => readFileSync(path.join(dir, f), 'utf8');
	return { status: run.status, stderr: run.stderr, read };
}

function directives(conf: string): Map<string, string[]> {
	const csp = conf.match(/add_header Content-Security-Policy "([^"]+)" always;/)?.[1] ?? '';
	return new Map(
		csp
			.split(';')
			.map((p) => p.trim().split(/\s+/))
			.filter((p) => p[0])
			.map(([name, ...values]) => [name, values])
	);
}

describe('docker/render-config.sh', () => {
	it('writes config.js and a policy naming the API and the IdP', () => {
		const r = render({
			RUNTARA_UI_AUTH_MODE: 'oidc',
			RUNTARA_UI_OIDC_AUTHORITY: 'https://auth.example.com/tenant',
			RUNTARA_UI_OIDC_CLIENT_ID: 'console',
			RUNTARA_UI_API_BASE_URL: 'https://api.example.com/',
			RUNTARA_UI_HEADLESS: 'true'
		});
		expect(r.status).toBe(0);
		expect(r.read('config.js')).toContain(
			'"authMode":"oidc","apiBaseUrl":"https://api.example.com/"'
		);
		expect(r.read('config.js')).toContain('"headless":"true"');

		const csp = directives(r.read('security-headers.conf'));
		expect(csp.get('default-src')).toEqual(["'self'"]);
		expect(csp.get('script-src')).toEqual(["'self'", "'wasm-unsafe-eval'"]);
		expect(csp.get('connect-src')).toEqual([
			"'self'",
			'https://api.example.com',
			'https://auth.example.com'
		]);
		// Silent sign-in renews the session in a hidden frame on the IdP.
		expect(csp.get('frame-src')).toEqual(["'self'", 'https://auth.example.com']);
		expect(csp.get('frame-ancestors')).toEqual(["'none'"]);
		expect(csp.get('object-src')).toEqual(["'none'"]);
	});

	it('refuses oidc without an authority', () => {
		const r = render({ RUNTARA_UI_AUTH_MODE: 'oidc' });
		expect(r.status).not.toBe(0);
		expect(r.stderr).toContain('needs RUNTARA_UI_OIDC_AUTHORITY');
	});
});
