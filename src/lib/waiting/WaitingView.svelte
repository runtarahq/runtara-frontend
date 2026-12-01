<script lang="ts">
	import { personName } from '#lib/app/people.svelte.js';
	import { answerWords } from '#lib/domain/decision-words.js';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ApiRequestError, core } from '#lib/api/client.js';
	import type { Decision, DecisionsResponse } from '#lib/api/types.js';
	import { app, hasTree, spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import { ago } from '#lib/domain/format.js';
	import { topics } from '#lib/domain/topics.js';
	import { useLive } from '#lib/live/use-live.svelte.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import LoadError from '#lib/ui/LoadError.svelte';
	import Segmented from '#lib/ui/Segmented.svelte';
	import DecisionView from './DecisionView.svelte';

	// Human decisions a run is waiting for, across all spaces (11).
	const who = $derived<'me' | 'team'>(page.url.searchParams.get('team') === '1' ? 'team' : 'me');
	const selectedId = $derived(page.url.searchParams.get('d'));
	setPage({ plain: [{ label: 'Waiting on me' }] });

	const inbox = useLive<DecisionsResponse>(() => {
		const w = who;
		return {
			topics: [topics.decisions(w), topics.waitingCount()],
			load: () => core.decisions(w),
			apply: (d, e) => {
				if (e.type === 'waiting.count') return { ...d, counts: e.data };
				if (e.type === 'decision.created')
					return d.items.some((x) => x.id === e.data.decision.id)
						? d
						: { ...d, items: [...d.items, e.data.decision] };
				// Answered items turn green and drop off the next time the list loads.
				if (e.type === 'decision.answered')
					return {
						...d,
						items: d.items.map((x) => (x.id === e.data.decision.id ? e.data.decision : x))
					};
				return d;
			}
		};
	});

	let decision = $state<Decision | null>(null);
	let pinnedId = $state<string | null>(null);
	let error = $state<string | null>(null);
	let sending = $state(false);
	let detailEl = $state<HTMLElement | null>(null);
	const selfAnsweredIds: Record<string, boolean> = {};
	let activeRequestSeq = 0;

	$effect(() => {
		const id =
			selectedId ?? pinnedId ?? inbox.data?.items.find((x) => x.status === 'open')?.id ?? null;
		if (!id) {
			activeRequestSeq++;
			decision = null;
			return;
		}
		if (!selectedId && !pinnedId) pinnedId = id;
		const fromList = inbox.data?.items.find((x) => x.id === id);
		if (decision?.id === id) {
			// P0-08: Sync live SSE decision.answered into the open decision pane.
			if (
				fromList &&
				(fromList.status !== decision.status || fromList.answered?.at !== decision.answered?.at)
			) {
				if (decision.status === 'open' && fromList.status === 'answered' && !selfAnsweredIds[id]) {
					error = 'Someone answered this already.';
				}
				decision = fromList;
			}
			return;
		}
		decision = fromList ?? null;
		error = null;
		if (!fromList) {
			const seq = ++activeRequestSeq;
			void core
				.decision(id)
				.then((r) => {
					const currentTarget =
						selectedId ??
						pinnedId ??
						inbox.data?.items.find((x) => x.status === 'open')?.id ??
						null;
					if (seq !== activeRequestSeq || currentTarget !== id) return;
					decision = r.data;
				})
				.catch(() => {
					const currentTarget =
						selectedId ??
						pinnedId ??
						inbox.data?.items.find((x) => x.status === 'open')?.id ??
						null;
					if (seq !== activeRequestSeq || currentTarget !== id) return;
					decision = null;
				});
		} else {
			activeRequestSeq++;
		}
	});

	async function answer(payload: Record<string, unknown>, note: string) {
		if (!decision) return;
		const target = decision;
		sending = true;
		error = null;
		pinnedId = target.id;
		selfAnsweredIds[target.id] = true;
		try {
			const res = await core.answer(target, payload, note);
			decision = res.data.decision;
			if (inbox.data) {
				inbox.data.items = inbox.data.items.map((x) => (x.id === decision!.id ? decision! : x));
			}
		} catch (e) {
			if (e instanceof ApiRequestError && e.code === 'INPUT_ALREADY_ANSWERED') {
				error = 'Someone answered this already.';
				const latest = (await core.decision(target.id)).data;
				decision = latest;
				if (inbox.data) {
					inbox.data.items = inbox.data.items.map((x) => (x.id === latest.id ? latest : x));
				}
			} else {
				delete selfAnsweredIds[target.id];
				error = e instanceof ApiRequestError ? e.message : 'The answer could not be sent.';
			}
		} finally {
			sending = false;
		}
	}

	function select(id: string) {
		pinnedId = null;
		const u = new URL(page.url.href);
		u.searchParams.set('d', id);
		void goto(u, { replace: true, reset: false });
		if (typeof window !== 'undefined' && window.innerWidth < 1024) {
			queueMicrotask(() => {
				detailEl?.scrollIntoView({ block: 'start', behavior: 'auto' });
			});
		}
	}

	function setWho(w: 'me' | 'team') {
		pinnedId = null;
		decision = null;
		error = null;
		for (const k of Object.keys(selfAnsweredIds)) delete selfAnsweredIds[k];
		const u = new URL(page.url.href);
		u.searchParams.delete('d');
		if (w === 'team') u.searchParams.set('team', '1');
		else u.searchParams.delete('team');
		void goto(u, { replace: true, reset: false });
	}

	function setMode(mode: 'one' | 'question') {
		if (mode === 'question') {
			void goto(who === 'team' ? '/waiting/questions?team=1' : '/waiting/questions');
		}
	}

	const pathLink = (d: Decision) =>
		hasTree() && spaceTree().get(d.spaceId) ? spaceHref(d.spaceId) : null;
</script>

<div class="mx-auto max-w-page px-4 pt-8 pb-16 sm:px-8">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 id="inbox-title" class="page-heading">Waiting on me</h1>
		<Segmented
			label="View mode"
			value="one"
			onchange={setMode}
			options={[
				{ value: 'one', label: 'One by one' },
				{ value: 'question', label: 'By question' }
			]}
		/>
	</div>

	<div class="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-master-detail">
		<section aria-labelledby="inbox-title" data-testid="inbox">
			<div>
				<Segmented
					label="Whose"
					value={who}
					onchange={setWho}
					options={[
						{ value: 'me', label: `Me · ${inbox.data?.counts.me ?? 0}` },
						{ value: 'team', label: `My teams · ${inbox.data?.counts.team ?? 0}` }
					]}
				/>
			</div>
			{#if inbox.error && !inbox.data}
				<LoadError what="The inbox" onretry={() => void inbox.refresh()} />
			{/if}
			{#if inbox.data}
				{#if inbox.data.items.length === 0}
					<p class="mt-8 text-secondary" data-testid="inbox-empty">
						{who === 'me' ? 'Nothing is waiting on you.' : 'Nothing is waiting on your teams.'}
					</p>
				{:else}
					{#if inbox.data.counts[who] === 0}
						<!-- Everything here is answered: say so before the answered rows. -->
						<p class="mt-4 text-support text-secondary" data-testid="inbox-done">
							{who === 'me'
								? 'Nothing else is waiting on you.'
								: 'Nothing else is waiting on your teams.'}
						</p>
					{/if}
					<ul class="mt-4 rounded-container border border-hairline">
						{#each inbox.data.items as d (d.id)}
							<li>
								<button
									type="button"
									aria-current={decision?.id === d.id ? 'true' : undefined}
									class="flex w-full items-start gap-3 border-t border-row px-4 py-3 text-left first:border-t-0 {decision?.id ===
									d.id
										? 'bg-selected'
										: 'hover:bg-tint'}"
									onclick={() => select(d.id)}
									data-testid="inbox-row"
									data-status={d.status}
								>
									<span
										class="mt-1.5 size-1.75 shrink-0 rounded-full {d.status === 'answered'
											? 'bg-ok'
											: 'bg-waiting'}"
										aria-hidden="true"
									></span>
									<span class="min-w-0 flex-1">
										<span class="block font-medium">{d.question}</span>
										<span class="block text-support text-muted">
											{d.spacePath} · {d.status === 'answered'
												? `${d.answered ? answerWords(d.answered).label : 'Answered'}${personName(d.answered?.by) ? ` by ${personName(d.answered?.by)}` : ''}`
												: ago(d.askedAt)}
										</span>
									</span>
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			{/if}
		</section>

		<section
			bind:this={detailEl}
			class="scroll-mt-4"
			aria-label="The decision"
			data-testid="decision"
		>
			{#if decision}
				<DecisionView
					{decision}
					spaceHref={pathLink(decision)}
					timeZone={app.workspace?.timeZone}
					{sending}
					{error}
					onsubmit={answer}
				/>
			{/if}
		</section>
	</div>
</div>
