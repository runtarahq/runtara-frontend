<script lang="ts">
	// 24 hourly run counts; the current hour (last bar) in brand blue (05).
	let {
		series,
		height = 28,
		width = 120
	}: { series: number[]; height?: number; width?: number } = $props();

	const max = $derived(Math.max(1, ...series));
	const gap = 1.5;
	const bar = $derived((width - gap * (series.length - 1)) / series.length);
</script>

<svg
	{width}
	{height}
	viewBox="0 0 {width} {height}"
	role="img"
	aria-label="Runs in the last 24 hours"
	class="block h-auto max-w-full"
>
	{#each series as v, i (i)}
		{@const h = v === 0 ? 1.5 : Math.max(2, (v / max) * height)}
		<rect
			x={i * (bar + gap)}
			y={height - h}
			width={bar}
			height={h}
			rx="0.75"
			fill={v === 0 ? '#E4E4E7' : i === series.length - 1 ? 'var(--color-brand)' : '#C4C4CC'}
		/>
	{/each}
</svg>
