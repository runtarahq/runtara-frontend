# Runtara console (runtara-frontend)

The Runtara console: a static SPA (SvelteKit 2, Svelte 5, Tailwind 4) for
`runtara-server`. Spaces and their work, runs, what waits on you, records,
connections, and the Studio, where workflows are written and edited.

Node 26 and npm; see `.node-version`.

```sh
npm install
npm run dev            # http://localhost:5173, against a real runtara-server (RUNTARA_API_PROXY, default http://127.0.0.1:7001)
npm run dev:mock       # http://localhost:5173, against the in-page mock server
npm run build          # production build into dist/: talks to the real server, no mock inside
npm run build:mock     # a build with the mock server (tests, demos)
npm run check          # types
npm run lint           # ESLint
npm run format:check   # Prettier
npm test               # Vitest: unit, and component tests in Chromium
npm run test:e2e       # Playwright on Chromium, Firefox and WebKit, against a mock build
npm run generate:api   # regenerate src/lib/api/generated from ../runtara (cargo dump_openapi; RUNTARA_DIR to override)
npm run generate:api:release  # the same from a runtara release's openapi.json (RUNTARA_VERSION to pick one)
npm run wasm:local     # build runtara-validation-wasm from ../runtara (wasm-pack) into node_modules
```

## Against a real server

`npm run dev` proxies `/api`, `/health` and the server's `config.js` to
`RUNTARA_API_PROXY` (default `http://127.0.0.1:7001`), signing in as a local
user. `RUNTARA_DEV_CONFIG` (JSON) overrides keys of the server's `config.js`,
e.g. `RUNTARA_DEV_CONFIG='{"headless":"false"}'`. A plain `npm run build`
contains no mock and calls the server at the same origin or at `VITE_API_BASE`.

The API client in `src/lib/api/generated` is generated from the server's
OpenAPI document (`npm run generate:api`); `src/lib/api/types.ts` and
`client.ts` are the console's view of it.

## Mock server

