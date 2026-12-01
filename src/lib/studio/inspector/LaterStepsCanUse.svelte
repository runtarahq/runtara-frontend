<script lang="ts">
	// "Later steps can use" (spec 15): the step's outputs, named, each with its value from the
	// run the panel is showing — or saying plainly that none was recorded.
	import type { RunStep } from '#lib/api/types.js';
	import type { FlowGraphView, FlowNode } from '../types';
	import { stepName } from '../words';
	import { readPath, stepOutputs, valueWords } from './panel-words';

	let {
		node,
		flowGraph,
		runStep
	}: {
		node: FlowNode;
		flowGraph: FlowGraphView;
		runStep?: RunStep;
	} = $props();

	const outputs = $derived(stepOutputs(node, flowGraph));
	const name = $derived(stepName(node));

	function recorded(path: string[]): { has: boolean; text: string } {
		if (!runStep) return { has: false, text: '' };
		const v = path.length === 0 ? runStep.outputs : readPath(runStep.outputs, path);
		if (v === undefined) return { has: false, text: '' };
		return { has: true, text: valueWords(v) };
	}
</script>

{#if outputs.length > 0}
	<section
		class="px-4 py-3"
		aria-labelledby="later-steps-title"
		data-testid="inspector-later-steps"
	>
		<h3 id="later-steps-title" class="text-meta font-medium text-muted">Later steps can use</h3>
		<ul class="mt-2 space-y-1.5">
			{#each outputs as out (out.name)}
				{@const value = recorded(out.path)}
				<li
					data-testid="inspector-output"
					data-output-name={out.name}
					class="flex items-baseline justify-between gap-3 rounded-control bg-tint px-2.5 py-1.5 text-support"
				>
					<span class="min-w-0 truncate text-ink">{name} › {out.name}</span>
					<span class="min-w-0 truncate text-meta {value.has ? 'text-secondary' : 'text-muted'}">
						{value.has
							? value.text
							: runStep
								? 'not recorded in this run'
								: 'no value recorded yet'}
					</span>
				</li>
			{/each}
		</ul>
	</section>
{/if}
