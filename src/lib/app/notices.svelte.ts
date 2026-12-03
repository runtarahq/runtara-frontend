// Notices (03): short messages in a corner of the screen, for what happened
// elsewhere than where the person is looking. Inline messages stay inline.
export interface Notice {
	id: number;
	key: string;
	tone: 'plain' | 'warning' | 'error';
	title: string;
	text: string | null;
	sticky: boolean;
	/** One action offered on the notice (Undo); taking it dismisses the notice. */
	action?: { label: string; run: () => void };
}

export const notices = $state<Notice[]>([]);
let n = 0;

export function notify(
	input: Omit<Notice, 'id' | 'sticky' | 'key'> & { sticky?: boolean; key?: string }
) {
	const key = input.key ?? `${input.title}|${input.text ?? ''}`;
	if (notices.some((x) => x.key === key)) return;
	const notice: Notice = { id: ++n, key, sticky: false, ...input };
	notices.push(notice);
	if (!notice.sticky) setTimeout(() => dismiss(notice.id), 8000);
}

export function dismiss(id: number) {
	const i = notices.findIndex((x) => x.id === id);
	if (i !== -1) notices.splice(i, 1);
}
