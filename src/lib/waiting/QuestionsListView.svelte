<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { core } from '#lib/api/client.js';
	import type { DecisionQuestion } from '#lib/api/types.js';
	import { maskQuestionTemplate, questionHref, shortAge } from '#lib/domain/decisions.js';
	import { topics } from '#lib/domain/topics.js';
	import { minCursor, REFETCH } from '#lib/live/resource.js';
	import { useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';

	interface QuestionsData {
		items: DecisionQuestion[];
		counts: { me: number; team: number };
	}

	const who = $derived<'me' | 'team'>(page.url.searchParams.get('team') === '1' ? 'team' : 'me');
	setPage({ plain: [{ label: 'Waiting on me' }] });

	const live = useLive<QuestionsData>(() => {
		const w = who;
		return {
			topics: [topics.decisions(w), topics.waitingCount()],
			load: async () => {
				const [qRes, dRes] = await Promise.all([core.decisionQuestions(w), core.decisions(w)]);
				return {
					data: { items: qRes.data.items, counts: dRes.data.counts },
					cursor: minCursor(qRes.cursor, dRes.cursor)
				};
			},
			apply: (d, e) => {
				if (e.type === 'waiting.count') return { ...d, counts: e.data };
				if (e.type === 'decision.created' || e.type === 'decision.answered') return REFETCH;
				return d;
			}
		};
	});

	function setWho(w: 'me' | 'team') {
		const u = new URL(page.url.href);
		if (w === 'team') u.searchParams.set('team', '1');
		else u.searchParams.delete('team');
		void goto(u, { replace: true, reset: false });
	}

	function setMode(mode: 'one' | 'question') {
		if (mode === 'one') {
			void goto(who === 'team' ? '/waiting?team=1' : '/waiting');
		}
	}
</script>

<div class="mx-auto max-w-reading px-4 pt-8 pb-16 sm:px-8" data-testid="questions-list">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="page-heading">Waiting on me</h1>
		<Segmented
			label="View mode"
			value="question"
			onchange={setMode}
			options={[
				{ value: 'one', label: 'One by one' },
				{ value: 'question', label: 'By question' }
			]}
		/>
	</div>

	<div class="mt-4">
		<Segmented
			label="Whose"
			value={who}
			onchange={setWho}
			options={[
				{ value: 'me', label: `Me · ${live.data?.counts.me ?? 0}` },
				{ value: 'team', label: `My teams · ${live.data?.counts.team ?? 0}` }
			]}
		/>
	</div>

	{#if live.error && !live.data}
		<LoadError what="Waiting questions" onretry={() => void live.refresh()} />
	{/if}

	{#if live.data}
		{#if live.data.items.length === 0}
			<p class="mt-8 text-secondary" data-testid="questions-empty">
				{who === 'me' ? 'Nothing is waiting on you.' : 'Nothing is waiting on your teams.'}
			</p>
		{:else}
			<section class="mt-6" aria-label="Questions">
				<h2 class="text-micro font-semibold tracking-eyebrow text-muted uppercase">
					QUESTIONS · {live.data.items.length}
				</h2>
				<ul class="mt-2 rounded-container border border-hairline">
					{#each live.data.items as q (q.key)}
						<li class="border-t border-row first:border-t-0">
							<a
								href={questionHref(q.key, who)}
								class="flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-tint"
								data-testid="question-row"
							>
								<span class="size-1.75 shrink-0 rounded-full bg-waiting" aria-hidden="true"></span>
								<span class="min-w-0 flex-1">
									<span class="block font-medium text-ink">
										{maskQuestionTemplate(q.question)}
									</span>
									<span class="block text-support text-muted">
										{q.workflowName} · {q.spacePath}
									</span>
								</span>
								<span class="hidden text-support text-muted sm:inline">
									oldest {shortAge(q.oldestAt)}
								</span>
								<span class="text-support font-medium text-waiting-text">
									{q.open} waiting
								</span>
								<span class="text-muted" aria-hidden="true">›</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
			<p class="mt-4 text-support text-muted">
				One row per question a workflow asks. Open one to answer many at once.
			</p>
		{/if}
	{/if}
</div>
