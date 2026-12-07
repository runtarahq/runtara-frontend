<script lang="ts">
	import { can } from '#lib/app/session.svelte.js';
	import { goto } from '$app/navigation';
	import { core } from '#lib/api/client.js';
	import type { SearchResponse } from '#lib/api/types.js';
	import { app, spaceHref, spaceTree } from '#lib/app/app.svelte.js';
	import { peopleMatching } from '#lib/app/people.svelte.js';
	import { ago } from '#lib/domain/format.js';
	import { statusHead } from '#lib/domain/run.js';
	import {
		WAITING_OPTIMISTIC_EVENT,
		WAITING_OPTIMISTIC_SETTLED_EVENT
	} from '#lib/domain/decisions.js';
	import { topics } from '#lib/domain/topics.js';
	import { liveState, useLive } from '#lib/live/use-live.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { openNewSpace, shell } from './shell.svelte.js';

	// ⌘K: jump to spaces, workflows, runs and people. The server answers at most this many of each.
	const PER_KIND = 8;
	let q = $state('');
	let results = $state<SearchResponse>({ spaces: [], workflows: [], runs: [] });
	let searching = $state(false);
	let searchError = $state(false);
	let searchedQuery = $state('');
	let activeIndex = $state(-1);
	let listEl: HTMLUListElement | undefined = $state();
	let searchSeq = 0;
	const tree = $derived(spaceTree());
	const here = $derived(shell.scope ? tree.get(shell.scope.spaceId) : null);
	const hint = $derived(here && here.parentId ? `inside ${here.name}` : 'top level');

	const waiting = useLive<{ me: number; team: number }>(() => ({
		topics: [topics.waitingCount()],
		active: shell.commandOpen && !app.noSpaces,
		load: async () => {
			const r = await core.decisions('me');
			return { data: r.data.counts, cursor: r.cursor };
		},
		apply: (d, e) => (e.type === 'waiting.count' ? e.data : d)
	}));
	let optimisticMeDelta = $state(0);
	let optimisticTeamDelta = $state(0);
	$effect(() => {
		const onOptimistic = (e: Event) => {
			const detail = (e as CustomEvent<{ meDelta?: number; teamDelta?: number }>).detail;
			optimisticMeDelta = detail?.meDelta ?? 0;
			optimisticTeamDelta = detail?.teamDelta ?? 0;
		};
		const onSettled = () => {
			optimisticMeDelta = 0;
			optimisticTeamDelta = 0;
			if (shell.commandOpen && liveState.connection !== 'live') {
				void waiting.refresh();
			}
		};
		window.addEventListener(WAITING_OPTIMISTIC_EVENT, onOptimistic);
		window.addEventListener(WAITING_OPTIMISTIC_SETTLED_EVENT, onSettled);
		return () => {
			window.removeEventListener(WAITING_OPTIMISTIC_EVENT, onOptimistic);
			window.removeEventListener(WAITING_OPTIMISTIC_SETTLED_EVENT, onSettled);
		};
	});
	const waitingMe = $derived(Math.max(0, (waiting.data?.me ?? 0) + optimisticMeDelta));
	const waitingTeam = $derived(Math.max(0, (waiting.data?.team ?? 0) + optimisticTeamDelta));

	$effect(() => {
		const query = q;
		const seq = ++searchSeq;
		activeIndex = -1;
		if (!query.trim()) {
			results = { spaces: [], workflows: [], runs: [] };
			searching = false;
			searchError = false;
			searchedQuery = '';
			return;
		}
		searching = true;
		searchError = false;
		const t = setTimeout(() => {
			core
				.search(query)
				.then((r) => {
					if (seq !== searchSeq || !shell.commandOpen || q.trim() !== query.trim()) return;
					results = r.data;
					searchError = false;
					searchedQuery = query.trim();
				})
				.catch(() => {
					if (seq !== searchSeq || !shell.commandOpen || q.trim() !== query.trim()) return;
					results = { spaces: [], workflows: [], runs: [] };
					searchError = true;
					searchedQuery = query.trim();
				})
				.finally(() => {
					if (seq === searchSeq) searching = false;
				});
		}, 120);
		return () => clearTimeout(t);
	});

	function reset() {
		searchSeq += 1;
		q = '';
		results = { spaces: [], workflows: [], runs: [] };
		searchedQuery = '';
		searching = false;
		searchError = false;
		activeIndex = -1;
	}

	function close() {
		searchSeq += 1;
		shell.commandOpen = false;
		reset();
	}

	function go(href: string) {
		close();
		void goto(href);
	}

	interface CommandItem {
		key: string;
		label: string;
		hint?: string;
		mono?: boolean;
		action: () => void;
	}

	const items = $derived.by<CommandItem[]>(() => {
		const out: CommandItem[] = [];
		const needle = q.trim().toLowerCase();
		if (
			!app.noSpaces &&
			can('workflow:folder_rename') &&
			(!needle || 'new space'.includes(needle))
		) {
			out.push({
				key: 'action:new-space',
				label: 'New space…',
				hint,
				action: () => {
					const targetParent = here?.id ?? tree.top.id;
					close();
					openNewSpace(targetParent);
				}
			});
		}
		const showWaiting =
			(!needle && (waitingMe > 0 || waitingTeam > 0)) ||
			(!!needle && ('waiting on me'.includes(needle) || 'my teams'.includes(needle)));
		if (showWaiting) {
			const onlyTeam = waitingMe === 0 && waitingTeam > 0;
			out.push({
				key: 'action:waiting',
				label: 'Waiting on me',
				hint: onlyTeam
					? `My teams · ${waitingTeam}`
					: waitingMe > 0
						? `Me · ${waitingMe}`
						: 'Decisions',
				action: () => go(onlyTeam ? '/waiting?team=1' : '/waiting')
			});
		}
		for (const s of results.spaces) {
			out.push({
				key: `space:${s.id}`,
				label: s.name,
				hint: '· Space',
				action: () => go(spaceHref(s.id))
			});
		}
		for (const w of results.workflows) {
			out.push({
				key: `wf:${w.id}`,
				label: w.name,
				hint: '· Workflow',
				action: () => go(`/workflows/${w.id}`)
			});
		}
		for (const r of results.runs) {
			out.push({
				key: `run:${r.id}`,
				label: r.runLabel || r.id.slice(0, 8),
				hint: `· ${r.workflowName} · ${statusHead(r.statusText)} · ${ago(r.startedAt)}`,
				mono: !r.runLabel,
				action: () => go(`/runs/${r.id}`)
			});
		}
		if (needle) {
			for (const m of peopleMatching(needle)) {
				out.push({
					key: `person:${m.id}`,
					label: m.name ?? m.email,
					hint: m.name ? `· ${m.email}` : '· Person',
					action: () => go('/settings/members')
				});
			}
		}
		return out;
	});

	$effect(() => {
		if (activeIndex < 0) return;
		listEl
			?.querySelector<HTMLElement>('[data-active="true"]')
			?.scrollIntoView({ block: 'nearest' });
	});

	function onInputKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			if (!items.length) return;
			e.preventDefault();
			activeIndex = activeIndex + 1 >= items.length ? 0 : activeIndex + 1;
		} else if (e.key === 'ArrowUp') {
			if (!items.length) return;
			e.preventDefault();
			activeIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
		} else if (e.key === 'Enter' && items[enterIndex]) {
			e.preventDefault();
			items[enterIndex].action();
		}
	}

	// With something typed and nothing picked, Enter takes the first result, which is marked.
	const enterIndex = $derived(activeIndex >= 0 ? activeIndex : q.trim() && items.length ? 0 : -1);
	const capped = $derived(
		!!searchedQuery &&
			(results.spaces.length >= PER_KIND ||
				results.workflows.length >= PER_KIND ||
				results.runs.length >= PER_KIND)
	);

	const emptySearch = $derived(
		!!q.trim() && !searching && !searchError && searchedQuery === q.trim() && items.length === 0
	);
