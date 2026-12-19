<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type {
		ConnectionFormField,
		ConnectionSummary,
		ConnectionTestResult,
		ConnectionType,
		CreateConnectionRequest,
		SshKeyscanKey
	} from '#lib/api/types.js';
	import { safePath } from '#lib/app/access.js';
	import { spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { can } from '#lib/app/session.svelte.js';
	import SectionHead from '#lib/items/SectionHead.svelte';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { evalCondition, primitiveStr, strVal } from './form-conditions';
	import { sealSecrets } from './seal';
	import SignInNotes from './SignInNotes.svelte';
	import TestResultNote from './TestResultNote.svelte';
	import { openSignInWindow, SignInFlow } from './sign-in.svelte';

	// Connecting an app (08, "Connect an app"): pick the app, use a connection the workspace
	// already has, or make a new one. Keys are sealed in the browser before they are sent.
	setPage({ plain: [{ label: 'Connect an app' }] });
	const tree = $derived(spaceTree());
	const allowed = $derived(can('connection:create'));

	let types = $state<ConnectionType[] | null>(null);
	let existing = $state<ConnectionSummary[]>([]);
	let loadError = $state(false);
	function load() {
		loadError = false;
		Promise.all([
			core.connectionTypes(),
			core.connections({ spaceId: tree.top.id, deep: true, size: 200 })
		]).then(
			([t, c]) => {
				types = t.connectionTypes;
				existing = c.data.content;
			},
			() => (loadError = true)
		);
	}
	load();

	// ?app= names the app (an integration id or its name, as a "Connect" button gives it).
	const wanted = $derived(page.url.searchParams.get('app'));
	const returnTo = $derived(safePath(page.url.searchParams.get('return')));
	// Cancel (SYN-982): back to where Connect was opened from, else the connections of the space
	// it was opened for (the workspace's when none).
	const cancelHref = $derived.by(() => {
		if (returnTo) return returnTo;
		const tree = spaceTree();
		const asked = page.url.searchParams.get('space');
		const sid = asked && tree.get(asked) ? asked : tree.top.id;
		return spaceHref(sid, 'library', undefined, 'connections');
	});
	const type = $derived(
		types?.find(
			(t) => t.integrationId === wanted || t.displayName.toLowerCase() === wanted?.toLowerCase()
		) ?? null
	);
	function choose(t: ConnectionType | null) {
		const u = new URL(page.url.href);
		if (t) u.searchParams.set('app', t.integrationId);
		else u.searchParams.delete('app');
		void goto(u);
	}

	let search = $state('');
	let category = $state<string | null>(null);
	const categories = $derived.by(() => {
		const out: string[] = [];
		for (const t of types ?? []) {
			const c = t.category?.trim();
			if (c && !out.includes(c)) out.push(c);
		}
		return out.sort((a, b) => a.localeCompare(b));
	});
	const shown = $derived(
		(types ?? []).filter((t) => {
			if (category && (t.category?.trim() ?? '') !== category) return false;
			return `${t.displayName} ${t.category ?? ''} ${t.summary ?? ''} ${t.description ?? ''}`
				.toLowerCase()
				.includes(search.trim().toLowerCase());
		})
	);
	const have = $derived(
		type
			? existing.filter(
					(c) =>
						c.app.toLowerCase() === type.displayName.toLowerCase() ||
						c.app.toLowerCase() === type.integrationId.toLowerCase()
				)
			: []
	);
	// A type connected by signing in to the app (OAuth): saved, then signed in to (SYN-982).
	const signsIn = $derived(!!type?.oauthConfig);
	const managedApps = $derived(type?.managedApps ?? []);
	/** The platform's app to sign in with, or null for the workspace's own app's id and secret. */
	let managedApp = $state<string | null>(null);
	// A platform app stands in for the client id and secret of one's own.
	const OWN_APP_FIELDS = new Set(['client_id', 'client_secret']);
	const allFields = $derived(
		Object.entries(type?.formDefinition.fields ?? {}).sort(
			([, a], [, b]) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
		)
	);

	let title = $state('');
	let spaceId = $state('');
	let values = $state<Record<string, string | number>>({});
	let saving = $state(false);
	let error = $state<string | null>(null);

	// SFTP host-key scan state (inspect fingerprints before trusting into host_keys).
	let keyscanBusy = $state(false);
	let keyscanError = $state<string | null>(null);
	let scannedKeys = $state<SshKeyscanKey[]>([]);

	const fields = $derived(
		allFields.filter(
			([n, f]) =>
				evalCondition(f.conditions?.visible, values) && !(managedApp && OWN_APP_FIELDS.has(n))
		)
	);
	const fieldRequired = (f: ConnectionFormField): boolean =>
		!!f.required || (!!f.conditions?.required && evalCondition(f.conditions.required, values));

	const allSealedSet = $derived(
		new Set(type?.sealedFields ?? allFields.filter(([, f]) => f.secret).map(([n]) => n))
	);
	const trimmedSet = $derived(new Set(type?.trimmedFields ?? []));
	const firstDimension = $derived(tree.firstDimension());
	const spaces = $derived(
		tree.spaces.filter(
			(s) => s.parentId !== null && s.dimensionId === (firstDimension?.id ?? s.dimensionId)
		)
	);

	// A fresh form for each app; only reset when the picked app changes (never on background SSE space updates).
	let initializedFor = '';
	$effect(() => {
		const currentType = type;
		if (!currentType) {
			initializedFor = '';
			return;
		}
		if (initializedFor === currentType.integrationId) return;
		initializedFor = currentType.integrationId;
		untrack(() => {
			const base = currentType.displayName;
			const taken = (n: string) => existing.some((c) => c.title.toLowerCase() === n.toLowerCase());
			let n = base;
			for (let i = 2; taken(n); i++) n = `${base} ${i}`;
			title = n;
			const requestedSpace = page.url.searchParams.get('space');
			spaceId =
				requestedSpace && spaces.some((s) => s.id === requestedSpace)
					? requestedSpace
					: tree.top.id;
			const defaults: Record<string, string> = {};
			for (const [fieldName, f] of Object.entries(currentType.formDefinition.fields ?? {})) {
				if (f.default !== undefined && f.default !== null) {
					defaults[fieldName] = Array.isArray(f.default)
						? f.default.map(primitiveStr).filter(Boolean).join('\n')
						: primitiveStr(f.default);
				}
			}
			values = defaults;
			managedApp = currentType.managedApps?.[0]?.id ?? null;
			tested = null;
			testError = null;
			created = null;
			signIn.error = null;
			signIn.stopped = false;
			error = null;
			keyscanError = null;
			scannedKeys = [];
		});
	});
	const missing = $derived(
		!title.trim() || fields.some(([n, f]) => fieldRequired(f) && !strVal(values[n]).trim())
	);

	function parseArrayLines(raw: string): string[] {
		return raw
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean);
	}

	async function scanSshHostKey() {
		const host = strVal(values.host).trim();
		if (!host || keyscanBusy) return;
		keyscanBusy = true;
		keyscanError = null;
		scannedKeys = [];
		try {
			const portNum = Number(values.port);
			const res = await core.sshKeyscan({
				host,
				port: Number.isInteger(portNum) && portNum > 0 && portNum <= 65535 ? portNum : 22
			});
			scannedKeys = res.keys;
			if (!res.keys.length) {
				keyscanError = 'No SSH host keys were returned by that server.';
			}
		} catch (err) {
			keyscanError =
				err instanceof ApiRequestError ? err.message : 'Could not scan host key from that server.';
		} finally {
			keyscanBusy = false;
		}
	}

	function trustScannedKey(publicKey: string) {
		const existingLines = parseArrayLines(strVal(values.host_keys));
		if (!existingLines.includes(publicKey)) {
			values.host_keys = [...existingLines, publicKey].join('\n');
		}
	}

	function fieldOptions(f: ConnectionFormField): Array<{ value: string; label: string }> {
		if (f.control?.options?.length) {
			return f.control.options.map((opt) => ({
				value: primitiveStr(opt.value),
				label: opt.label
			}));
		}
		if (f.enumValues?.length) {
			return f.enumValues.map((v) => {
				const text = primitiveStr(v);
				return { value: text, label: text };
			});
		}
		return [];
	}

	// Signing in after saving (SYN-982): the connection saved, then its app signed in to.
	const signIn = new SignInFlow();
	/** The connection this form saved, still to be signed in to. */
	let created = $state<{ id: string; title: string } | null>(null);

	async function finishSignIn(c: { id: string; title: string }, win: Window | null) {
		const done = await signIn.start(c.id, win);
		if (!done) return;
		created = null;
		values = {};
		notify(
			done.pending
				? {
						tone: 'plain',
						title: `${c.title} is signed in`,
						text: 'A member confirms it on its page before workflows can use it.'
					}
				: { tone: 'plain', title: `${c.title} is connected`, text: 'Workflows can use it now.' }
		);
		await goto(returnTo ?? `/connections/${c.id}`);
	}

	/** The request the form would save, and the fields whose values are to be sealed. */
	function formRequest(t: ConnectionType): {
		req: CreateConnectionRequest;
		secretsToSeal: string[];
	} {
		const connectionParameters: Record<string, unknown> = {};
		if (signsIn && managedApp) connectionParameters.oauth_app = managedApp;
		const secretsToSeal: string[] = [];
		for (const [n, f] of fields) {
			const raw = strVal(values[n]);
			if (allSealedSet.has(n)) {
				if (raw.length > 0 || fieldRequired(f)) {
					connectionParameters[n] = { $entered: true };
					secretsToSeal.push(n);
				}
			} else if (f.type === 'array') {
				const lines = parseArrayLines(raw);
				if (lines.length || fieldRequired(f)) {
					connectionParameters[n] = lines;
				}
			} else if (f.type === 'boolean') {
				// A yes/no field is sent as one, not as the text "true".
				if (raw) connectionParameters[n] = raw === 'true';
			} else if (f.type === 'number' || f.type === 'integer') {
				const trimmed = raw.trim();
				if (trimmed) {
					const num = Number(trimmed);
					connectionParameters[n] = Number.isNaN(num) ? trimmed : num;
				}
			} else {
				const trimmed = raw.trim();
				if (trimmed || fieldRequired(f)) {
					connectionParameters[n] = trimmed;
				}
			}
		}
		return {
			req: { title: title.trim(), integrationId: t.integrationId, connectionParameters, spaceId },
			secretsToSeal
		};
	}

	/** `req` with the secrets entered for it sealed in this browser, under a fresh offer. */
	async function sealedRequest(
		req: CreateConnectionRequest,
		secretsToSeal: string[]
	): Promise<CreateConnectionRequest> {
		if (!secretsToSeal.length) return req;
		const offer = await core.connectionOffer(req);
		const plain = Object.fromEntries(
			secretsToSeal.map((n) => {
				const raw = strVal(values[n]);
				return [offer.fields?.[n] ?? n, trimmedSet.has(n) ? raw.trim() : raw];
			})
		);
		return {
			...req,
			connectionId: offer.connectionId,
			sealedSecrets: await sealSecrets(offer.offer, plain)
		};
	}

	// Testing before saving (SYN-981): the request Save would send, sealed the same way; nothing
	// is stored.
	let testing = $state(false);
	let tested = $state<ConnectionTestResult | null>(null);
	let testError = $state<string | null>(null);
	async function test() {
		if (!type || missing || testing || saving) return;
		testing = true;
		tested = null;
		testError = null;
		try {
			const { req, secretsToSeal } = formRequest(type);
			tested = await core.testUnsavedConnection(await sealedRequest(req, secretsToSeal));
		} catch (err) {
			testError =
				err instanceof ApiRequestError && err.code === 'not_testable'
					? `${type.displayName} is tested once it is saved: save it, then test it on its page.`
					: err instanceof ApiRequestError
						? err.message
						: 'The test could not run.';
		} finally {
			testing = false;
		}
	}

	async function connect(e: SubmitEvent) {
		e.preventDefault();
		if (!type || missing || saving || signIn.busy) return;
		if (created) {
			void finishSignIn(created, openSignInWindow());
			return;
		}
		// Opened now, while the click still counts: the requests below come first.
		const win = signsIn ? openSignInWindow() : null;
		saving = true;
		error = null;
		const { req, secretsToSeal } = formRequest(type);
		try {
			const { connectionId } = await core.createConnection(await sealedRequest(req, secretsToSeal));
			if (signsIn) {
				created = { id: connectionId, title: req.title };
				saving = false;
				await finishSignIn(created, win);
				return;
			}
			values = {};
			notify({
				tone: 'plain',
				title: `${req.title} is connected`,
				text: 'Workflows can use it now.'
			});
			await goto(returnTo ?? `/connections/${connectionId}`);
		} catch (err) {
			win?.close();
			error = err instanceof ApiRequestError ? err.message : 'The connection could not be saved.';
		} finally {
			saving = false;
		}
	}
	const field =
		'h-9 w-full rounded-control border border-hairline px-3 text-body focus:border-border-focus';
	const textareaField =
		'w-full rounded-control border border-hairline px-3 py-2 text-body focus:border-border-focus';
	const row = 'grid grid-cols-1 gap-1.5 sm:grid-cols-kv-lg sm:items-start sm:gap-4';
