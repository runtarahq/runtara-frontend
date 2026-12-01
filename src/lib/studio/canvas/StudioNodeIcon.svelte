<script lang="ts">
	import type { FlowNodeKind } from '../types';

	let { kind, class: cls = 'size-3.5' }: { kind: FlowNodeKind; class?: string } = $props();
</script>

<svg
	class="shrink-0 text-secondary {cls}"
	viewBox="0 0 16 16"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if kind === 'Start'}
		<polygon points="5,3 13,8 5,13" />
	{:else if kind === 'Finish'}
		<circle cx="8" cy="8" r="5.5" />
		<path d="M5.5 8.2l1.7 1.7 3.3-3.5" />
	{:else if kind === 'Binding'}
		<path d="M4 4.5h3v7H4M12 4.5H9v7h3" />
	{:else if kind === 'AiAgent'}
		<path d="M8 2l1.4 3.6L13 7l-3.6 1.4L8 12l-1.4-3.6L3 7l3.6-1.4L8 2z" />
	{:else if kind === 'EmbedWorkflow'}
		<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
		<rect x="9" y="9" width="4.5" height="4.5" rx="1" />
		<path d="M7 4.75h2.5v4.25" />
	{:else if kind === 'Delay'}
		<circle cx="8" cy="8" r="5.5" />
		<path d="M8 5v3l2 1.5" />
	{:else if kind === 'WaitForSignal' || kind === 'WaitForInstances'}
		<circle cx="8" cy="8" r="5.5" />
		<path d="M6 6.2a2 2 0 1 1 3.2 1.6c-.7.5-1.2 1-1.2 1.9M8 12h.01" />
	{:else if kind === 'SetState' || kind === 'GetState'}
		<rect x="2.5" y="3" width="11" height="10" rx="1.5" />
		<path d="M2.5 6.5h11M6.5 6.5V13" />
	{:else if kind === 'Log'}
		<path d="M3 4.5h10M3 8h10M3 11.5h6" />
	{:else if kind === 'Error'}
		<circle cx="8" cy="8" r="5.5" />
		<path d="M6 6l4 4M10 6l-4 4" />
	{:else if kind === 'If' || kind === 'Cond' || kind === 'Case'}
		<circle cx="4" cy="4" r="1.5" />
		<circle cx="12" cy="4" r="1.5" />
		<circle cx="8" cy="12" r="1.5" />
		<path d="M4 5.5v1.5c0 1.5 4 1.5 4 3.5M12 5.5v1.5c0 1.5-4 1.5-4 3.5" />
	{:else if kind === 'Parallel'}
		<path d="M4 3v10M8 3v10M12 3v10" />
	{:else if kind === 'Split' || kind === 'Loop'}
		<path d="M11.5 4.5A4.5 4.5 0 0 0 3.7 6.5M4.5 11.5a4.5 4.5 0 0 0 7.8-2" />
		<path d="M11.5 2.5v2h-2M4.5 13.5v-2h2" />
	{:else if kind === 'Try'}
		<path d="M8 2.5l5 2v3.8c0 2.7-2.1 4.8-5 5.7-2.9-.9-5-3-5-5.7V4.5l5-2z" />
	{:else}
		<rect x="3" y="3" width="10" height="10" rx="2" />
		<path d="M6 8h4" />
	{/if}
</svg>
