<script lang="ts">
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { ConnectionDetail, ConnectionStatus, ConnectionType } from '#lib/api/types.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import {
		buildUpdate,
		editFields,
		fieldOfError,
		initialValues,
		isConflict,
		missingFields,
		saveUpdate,
		visibleFields,
		type EditDraft,
		type EditField
	} from './update-connection';

	// Editing a connection in place (connection-credentials brief): its name, its settings, and
	// a new key for any secret. The id stays, so every workflow bound to it keeps it. A secret is
	// never shown, only whether it is set; a new one is typed only when it is replaced.
	let {
		open = $bindable(false),
		connectionId,
		reconnect = false,
		onsaved
	}: {
		open: boolean;
		connectionId: string;
		/** Opened from Reconnect: its secrets start ready to be replaced. */
		reconnect?: boolean;
		/** After a save, with the connection as the server now has it. */
		onsaved?: (saved: ConnectionDetail, before: ConnectionStatus) => void;
	} = $props();

	type Values = Record<string, string | boolean>;

	let loading = $state(false);
	let loadError = $state(false);
	let detail = $state<ConnectionDetail | null>(null);
	let type = $state<ConnectionType | null>(null);
	let fields = $state<EditField[]>([]);
	let title = $state('');
	let values = $state<Values>({});
	let original = $state<Values>({});
	// New secrets live here only until they are sealed; then they are dropped.
	let secrets = $state<Record<string, string>>({});
	let replacing = $state<string[]>([]);
	let clearing = $state<string[]>([]);
	let fieldErrors = $state<Record<string, string>>({});
	let error = $state<string | null>(null);
	let conflict = $state(false);
	let saving = $state(false);

	async function load() {
		loading = true;
		loadError = false;
		try {
			const [c, t] = await Promise.all([core.connection(connectionId), core.connectionTypes()]);
			const d = c.connection;
			const ty = t.connectionTypes.find((x) => x.integrationId === d.integrationId) ?? null;
			detail = d;
			type = ty;
			fields = ty ? editFields(ty) : [];
			title = d.title;
			const projection = d.editProjection ?? { values: {}, secretState: {}, version: d.updatedAt };
			original = initialValues(fields, projection);
			values = { ...original };
			secrets = {};
			clearing = [];
			fieldErrors = {};
			// Reconnect: the secrets that are set start open, ready for the new key.
			replacing = reconnect
				? fields.filter((f) => f.kind === 'secret').map((f) => f.name)
				: fields
						.filter((f) => f.kind === 'secret' && !projection.secretState[f.name]?.configured)
						.map((f) => f.name);
		} catch {
			loadError = true;
		} finally {
			loading = false;
		}
	}

	let opened = false;
	$effect(() => {
		if (open && !opened) {
			opened = true;
			error = null;
			conflict = false;
			void load();
		}
		if (!open) {
			opened = false;
			secrets = {};
		}
	});

	const projection = $derived(detail?.editProjection ?? null);
	const shown = $derived(visibleFields(fields, values));
	const editable = $derived(!!type && !type.oauthConfig && !!projection);

	function draft(): EditDraft {
		return {
			version: projection?.version ?? detail?.updatedAt ?? '',
			title,
			originalTitle: detail?.title ?? '',
			fields,
			original,
			values,
			secrets,
			clearing,
			secretState: projection?.secretState ?? {}
		};
	}

	/** `rec` without `key`. */
	function without<T>(rec: Record<string, T>, key: string): Record<string, T> {
		return Object.fromEntries(Object.entries(rec).filter(([k]) => k !== key));
	}

	function edited(name: string) {
		error = null;
		if (fieldErrors[name]) {
			fieldErrors = without(fieldErrors, name);
		}
	}

	function replace(name: string) {
		replacing = [...replacing, name];
		clearing = clearing.filter((n) => n !== name);
		queueMicrotask(() => document.getElementById(`edit-field-${name}`)?.focus());
	}
	function keep(name: string) {
		replacing = replacing.filter((n) => n !== name);
		clearing = clearing.filter((n) => n !== name);
		secrets = without(secrets, name);
		edited(name);
	}
	function clearSecret(name: string) {
		clearing = [...clearing, name];
		replacing = replacing.filter((n) => n !== name);
		secrets = without(secrets, name);
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!detail || !editable || saving) return;
		error = null;
		conflict = false;
		const d = draft();
		if (!d.title.trim()) {
			fieldErrors = { ...fieldErrors, __title: 'Give it a name.' };
			return;
		}
		const missing = missingFields(d);
		if (missing.length) {
			fieldErrors = Object.fromEntries(missing.map((n) => [n, 'Fill this in.']));
			document.getElementById(`edit-field-${missing[0]}`)?.focus();
			return;
		}
		const built = buildUpdate(d);
		if (!built.changes) {
			open = false;
			return;
		}
		const before = detail.status;
		const typed = { ...secrets };
		// Typed secrets leave the form as soon as they are handed to the save.
		secrets = {};
		saving = true;
		try {
			const saved = await saveUpdate(connectionId, built, (n) => {
				const f = fields.find((x) => x.name === n);
				const v = typed[n] ?? '';
				return f?.trimmed ? v.trim() : v;
			});
			open = false;
			onsaved?.(saved, before);
		} catch (err) {
			if (isConflict(err)) {
				// Someone saved first. Start again from what they saved; sealed keys can't be reused.
				await load();
				conflict = true;
			} else if (err instanceof ApiRequestError && (err.status === 400 || err.status === 422)) {
				const name = fieldOfError(err.message, fields);
				if (name) fieldErrors = { ...fieldErrors, [name]: err.message };
				else error = err.message;
				if (built.toSeal.length)
					error = `${error ? `${error} ` : ''}Enter the new key again: it is not kept after a try.`;
			} else {
				error =
					err instanceof ApiRequestError && err.status === 403
						? 'Your role does not let you change connections.'
						: 'The connection could not be saved. Try again in a moment.';
			}
		} finally {
			saving = false;
		}
	}

	const input =
		'h-9 w-full rounded-control border bg-white px-3 text-body focus:border-border-focus disabled:bg-tint';
	const border = (name: string) => (fieldErrors[name] ? 'border-failed' : 'border-hairline');
