<script lang="ts">
	import type { Tone } from '#lib/api/types.js';
	import { num } from '#lib/domain/format.js';

	// A headline number. Zero is never coloured (01).
	let {
		label,
		value,
		tone = 'muted',
		testid
	}: { label: string; value: number; tone?: Tone; testid?: string } = $props();

	const colour: Record<Tone, string> = {
		ok: 'text-ink',
		waiting: 'text-waiting-text',
		failed: 'text-failed-text',
		running: 'text-running-text',
		muted: 'text-ink'
	};
</script>

<div class="min-w-23" data-testid={testid}>
	<div
		class="text-figure leading-none font-semibold tracking-heading {value > 0
			? colour[tone]
			: 'text-ink'}"
		data-value={value}
	>
		{num(value)}
	</div>
	<div class="mt-1.5 text-meta text-muted">{label}</div>
</div>
