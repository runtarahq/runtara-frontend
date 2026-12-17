<script lang="ts">
	import type { SchemaField } from '#lib/api/types.js';
	import BlobUploadField from '#lib/blobs/BlobUploadField.svelte';
	import { humanise, initialFormValues, isRequired, isVisible } from '#lib/domain/decisions.js';

	// An answer that is not a single choice: a form generated from the wait step's responseSchema.
	let {
		schema,
		values = $bindable<Record<string, unknown>>({}),
		errors = {},
		disabled = false,
		showErrors = false
	}: {
		schema: Record<string, SchemaField>;
		values: Record<string, unknown>;
		errors?: Record<string, string>;
		disabled?: boolean;
		showErrors?: boolean;
	} = $props();

	let touched = $state<Record<string, boolean>>({});
	let lastSchema: Record<string, SchemaField> | null = null;

	$effect.pre(() => {
		if (lastSchema !== schema) {
			lastSchema = schema;
			const defs = initialFormValues(schema);
			for (const [k, v] of Object.entries(defs)) {
				if (values[k] === undefined) values[k] = v;
			}
			touched = {};
		}
	});

	const fields = $derived(
		Object.entries(schema).sort(
			([a, x], [b, y]) => (x.order ?? 0) - (y.order ?? 0) || a.localeCompare(b)
		)
	);
</script>

<div class="mt-2 flex flex-col gap-3" data-testid="decision-form">
	{#each fields.filter(([, x]) => isVisible(x, values)) as [key, f] (key)}
		{@const needed = isRequired(f, values)}
		<!-- Required because of another answer: say so as soon as that answer is given. -->
		{@const fieldError =
			showErrors || touched[key] || (f.requiredWhen && needed) ? errors[key] : undefined}
		{#if f.type === 'file'}
			<div class="flex flex-col gap-1.5 text-support">
				<label for={`decision-field-${key}`} class="font-medium">
					{f.label ?? humanise(key)}{needed ? '' : ' (optional)'}
				</label>
				{#if f.description}<span class="text-muted">{f.description}</span>{/if}
				<BlobUploadField
					id={`decision-field-${key}`}
					bind:value={values[key]}
					{disabled}
					required={needed}
					invalid={Boolean(fieldError)}
					onblur={() => (touched[key] = true)}
				/>
				{#if fieldError}
					<span class="text-meta text-failed-text" role="alert">{fieldError}</span>
				{/if}
			</div>
		{:else}
			<label class="flex flex-col gap-1.5 text-support">
				<span class="font-medium">{f.label ?? humanise(key)}{needed ? '' : ' (optional)'}</span>
				{#if f.description}<span class="text-muted">{f.description}</span>{/if}
				{#if f.enum}
					<select
						class="h-9 rounded-control border border-hairline bg-white px-2.5 disabled:bg-tint disabled:text-secondary"
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:value={values[key]}
						onblur={() => (touched[key] = true)}
					>
						{#if f.default === undefined || f.default === null}
							<option value={undefined} disabled={needed}>
								{needed ? 'Select…' : 'None'}
							</option>
						{/if}
						{#each f.enum as v (String(v))}<option value={v}>
								{f.enumOptions?.find((o) => o.value === v)?.label ?? humanise(v)}
							</option>{/each}
					</select>
				{:else if f.type === 'boolean'}
					<input
						type="checkbox"
						class="size-4"
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:checked={values[key] as boolean}
						onblur={() => (touched[key] = true)}
					/>
				{:else if f.type === 'number' || f.type === 'integer'}
					<input
						type="number"
						step={f.type === 'integer' ? '1' : 'any'}
						class="h-9 rounded-control border border-hairline px-3 disabled:bg-tint disabled:text-secondary"
						placeholder={f.placeholder ?? ''}
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:value={values[key]}
						onblur={() => (touched[key] = true)}
					/>
				{:else if f.format === 'date' || f.format === 'datetime'}
					<input
						type={f.format === 'datetime' ? 'datetime-local' : 'date'}
						class="h-9 rounded-control border border-hairline px-3 disabled:bg-tint disabled:text-secondary"
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:value={values[key]}
						onblur={() => (touched[key] = true)}
					/>
				{:else if f.format === 'textarea'}
					<textarea
						class="min-h-16 rounded-control border border-hairline px-3 py-2 disabled:bg-tint disabled:text-secondary"
						placeholder={f.placeholder ?? ''}
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:value={values[key]}
						onblur={() => (touched[key] = true)}></textarea>
				{:else}
					<input
						class="h-9 rounded-control border border-hairline px-3 disabled:bg-tint disabled:text-secondary"
						placeholder={f.placeholder ?? ''}
						{disabled}
						aria-required={needed ? 'true' : undefined}
						aria-invalid={fieldError ? 'true' : undefined}
						bind:value={values[key]}
						onblur={() => (touched[key] = true)}
					/>
				{/if}
				{#if fieldError}
					<span class="text-meta text-failed-text" role="alert">{fieldError}</span>
				{/if}
			</label>
		{/if}
	{/each}
</div>