</script>

<Dialog
	bind:open
	title={detail ? `${reconnect ? 'Reconnect' : 'Edit'} ${detail.title}` : 'Edit connection'}
	width={520}
>
	{#if loading && !detail}
		<p class="mt-4 text-support text-muted">Opening the connection…</p>
	{:else if loadError}
		<div class="mt-4 flex items-center gap-3">
			<p class="text-support text-failed-text" role="alert">The connection could not be opened.</p>
			<Button variant="secondary" onclick={() => void load()}>Try again</Button>
		</div>
	{:else if detail && type?.oauthConfig}
		<p class="mt-4 text-support text-secondary" data-testid="edit-oauth">
			{type.displayName} connects by signing in, which the console can't change yet.
		</p>
	{:else if detail && !editable}
		<p class="mt-4 text-support text-secondary">This connection can't be edited here.</p>
	{:else if detail}
		<form class="mt-4 flex flex-col gap-4" onsubmit={save} novalidate data-testid="edit-connection">
			<p class="text-support text-secondary">
				{reconnect
					? 'Enter the new key. Workflows that use this connection keep it, and use the new key from their next run.'
					: 'Changes apply to every workflow that uses this connection, from its next run.'}
			</p>
			{#if conflict}
				<p
					class="rounded-control bg-waiting-surface px-3 py-2 text-support text-waiting-text"
					role="alert"
					data-testid="edit-conflict"
				>
					Someone else saved this connection while you had it open. It now shows what they saved.
					Make your change again, and enter any new key again.
				</p>
			{/if}

			<div class="flex flex-col gap-1.5">
				<label for="edit-field-__title" class="text-support font-medium">Name</label>
				<input
					id="edit-field-__title"
					class="{input} {border('__title')}"
					maxlength={60}
					bind:value={title}
					oninput={() => edited('__title')}
					data-testid="edit-title"
				/>
				{#if fieldErrors.__title}<p class="text-meta text-failed-text">
						{fieldErrors.__title}
					</p>{/if}
			</div>

			{#each shown as f (f.name)}
				{@const label = f.field.label ?? f.name}
				{@const state = projection?.secretState[f.name]}
				<div class="flex flex-col gap-1.5" data-field={f.name}>
					{#if f.control === 'checkbox'}
						<label class="flex items-center gap-2 text-support">
							<input
								id="edit-field-{f.name}"
								type="checkbox"
								class="size-4 accent-ink"
								checked={values[f.name] === true}
								disabled={f.kind === 'shown'}
								onchange={(e) => {
									values[f.name] = e.currentTarget.checked;
									edited(f.name);
								}}
							/>
							<span class="font-medium">{label}</span>
						</label>
					{:else}
						<label for="edit-field-{f.name}" class="text-support font-medium">{label}</label>
						{#if f.kind === 'shown'}
							<p id="edit-field-{f.name}" class="text-support text-secondary">
								{String(values[f.name] ?? '') || '—'}
							</p>
						{:else if f.kind === 'secret' && clearing.includes(f.name)}
							<p class="flex items-center gap-3 text-support" data-testid="secret-clearing">
								<span class="text-failed-text">Will be cleared</span>
								<button type="button" class="link" onclick={() => keep(f.name)}>Undo</button>
							</p>
						{:else if f.kind === 'secret' && state?.configured && !replacing.includes(f.name)}
							<p class="flex items-center gap-3 text-support" data-testid="secret-set">
								<span class="text-secondary">Set</span>
								<button
									type="button"
									class="link"
									onclick={() => replace(f.name)}
									data-testid="replace-{f.name}"
								>
									Replace
								</button>
								{#if state.clearable}
									<button
										type="button"
										class="link text-failed-text"
										onclick={() => clearSecret(f.name)}
									>
										Clear
									</button>
								{/if}
							</p>
						{:else if f.kind === 'secret'}
							{#if f.control === 'textarea'}
								<textarea
									id="edit-field-{f.name}"
									class="w-full rounded-control border bg-white px-3 py-2 mono text-body {border(
										f.name
									)}"
									rows="5"
									autocomplete="off"
									spellcheck="false"
									placeholder={state?.configured
										? 'Paste the new value'
										: (f.field.placeholder ?? '')}
									value={secrets[f.name] ?? ''}
									oninput={(e) => {
										secrets[f.name] = e.currentTarget.value;
										edited(f.name);
									}}></textarea>
							{:else}
								<input
									id="edit-field-{f.name}"
									class="{input} mono {border(f.name)}"
									type="password"
									autocomplete="new-password"
									placeholder={state?.configured
										? 'Type the new value'
										: (f.field.placeholder ?? '')}
									value={secrets[f.name] ?? ''}
									oninput={(e) => {
										secrets[f.name] = e.currentTarget.value;
										edited(f.name);
									}}
									data-testid="secret-{f.name}"
								/>
							{/if}
							<span class="flex flex-wrap items-center gap-3 text-meta text-muted">
								Sealed in your browser before it is sent.
								{#if state?.configured}
									<button type="button" class="link" onclick={() => keep(f.name)}>
										Keep the current one
									</button>
								{/if}
							</span>
						{:else if f.control === 'select'}
							<select
								id="edit-field-{f.name}"
								class="{input} {border(f.name)}"
								value={String(values[f.name] ?? '')}
								onchange={(e) => {
									values[f.name] = e.currentTarget.value;
									edited(f.name);
								}}
							>
								{#each f.options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
							</select>
						{:else if f.control === 'textarea'}
							<textarea
								id="edit-field-{f.name}"
								class="w-full rounded-control border bg-white px-3 py-2 text-body {f.field.type ===
								'array'
									? 'mono'
									: ''} {border(f.name)}"
								rows="3"
								spellcheck="false"
								placeholder={f.field.placeholder ?? ''}
								value={String(values[f.name] ?? '')}
								oninput={(e) => {
									values[f.name] = e.currentTarget.value;
									edited(f.name);
								}}></textarea>
						{:else}
							<input
								id="edit-field-{f.name}"
								class="{input} {border(f.name)}"
								type={f.control === 'number' ? 'number' : 'text'}
								autocomplete="off"
								placeholder={f.field.placeholder ?? ''}
								value={String(values[f.name] ?? '')}
								oninput={(e) => {
									values[f.name] = e.currentTarget.value;
									edited(f.name);
								}}
							/>
						{/if}
					{/if}
					{#if fieldErrors[f.name]}
						<p class="text-meta text-failed-text" data-testid="edit-field-error">
							{fieldErrors[f.name]}
						</p>
					{:else if (f.field.summary || f.field.description) && f.kind !== 'secret'}
						<p class="text-meta text-muted">{f.field.summary || f.field.description}</p>
					{/if}
				</div>
			{/each}

			{#if error}
				<p class="text-support text-failed-text" role="alert" data-testid="edit-error">{error}</p>
			{/if}
			<div class="flex justify-end gap-2 border-t border-row pt-3">
				<Button variant="text" onclick={() => (open = false)}>Cancel</Button>
				<Button variant="primary" type="submit" disabled={saving} testid="edit-save">
					{saving ? 'Saving…' : 'Save'}
				</Button>
			</div>
		</form>
	{/if}
</Dialog>
