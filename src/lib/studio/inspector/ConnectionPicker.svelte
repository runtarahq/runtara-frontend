<script lang="ts">
	// A connection, picked by name (spec 15, "Values"). One written as code (a value from the
	// workflow's inputs, say) is shown and edited as that code.
	import type { ConnectionSummary } from '#lib/api/types.js';
	import {
		CODE_FIELD_CLASS,
		FIELD_CLASS,
		HINT_CLASS,
		LABEL_CLASS,
		literalText,
		textLiteral
	} from './panel-words';

	let {
		id,
		value = $bindable(''),
		connections,
		readonly = false,
		oninput,
		oncommit
	}: {
		id: string;
		/** The connection as code: `"conn-id"`, a value, or '' for none. */
		value: string;
		connections: ConnectionSummary[];
		readonly?: boolean;
		oninput: () => void;
		oncommit: () => void;
	} = $props();

	const pickedId = $derived(literalText(value));
	const asCode = $derived(pickedId === null);
	const known = $derived(connections.some((c) => c.id === pickedId));
</script>

<div>
	<label for={id} class={LABEL_CLASS}>Connection</label>
	{#if asCode}
		<input
			{id}
			type="text"
			disabled={readonly}
			bind:value
			oninput={() => oninput()}
			onblur={() => oncommit()}
			class={CODE_FIELD_CLASS}
		/>
		<p class={HINT_CLASS}>Chosen from a value when the step runs.</p>
	{:else}
		<select
			{id}
			disabled={readonly}
			value={pickedId ?? ''}
			onchange={(e) => {
				const next = e.currentTarget.value;
				value = next ? textLiteral(next) : '';
				oncommit();
			}}
			class={FIELD_CLASS}
		>
			<option value="">None</option>
			{#each connections as conn (conn.id)}
				<option value={conn.id}>{conn.title}</option>
			{/each}
			{#if pickedId && !known}
				<option value={pickedId}>{pickedId}</option>
			{/if}
		</select>
	{/if}
</div>
