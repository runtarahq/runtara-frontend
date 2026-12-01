<script lang="ts">
	import RuntaraLogo from '#lib/ui/RuntaraLogo.svelte';
	import { goto } from '$app/navigation';
	import { tick } from 'svelte';
	import { ApiRequestError, onboarding } from '#lib/api/client.js';
	import type {
		AiTool,
		AiToolState,
		HelpArea,
		MemberRole,
		OrganisationSuggestion,
		SetupInvite,
		SetupPage,
		Structure
	} from '#lib/api/types.js';
	import { app, hasTree, reloadSpaces, spaceTree } from '#lib/app/app.svelte.js';
	import { notify } from '#lib/app/notices.svelte.js';
	import { enabled } from '#lib/app/session.svelte.js';
	import { plural } from '#lib/domain/format.js';
	import { topics } from '#lib/domain/topics.js';
	import { useLive } from '#lib/live/use-live.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import {
		AREAS,
		INVITE_EMAIL_RE,
		INVITE_ROLES,
		PROMISES,
		STRUCTURES,
		TOOLS,
		connectHow,
		inviteInitials,
		parseInviteTokens,
		roleName,
		toolName
	} from './copy.js';
	import Tile from './Tile.svelte';

	// Setup (04): 7 steps; pages 1–2 explain, 3–7 are decisions with an explicit path forward.
	let { startPage, back }: { startPage: SetupPage | null; back: string | null } = $props();

	const setup = app.setup!;
	const initialPage = (() => startPage)();
	let page = $state<SetupPage>(initialPage ?? setup.page);
	let areas = $state<HelpArea[]>([...setup.areas]);
	let somethingElse = $state(setup.somethingElse);
	let companyName = $state(setup.company?.name ?? '');
	let companyDescription = $state(setup.company?.description ?? '');
	let structure = $state<Structure | null>(setup.structure);
	let suggestion = $state<OrganisationSuggestion | null>(null);
	let adding = $state<Record<string, string>>({});
	let invitations = $state<SetupInvite[]>([...(setup.invitations ?? [])]);
	let inviteEmails = $state('');
	let inviteRole = $state<MemberRole>('member');
	let inviteSpaceId = $state<string>('');
	let inviteErrors = $state<string[]>([]);
	let error = $state<string | null>(null);
	let busy = $state(false);
	let tool = $state<AiToolState | null>(null);
	let copied = $state(false);

	let headingEl = $state<HTMLHeadingElement | null>(null);
	let structureButtons = $state<(HTMLButtonElement | undefined)[]>([]);
	let toolButtons = $state<(HTMLButtonElement | undefined)[]>([]);

	function go(p: SetupPage, persist = true) {
		page = p;
		error = null;
		window.scrollTo(0, 0);
		if (persist && !setup.finished) {
			void onboarding
				.patchSetup({ page: p })
				.then((r) => {
					app.setup = r.data;
				})
				.catch(() => {});
		}
		void tick().then(() => headingEl?.focus({ preventScroll: true }));
	}

	// ---------------------------------------------------------------- page 1
	function toggle(a: HelpArea) {
		areas = areas.includes(a) ? areas.filter((x) => x !== a) : [...areas, a];
	}
	async function next1() {
		busy = true;
		try {
			const res = await onboarding.patchSetup({
				areas,
				somethingElse: areas.includes('other') ? somethingElse : ''
			});
			app.setup = res.data;
			go(2);
		} finally {
			busy = false;
		}
	}

	// ---------------------------------------------------------------- page 3
	async function next3() {
		const trimmedName = companyName.trim();
		if (!trimmedName || busy) return;
		busy = true;
		error = null;
		try {
			const res = await onboarding.patchSetup({
				page: 4,
				company: { name: trimmedName, description: companyDescription.trim() }
			});
			app.setup = res.data;
			if (app.workspace) {
				app.workspace = {
					...app.workspace,
					name: res.data.company.name,
					description: res.data.company.description
				};
			}
			await reloadSpaces();
			go(4, false);
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'Your company details could not be saved.';
		} finally {
			busy = false;
		}
	}

	// ---------------------------------------------------------------- page 4
	const activeStructureIndex = $derived(
		Math.max(
			0,
			STRUCTURES.findIndex((s) => s.key === structure)
		)
	);
	async function pick(s: Structure) {
		structure = s;
		error = null;
		busy = true;
		try {
			await onboarding.patchSetup({ structure: s });
			if (s === 'clean') {
				try {
					await onboarding.createOrganisation({ structure: 'clean', dimensions: [] });
				} catch (e) {
					if (!(e instanceof ApiRequestError && e.code === 'already_organised')) throw e;
				}
				await reloadSpaces();
				go(6);
				return;
			}
			suggestion = (await onboarding.suggestion(s)).data;
			go(5);
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The spaces could not be prepared.';
		} finally {
			busy = false;
		}
	}
	function onStructureKeyDown(e: KeyboardEvent, index: number) {
		let next: number | null = null;
		if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (index + 1) % STRUCTURES.length;
		else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft')
			next = (index - 1 + STRUCTURES.length) % STRUCTURES.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = STRUCTURES.length - 1;
		if (next === null) return;
		e.preventDefault();
		structure = STRUCTURES[next].key;
		structureButtons[next]?.focus();
	}
	function onKey(e: KeyboardEvent) {
		if (page !== 4 || busy || e.metaKey || e.ctrlKey) return;
		const tag = (e.target as HTMLElement)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
		const i = Number(e.key);
		if (i >= 1 && i <= STRUCTURES.length) void pick(STRUCTURES[i - 1].key);
	}

	// ---------------------------------------------------------------- page 5
	$effect(() => {
		if (page === 5 && !suggestion && structure && structure !== 'clean')
			void onboarding
				.suggestion(structure)
				.then((r) => {
					suggestion = r.data;
				})
				.catch(() => {});
	});
	function remove(dim: number, value: string) {
		if (!suggestion) return;
		suggestion.dimensions[dim].values = suggestion.dimensions[dim].values.filter(
			(v) => v !== value
		);
	}
	function add(dim: number) {
		if (!suggestion) return;
		const key = suggestion.dimensions[dim].key;
		const v = (adding[key] ?? '').trim();
		if (!v) return;
		const values = suggestion.dimensions[dim].values;
		if (values.some((x) => x.toLowerCase() === v.toLowerCase())) {
			error = `There is already a space called ${v} here.`;
			return;
		}
		values.push(v);
		adding[key] = '';
		error = null;
	}
	async function looksRight() {
		if (!suggestion) return;
		busy = true;
		error = null;
		try {
			await onboarding.createOrganisation({
				structure: suggestion.structure,
				dimensions: suggestion.dimensions.map(({ key, name, noun, noneLabel, values }) => ({
					key,
					name,
					noun,
					noneLabel,
					values
				}))
			});
			await reloadSpaces();
			go(6);
		} catch (e) {
			if (e instanceof ApiRequestError && e.code === 'already_organised') {
				await reloadSpaces();
				go(6);
			} else error = e instanceof ApiRequestError ? e.message : 'The spaces could not be created.';
		} finally {
			busy = false;
		}
	}

	// ---------------------------------------------------------------- page 6
	const availableSpaces = $derived(
		hasTree() ? spaceTree().spaces.filter((s) => s.parentId !== null) : []
	);
	const showWorksIn = $derived(structure !== 'clean' && availableSpaces.length > 0);
	const parsedEmails = $derived(parseInviteTokens(inviteEmails));

	async function addInvites() {
		if (parsedEmails.length === 0 || busy) return;
		const kept: string[] = [];
		const errs: string[] = [];
		const added: SetupInvite[] = [];
		const existing = invitations.map((inv) => inv.email.toLowerCase());
		const spaceId = showWorksIn && inviteSpaceId ? inviteSpaceId : null;

		for (const raw of parsedEmails) {
			const email = raw.toLowerCase();
			if (!INVITE_EMAIL_RE.test(email)) {
				errs.push(`${raw} is not an email address.`);
				kept.push(raw);
			} else if (existing.includes(email)) {
				errs.push(`${email} is already on the list.`);
				kept.push(raw);
			} else {
				existing.push(email);
				added.push({ email, role: inviteRole, spaceId });
			}
		}

		inviteErrors = errs;
		if (added.length === 0) {
			inviteEmails = kept.join(', ');
			return;
		}

		busy = true;
		error = null;
		try {
			const res = await onboarding.patchSetup({ invitations: [...invitations, ...added] });
			invitations = res.data.invitations;
			app.setup = res.data;
			inviteEmails = kept.join(', ');
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The invitations could not be prepared.';
		} finally {
			busy = false;
		}
	}

	async function removeInvite(email: string) {
		if (busy) return;
		busy = true;
		error = null;
		try {
			const next = invitations.filter((inv) => inv.email !== email);
			const res = await onboarding.patchSetup({ invitations: next });
			invitations = res.data.invitations;
			app.setup = res.data;
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'The invitation could not be removed.';
		} finally {
			busy = false;
		}
	}

	async function later6() {
		if (busy) return;
		if (invitations.length > 0) {
			busy = true;
			error = null;
			try {
				const res = await onboarding.patchSetup({ page: 7, invitations: [] });
				invitations = res.data.invitations;
				app.setup = res.data;
				go(7, false);
			} catch (e) {
				error = e instanceof ApiRequestError ? e.message : 'The invitations could not be cleared.';
			} finally {
				busy = false;
			}
		} else {
			go(7);
		}
	}

	function inviteSpaceLabel(spaceId: string | null): string {
		if (!spaceId || !hasTree()) return 'Whole company';
		return spaceTree().get(spaceId)?.name ?? 'Whole company';
	}

	// ---------------------------------------------------------------- page 7
	$effect(() => {
		if (page === 7 && enabled('mcp') && !tool)
			void onboarding
				.aiTool()
				.then((r) => {
					tool = r.data;
				})
				.catch(() => {});
	});
	// Subscribed only while waiting for the tool's first request.
	const waitingForTool = $derived(page === 7 && enabled('mcp') && tool?.status === 'waiting');
	const toolLive = useLive<AiToolState>(() => ({
		topics: [topics.aiTool()],
		active: waitingForTool,
		load: () => onboarding.aiTool(),
		apply: (d, e) => (e.type === 'onboarding.ai_tool.connected' ? e.data.state : d)
	}));
	$effect(() => {
		const t = toolLive.data;
		if (t && t.tool === tool?.tool && t.status !== tool?.status) tool = t;
	});
	const pickedTool = $derived(tool?.tool ?? null);
	const activeToolIndex = $derived(
		Math.max(
			0,
			TOOLS.findIndex((t) => t.key === pickedTool)
		)
	);
	async function chooseTool(t: AiTool) {
		tool = (await onboarding.setAiTool(t)).data;
		copied = false;
	}
	function onToolKeyDown(e: KeyboardEvent, index: number) {
		let next: number | null = null;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % TOOLS.length;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
			next = (index - 1 + TOOLS.length) % TOOLS.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = TOOLS.length - 1;
		if (next === null) return;
		e.preventDefault();
		void chooseTool(TOOLS[next].key);
		toolButtons[next]?.focus();
	}
	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
		} catch {
			copied = false;
		}
	}
	async function finish() {
		busy = true;
		error = null;
		try {
			if (!setup.finished) {
				const res = (await onboarding.finishSetup()).data;
				app.setup = res;
				invitations = [];
				if (res.skipped?.length) {
					notify({
						tone: 'warning',
						sticky: true,
						key: 'setup-skipped-invites',
						title: `${plural(res.skipped.length, 'invitation')} could not be sent.`,
						text: `Check Settings › Your team: ${res.skipped.map((s) => s.email).join(', ')}`
					});
				}
			}
			await reloadSpaces();
			await goto(back ?? '/');
		} catch (e) {
			error = e instanceof ApiRequestError ? e.message : 'Setup could not be finished.';
		} finally {
			busy = false;
		}
	}

	const progress = $derived(page);
