<script lang="ts" module>
	/** A connection Run now can offer for a `connection` input. */
	export interface ConnectionOption {
		id: string;
		title: string;
		/** The app's name, as Library shows it. */
		app: string;
		/** Its integration id, when known: a field's `integration` names one. */
		integrationId?: string;
	}
</script>

<script lang="ts">
	import type { SchemaField } from '#lib/api/types.js';
	import BlobUploadField from '#lib/blobs/BlobUploadField.svelte';
	import {
		blankItem,
		fieldLabel,
		inputKind,
		isNeeded,
		isShown,
		orderedFields,
		placeholderOf,
		type Drafts
	} from './run-inputs';
	import RunInputField from './RunInputField.svelte';

	// One input of Run now's form, with the control its type needs (run-inputs.ts). An object
	// with named fields and a list draw their parts with this same component.
	let {
		name,
		field,
		value,
		onset,
		path,
		needed,
		label,
		errors,
		connections,
		disabled = false,
		onedit
	}: {
		name: string;
		field: SchemaField;
		value: unknown;
		/** Puts a new draft in its place. */
		onset: (value: unknown) => void;
		/** Where its error is kept: "orders.0.qty". Also its element id. */
		path: string;
		needed: boolean;
		/** Overrides the field's own label (a list's "Item 2"). */
		label?: string;
		errors: Record<string, string>;
		connections: ConnectionOption[];
		disabled?: boolean;
		onedit: (path: string) => void;
	} = $props();

	const kind = $derived(inputKind(field));
	const id = $derived(`run-input-${path.replace(/[^a-zA-Z0-9_-]/g, '-')}`);
	const error = $derived(errors[path]);
	const errorId = $derived(`${id}-error`);
	const shownLabel = $derived(label ?? fieldLabel(name, field));
	const hint = $derived(field.description?.trim() ?? '');
	const placeholder = $derived(placeholderOf(field));

	const inputClass = $derived(
		`h-9 w-full rounded-control border bg-white px-3 text-support text-ink disabled:bg-tint disabled:text-secondary ${error ? 'border-failed' : 'border-hairline focus:border-border-focus'}`
	);

	// Connections that fit: of the app the field names, when it names one.
	const fitting = $derived(
		field.integration
			? connections.filter((c) => c.integrationId === field.integration)
			: connections
	);

	const options = $derived(
		(field.enum ?? []).map((v, i) => {
			const named = field.enumOptions?.find((o) => JSON.stringify(o.value) === JSON.stringify(v));
			return {
				index: String(i),
				label: named?.label ?? (typeof v === 'string' ? v : JSON.stringify(v)),
				description: named?.description ?? null
			};
		})
	);
	const chosen = $derived(options.find((o) => o.index === value));

	const yesNo = $derived({
		yes: field.enumOptions?.find((o) => o.value === true)?.label ?? 'Yes',
		no: field.enumOptions?.find((o) => o.value === false)?.label ?? 'No'
	});

	function set(v: unknown) {
		onset(v);
		onedit(path);
	}

	// A list's items, and an object's fields, as drafts of their own.
	const items = $derived(Array.isArray(value) ? (value as unknown[]) : []);
	const group = $derived(
		value && typeof value === 'object' && !Array.isArray(value) ? (value as Drafts) : {}
	);
	const itemNoun = $derived(field.items?.label?.trim().toLowerCase() || 'item');

	function addItem() {
		set([...items, blankItem(field)]);
	}
	function removeItem(i: number) {
		set(items.filter((_, j) => j !== i));
	}
</script>