The console can also run against an in-page mock server
([MSW](https://mswjs.io)) that answers the same API, including the live event
stream. It runs in `npm run dev:mock` and in builds made with
`VITE_API_MODE=mock` (`npm run build:mock`), which the Playwright suites use.

- **Fixtures.** `?fixture=acme` (a busy company: spaces, workflows with real
  workflow source, runs, failures, decisions, records) or `?fixture=fresh` (a
  new tenant before setup) on any URL resets the mock to that data.
  `VITE_MOCK_FIXTURE` sets the default. Otherwise changes survive reloads
  within the tab.
- **Simulator.** In the browser's dev tools, `window.__mock`:

  | Call                                 | What happens                                             |
  | ------------------------------------ | -------------------------------------------------------- |
  | `__mock.newRun(workflowId?)`         | A run starts (default: deep in Finance › Payables)       |
  | `__mock.runStep(runId)`              | The run moves one step on                                |
  | `__mock.failStep(runId?)`            | The step it is on fails                                  |
  | `__mock.newDecision({ team? })`      | A new question waits on you (or your team)               |
  | `__mock.mcpRequest()`                | The AI tool's first MCP request arrives                  |
  | `__mock.firstPayload(startId?)`      | The first payload arrives at the newest listening start  |
  | `__mock.dropConnection({ forget? })` | The event stream drops (`forget`: no resume possible)    |
  | `__mock.restoreConnection()`         | Streams are accepted again                               |
  | `__mock.subscriptions()`             | The live topics this tab holds right now                 |
  | `__mock.failRequests(part \| null)`  | API calls whose path contains `part` fail (error states) |

  Playwright uses the same calls (`e2e/helpers.ts`), and Vitest uses the same
  handlers in Node (`src/mocks/node.ts`).

## Layout

| Path             | What                                                                     |
| ---------------- | ------------------------------------------------------------------------ |
| `src/lib/api`    | The HTTP client, its types (shared by UI and mock), the generated client |
| `src/lib/live`   | The live client: SSE connection, scoped subscriptions, `useLive`         |
| `src/lib/domain` | Pure rules: roll-up words, sorting, cuts, validation, run explanation    |
| `src/lib/studio` | The Studio: canvas, code view, inspector, REPL, the validator bridge     |
| `src/lib/*`      | Screens: setup, space, activity, library, records, run, waiting, connect |
| `src/lib/ui`     | Shared components (buttons, dialogs, menus)                              |
| `src/mocks`      | The mock server: fixtures, engine, event bus, handlers, simulator        |
| `e2e`            | Playwright flows                                                         |

## The Studio

A workflow's page is `/workflows/[id]`; its editor is `/workflows/[id]/edit`.
The workflow's Lisp source is the only thing saved: the canvas is projected
from it, and every edit (on the canvas, in the panel or in the code view) is a
change to that source, made by the validator below. Changes go to a draft
(saved as they are made, `PUT /source` with a base version); **Publish** makes
it the version new runs use. The canvas uses
[Svelte Flow](https://svelteflow.dev) (`@xyflow/svelte`) with its own layout
(`src/lib/studio/layout.ts`). On a phone, the Studio is a read-only view.

## Sign-in and settings

The console signs people in through the identity provider's own pages (Auth0
Universal Login) and reuses the server's access model: `/me`, `/me/tenants`,
`/entitlements`, `/health`, and the workspace in the API path. Servers without an IdP (`local`,
`trust_proxy`) need no sign-in. The mock server never signs in.

Settings come from `window.__RUNTARA_CONFIG__` (`/config.js`), else build-time
`VITE_*` values. With `oidc`, any OIDC provider signs people in: its endpoints
come from discovery at `oidcAuthority`, and `oidcAudience` is needed only where
the provider issues an API token for one (Auth0). Which workspaces someone
belongs to is the server's to say.

| `config.js` key                                 | Docker variable                                          | Build variable                                     |
| ----------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `authMode`                                      | `RUNTARA_UI_AUTH_MODE` (default `oidc`)                  | `VITE_RUNTARA_AUTH_MODE`                           |
| `oidcAuthority`, `oidcClientId`, `oidcAudience` | `RUNTARA_UI_OIDC_AUTHORITY`, `…_CLIENT_ID`, `…_AUDIENCE` | `VITE_OIDC_AUTHORITY`, `…_CLIENT_ID`, `…_AUDIENCE` |
| `apiBaseUrl`                                    | `RUNTARA_UI_API_BASE_URL`                                | `VITE_API_BASE`                                    |
| `tenantId`, `stripOrgId`                        | `RUNTARA_UI_TENANT_ID`, `RUNTARA_UI_STRIP_ORG_ID`        | `VITE_RUNTARA_TENANT_ID`, `VITE_STRIP_ORG_ID`      |
| `version`                                       | `RUNTARA_UI_VERSION`                                     | `VITE_RUNTARA_VERSION`                             |
| `headless`                                      | `RUNTARA_UI_HEADLESS`                                    | `VITE_RUNTARA_HEADLESS`                            |

The Docker image renders `/config.js` from those variables at every start
(`docker/render-config.sh`, which lists them all), together with the
Content-Security-Policy: its `connect-src` names the API and the IdP. It
refuses to start with `oidc` and no authority. On a static host, replace
`config.js` in `dist/`.

The simulator can also change access: `__mock.setPermissions('viewer')`,
`__mock.setFeature('database', false)`, `__mock.setMaintenance(true)`,
`__mock.setServerVersion('15.0.0')`, `__mock.newChildRun(runId)`.

## Deploying and releasing

`npm run build` writes a static SPA to `dist/` (fallback `index.html`).

- **Docker:** `docker build -t runtara-frontend --build-arg VERSION=X.Y.Z .`
  serves it with nginx on 8080 (`RUNTARA_UI_LISTEN` to change it); the server's
  `CORS_ALLOWED_ORIGINS` must list the console's origin.
  `--build-arg VITE_API_MODE=mock` makes a demo image with the mock server.

  ```sh
  docker run -p 8080:8080 -e RUNTARA_UI_AUTH_MODE=local \
    -e RUNTARA_UI_API_BASE_URL=http://localhost:7001 runtara-frontend
  ```

- **Cloudflare:** `npm run deploy:cf` deploys `dist/` as Workers static assets.
- **Builds and releases:** every push to `main` is built once
  (`dev-release.yml`, against runtara's dev validator) and kept under its
  commit on the rolling `dev` pre-release (`runtara-frontend-<commit12>.tar.gz`,
  the contents of `dist/`) and as the image
  `ghcr.io/runtarahq/runtara-frontend:<commit12>`, both attested; the newest is
  also `runtara-frontend-dev.tar.gz` and `:dev`. The console is released with
  runtara, at one version, by promoting a build unchanged: Runtara Cloud's
  Promote workflow tags its commit `vX.Y.Z`, publishes its files as the
  release's (`runtara-frontend-X.Y.Z.tar.gz`) and tags its image `:X.Y.Z`;
  publishing the release moves `:latest` (`promote.yml`). A tag builds
  nothing. A build reports `build-<commit12>`; a deployment gives its
  release's version (`RUNTARA_UI_VERSION`).

`E2E_BASE_URL=http://localhost:8080 npx playwright test` runs the end-to-end
suites against a server that is already up (a mock Docker image, `wrangler
dev`).

## The DSL validator (runtara-validation-wasm)

The Studio parses, validates and edits workflow source in the browser with
`runtara-validation-wasm`, built from the `runtara` repository. `package.json`
pins it by URL to the tarball attached to a `runtara` release
(`runtara-validation-wasm-<version>.tgz`, from its `frontend-inputs` workflow).

- **Against a local `runtara` checkout** (including unreleased DSL changes):
  `npm run wasm:local` builds it with `wasm-pack` into
  `../runtara/target/frontend-inputs/` and installs it into `node_modules`
  only; `package.json` and the lockfile keep the release. Run it again whenever
  the DSL changes, so the browser validator matches the server you test
  against; `npm ci` goes back to the release.

The validator and the server must agree: a mismatch shows up as source the
server accepts but the Studio flags (or the reverse).

## License

AGPL-3.0-or-later; see [`LICENSE`](LICENSE) and [`LICENSING.md`](LICENSING.md).
Contributions need the [CLA](CLA.md); see [`CONTRIBUTING.md`](CONTRIBUTING.md).