</script>

<svelte:window onkeydown={onKey} />

<div class="min-h-screen bg-white">
	<header class="flex h-13 items-center justify-between px-3 sm:px-5">
		<RuntaraLogo size={22} />
		<div
			class="flex gap-1"
			role="progressbar"
			aria-label="Setup"
			aria-valuemin={1}
			aria-valuemax={7}
			aria-valuenow={progress}
		>
			{#each [1, 2, 3, 4, 5, 6, 7] as i (i)}
				<span class="h-0.75 w-6 rounded-full {i <= progress ? 'bg-ink' : 'bg-row'}"></span>
			{/each}
		</div>
		<span class="size-5.5"></span>
	</header>

	<main class="mx-auto max-w-145 px-6 pt-12 pb-10" data-testid="setup-page" data-page={page}>
		{#if page === 1}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				Runtara is your proactive workforce assistant.
			</h1>
			<p class="mt-2.5 text-secondary">What would you like help with?</p>
			<div class="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
				{#each AREAS as a (a.key)}
					<Tile
						icon={a.icon}
						name={a.name}
						line={a.line}
						selectable
						selected={areas.includes(a.key)}
						onclick={() => toggle(a.key)}
						testid="area-{a.key}"
					/>
				{/each}
			</div>
			{#if areas.includes('other')}
				<label class="mt-5 flex flex-col gap-1.5">
					<span class="text-support font-medium">What should Runtara take care of?</span>
					<input
						class="h-9 rounded-control border border-hairline px-3 focus:border-border-focus"
						placeholder="e.g. Chase customers who haven't paid after 30 days"
						bind:value={somethingElse}
						data-testid="something-else"
					/>
				</label>
			{/if}
			{@render actions(() => void next1(), 'Next', false, busy)}
		{:else if page === 2}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				What you can count on.
			</h1>
			<p class="mt-2.5 text-secondary">What every workflow gets, with no extra setup.</p>
			<div class="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
				{#each PROMISES as p (p.name)}
					<Tile icon={p.icon} name={p.name} line={p.line} />
				{/each}
			</div>
			{@render actions(() => go(3), 'Set up your workspace', true, false)}
		{:else if page === 3}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				Tell us about your company.
			</h1>
			<p class="mt-2.5 text-secondary">
				Your workspace takes its name, and everyone in it can read what you do.
			</p>
			<form
				class="mt-6 flex flex-col gap-5"
				onsubmit={(e) => {
					e.preventDefault();
					void next3();
				}}
			>
				<label class="flex flex-col gap-1.5">
					<span class="text-support font-medium">Company name</span>
					<input
						class="h-9 rounded-control border border-hairline px-3 focus:border-border-focus"
						maxlength={60}
						placeholder="e.g. Acme"
						bind:value={companyName}
						data-testid="company-name"
					/>
					<span class="text-support text-muted">
						Everyone in the workspace sees it. Change it later in Settings.
					</span>
				</label>
				<label class="flex flex-col gap-1.5">
					<span class="text-support font-medium">
						What does {companyName.trim() || 'your company'} do?
					</span>
					<textarea
						rows={3}
						class="rounded-control border border-hairline px-3 py-2 focus:border-border-focus"
						placeholder="e.g. We sell outdoor gear online and in 12 stores across Germany and Austria."
						bind:value={companyDescription}
						data-testid="company-description"></textarea>
					<span class="text-support text-muted">One or two sentences is plenty.</span>
				</label>
				{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
				<div class="sticky bottom-0 -mx-6 mt-3 flex items-center gap-2 bg-white px-6 py-4">
					<Button
						variant="primary"
						type="submit"
						disabled={!companyName.trim() || busy}
						testid="setup-primary"
					>
						{companyName.trim() ? 'Next' : 'Name your company'}
					</Button>
					<Button variant="text" onclick={() => go(2)} testid="setup-back">Back</Button>
				</div>
			</form>
		{:else if page === 4}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				How is your work organised?
			</h1>
			<p class="mt-2.5 text-secondary">
				We'll set up spaces to match. Each team sees its own work; you see all of it.
			</p>
			<div
				class="mt-6 flex flex-col gap-2"
				role="radiogroup"
				aria-label="How is your work organised?"
			>
				{#each STRUCTURES as s, i (s.key)}
					<button
						bind:this={structureButtons[i]}
						type="button"
						role="radio"
						aria-checked={structure === s.key}
						tabindex={i === activeStructureIndex ? 0 : -1}
						disabled={busy}
						class="flex w-full items-center gap-3 rounded-container border-tile px-4 py-3 text-left {structure ===
						s.key
							? 'border-brand bg-selected'
							: 'border-hairline hover:border-border-strong'}"
						onclick={() => pick(s.key)}
						onkeydown={(e) => onStructureKeyDown(e, i)}
						data-testid="structure-{s.key}"
					>
						<kbd
							class="inline-flex size-6 items-center justify-center rounded-control border border-hairline mono text-micro text-muted"
						>
							{i + 1}
						</kbd>
						<span class="font-semibold">{s.name}</span>
						<span class="text-support text-muted">— {s.line}</span>
					</button>
				{/each}
			</div>
			{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
			{@render actions(null, '', true, false)}
		{:else if page === 5}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				Here's a starting point
			</h1>
			<p class="mt-2.5 text-secondary">
				Rename, nest or remove anything later. Spaces can sit inside each other.
			</p>
			{#if suggestion}
				<div class="mt-6 flex flex-col gap-5">
					{#each suggestion.dimensions as d, di (d.key)}
						<div data-testid="dimension-{d.key}">
							<div class="text-support font-medium text-secondary">{d.label}</div>
							<div class="mt-2 flex flex-wrap gap-2">
								{#each d.values as v (v)}
									<span
										class="inline-flex h-8 items-center gap-1 rounded-full border border-hairline pr-1.5 pl-3 text-support"
										data-testid="chip"
									>
										{v}
										<button
											type="button"
											class="inline-flex size-6 items-center justify-center rounded-full text-muted hover:text-ink"
											aria-label="Remove {v}"
											onclick={() => remove(di, v)}
										>
											<span aria-hidden="true">×</span>
										</button>
									</span>
								{/each}
								<form
									class="inline-flex"
									onsubmit={(e) => {
										e.preventDefault();
										add(di);
									}}
								>
									<input
										class="h-8 w-30 rounded-full border border-dashed border-border-strong px-3 text-support placeholder:text-secondary focus:border-border-focus"
										placeholder="+ Add"
										aria-label="Add to {d.label}"
										bind:value={adding[d.key]}
										data-testid="add-{d.key}"
									/>
								</form>
							</div>
						</div>
					{/each}
				</div>
				{#if suggestion.note}<p
						class="mt-4 text-support text-secondary"
						data-testid="suggestion-note"
					>
						{suggestion.note.charAt(0).toUpperCase() + suggestion.note.slice(1)}.
					</p>{/if}
				{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
			{/if}
			{@render actions(
				() => void looksRight(),
				'Looks right',
				true,
				busy || !suggestion || suggestion.dimensions.every((d) => d.values.length === 0)
			)}
		{:else if page === 6}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				Invite your team.
			</h1>
			<p class="mt-2.5 text-secondary">
				Prepare the invitations now. They are sent when you finish setup.
			</p>
			<div class="mt-6 flex flex-col gap-3 rounded-container border border-hairline p-4">
				<label class="flex flex-col gap-1.5">
					<span class="text-support font-medium">Email addresses</span>
					<textarea
						rows={2}
						class="min-h-16 rounded-control border border-hairline px-3 py-2 text-body focus:border-border-focus"
						placeholder="name@company.com, another@company.com"
						bind:value={inviteEmails}
						data-testid="setup-invite-emails"></textarea>
					<span class="text-meta text-muted">
						Separate them with commas, spaces or new lines.
					</span>
				</label>
				<div class="flex flex-wrap items-end gap-3">
					<label class="flex flex-col gap-1.5">
						<span class="text-support font-medium">Role</span>
						<select
							class="h-9 rounded-control border border-hairline bg-white px-2.5 text-body"
							bind:value={inviteRole}
							data-testid="setup-invite-role"
						>
							{#each INVITE_ROLES as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
						</select>
					</label>
					{#if showWorksIn}
						<label class="flex flex-col gap-1.5">
							<span class="text-support font-medium">Works in</span>
							<select
								class="h-9 rounded-control border border-hairline bg-white px-2.5 text-body"
								bind:value={inviteSpaceId}
								data-testid="setup-invite-space"
							>
								<option value="">The whole company</option>
								{#each availableSpaces as s (s.id)}
									<option value={s.id}>{spaceTree().fullPath(s.id)}</option>
								{/each}
							</select>
						</label>
					{/if}
					<span class="min-w-0 flex-1 pb-2 text-support text-muted">
						{INVITE_ROLES.find((r) => r.id === inviteRole)?.help}
					</span>
					<Button
						variant="secondary"
						disabled={parsedEmails.length === 0 || busy}
						onclick={() => void addInvites()}
						testid="setup-invite-add"
					>
						{parsedEmails.length > 1 ? `Add ${parsedEmails.length}` : 'Add'}
					</Button>
				</div>
				{#if inviteErrors.length > 0}
					<div class="flex flex-col gap-1 text-support text-failed-text" role="alert">
						{#each inviteErrors as msg (msg)}
							<p>{msg}</p>
						{/each}
					</div>
				{/if}
				{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
			</div>

			{#if invitations.length > 0}
				<div class="mt-6" data-testid="ready-to-send">
					<h2 class="text-micro font-semibold tracking-eyebrow text-muted uppercase">
						READY TO SEND · {invitations.length}
					</h2>
					<ul class="mt-2 rounded-container border border-hairline">
						{#each invitations as inv (inv.email)}
							<li
								class="flex items-center gap-3 border-t border-row px-3.5 py-2.5 text-support first:border-t-0"
								data-testid="setup-invite-row"
							>
								<span
									class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-row-2 text-micro font-semibold text-secondary"
									aria-hidden="true"
								>
									{inviteInitials(null, inv.email)}
								</span>
								<span class="min-w-0 flex-1 truncate font-medium">{inv.email}</span>
								<span class="text-muted">
									{structure === 'clean'
										? roleName(inv.role)
										: `${roleName(inv.role)} · ${inviteSpaceLabel(inv.spaceId)}`}
								</span>
								<button
									type="button"
									class="inline-flex size-6 items-center justify-center rounded-full text-muted hover:text-ink"
									aria-label="Remove {inv.email}"
									onclick={() => void removeInvite(inv.email)}
								>
									<span aria-hidden="true">×</span>
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{/if}

			<p class="mt-4 text-support text-muted" data-testid="setup-invite-note">
				{#if structure === 'clean'}
					Each link works for 7 days after it is sent. Everyone sees the whole company.
				{:else}
					Each link works for 7 days after it is sent. Everyone sees the whole company; Works in is
					where they start, and whose questions reach them first.
				{/if}
			</p>

			<div class="sticky bottom-0 -mx-6 mt-8 flex items-center gap-2 bg-white px-6 py-4">
				<Button
					variant="primary"
					disabled={invitations.length === 0 || busy}
					onclick={() => go(7)}
					testid="setup-primary"
				>
					{invitations.length === 0
						? 'Add someone first'
						: `Next · ${plural(invitations.length, 'invitation')}`}
				</Button>
				<Button variant="text" onclick={() => void later6()} disabled={busy} testid="setup-later">
					Later
				</Button>
				<Button
					variant="text"
					onclick={() => go(structure === 'clean' ? 4 : 5)}
					testid="setup-back"
				>
					Back
				</Button>
			</div>
		{:else}
			<h1 bind:this={headingEl} tabindex="-1" class="flex min-h-two-lines items-end page-heading">
				Connect your favourite AI tool.
			</h1>
			<p class="mt-2.5 text-secondary">
				Runtara supports MCP. Build, run and check workflows by asking your assistant.
			</p>
			{#if !enabled('mcp')}
				<p class="mt-6 text-support text-secondary" data-testid="mcp-disabled">
					MCP is not enabled for this workspace.
				</p>
			{:else}
				<div
					class="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3"
					role="radiogroup"
					aria-label="AI tool"
				>
					{#each TOOLS as t, i (t.key)}
						<Tile
							bind:buttonEl={toolButtons[i]}
							icon={t.name.charAt(0)}
							name={t.name}
							line={t.maker}
							selectable
							radio
							selected={pickedTool === t.key}
							tabindex={i === activeToolIndex ? 0 : -1}
							onclick={() => void chooseTool(t.key)}
							onkeydown={(e: KeyboardEvent) => onToolKeyDown(e, i)}
							testid="tool-{t.key}"
						/>
					{/each}
				</div>
				{#if tool && tool.tool}
					<div class="mt-6 rounded-container border border-hairline p-4" data-testid="connect-how">
						<p class="text-support text-secondary">{connectHow(tool.tool)}</p>
						<div class="mt-3 flex items-center gap-2">
							<code
								class="flex-1 truncate rounded-control bg-tint px-3 py-2 mono"
								data-testid="mcp-address"
							>
								{tool.mcpAddress}
							</code>
							<Button onclick={() => copy(tool!.mcpAddress)}>{copied ? 'Copied' : 'Copy'}</Button>
						</div>
						<p class="mt-3 text-support text-muted">
							It asks you to sign in to Runtara once. Your AI tool never sees your app keys.
						</p>
						<p
							class="mt-4 flex items-center gap-2 text-support"
							role="status"
							data-testid="tool-status"
						>
							{#if tool.status === 'connected'}
								<span class="size-1.75 rounded-full bg-ok" aria-hidden="true"></span>
								<span class="text-ok-text">
									{toolName(tool.tool)} is connected. Its first request just arrived.
								</span>
							{:else}
								<span class="size-1.75 rounded-full bg-waiting" aria-hidden="true"></span>
								<span class="text-waiting-text">
									Waiting for the first request from {toolName(tool.tool)}…
								</span>
							{/if}
						</p>
					</div>
				{/if}
			{/if}
			{#if invitations.length > 0 && !setup.finished}
				<p class="mt-6 text-support text-secondary" data-testid="setup-invite-banner">
					{invitations.length === 1
						? 'Your invitation goes out when you leave this page.'
						: `Your ${invitations.length} invitations go out when you leave this page.`}
				</p>
			{/if}
			{#if error}<p class="mt-3 text-support text-failed-text" role="alert">{error}</p>{/if}
			<div class="sticky bottom-0 -mx-6 mt-8 flex items-center gap-2 bg-white px-6 py-4">
				{#if enabled('mcp')}
					<Button
						variant="primary"
						disabled={!tool?.tool || tool.status !== 'connected' || busy}
						onclick={finish}
						testid="setup-primary"
					>
						{tool?.tool ? `I've connected ${toolName(tool.tool)}` : 'Pick a tool'}
					</Button>
				{/if}
				<Button variant="text" onclick={finish} disabled={busy} testid="setup-later">Later</Button>
				{#if !back}
					<Button variant="text" onclick={() => go(6)} testid="setup-back">Back</Button>
				{:else}
					<Button variant="text" href={back}>Back</Button>
				{/if}
			</div>
		{/if}
	</main>
</div>

{#snippet actions(
	primary: (() => void) | null,
	label: string,
	withBack: boolean,
	disabled: boolean
)}
	<div class="sticky bottom-0 -mx-6 mt-8 flex items-center gap-2 bg-white px-6 py-4">
		{#if primary}
			<Button variant="primary" onclick={primary} {disabled} testid="setup-primary">{label}</Button>
		{/if}
		{#if withBack}
			<Button variant="text" onclick={() => go((page - 1) as SetupPage)} testid="setup-back">
				Back
			</Button>
		{/if}
	</div>
{/snippet}