{#snippet head()}
	<div class="mb-1 flex items-baseline gap-1 text-support">
		<label for={id} class="font-medium text-ink">{shownLabel}</label>
		{#if !needed}<span class="text-muted">· optional</span>{/if}
	</div>
	{#if hint}<p class="mb-1.5 text-meta text-muted">{hint}</p>{/if}
{/snippet}

{#snippet problem()}
	{#if error}
		<p id={errorId} class="mt-1 text-meta text-failed-text" data-testid="run-input-error">
			{error}
		</p>
	{/if}
{/snippet}

<div data-testid="run-input" data-kind={kind} data-path={path}>
	{#if kind === 'group'}
		<fieldset class="min-w-0 rounded-control border border-hairline px-3 pt-1 pb-3">
			<legend class="px-1 text-support font-medium text-ink">
				{shownLabel}{#if !needed}<span class="font-normal text-muted"> · optional</span>{/if}
			</legend>
			{#if hint}<p class="mb-2 text-meta text-muted">{hint}</p>{/if}
			<div class="flex flex-col gap-3">
				{#each orderedFields(field.properties ?? {}).filter( ([, f]) => isShown(f, field.properties ?? {}, group) ) as [key, sub] (key)}
					<RunInputField
						name={key}
						field={sub}
						value={group[key]}
						onset={(v) => {
							group[key] = v;
						}}
						path="{path}.{key}"
						needed={isNeeded(sub, field.properties ?? {}, group)}
						{errors}
						{connections}
						{disabled}
						{onedit}
					/>
				{/each}
			</div>
			{@render problem()}
		</fieldset>
	{:else if kind === 'list'}
		<fieldset class="min-w-0">
			<legend class="mb-1 text-support">
				<span class="font-medium text-ink">{shownLabel}</span>
				{#if !needed}<span class="text-muted">· optional</span>{/if}
			</legend>
			{#if hint}<p class="mb-1.5 text-meta text-muted">{hint}</p>{/if}
			<div class="flex flex-col gap-2">
				{#each items as item, i (i)}
					<div class="flex items-start gap-2" data-testid="run-input-item">
						<div class="min-w-0 flex-1">
							<RunInputField
								{name}
								field={field.items!}
								value={item}
								onset={(v) => {
									items[i] = v;
								}}
								path="{path}.{i}"
								needed={true}
								label="{field.items?.label?.trim() || shownLabel} {i + 1}"
								{errors}
								{connections}
								{disabled}
								{onedit}
							/>
						</div>
						<button
							type="button"
							class="mt-6 h-9 shrink-0 rounded-control px-2 text-meta text-secondary hover:bg-tint hover:text-ink disabled:text-muted"
							aria-label="Remove {field.items?.label?.trim() || shownLabel} {i + 1}"
							{disabled}
							onclick={() => removeItem(i)}
						>
							Remove
						</button>
					</div>
				{/each}
				<div>
					<button
						type="button"
						class="inline-flex h-8 items-center rounded-control border border-dashed border-hairline px-3 text-support text-secondary hover:bg-tint hover:text-ink disabled:text-muted"
						{disabled}
						onclick={addItem}
						data-testid="run-input-add"
					>
						+ Add {items.length
							? `another ${itemNoun}`
							: `an ${itemNoun}`.replace(/^an ([^aeiou])/, 'a $1')}
					</button>
				</div>
			</div>
			{@render problem()}
		</fieldset>
	{:else if kind === 'onoff' && needed}
		<label class="flex items-center gap-2 text-support text-ink">
			<input
				{id}
				type="checkbox"
				role="switch"
				class="size-4 accent-ink"
				checked={value === true}
				{disabled}
				aria-describedby={error ? errorId : undefined}
				onchange={(e) => set(e.currentTarget.checked)}
			/>
			<span class="font-medium">{shownLabel}</span>
		</label>
		{#if hint}<p class="mt-1 ml-6 text-meta text-muted">{hint}</p>{/if}
		{@render problem()}
	{:else}
		{@render head()}
		{#if kind === 'onoff'}
			<!-- Optional: leaving it as it is lets the workflow decide. -->
			<select
				{id}
				class={inputClass}
				{disabled}
				aria-describedby={error ? errorId : undefined}
				value={value === true ? 'yes' : value === false ? 'no' : ''}
				onchange={(e) => {
					const v = e.currentTarget.value;
					set(v === 'yes' ? true : v === 'no' ? false : null);
				}}
			>
				<option value="">Leave as it is</option>
				<option value="yes">{yesNo.yes}</option>
				<option value="no">{yesNo.no}</option>
			</select>
		{:else if kind === 'choice'}
			<select
				{id}
				class={inputClass}
				{disabled}
				aria-required={needed ? 'true' : undefined}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				value={value as string}
				onchange={(e) => set(e.currentTarget.value)}
			>
				<option value="" disabled={needed}>{needed ? 'Pick one…' : 'Leave as it is'}</option>
				{#each options as o (o.index)}<option value={o.index}>{o.label}</option>{/each}
			</select>
			{#if chosen?.description}<p class="mt-1 text-meta text-muted">{chosen.description}</p>{/if}
		{:else if kind === 'connection'}
			{#if fitting.length}
				<select
					{id}
					class={inputClass}
					{disabled}
					aria-required={needed ? 'true' : undefined}
					aria-invalid={error ? 'true' : undefined}
					aria-describedby={error ? errorId : undefined}
					value={value as string}
					onchange={(e) => set(e.currentTarget.value)}
				>
					<option value="" disabled={needed}>{needed ? 'Pick a connection…' : 'None'}</option>
					{#each fitting as c (c.id)}<option value={c.id}>{c.title} · {c.app}</option>{/each}
				</select>
			{:else}
				<p {id} class="text-support text-secondary" data-testid="run-input-no-connection">
					No connection fits yet.
					<a
						class="text-ink underline"
						href="/connect{field.integration
							? `?app=${encodeURIComponent(field.integration)}`
							: ''}"
					>
						Connect an app
					</a>, then come back to run it.
				</p>
			{/if}
		{:else if kind === 'file'}
			<BlobUploadField
				{id}
				bind:value={() => value, (v) => set(v)}
				{disabled}
				required={needed}
				invalid={Boolean(error)}
				describedBy={error ? errorId : undefined}
			/>
		{:else if kind === 'json'}
			<textarea
				{id}
				rows="4"
				spellcheck="false"
				class="w-full rounded-control border bg-white px-3 py-2 mono text-meta text-ink disabled:bg-tint {error
					? 'border-failed'
					: 'border-hairline focus:border-border-focus'}"
				placeholder={placeholder ||
					(field.type === 'array' ? '["first", "second"]' : '{"name": "value"}')}
				{disabled}
				aria-required={needed ? 'true' : undefined}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				value={value as string}
				oninput={(e) => set(e.currentTarget.value)}></textarea>
			{#if !error}<p class="mt-1 text-meta text-muted">
					Written as JSON{field.type === 'array' ? ': a list in [ ]' : ': fields in { }'}.
				</p>{/if}
		{:else if kind === 'longtext'}
			<textarea
				{id}
				rows="4"
				class="w-full rounded-control border bg-white px-3 py-2 text-support text-ink disabled:bg-tint {error
					? 'border-failed'
					: 'border-hairline focus:border-border-focus'}"
				{placeholder}
				{disabled}
				aria-required={needed ? 'true' : undefined}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				value={value as string}
				oninput={(e) => set(e.currentTarget.value)}></textarea>
		{:else}
			<input
				{id}
				type={kind === 'number' || kind === 'integer'
					? 'number'
					: kind === 'datetime'
						? 'datetime-local'
						: kind === 'text'
							? 'text'
							: kind}
				step={kind === 'integer' ? '1' : kind === 'number' ? 'any' : undefined}
				min={kind === 'number' || kind === 'integer' ? (field.min ?? undefined) : undefined}
				max={kind === 'number' || kind === 'integer' ? (field.max ?? undefined) : undefined}
				autocomplete={kind === 'password' ? 'new-password' : 'off'}
				class={kind === 'color' ? `${inputClass} w-20 px-1` : inputClass}
				{placeholder}
				{disabled}
				aria-required={needed ? 'true' : undefined}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				value={value as string}
				oninput={(e) => set(e.currentTarget.value)}
			/>
		{/if}
		{@render problem()}
	{/if}
</div>