</script>

<div class="mx-auto max-w-narrow px-4 pt-8 pb-16 sm:px-8" data-testid="connect">
	<div class="flex items-start justify-between gap-4">
		<h1 class="workspace-heading">{type ? `Connect ${type.displayName}` : 'Connect an app'}</h1>
		<a
			href={cancelHref}
			class="inline-flex min-h-7 shrink-0 items-center text-support text-secondary hover:text-ink"
			data-testid="connect-cancel"
		>
			{returnTo ? 'Back' : 'Cancel'}
		</a>
	</div>
	<p class="mt-2 text-secondary">
		Runtara keeps the key sealed: it is used to call the app, and nobody can read it back, you
		included.
	</p>

	{#if loadError}
		<LoadError what="The apps" onretry={load} />
	{:else if types && !type}
		<section class="mt-8" aria-label="Apps" data-testid="app-picker">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<SectionHead title="APPS · {category || search.trim() ? shown.length : types.length}" />
				<input
					class="h-8 w-full rounded-control border border-hairline px-3 text-support focus:border-border-focus sm:w-60"
					placeholder="Find an app"
					aria-label="Find an app"
					bind:value={search}
					data-testid="app-search"
				/>
			</div>
			{#if categories.length > 1}
				<div
					class="mt-3 flex flex-wrap gap-1.5"
					role="group"
					aria-label="Filter by category"
					data-testid="app-categories"
				>
					<button
						type="button"
						aria-pressed={category === null}
						class="h-7 rounded-full border px-2.5 text-meta transition-colors {category === null
							? 'border-ink bg-ink font-medium text-white'
							: 'border-hairline bg-white text-secondary hover:border-border-strong hover:text-ink'}"
						onclick={() => (category = null)}
						data-testid="app-category"
					>
						All
					</button>
					{#each categories as cat (cat)}
						<button
							type="button"
							aria-pressed={category === cat}
							class="h-7 rounded-full border px-2.5 text-meta transition-colors {category === cat
								? 'border-ink bg-ink font-medium text-white'
								: 'border-hairline bg-white text-secondary hover:border-border-strong hover:text-ink'}"
							onclick={() => (category = category === cat ? null : cat)}
							data-testid="app-category"
						>
							{cat}
						</button>
					{/each}
				</div>
			{/if}
			<div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
				{#each shown as t (t.integrationId)}
					{@const count = existing.filter((c) => c.app === t.displayName).length}
					<button
						type="button"
						class="flex flex-col items-start rounded-container border border-hairline bg-white p-4 text-left hover:border-border-strong"
						onclick={() => choose(t)}
						data-testid="app"
					>
						<span class="font-semibold">{t.displayName}</span>
						<span class="mt-1 text-support text-muted">{t.summary || t.description || ''}</span>
						{#if t.oauthConfig}<span
								class="mt-2 inline-flex rounded-full border border-hairline bg-tint px-2 py-0.5 text-2xs font-medium text-muted"
								data-testid="app-oauth-badge"
							>
								Sign in to connect
							</span>{/if}
						{#if count}<span class="mt-2 text-support text-secondary">
								{count} already connected
							</span>{/if}
					</button>
				{/each}
			</div>
			{#if !shown.length}<p class="mt-3 text-support text-muted">
					No app like that. Try "HTTP API Key" or "HTTP Bearer Token" for any HTTP API that takes a
					key.
				</p>{/if}
		</section>
	{:else if type}
		<p class="mt-3 flex flex-wrap items-center gap-4 text-support">
			<button
				type="button"
				class="inline-flex min-h-7 items-center link"
				onclick={() => choose(null)}
				data-testid="change-app"
			>
				Pick another app
			</button>
			{#if returnTo}
				<a href={returnTo} class="inline-flex min-h-7 items-center link" data-testid="back-return">
					Back to workflow
				</a>
			{/if}
		</p>

		{#if have.length}
			<section class="mt-8" aria-label="Already connected" data-testid="already-have">
				<SectionHead title="ALREADY CONNECTED · {have.length}" />
				<p class="mt-2 text-support text-secondary">
					A connection works for every workflow in the workspace. Use one of these unless this needs
					a different account.
				</p>
				<ul class="mt-2 rounded-container border border-hairline">
					{#each have as c (c.id)}
						<li
							class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-row px-4 py-2.5 text-support first:border-t-0"
						>
							<a
								class="inline-flex min-h-7 min-w-0 flex-1 items-center truncate font-medium hover:underline"
								href="/connections/{c.id}"
							>
								{c.title}
							</a>
							<span class="text-muted">
								{c.spacePath || tree.top.name} · used by {c.usedBy}
								{c.usedBy === 1 ? 'workflow' : 'workflows'}
							</span>
							<span class="shrink-0 whitespace-nowrap">
								<Status tone={c.health.tone} text={c.health.text} />
							</span>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section class="mt-8" aria-label="New connection" data-testid="new-connection">
			<SectionHead title={have.length ? 'OR A NEW CONNECTION' : 'NEW CONNECTION'} />
			{#if !allowed}
				<p class="mt-3 text-support text-muted">You can see the apps but not connect them.</p>
			{:else}
				<form
					class="mt-2 flex flex-col gap-4 rounded-container border border-hairline p-4"
					onsubmit={connect}
				>
					<label class={row}>
						<span class="pt-2 text-support font-medium">
							Name <span class="text-failed-text" aria-hidden="true">*</span>
						</span>
						<input
							class={field}
							bind:value={title}
							maxlength={60}
							required
							aria-required="true"
							data-testid="connection-title"
						/>
					</label>
					{#if signsIn && managedApps.length}
						<fieldset class={row} data-testid="sign-in-app">
							<legend class="pt-2 text-support font-medium">Sign in with</legend>
							<span class="flex flex-col gap-2 text-support">
								{#each managedApps as a (a.id)}
									<label class="flex items-start gap-2">
										<input
											type="radio"
											name="managed-app"
											class="mt-1"
											checked={managedApp === a.id}
											onchange={() => (managedApp = a.id)}
										/>
										<span>
											<span class="font-medium">{a.displayName}</span>
											<span class="block text-muted">
												Runtara's own app: you only sign in and allow it.
											</span>
										</span>
									</label>
								{/each}
								<label class="flex items-start gap-2">
									<input
										type="radio"
										name="managed-app"
										class="mt-1"
										checked={managedApp === null}
										onchange={() => (managedApp = null)}
									/>
									<span>
										<span class="font-medium">Your own app</span>
										<span class="block text-muted">
											The client ID and secret of an app you registered with {type.displayName}.
										</span>
									</span>
								</label>
							</span>
						</fieldset>
					{/if}
					<label class={row}>
						<span class="pt-2 text-support font-medium">Lives in</span>
						<select class="{field} bg-white" bind:value={spaceId} data-testid="connection-space">
							<option value={tree.top.id}>{tree.top.name} (top level)</option>
							{#each spaces as s (s.id)}
								<option value={s.id}>
									{[...s.path.slice(1).map((p) => p.name), s.name].join(' › ')}
								</option>
							{/each}
						</select>
					</label>
					{#each fields as [name, f] (name)}
						{@const isRequired = fieldRequired(f)}
						{@const options = fieldOptions(f)}
						{@const isSelect = f.control?.kind === 'select' || options.length > 0}
						{@const isTextarea =
							f.control?.kind === 'textarea' ||
							f.control?.kind === 'secret_textarea' ||
							f.type === 'array'}
						<div class={row}>
							<label class="pt-2 text-support font-medium" for="field-{name}">
								{f.label ?? name}{#if isRequired}
									<span class="ml-1 text-failed-text" aria-hidden="true">*</span>{/if}
							</label>
							<span class="flex flex-col gap-1">
								{#if f.type === 'boolean' && !isSelect}
									<input
										id="field-{name}"
										type="checkbox"
										class="mt-2.5 size-4 self-start"
										checked={strVal(values[name]) === 'true'}
										onchange={(e) => (values[name] = e.currentTarget.checked ? 'true' : 'false')}
										data-testid="field-{name}"
									/>
								{:else if isSelect}
									<select
										id="field-{name}"
										class="{field} bg-white"
										required={isRequired}
										aria-required={isRequired ? 'true' : undefined}
										bind:value={values[name]}
										data-testid="field-{name}"
									>
										{#each options as opt (opt.value)}
											<option value={opt.value}>{opt.label}</option>
										{/each}
									</select>
								{:else if isTextarea}
									<textarea
										id="field-{name}"
										class="{textareaField} {f.secret || f.type === 'array' ? 'mono' : ''}"
										rows={f.control?.kind === 'secret_textarea' ? 5 : 3}
										autocomplete="off"
										spellcheck="false"
										placeholder={f.placeholder ?? ''}
										required={isRequired}
										aria-required={isRequired ? 'true' : undefined}
										bind:value={values[name]}
										data-testid="field-{name}"></textarea>
								{:else}
									<input
										id="field-{name}"
										class="{field} {f.secret ? 'mono' : ''}"
										type={f.secret
											? 'password'
											: f.type === 'number' || f.type === 'integer'
												? 'number'
												: 'text'}
										autocomplete={f.secret ? 'new-password' : 'off'}
										placeholder={f.placeholder ?? ''}
										required={isRequired}
										aria-required={isRequired ? 'true' : undefined}
										bind:value={values[name]}
										data-testid="field-{name}"
									/>
								{/if}
								{#if type.integrationId === 'sftp' && name === 'host_keys'}
									<div class="mt-1 flex flex-col gap-2">
										<div class="flex flex-wrap items-center gap-2">
											<Button
												variant="secondary"
												type="button"
												disabled={!strVal(values.host).trim() || keyscanBusy}
												onclick={scanSshHostKey}
												testid="sftp-keyscan-btn"
											>
												{keyscanBusy ? 'Fetching host key…' : 'Fetch host key'}
											</Button>
											<span class="text-meta text-muted">
												Verify the SHA-256 fingerprint out of band before trusting.
											</span>
										</div>
										{#if keyscanError}
											<p
												class="text-support text-failed-text"
												role="alert"
												data-testid="sftp-keyscan-error"
											>
												{keyscanError}
											</p>
										{/if}
										{#if scannedKeys.length}
											<ul
												class="flex flex-col gap-2 rounded-control border border-hairline bg-white p-3"
												data-testid="sftp-keyscan-results"
											>
												{#each scannedKeys as k (k.publicKey)}
													{@const trusted = parseArrayLines(strVal(values.host_keys)).includes(
														k.publicKey
													)}
													<li
														class="flex flex-wrap items-center justify-between gap-2 text-support"
													>
														<span class="flex min-w-0 flex-col">
															<span class="font-medium">{k.algorithm}</span>
															<code class="truncate mono text-meta text-secondary">
																{k.fingerprint}
															</code>
														</span>
														<Button
															variant="secondary"
															type="button"
															disabled={trusted}
															onclick={() => trustScannedKey(k.publicKey)}
															testid="sftp-trust-key"
														>
															{trusted ? 'Trusted' : 'Trust this host key'}
														</Button>
													</li>
												{/each}
											</ul>
										{/if}
									</div>
								{/if}
								{#if f.summary || f.description}
									<span class="text-support text-muted">{f.summary || f.description}</span>
								{/if}
								{#if f.secret}
									<span class="text-meta text-muted">
										Sealed in your browser before it is sent.
									</span>
								{/if}
							</span>
						</div>
					{/each}
					{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
					{#if signsIn}
						<SignInNotes flow={signIn} saved={created} app={type.displayName} />
					{/if}
					{#if tested || testError}
						<TestResultNote result={tested} error={testError} />
					{/if}
					<div class="flex justify-end gap-2">
						{#if type.testableBeforeSave && !signsIn}
							<Button
								variant="secondary"
								type="button"
								disabled={missing || testing || saving}
								onclick={() => void test()}
								testid="test-unsaved-connection"
							>
								{testing ? 'Testing…' : 'Test'}
							</Button>
						{/if}
						{#if signIn.busy}
							<Button variant="text" type="button" onclick={() => signIn.cancel()}>
								Stop waiting
							</Button>
						{/if}
						<Button
							variant="primary"
							type="submit"
							disabled={missing || saving || signIn.busy}
							testid="save-connection"
						>
							{saving
								? 'Connecting…'
								: signIn.busy
									? 'Signing in…'
									: created
										? `Sign in to ${type.displayName} again`
										: signsIn
											? `Sign in to ${type.displayName}`
											: `Connect ${type.displayName}`}
						</Button>
					</div>
				</form>
			{/if}
		</section>
	{/if}
</div>
