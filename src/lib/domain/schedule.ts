// A cron schedule in words, for the common shapes; anything else is shown as written.

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const two = (n: string) => n.padStart(2, '0');

/** "Every day at 06:00 UTC", "Weekdays at 06:00 UTC", "Every 15 minutes"; null if not understood. */
export function cronWords(expression: string, timeZone = 'UTC'): string | null {
	const parts = expression.trim().split(/\s+/);
	// Six parts carry seconds first; the words are the same.
	const [min, hour, dom, mon, dow] = parts.length === 6 ? parts.slice(1) : parts;
	if (parts.length < 5 || parts.length > 6) return null;
	const zone = timeZone ? ` ${timeZone}` : '';
	const step = /^\*\/(\d+)$/;
	if (dom === '*' && mon === '*' && dow === '*') {
		if (hour === '*' && step.test(min)) return `Every ${min.match(step)![1]} minutes`;
		if (hour === '*' && /^\d+$/.test(min))
			return min === '0' ? 'Every hour' : `Every hour at ${two(min)} past`;
		if (step.test(hour) && /^\d+$/.test(min)) return `Every ${hour.match(step)![1]} hours`;
	}
	if (!/^\d+$/.test(min) || !/^\d+$/.test(hour) || mon !== '*') return null;
	const at = `${two(hour)}:${two(min)}${zone}`;
	if (dom === '*' && dow === '*') return `Every day at ${at}`;
	if (dom === '*' && (dow === '1-5' || dow === 'MON-FRI')) return `Weekdays at ${at}`;
	if (dom === '*' && /^[0-6]$/.test(dow)) return `Every ${DAYS[Number(dow)]} at ${at}`;
	if (dow === '*' && /^\d+$/.test(dom)) return `On day ${dom} of every month at ${at}`;
	return null;
}
