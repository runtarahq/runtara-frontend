<script lang="ts">
	import { ApiRequestError, management } from '#lib/api/client.js';
	import type { Invitation, MemberRole, People } from '#lib/api/types.js';
	import { hasTree, spaceTree } from '#lib/app/app.svelte.js';
	import { can, canManageWorkspace, sessionConfig } from '#lib/app/session.svelte.js';
	import { ago, plural } from '#lib/domain/format.js';
	import SectionHead from '#lib/items/SectionHead.svelte';
	import { INVITE_ROLES, inviteInitials, parseInviteTokens, roleName } from '#lib/setup/copy.js';
	import { setPage } from '#lib/shell/shell.svelte.js';
	import Button from '#lib/ui/Button.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';

	// Your team (03, "Settings"): who is in, who is invited, and inviting more.
	setPage({ plain: [{ label: 'Settings', href: '/settings' }, { label: 'Your team' }] });
	const admin = $derived(canManageWorkspace());
	const manageUrl = $derived(
		can('user_management:access') ? (sessionConfig()?.userManagementUrl ?? null) : null
	);

	let people = $state<People | null>(null);
	let loadError = $state(false);
	function load() {
		loadError = false;
		management.people().then(
			(p) => (people = p),
			() => (loadError = true)
		);
	}
	load();

	let emails = $state('');
	let role = $state<MemberRole>('member');
	let spaceId = $state<string>('');
	let sending = $state(false);
	let result = $state<string | null>(null);
	let error = $state<string | null>(null);
	const list = $derived(parseInviteTokens(emails));
	const spaces = $derived(hasTree() ? spaceTree().spaces.filter((s) => s.parentId !== null) : []);

	async function invite(e: SubmitEvent) {
		e.preventDefault();
		if (!list.length) return;
		sending = true;
		error = null;
		result = null;
		try {
			const r = await management.invite({ emails: list, role, spaceId: spaceId || null });
			const parts: string[] = [];
			if (r.invitations.length)
				parts.push(`Invited ${plural(r.invitations.length, 'person', 'people')}.`);
			const member = r.skipped.filter((s) => s.reason === 'member').map((s) => s.email);
			const invited = r.skipped.filter((s) => s.reason === 'invited').map((s) => s.email);
			const invalid = r.skipped.filter((s) => s.reason === 'invalid').map((s) => s.email);
			if (member.length)
				parts.push(`${member.join(', ')} ${member.length === 1 ? 'is' : 'are'} already in.`);
			if (invited.length)
				parts.push(
					`${invited.join(', ')} ${invited.length === 1 ? 'was' : 'were'} already invited.`
				);
			if (invalid.length)
				parts.push(
					`${invalid.join(', ')} ${invalid.length === 1 ? 'is not an email address' : 'are not email addresses'}.`
				);
			result = parts.join(' ');
			// Keep all unsent addresses in the box so they can be reviewed or fixed.
			emails = r.skipped.map((s) => s.email).join(', ');
			load();
		} catch (err) {
			error = err instanceof ApiRequestError ? err.message : 'The invitations could not be sent.';
		} finally {
			sending = false;
		}
	}

	async function revoke(i: Invitation) {
		await management.revokeInvitation(i.id).catch(() => {});
		load();
	}
	function inviteSpaceName(id: string | null | undefined): string | null {
		if (!id || !hasTree()) return null;
		return spaceTree().get(id)?.name ?? null;
	}
</script>