</script>

<Dialog
	bind:open={shell.commandOpen}
	title="Jump to anything"
	width={520}
	align="top"
	onclose={reset}
>
	<input
		role="combobox"
		aria-label="Search spaces, workflows, runs and people"
		aria-expanded={items.length > 0}
		aria-controls="jump-listbox"
		aria-activedescendant={enterIndex >= 0 ? `jump-option-${enterIndex}` : undefined}
		aria-autocomplete="list"
		aria-busy={searching}
		class="mt-4 h-9 w-full rounded-control border border-hairline px-3 text-body focus:border-border-focus"
		placeholder="Spaces, workflows, runs, people"
		bind:value={q}
		onkeydown={onInputKey}
		data-testid="jump-input"
	/>
	{#if searchError}
		<p class="mt-2.5 text-support text-failed-text" role="alert" data-testid="jump-error">
			Search could not be reached right now.
		</p>
	{/if}
	<ul
		id="jump-listbox"
		role="listbox"
		aria-label="Search results"
		bind:this={listEl}
		class="mt-3 max-h-90 overflow-auto text-support"
	>
		{#each items as item, idx (item.key)}
			<li role="presentation">
				<button
					id="jump-option-{idx}"
					role="option"
					aria-selected={enterIndex === idx}
					type="button"
					class="flex w-full items-center justify-between gap-2 rounded-control px-2 py-1.5 text-left {enterIndex ===
					idx
						? 'bg-selected'
						: 'hover:bg-tint'}"
					data-active={enterIndex === idx ? 'true' : undefined}
					onclick={item.action}
				>
					<span>
						<span class={item.mono ? 'mono' : ''}>{item.label}</span>
						{#if item.hint && !item.key.startsWith('action:')}
							<span class="ml-1 text-muted">{item.hint}</span>
						{/if}
					</span>
					{#if item.hint && item.key.startsWith('action:')}
						<span class="text-muted">{item.hint}</span>
					{/if}
				</button>
			</li>
		{/each}
		{#if capped}
			<li class="px-2 py-2 text-meta text-muted" data-testid="jump-capped">
				Showing the first {PER_KIND} of each kind. Type more to narrow it down.
			</li>
		{/if}
		{#if emptySearch}
			<li class="px-2 py-3 text-muted" role="status" data-testid="jump-empty">
				Nothing matches “{q.trim()}”.
			</li>
		{/if}
	</ul>
	<div class="mt-3 flex justify-end border-t border-row pt-2.5">
		<Button variant="text" onclick={close} testid="jump-cancel">Cancel</Button>
	</div>
</Dialog>
