// Records in the Acme fixture (16): two workflows keep one record per order. Their runs get
// labels and the state they saved; statuses and times stay as generated, so the rest of the
// fixture (rollups, Activity, waiting) is unchanged.
import type { Id, SchemaField } from '#lib/api/types.js';
import { rng, type Db, type RunRec } from '../db';

const ORDER_SCHEMA: Record<string, SchemaField> = {
	stage: {
		type: 'string',
		label: 'Stage',
		description: 'Where the order is now.',
		enum: ['new', 'paid', 'picking', 'shipped', 'delivered']
	},
	customer: {
		type: 'object',
		label: 'Customer',
		properties: {
			name: { type: 'string', label: 'Customer' },
			country: { type: 'string', label: 'Country' }
		}
	},
	total: { type: 'number', label: 'Total', description: 'Order total in EUR, VAT included.' },
	items: { type: 'array', label: 'Items', items: { type: 'string' } },
	parcels: {
		type: 'array',
		label: 'Parcels',
		description: 'One entry per parcel handed to the carrier.',
		items: { type: 'object' }
	},
	carrier: { type: 'string', label: 'Carrier', enum: ['DHL', 'DPD', 'UPS'] },
	paid: { type: 'boolean', label: 'Paid' },
	shipped_on: { type: 'string', format: 'date', label: 'Shipped on' }
};

const SPLIT_SCHEMA: Record<string, SchemaField> = {
	customer: { type: 'string', label: 'Customer' },
	in_stock: { type: 'array', label: 'In stock', items: { type: 'string' } },
	back_on: { type: 'string', format: 'date', label: 'Back on' },
	extra_shipping: { type: 'number', label: 'Extra shipping' },
	decision: {
		type: 'string',
		label: 'Decision',
		enum: ['split', 'wait'],
		enumOptions: [
			{ value: 'split', label: 'Ship in two parts' },
			{ value: 'wait', label: 'Wait and ship once' }
		]
	}
};

const CUSTOMERS: [string, string][] = [
	['Kessler Outdoor', 'DE'],
	['Jana Weber', 'DE'],
	['Alpenblick Sport', 'AT'],
	['Lumen Supply', 'DE'],
	['Nordwand GmbH', 'AT'],
	['Fjell & Fjord', 'NO'],
	['Bergsteiger Laden', 'DE'],
	['Tomasz Nowak', 'PL'],
	['Café Gipfel', 'CH'],
	['Lena Hoffmann', 'DE']
];
const SKUS = [
	'Lamp',
	'Oak shelf',
	'Tent 2P',
	'Bracket',
	'Sleeping bag',
	'Stove',
	'Rope 30 m',
	'Headlamp'
];
const STAGES = ['new', 'paid', 'picking', 'shipped', 'delivered'];

export function addRecords(db: Db) {
	const R = rng(20261130);
	const pick = <T>(a: T[]): T => a[Math.floor(R() * a.length)];
	const wf = (name: string) => db.workflows.find((w) => w.name === name);
	const runsOf = (id: Id) =>
		db.runs.filter((r) => r.workflowId === id && r.status !== 'sample').reverse(); // oldest first

	// Confirm new orders: each order's runs move it along, oldest first.
	const orders = wf('Confirm new orders');
	if (orders) {
		orders.stateSchema = ORDER_SCHEMA;
		const runs = runsOf(orders.id);
		let n = 4600;
		let i = 0;
		while (i < runs.length) {
			const label = `order-${n++}`;
			const steps = 1 + Math.floor(R() * 3);
			const [customer, country] = pick(CUSTOMERS);
			const items = Array.from({ length: 1 + Math.floor(R() * 4) }, () => pick(SKUS));
			const total = Math.round((40 + R() * 1800) * 100) / 100;
			let stage = 0;
			for (let k = 0; k < steps && i < runs.length; k++, i++) {
				const r = runs[i];
				stage = Math.min(STAGES.length - 1, stage + (k === 0 ? 0 : 1 + Math.floor(R() * 2)));
				const shipped = stage >= 3;
				const state: Record<string, unknown> = {
					stage: STAGES[stage],
					customer: { name: customer, country },
					total,
					items,
					paid: stage >= 1
				};
				if (shipped) {
					state.carrier = pick(['DHL', 'DPD', 'UPS']);
					state.shipped_on = r.startedAt;
					state.parcels = items.slice(0, 1 + Math.floor(R() * 2)).map((sku, j) => ({
						parcel: j + 1,
						contents: sku,
						tracking: `JD0146${Math.floor(1e8 + R() * 9e8)}`
					}));
				}
				r.runLabel = label;
				r.state = state;
				r.stateUpdatedAt = r.startedAt;
				// A failed run left the record where the run before it did, and is its latest:
				// it needs someone (16, What needs you).
				if (r.status === 'failed') {
					if (k > 0) r.state = { ...state, stage: STAGES[stage - 1] };
					i++;
					break;
				}
			}
		}
		// An older version saved one total as text, and one record has no customer yet.
		const latest = runs.slice(-12);
		if (latest[2]?.state) latest[2].state = { ...latest[2].state, total: '1,240.00' };
		if (latest[5]?.state) {
			const { customer: _customer, ...rest } = latest[5].state;
			void _customer;
			latest[5].state = { ...rest, warehouse: 'Kassel' };
		}
	}

	// Split shipments when stock is short: one record waits for an answer.
	const split = wf('Split shipments when stock is short');
	if (split) {
		split.stateSchema = SPLIT_SCHEMA;
		let n = 1030;
		for (const r of runsOf(split.id)) {
			const waiting = r.status === 'suspended' && r.decisionId;
			const [customer] = pick(CUSTOMERS);
			const state: Record<string, unknown> = {
				customer: waiting ? 'Jana Weber' : customer,
				in_stock: waiting ? ['Lamp', 'Bracket', 'Bracket'] : [pick(SKUS), pick(SKUS)],
				back_on: new Date(Date.parse(r.startedAt) + 3 * 86_400_000).toISOString().slice(0, 10),
				extra_shipping: 6.9
			};
			if (!waiting && r.status === 'completed') state.decision = R() < 0.6 ? 'split' : 'wait';
			r.runLabel = waiting ? 'order 1042' : `order ${n++}`;
			r.state = state;
			r.stateUpdatedAt = r.startedAt;
		}
	}
}

/** For tests: the runs of a workflow that keep records. */
export function recordRuns(db: Db, name: string): RunRec[] {
	const w = db.workflows.find((x) => x.name === name);
	return w ? db.runs.filter((r) => r.workflowId === w.id) : [];
}