<div class="mx-auto max-w-narrow px-4 pt-8 pb-16 sm:px-8" data-testid="team">
	<h1 class="page-heading">Your team</h1>
	<p class="mt-2 text-secondary" data-testid="team-line">
		{#if people}
			{plural(people.members.length, 'member')}{people.invitations.length
				? ` · ${plural(people.invitations.length, 'invitation')} waiting`
				: ''}
		{:else}&nbsp;{/if}
	</p>

	{#if admin}
		<section class="mt-8" aria-label="Invite" data-testid="invite">
			<SectionHead title="INVITE" />
			<form
				class="mt-2 flex flex-col gap-3 rounded-container border border-hairline p-4"
				onsubmit={invite}
			>
				<label class="flex flex-col gap-1.5">
					<span class="text-support font-medium">Email addresses</span>
					<textarea
						class="min-h-16 rounded-control border border-hairline px-3 py-2 text-body focus:border-border-focus"
						placeholder="name@company.com, another@company.com"
						bind:value={emails}
						data-testid="invite-emails"></textarea>
					<span class="text-meta text-muted">
						Separate them with commas, spaces or new lines.
					</span>
				</label>
				<div class="flex flex-wrap items-end gap-3">
					<label class="flex flex-col gap-1.5">
						<span class="text-support font-medium">Role</span>
						<select
							class="h-9 rounded-control border border-hairline bg-white px-2.5 text-body"
							bind:value={role}
							data-testid="invite-role"
						>
							{#each INVITE_ROLES as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
						</select>
					</label>
					{#if spaces.length > 0}
						<label class="flex flex-col gap-1.5">
							<span class="text-support font-medium">Works in</span>
							<select
								class="h-9 rounded-control border border-hairline bg-white px-2.5 text-body"
								bind:value={spaceId}
								data-testid="invite-space"
							>
								<option value="">The whole company</option>
								{#each spaces as s (s.id)}
									<option value={s.id}>{spaceTree().fullPath(s.id)}</option>
								{/each}
							</select>
						</label>
					{/if}
					<span class="min-w-0 flex-1 pb-2 text-support text-muted">
						{INVITE_ROLES.find((r) => r.id === role)?.help}
					</span>
					<Button
						variant="primary"
						type="submit"
						disabled={!list.length || sending}
						testid="send-invites"
					>
						{list.length > 1 ? `Send ${list.length} invitations` : 'Send invitation'}
					</Button>
				</div>
				{#if result}<p
						class="text-support text-secondary"
						role="status"
						data-testid="invite-result"
					>
						{result}
					</p>{/if}
				{#if error}<p class="text-support text-failed-text" role="alert">{error}</p>{/if}
				<p class="text-support text-muted">They get an email with a link that works for 7 days.</p>
			</form>
		</section>
	{/if}

	{#if loadError}
		<LoadError what="Your team" onretry={load} />
	{:else if people}
		{#if people.invitations.length}
			<section class="mt-8" aria-label="Invitations" data-testid="invitations">
				<SectionHead title="INVITATIONS · {people.invitations.length}" />
				<ul class="mt-2 rounded-container border border-hairline">
					{#each people.invitations as i (i.id)}
						{@const spaceLabel = inviteSpaceName(i.spaceId)}
						<li
							class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-row px-4 py-2.5 text-support first:border-t-0"
							data-testid="invitation"
						>
							<span class="min-w-0 flex-1 truncate font-medium">{i.email}</span>
							<span class="min-w-18 shrink-0 text-secondary">
								{spaceLabel ? `${roleName(i.role)} · ${spaceLabel}` : roleName(i.role)}
							</span>
							<span class="w-full text-muted sm:w-60">
								invited {ago(i.invitedAt)}{i.invitedBy ? ` by ${i.invitedBy}` : ''}
							</span>
							{#if admin}<Button
									variant="text"
									onclick={() => revoke(i)}
									testid="revoke-invitation"
								>
									Revoke
								</Button>{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section class="mt-8" aria-label="Members" data-testid="members">
			<SectionHead
				title="MEMBERS · {people.members.length}"
				link={manageUrl ? { label: 'Change roles or remove people →', href: manageUrl } : null}
			/>
			<ul class="mt-2 rounded-container border border-hairline">
				{#each people.members as m (m.id)}
					<li
						class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-row px-4 py-2.5 text-support first:border-t-0"
						data-testid="member"
					>
						<span
							class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-row-2 text-micro font-semibold text-secondary"
							aria-hidden="true"
						>
							{inviteInitials(m.name, m.email)}
						</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">
								{m.name ?? m.email}{m.you ? ' (you)' : ''}
							</span>
							<span class="block truncate text-muted">{m.email}</span>
						</span>
						<span class="w-18 shrink-0 text-secondary">{roleName(m.role)}</span>
						<span class="hidden w-60 text-muted sm:block">joined {ago(m.joinedAt)}</span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
