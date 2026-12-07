<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import { page } from '$app/state';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { ConnectionSummary, ConnectionType } from '#lib/api/types.js';
	import { safePath } from '#lib/app/access.js';
	import { spaceTree } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { can } from '#lib/app/session.svelte.js';
	import SectionHead from '#lib/items/SectionHead.svelte';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Status from '#lib/ui/Status.svelte';
	import { sealSecrets } from './seal';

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
	const shown = $derived(
		(types ?? []).filter((t) =>
			`${t.displayName} ${t.category ?? ''} ${t.description ?? ''}`
				.toLowerCase()
				.includes(search.trim().toLowerCase())
		)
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
	const fields = $derived(Object.entries(type?.formDefinition.fields ?? {}));
	const secrets = $derived(
		type?.sealedFields ?? fields.filter(([, f]) => f.secret).map(([n]) => n)
	);
	const sealedSet = $derived(new Set(secrets));
	const trimmedSet = $derived(new Set(type?.trimmedFields ?? []));
	const firstDimension = $derived(tree.firstDimension());
	const spaces = $derived(
		tree.spaces.filter(
			(s) => s.parentId !== null && s.dimensionId === (firstDimension?.id ?? s.dimensionId)
		)
	);

	let title = $state('');
	let spaceId = $state('');
	let values = $state<Record<string, string>>({});
	let saving = $state(false);
	let error = $state<string | null>(null);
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
			values = {};
			error = null;
		});
	});
	const missing = $derived(
		!title.trim() || fields.some(([n, f]) => f.required && !(values[n] ?? '').trim())
	);

	async function connect(e: SubmitEvent) {
		e.preventDefault();
		if (!type || missing || saving) return;
		saving = true;
		error = null;
		const connectionParameters: Record<string, unknown> = {};
		for (const [n] of fields)
			connectionParameters[n] = sealedSet.has(n) ? { $entered: true } : (values[n] ?? '').trim();
		const req = {
			title: title.trim(),
			integrationId: type.integrationId,
			connectionParameters,
			spaceId
		};
		try {
			let sealed: { connectionId?: string; sealedSecrets?: Record<string, unknown> } = {};
			if (secrets.length) {
				const offer = await core.connectionOffer(req);
				const plain = Object.fromEntries(
					secrets.map((n) => {
						const raw = values[n] ?? '';
						return [offer.fields?.[n] ?? n, trimmedSet.has(n) ? raw.trim() : raw];
					})
				);
				sealed = {
					connectionId: offer.connectionId,
					sealedSecrets: await sealSecrets(offer.offer, plain)
				};
			}
			const { connectionId } = await core.createConnection({ ...req, ...sealed });
			values = {};
			notify({
				tone: 'plain',
				title: `${req.title} is connected`,
				text: 'Workflows can use it now.'
			});
			await goto(returnTo ?? `/connections/${connectionId}`);
		} catch (err) {
			error = err instanceof ApiRequestError ? err.message : 'The connection could not be saved.';
		} finally {
			saving = false;
		}
	}
	const field =
		'h-9 w-full rounded-control border border-hairline px-3 text-body focus:border-border-focus';
	const row = 'grid grid-cols-1 gap-1.5 sm:grid-cols-kv-lg sm:items-start sm:gap-4';
</script>

<div class="mx-auto max-w-narrow px-4 pt-8 pb-16 sm:px-8" data-testid="connect">
	<h1 class="workspace-heading">{type ? `Connect ${type.displayName}` : 'Connect an app'}</h1>
	<p class="mt-2 text-secondary">
		Runtara keeps the key sealed: it is used to call the app, and nobody can read it back, you
		included.
	</p>

	{#if loadError}
		<LoadError what="The apps" onretry={load} />
	{:else if types && !type}
		<section class="mt-8" aria-label="Apps" data-testid="app-picker">
			<div class="flex flex-wrap items-center justify-between gap-3">
				<SectionHead title="APPS · {types.length}" />
				<input
					class="h-8 w-full rounded-control border border-hairline px-3 text-support focus:border-border-focus sm:w-60"
					placeholder="Find an app"
					aria-label="Find an app"
					bind:value={search}
					data-testid="app-search"
				/>
			</div>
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
						<span class="mt-1 text-support text-muted">{t.description ?? ''}</span>
						{#if count}<span class="mt-2 text-support text-secondary">
								{count} already connected
							</span>{/if}
					</button>
				{/each}
			</div>
			{#if !shown.length}<p class="mt-3 text-support text-muted">
					No app like that. Try "Another API" for any HTTP API that takes a key.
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
			{#if type.oauthConfig}
				<p class="mt-3 text-support text-muted" data-testid="oauth-not-designed">
					{type.displayName} uses sign-in authentication, which is not available in the console yet.
				</p>
			{:else if !allowed}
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
						<label class={row}>
							<span class="pt-2 text-support font-medium">
								{f.label ?? name}{#if f.required}
									<span class="ml-1 text-failed-text" aria-hidden="true">*</span>{/if}
							</span>
							<span class="flex flex-col gap-1">
								<input
									class="{field} {f.secret ? 'mono' : ''}"
									type={f.secret ? 'password' : 'text'}
									autocomplete={f.secret ? 'new-password' : 'off'}
									placeholder={f.placeholder ?? ''}
									required={!!f.required}
									aria-required={f.required ? 'true' : undefined}
									bind:value={values[name]}
									data-testid="field-{name}"
								/>
								{#if f.description}
									<span class="text-support text-muted">{f.description}</span>
								{/if}
								{#if f.secret}
									<span class="text-meta text-muted">
										Sealed in your browser before it is sent.
									</span>
								{/if}
							</span>
						</label>
					{/each}
					{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
					<div class="flex justify-end gap-2">
						<Button
							variant="primary"
							type="submit"
							disabled={missing || saving}
							testid="save-connection"
						>
							{saving ? 'Connecting…' : `Connect ${type.displayName}`}
						</Button>
					</div>
				</form>
			{/if}
		</section>
	{/if}
</div>
