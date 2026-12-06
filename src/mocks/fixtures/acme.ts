// "acme": the busy company from the spec, kept small: 5 top-level spaces (by team)
// plus a Region dimension, 68 workflows, two days of runs, failures and decisions.
// Deterministic: the same seed gives the same company on every load.
import type { ExecutionPlan, Id, Start } from '#lib/api/types.js';
import {
	hourStart,
	iso,
	nextId,
	rng,
	startOfDay,
	type Db,
	type RunRec,
	type WaitRec,
	type StepDef,
	type WorkflowRec
} from '../db';
import { SpaceTree } from '#lib/domain/tree.js';
import { addDimension, addSpace, emptyDb } from './build';
import { addRecords } from './records';
import { applyWorkflowSources } from './sources';

const R = rng(20261126);
const pick = <T>(a: T[]): T => a[Math.floor(R() * a.length)];

// ---------------------------------------------------------------- spaces

const TREE: [string, string[] | Record<string, string[]>][] = [
	['Marketing', { Content: [], Paid: ['Search', 'Social'], Lifecycle: [] }],
	['Sales', ['Inbound', 'Partners']],
	['Operations', ['Inventory', 'Fulfilment', 'Returns']],
	['Finance', { Payables: ['Vendor bills'], Payroll: [], Receivables: [] }],
	['Support', ['Tier 1', 'Escalations']]
];

// Icons for most teams; Support keeps its letters, so both marks show (06).
const ICONS: Record<string, string> = {
	Marketing: '📣',
	Sales: '💼',
	Operations: '📦',
	Finance: '💶',
	'Vendor bills': '🧾'
};

const REGIONS: [string, string[]][] = [
	['EMEA', ['DACH', 'CEE', 'Nordics', 'UK']],
	['Americas', []],
	['APAC', []]
];

const sid = (name: string) => `sp_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

// ---------------------------------------------------------------- workflows

/** space → workflow names. Order matters only for determinism. */
const WORKFLOWS: Record<string, string[]> = {
	Marketing: ['Route new leads to Sales', 'Weekly campaign report', 'Sync webinar sign-ups'],
	Content: [
		'Publish blog posts on schedule',
		'Translate articles for DACH',
		'Collect content approvals'
	],
	Search: ['Sync ad spend to the books', 'Pause keywords over budget'],
	Social: ['Post product launches', 'Collect social mentions'],
	Lifecycle: ['Send onboarding emails'],
	Sales: [
		'Qualify lead',
		'Confirm new orders',
		'Send renewal reminders',
		'Update CRM after calls',
		'Weekly pipeline digest'
	],
	Inbound: [
		'Book demos from the website',
		'Enrich new contacts',
		'Assign inbound leads',
		'Answer pricing questions'
	],
	Partners: ['Approve partner discounts', 'Onboard new resellers', 'Pay partner commissions'],
	Operations: [
		'Daily operations summary',
		'Check carrier status',
		'Release new orders to the warehouse'
	],
	Inventory: [
		'Re-order stock below threshold',
		'Count stock nightly',
		'Flag slow-moving stock',
		'Sync stock to Shopify',
		'Forecast demand'
	],
	Fulfilment: [
		'Split shipments when stock is short',
		'Print shipping labels',
		'Book carrier pickups',
		'Notify customers of dispatch',
		'Handle address corrections'
	],
	Returns: ['Approve return requests', 'Restock returned items', 'Refund returned orders'],
	Finance: [
		'Create invoice',
		'Import bank statements',
		'Close the month',
		"Chase customers who haven't paid after 30 days"
	],
	Payables: ["Match yesterday's payouts to the books", 'Approve expenses'],
	'Vendor bills': [
		'Read invoices that arrive by email',
		'Pay approved vendor bills',
		'Match bills to purchase orders',
		'Remind approvers'
	],
	Payroll: ['Run DACH payroll', 'Send payslips', 'Check timesheets'],
	Receivables: [
		'Issue refunds',
		'Send payment reminders',
		'Reconcile Stripe payouts',
		'Apply incoming payments'
	],
	Support: ['Sort support email and route it', 'Post shipping updates', 'Weekly support report'],
	'Tier 1': [
		'Answer order status questions',
		'Tag new tickets',
		'Close solved tickets',
		'Translate tickets',
		'Collect satisfaction scores'
	],
	Escalations: [
		'Refund damaged orders',
		'File bugs for Engineering',
		'Escalate VIP tickets',
		'Notify on-call'
	],
	People: [
		'Onboard new hires',
		'Offboard leavers',
		'Approve contractor hires',
		'Collect holiday requests',
		'Send birthday wishes',
		'Sync org chart',
		'Run engagement survey',
		'Book interviews',
		'Order laptops for new hires',
		'Remind managers about reviews'
	],
	Product: [
		'Collect feature requests',
		'Publish release notes',
		'Sync roadmap to Slack',
		'Tag feedback by theme',
		'Weekly product metrics',
		'Invite beta testers',
		'Close stale requests',
		'Notify customers of fixes',
		'Summarise user interviews',
		'Track experiment results',
		'Draft changelog',
		'Score feature ideas'
	],
	Engineering: [
		'Triage bug reports',
		'Deploy on merge',
		'Rotate on-call',
		'Check nightly backups',
		'Clean up preview environments',
		'Post incident timelines',
		'Watch error rates',
		'Renew certificates',
		'Weekly dependency updates',
		'Sync issues to Jira',
		'Archive old branches',
		'Report build times'
	],
	Legal: [
		'Review NDAs',
		'Track contract renewals',
		'Collect signatures',
		'Answer data requests',
		'Check trademark filings',
		'Archive signed contracts',
		'Flag risky clauses',
		'Remind about policy training',
		'Log data processing'
	],
	Procurement: [
		'Approve purchase requests',
		'Compare supplier quotes',
		'Onboard new suppliers',
		'Track deliveries',
		'Renew software licences',
		'Flag duplicate orders',
		'Send purchase orders',
		'Rate suppliers quarterly',
		'Check supplier certificates'
	],
	'Customer Success': [
		'Welcome new customers',
		'Schedule quarterly reviews',
		'Watch for churn signals',
		'Send health reports',
		'Collect testimonials',
		'Plan renewals',
		'Track onboarding progress',
		'Answer usage questions',
		'Invite to webinars',
		'Survey after onboarding',
		'Hand over from Sales',
		'Alert account managers',
		'Send renewal quotes'
	],
	Data: [
		'Load orders into the warehouse',
		'Refresh dashboards',
		'Check data quality',
		'Export monthly KPIs',
		'Sync product catalogue',
		'Anonymise old records',
		'Merge duplicate customers',
		'Backfill missing prices',
		'Snapshot inventory daily',
		'Publish data dictionary',
		'Detect anomalies in sales',
		'Archive event logs'
	],
	IT: [
		'Prepare laptops',
		'Reset passwords',
		'Grant tool access',
		'Revoke access for leavers',
		'Audit admin accounts',
		'Patch laptops weekly',
		'Track licences',
		'Answer IT requests',
		'Check laptop backups'
	],
	Facilities: [
		'Book meeting rooms',
		'Order office supplies',
		'Report broken equipment',
		'Plan cleaning',
		'Track visitor sign-ins',
		'Manage parking',
		'Order team lunches',
		'Track energy use'
	]
};

/** Hand-offs (02): caller → called workflow name. */
const CALLS: Record<string, string> = {
	'Route new leads to Sales': 'Qualify lead',
	'Confirm new orders': 'Create invoice',
	'Release new orders to the warehouse': 'Create invoice',
	'Refund returned orders': 'Issue refunds'
};

const FAILING = [
	'Re-order stock below threshold',
	'Sync ad spend to the books',
	'Import bank statements'
];

const DACH_MARKETING = [
	'Route new leads to Sales',
	'Translate articles for DACH',
	'Pause keywords over budget'
];

// Connections: [id, title (= app), home space name or '' for the top space, health]
const CONNECTIONS: [Id, string, string][] = [
	['c_stripe', 'Stripe', ''],
	['c_slack', 'Slack', ''],
	['c_gmail', 'Gmail', ''],
	['c_hubspot', 'HubSpot', 'Marketing'],
	['c_gads', 'Google Ads', 'Paid'],
	['c_linkedin', 'LinkedIn', 'Social'],
	['c_salesforce', 'Salesforce', 'Sales'],
	['c_shopify', 'Shopify', 'Operations'],
	['c_supplier', 'Supplier API', 'Inventory'],
	['c_dhl', 'DHL', 'Fulfilment'],
	['c_bank', 'Commerzbank', 'Finance'],
	['c_datev', 'DATEV', 'Finance'],
	['c_zendesk', 'Zendesk', 'Support'],
	['c_personio', 'Personio', 'People'],
	['c_jira', 'Jira', 'Engineering'],
	['c_github', 'GitHub', 'Engineering'],
	['c_docusign', 'DocuSign', 'Legal'],
	['c_snowflake', 'Snowflake', 'Data'],
	['c_okta', 'Okta', 'IT']
];

/** Which app a space's workflows lean on. */
const SPACE_APP: Record<string, Id> = {
	Marketing: 'c_hubspot',
	Content: 'c_hubspot',
	Search: 'c_gads',
	Social: 'c_linkedin',
	Lifecycle: 'c_hubspot',
	Sales: 'c_salesforce',
	Inbound: 'c_hubspot',
	Partners: 'c_salesforce',
	Operations: 'c_shopify',
	Inventory: 'c_shopify',
	Fulfilment: 'c_dhl',
	Returns: 'c_shopify',
	Finance: 'c_datev',
	Payables: 'c_bank',
	'Vendor bills': 'c_datev',
	Payroll: 'c_datev',
	Receivables: 'c_stripe',
	Support: 'c_zendesk',
	'Tier 1': 'c_zendesk',
	Escalations: 'c_zendesk',
	People: 'c_personio',
	Product: 'c_slack',
	Engineering: 'c_github',
	Legal: 'c_docusign',
	Procurement: 'c_gmail',
	'Customer Success': 'c_hubspot',
	Data: 'c_snowflake',
	IT: 'c_okta',
	Facilities: 'c_slack'
};

// Tables the Marketing workflows' steps save to (fixtures only; the console shows no tables).
const MARKETING_TABLES: string[] = [
	'Webinar registrations',
	'Webinar attendance',
	'Event leads',
	'Event budgets',
	'Speaker list',
	'Booth bookings',
	'Email sends',
	'Email opens',
	'Unsubscribes',
	'Email templates',
	'Bounce list',
	'Touchpoints',
	'Channel costs',
	'Attribution model',
	'UTM codes',
	'Conversion paths',
	'Campaigns',
	'Personas',
	'Brand assets',
	'Competitor notes',
	'Press list',
	'Partner co-marketing',
	'Content ideas',
	'Landing pages',
	'A/B tests',
	'Survey answers',
	'Old campaign codes',
	'Spring promo codes'
];

const OTHER_TABLES: [string, string][] = [
	['Editorial calendar', 'Content'],
	['Leads', 'Sales'],
	['Accounts', 'Sales'],
	['Inventory', 'Inventory'],
	['Purchase orders', 'Inventory'],
	['Shipments', 'Fulfilment'],
	['Returns', 'Returns'],
	['Ledger', 'Finance'],
	['Vendor bills', 'Vendor bills'],
	['Payroll runs', 'Payroll'],
	['Open invoices', 'Receivables'],
	['Tickets', 'Support'],
	['Employees', 'People'],
	['Feature requests', 'Product'],
	['Incidents', 'Engineering'],
	['Contracts', 'Legal'],
	['Suppliers', 'Procurement'],
	['Customer health', 'Customer Success'],
	['Orders', 'Data'],
	['Customers', 'Data'],
	['KPI snapshots', 'Data'],
	['Devices', 'IT'],
	['Room bookings', 'Facilities']
];

// ---------------------------------------------------------------- build

export function acmeFixture(now = Date.now()): Db {
	const db = emptyDb('acme', 'Acme', true);
	db.workspace.description =
		'We sell outdoor gear online and in 12 stores across Germany and Austria.';
	db.workspace.me.teamIds = ['t_ops', 't_mkt'];
	db.onboarding = {
		...db.onboarding,
		setup: {
			page: 7,
			areas: ['orders', 'documents', 'reconciliation'],
			somethingElse: '',
			company: { name: 'Acme', description: db.workspace.description },
			structure: 'team_region',
			finished: true
		},
		aiTool: 'claude',
		aiStatus: 'connected',
		aiConnectedAt: iso(now - 40 * 86_400_000),
		gettingStartedDismissed: true,
		members: 38,
		structure: 'team_region',
		areas: ['orders', 'documents', 'reconciliation']
	};
	const created = iso(now - 120 * 86_400_000);

	const fn = addDimension(db, {
		id: 'dim_function',
		key: 'function',
		name: 'Function',
		noun: 'team',
		noneLabel: 'No function'
	});
	const region = addDimension(db, {
		id: 'dim_region',
		key: 'region',
		name: 'Region',
		noun: 'region',
		noneLabel: 'No region'
	});

	const addTree = (parent: Id, node: string[] | Record<string, string[]>) => {
		const entries: [string, string[]][] = Array.isArray(node)
			? node.map((n) => [n, []])
			: Object.entries(node);
		for (const [name, kids] of entries) {
			addSpace(db, name, parent, fn.id, sid(name), created);
			for (const k of kids) addSpace(db, k, sid(name), fn.id, sid(k), created, ICONS[k] ?? null);
		}
	};
	for (const [name, kids] of TREE) {
		addSpace(db, name, db.workspace.topSpaceId, fn.id, sid(name), created, ICONS[name] ?? null);
		addTree(sid(name), kids);
	}
	for (const [name, kids] of REGIONS) {
		addSpace(db, name, db.workspace.topSpaceId, region.id, sid(name), created);
		for (const k of kids) addSpace(db, k, sid(name), region.id, sid(k), created);
	}
	const spaceIdOf = (name: string) => (name === '' ? db.workspace.topSpaceId : sid(name));

	// connections
	for (const [id, title, home] of CONNECTIONS) {
		if (home && !db.spaces.some((x) => x.id === sid(home))) continue;
		db.connections.push({
			id,
			title,
			app: title,
			spaceId: spaceIdOf(home),
			tags: id === 'c_bank' ? [sid('DACH')] : [],
			status: 'ACTIVE',
			health: { tone: 'ok', text: 'Healthy' },
			validUntil: null,
			createdAt: created
		});
	}
	const failHour = hourStart(now);
	const failClock = new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		timeZone: db.workspace.timeZone
	}).format(new Date(failHour - 3_600_000));
	const conn = (id: Id) => db.connections.find((c) => c.id === id)!;
	conn('c_supplier').health = { tone: 'failed', text: `Timing out since ${failClock}` };
	conn('c_bank').health = { tone: 'waiting', text: 'Sign-in expires in 5 days' };
	conn('c_bank').status = 'REQUIRES_RECONNECTION';
	conn('c_bank').validUntil = iso(now + 5 * 86_400_000);

	// tables, for the steps that use them; two draws each keep the seeded sequence the rest
	// of the fixture was written against
	let t = 0;
	const addTable = (name: string, spaceId: Id) => {
		R();
		R();
		db.tables.push({ id: `tb_${(++t).toString().padStart(3, '0')}`, name, spaceId });
	};
	for (const name of MARKETING_TABLES) addTable(name, sid('Marketing'));
	for (const [name, home] of OTHER_TABLES)
		if (db.spaces.some((x) => x.id === sid(home))) addTable(name, sid(home));
	const tableByName = (n: string) => db.tables.find((x) => x.name === n)!;

	// workflows
	let w = 0;
	const byName = new Map<string, WorkflowRec>();
	for (const [spaceName, names] of Object.entries(WORKFLOWS)) {
		if (!db.spaces.some((x) => x.id === sid(spaceName))) continue;
		for (const name of names) {
			const id =
				name === 'Re-order stock below threshold'
					? 'wf_reorder'
					: `wf_${(++w).toString().padStart(3, '0')}`;
			const appId = SPACE_APP[spaceName];
			const app = conn(appId);
			const rec: WorkflowRec = {
				id,
				name,
				spaceId: sid(spaceName),
				tags: regionTags(spaceName, name),
				start: startFor(name, app.title, id, db),
				steps: [],
				calls: null,
				writes: [],
				connectionIds: [appId, ...(R() < 0.4 ? ['c_slack'] : [])],
				needsApp: null,
				version: 1 + Math.floor(R() * 9),
				created,
				updated: iso(now - Math.floor(R() * 60) * 86_400_000)
			};
			byName.set(name, rec);
			db.workflows.push(rec);
		}
	}
	for (const [from, to] of Object.entries(CALLS)) byName.get(from)!.calls = byName.get(to)!.id;

	// tables the workflows' steps save to
	const marketingWfs = db.workflows.filter((x) => tree(db).within(x.spaceId, sid('Marketing')));
	db.tables
		.filter(
			(x) =>
				x.spaceId === sid('Marketing') && !/^(Old campaign codes|Spring promo codes)$/.test(x.name)
		)
		.forEach((tb, i) => {
			if (i % 2 === 0) marketingWfs[i % marketingWfs.length].writes.push(tb.id);
		});
	for (const [name, home] of OTHER_TABLES) {
		if (!db.spaces.some((x) => x.id === sid(home))) continue;
		const writer = db.workflows.find((x) => x.spaceId === sid(home));
		if (writer) writer.writes.push(tableByName(name).id);
	}
	byName.get('Re-order stock below threshold')!.writes = [
		tableByName('Inventory').id,
		tableByName('Purchase orders').id
	];

	// steps
	for (const wf of db.workflows) {
		wf.steps = stepsFor(wf, db);
		// A workflow uses exactly the connections its steps call (08, "Works with").
		const used = wf.steps.flatMap((st) => (st.connectionId ? [st.connectionId] : []));
		if (used.length) wf.connectionIds = [...new Set(used)];
	}

	// runs
	generateRuns(db, now);

	// decisions
	addDecisions(db, now);

	// workflow editor execution plans & run payloads (Spec 14 & 15)
	seedWorkflowPlans(db);

	// DSL 4.0 sources: the Studio opens each workflow as its real steps (sources.ts)
	applyWorkflowSources(db);

	// Records (16): labelled runs that saved state, on two order workflows.
	addRecords(db);

	return db;
}

// --------------------------------------------------------------- details

let treeCache: { db: Db; t: SpaceTree } | null = null;
function tree(db: Db) {
	if (!treeCache || treeCache.db !== db)
		treeCache = { db, t: new SpaceTree(db.spaces, db.dimensions) };
	return treeCache.t;
}

function regionTags(spaceName: string, name: string): Id[] {
	if (DACH_MARKETING.includes(name)) return [sid('DACH')];
	if (name === 'Run DACH payroll') return [sid('DACH')];
	if (['Marketing', 'Content', 'Search', 'Social', 'Lifecycle'].includes(spaceName)) {
		if (name === 'Weekly campaign report') return [];
		// Marketing has nothing in APAC yet: the example of an empty group (06).
		return [pick(['sp_uk', 'sp_nordics', 'sp_cee', 'sp_americas', 'sp_americas'])];
	}
	const r = R();
	if (r < 0.35) return [];
	if (r < 0.45) return [sid('EMEA')];
	return [pick(['sp_dach', 'sp_dach', 'sp_cee', 'sp_nordics', 'sp_uk', 'sp_americas', 'sp_apac'])];
}

function startFor(name: string, app: string, id: Id, db: Db): Start {
	const host = db.workspace.host;
	const tenant = db.workspace.tenantId;
	const sId = `st_${id.slice(3)}`;
	if (name === 'Re-order stock below threshold')
		return { id: sId, type: 'schedule', label: 'Every hour', address: '0 * * * *' };
	if (name === 'Create invoice')
		return { id: sId, type: 'workflow', label: 'From Sales · order placed', address: null };
	if (name === 'Qualify lead')
		return { id: sId, type: 'workflow', label: 'From Marketing · new lead', address: null };
	if (name === 'Issue refunds')
		return { id: sId, type: 'workflow', label: 'From Operations · return approved', address: null };
	if (name === 'Triage bug reports')
		return { id: sId, type: 'workflow', label: 'From Support · bug filed', address: null };
	if (name === 'Prepare laptops')
		return { id: sId, type: 'workflow', label: 'From People · new hire', address: null };
	if (name === 'Welcome new customers')
		return { id: sId, type: 'workflow', label: 'From Customer Success · handover', address: null };
	if (/email|invoices that arrive/i.test(name))
		return {
			id: sId,
			type: 'email',
			label: /support/i.test(name) ? 'Email · support@' : 'Email · bills@',
			address: `${tenant}-bills@in.runtara.com`
		};
	if (
		/^(Daily|Weekly|Count|Check|Close the month|Export monthly|Snapshot|Refresh|Rate suppliers|Patch|Remind|Send payslips|Run DACH payroll|Forecast)/.test(
			name
		)
	) {
		const daily = /^(Daily|Count|Snapshot|Refresh|Check)/.test(name);
		return daily
			? { id: sId, type: 'schedule', label: 'Every day at 06:00', address: '0 6 * * *' }
			: /^Weekly|Patch|Remind/.test(name)
				? { id: sId, type: 'schedule', label: 'Every Monday at 08:00', address: '0 8 * * 1' }
				: { id: sId, type: 'schedule', label: 'Every hour', address: '0 * * * *' };
	}
	if (R() < 0.3)
		return {
			id: sId,
			type: 'request',
			label: 'Request · /' + name.split(' ')[0].toLowerCase(),
			address: `${host}/api/runtime/${tenant}/events/http/${sId}/run`
		};
	const events: Record<string, string> = {
		Shopify: 'order created',
		HubSpot: 'form submitted',
		Salesforce: 'deal updated',
		Zendesk: 'ticket created',
		Stripe: 'payout paid',
		GitHub: 'pull request merged',
		Personio: 'employee hired',
		Slack: 'message posted',
		DHL: 'shipment updated',
		DATEV: 'booking created',
		Commerzbank: 'statement ready',
		DocuSign: 'envelope completed',
		Snowflake: 'load finished',
		Okta: 'user created',
		Gmail: 'message received',
		'Google Ads': 'budget alert',
		LinkedIn: 'post published'
	};
	return { id: sId, type: 'app', label: `${app} · ${events[app] ?? 'event'}`, address: null };
}

/** The step a failed run stopped at: re-ordering stock fails at its supplier (step 2), others at step 3. */
function failingStep(wf: WorkflowRec): number {
	return wf.id === 'wf_reorder' ? 2 : Math.min(3, wf.steps.length);
}

function stepsFor(wf: WorkflowRec, db: Db): StepDef[] {
	if (wf.id === 'wf_reorder') {
		const inv = db.tables.find((x) => x.name === 'Inventory')!.id;
		const po = db.tables.find((x) => x.name === 'Purchase orders')!.id;
		return [
			{ name: 'Read stock levels', type: 'Table', kindLabel: 'Table · Inventory', tableId: inv },
			{
				name: 'Order from supplier',
				type: 'Http',
				kindLabel: 'HTTP · Supplier API',
				connectionId: 'c_supplier'
			},
			{
				name: 'Record the order',
				type: 'Table',
				kindLabel: 'Table · Purchase orders',
				tableId: po
			},
			{ name: 'Tell the warehouse', type: 'Slack', kindLabel: 'Slack', connectionId: 'c_slack' },
			{ name: 'Update the forecast', type: 'Table', kindLabel: 'Table · Inventory', tableId: inv }
		];
	}
	const app = db.connections.find((c) => c.id === wf.connectionIds[0])!;
	const steps: StepDef[] = [
		{ name: 'Read what arrived', type: 'Transform', kindLabel: 'Transform' },
		{
			name: `Look it up in ${app.title}`,
			type: 'Http',
			kindLabel: `HTTP · ${app.title}`,
			connectionId: app.id
		},
		{ name: 'Decide what to do', type: 'Condition', kindLabel: 'Condition' }
	];
	for (const tb of wf.writes.slice(0, 1)) {
		const table = db.tables.find((x) => x.id === tb)!;
		steps.push({
			name: `Save to ${table.name}`,
			type: 'Table',
			kindLabel: `Table · ${table.name}`,
			tableId: tb
		});
	}
	if (wf.calls) {
		const target = db.workflows.find((x) => x.id === wf.calls)!;
		steps.push({ name: target.name, type: 'Workflow', kindLabel: 'Workflow' });
	}
	if (wf.connectionIds.includes('c_slack'))
		steps.push({
			name: 'Post a summary',
			type: 'Slack',
			kindLabel: 'Slack',
			connectionId: 'c_slack'
		});
	return steps;
}

function rateOf(wf: WorkflowRec): {
	perHour: number;
	schedule: 'hourly' | 'daily' | 'weekly' | null;
} {
	const label = wf.start?.label ?? '';
	if (label === 'Every hour') return { perHour: 1, schedule: 'hourly' };
	if (label.startsWith('Every day')) return { perHour: 0, schedule: 'daily' };
	if (label.startsWith('Every Monday')) return { perHour: 0, schedule: 'weekly' };
	if (wf.name === 'Confirm new orders') return { perHour: 3.2, schedule: null };
	if (wf.name === 'Create invoice') return { perHour: 4, schedule: null };
	return { perHour: 0.15 + R() * 1.1, schedule: null };
}

function runId(n: number): Id {
	return `run_${(0x1a0000 + n * 7919).toString(16).slice(-6)}`;
}

function generateRuns(db: Db, now: number) {
	const runs: RunRec[] = [];
	const nowHour = hourStart(now);
	let n = 0;
	const tz = db.workspace.timeZone;
	const todayStart = startOfDay(tz, now);
	const hhmm = (ms: number) =>
		new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(
			new Date(ms)
		);
	const failingIds = new Set(FAILING.map((name) => db.workflows.find((x) => x.name === name)!.id));
	for (const wf of db.workflows) {
		const { perHour, schedule } = rateOf(wf);
		for (let h = 47; h >= 0; h--) {
			const base = nowHour - h * 3_600_000;
			const times: number[] = [];
			if (schedule === 'hourly') times.push(base);
			else if (schedule === 'daily') {
				if (hhmm(base) === '06:00') times.push(base);
			} else if (schedule === 'weekly') {
				if (h === 30) times.push(base);
			} else {
				let k = perHour;
				while (k > 0) {
					if (R() < Math.min(1, k)) times.push(base + Math.floor(R() * 3_600_000));
					k -= 1;
				}
			}
			for (const t of times) {
				if (t > now - 5_000) continue;
				const dur = Math.round(300 + R() * (R() < 0.2 ? 40_000 : 6_000));
				const recent = !failingIds.has(wf.id) && now - t < 90_000;
				const fails = R() < 0.015;
				runs.push({
					id: runId(++n),
					workflowId: wf.id,
					startedAt: iso(t),
					durationMs: recent ? null : dur,
					status: recent ? 'running' : fails ? 'failed' : 'completed',
					startedBy: wf.start?.label ?? 'Started by hand',
					startedByAt: `${wf.start?.label ?? 'Started by hand'} · ${hhmm(t)}`,
					failedStep: fails ? failingStep(wf) : null,
					decisionId: null,
					retriedAt: null,
					retriedFromStep: null,
					handoff: wf.calls !== null && R() < 0.92,
					payload: null,
					version: wf.version
				});
			}
		}
	}
	runs.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));

	// A few runs in progress right now (clamped to todayStart after midnight).
	const elapsedToday = Math.max(0, now - todayStart);
	const busy = runs
		.filter((r) => r.status === 'completed' && !failingIds.has(r.workflowId))
		.slice(0, 4);
	for (const r of busy) {
		r.status = 'running';
		r.durationMs = null;
		const offset = Math.min(20_000 + Math.floor(R() * 40_000), elapsedToday);
		r.startedAt = iso(now - offset);
	}

	// Ensure every cross-space CALLS workflow has at least one finished handoff run today
	// even immediately after midnight Europe/Berlin when h = 0 has few or zero random samples.
	let addedTodayHandoff = false;
	for (const wf of db.workflows) {
		if (!wf.calls) continue;
		const hasTodayHandoff = runs.some(
			(r) =>
				r.workflowId === wf.id &&
				r.handoff &&
				r.status === 'completed' &&
				Date.parse(r.startedAt) >= todayStart
		);
		if (hasTodayHandoff) continue;
		const maxToday = Math.max(todayStart, now - 5_000);
		const t = maxToday > todayStart ? Math.floor((todayStart + maxToday) / 2) : todayStart;
		runs.push({
			id: runId(++n),
			workflowId: wf.id,
			startedAt: iso(t),
			durationMs: 1_200,
			status: 'completed',
			startedBy: wf.start?.label ?? 'Started by hand',
			startedByAt: `${wf.start?.label ?? 'Started by hand'} · ${hhmm(t)}`,
			failedStep: null,
			decisionId: null,
			retriedAt: null,
			retriedFromStep: null,
			handoff: true,
			payload: null,
			version: wf.version
		});
		addedTodayHandoff = true;
	}
	if (addedTodayHandoff) {
		runs.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
	}

	// Failing workflows: their latest run failed.
	for (const name of FAILING) {
		const wf = db.workflows.find((x) => x.name === name)!;
		const latest = runs.find((r) => r.workflowId === wf.id && r.status !== 'running');
		if (!latest) continue;
		latest.status = 'failed';
		latest.failedStep = failingStep(wf);
		if (wf.id === 'wf_reorder') {
			latest.id = 'run_8f2c41';
			latest.runLabel = 'hourly reorder';
			latest.state = { items_below_threshold: 2, supplier: 'Lumen Supply', purchase_order: null };
			latest.stateUpdatedAt = latest.startedAt;
		}
	}
	// Hand-offs that start a run of their own (control:start): Operations' refunds for returns
	// start Finance's "Issue refunds" as child runs.
	const parentWf = db.workflows.find((x) => x.name === 'Refund returned orders');
	const childWf = db.workflows.find((x) => x.name === 'Issue refunds');
	if (parentWf && childWf) {
		for (const p of runs.filter((r) => r.workflowId === parentWf.id && r.status === 'completed')) {
			const at = Math.min(Date.parse(p.startedAt) + 3_000, now);
			runs.push({
				...p,
				id: runId(++n),
				workflowId: childWf.id,
				startedAt: iso(at),
				startedBy: 'From Operations · return approved',
				startedByAt: `From Operations · return approved · ${hhmm(at)}`,
				handoff: false,
				version: childWf.version,
				parentId: p.id
			});
		}
	}

	// A failure in history is not Failing: only FAILING workflows end on a failed run.
	const latestByWf = new Map<Id, RunRec>();
	for (const r of runs) {
		if (r.status === 'running' || latestByWf.has(r.workflowId)) continue;
		latestByWf.set(r.workflowId, r);
	}
	for (const [wfId, r] of latestByWf) {
		if (r.status === 'failed' && !failingIds.has(wfId)) {
			r.status = 'completed';
			r.failedStep = null;
		}
	}
	runs.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
	db.runs = runs;
}

function addDecisions(db: Db, now: number) {
	const wf = (name: string) => db.workflows.find((x) => x.name === name)!;
	db.teams = { t_ops: 'Operations leads', t_mkt: 'Marketing' };
	const H = 3_600_000;
	/** A run waiting at a wait-for-signal step, configured the way its author wrote it. */
	const mk = (
		name: string,
		minutesAgo: number,
		d: Omit<
			WaitRec,
			'id' | 'requestId' | 'runId' | 'workflowId' | 'requestedAt' | 'status' | 'receipt'
		>,
		runLabel: string | null = null
	) => {
		const w = wf(name);
		const run: RunRec = {
			id: nextId(db, 'run'),
			workflowId: w.id,
			startedAt: iso(now - minutesAgo * 60_000 - 4_000),
			durationMs: null,
			status: 'suspended',
			startedBy: w.start?.label ?? 'Started by hand',
			startedByAt: w.start?.label ?? 'Started by hand',
			failedStep: null,
			decisionId: null,
			retriedAt: null,
			retriedFromStep: null,
			handoff: false,
			payload: null,
			version: w.version,
			runLabel,
			// What the run published so far: the facts it shows the person.
			state: Object.fromEntries(d.context.map(([k, v]) => [k, v])),
			stateUpdatedAt: iso(now - minutesAgo * 60_000)
		};
		const rec: WaitRec = {
			id: nextId(db, 'act'),
			requestId: nextId(db, 'req'),
			runId: run.id,
			workflowId: w.id,
			requestedAt: iso(now - minutesAgo * 60_000),
			status: 'open',
			receipt: null,
			...d
		};
		run.decisionId = rec.id;
		db.runs.push(run);
		db.decisions.push(rec);
		// The waiting run has a wait step.
		w.steps = [
			...w.steps.slice(0, 2),
			{ name: 'Ask a person', type: 'WaitForSignal', kindLabel: 'Waiting on a person' },
			...w.steps.slice(2)
		];
	};
	const choice = (field: string, options: [string, string, string][], def: string) => ({
		[field]: {
			type: 'string' as const,
			required: true,
			enum: options.map(([v]) => v),
			enumOptions: options.map(([value, label, description]) => ({ value, label, description })),
			default: def
		}
	});
	const me = { kind: 'person' as const, id: 'u_me' };

	// Enriched wait steps: every NEW field in use.
	mk(
		'Split shipments when stock is short',
		12,
		{
			label: 'Ship order #1042 in two parts?',
			message:
				'One item is out of stock until Friday. The workflow asks before splitting a shipment because it costs extra.',
			context: [
				['Order', '#1042'],
				['Customer', 'Jana Weber, Leipzig'],
				['In stock', 'Lamp, 2 brackets'],
				['Back Friday', 'Oak shelf'],
				['Extra shipping', '€6.90']
			],
			actionKey: 'ask_split',
			questionTemplate: 'Ship order [Order] in two parts?',
			factTypes: {
				Order: 'text',
				Customer: 'text',
				'In stock': 'text',
				'Back Friday': 'text',
				'Extra shipping': 'money'
			},
			factValues: {
				Order: '#1042',
				Customer: 'Jana Weber, Leipzig',
				'In stock': 'Lamp, 2 brackets',
				'Back Friday': 'Oak shelf',
				'Extra shipping': 6.9
			},
			responseSchema: choice(
				'decision',
				[
					[
						'split',
						'Split it',
						'Lamp and brackets ship today. The shelf ships Friday. €6.90 extra.'
					],
					[
						'wait',
						'Wait for Friday',
						'The whole order ships Friday. The customer gets an email saying so.'
					]
				],
				'split'
			),
			warning: null,
			assignee: me,
			timeoutMs: 21 * H,
			onTimeout: 'remind'
		},
		'order 1042'
	);
	mk(
		'Pay approved vendor bills',
		47,
		{
			label: "Pay Nordlicht's bill of €4,820?",
			message: 'Bills over €2,500 are paid only after someone in Finance agrees.',
			context: [
				['Supplier', 'Nordlicht Leuchten GmbH'],
				['Bill', 'NL-2026-1187'],
				['Amount', '€4,820.00'],
				['Due', 'in 6 days'],
				['Purchase order', 'None found']
			],
			actionKey: 'ask_pay_bill',
			questionTemplate: "Pay [Supplier]'s bill of [Amount]?",
			factTypes: {
				Supplier: 'text',
				Bill: 'text',
				Amount: 'money',
				Due: 'text',
				'Purchase order': 'text'
			},
			factValues: {
				Supplier: 'Nordlicht Leuchten GmbH',
				Bill: 'NL-2026-1187',
				Amount: 4820,
				Due: 'in 6 days',
				'Purchase order': 'None found'
			},
			responseSchema: choice(
				'decision',
				[
					['pay', 'Pay it', 'The bill is paid on its due date and booked to the ledger.'],
					[
						'hold',
						'Hold and ask Nordlicht',
						'The bill is not paid. Nordlicht gets an email asking for the purchase order number.'
					],
					[
						'reject',
						'Reject it',
						'The bill is marked rejected and not paid. Nordlicht is told why.'
					]
				],
				'hold'
			),
			warning: 'No purchase order matches this bill. The last bill from Nordlicht was €2,150.',
			assignee: me,
			timeoutMs: 48 * H,
			onTimeout: 'remind'
		},
		'NL-2026-1187'
	);
	mk(
		'Refund returned orders',
		130,
		{
			label: 'Refund €240 to Tomás Ruiz for a damaged lamp?',
			message: 'Refunds over €200 need a person to agree. The photos show a cracked shade.',
			context: [
				['Order', '#0987'],
				['Customer', 'Tomás Ruiz, Madrid'],
				['Item', 'Arc floor lamp'],
				['Refund', '€240.00']
			],
			actionKey: 'ask_refund',
			questionTemplate: 'Refund [Refund] to [Customer] for a damaged lamp?',
			factTypes: {
				Order: 'text',
				Customer: 'text',
				Item: 'text',
				Refund: 'money'
			},
			factValues: {
				Order: '#0987',
				Customer: 'Tomás Ruiz, Madrid',
				Item: 'Arc floor lamp',
				Refund: 240
			},
			responseSchema: choice(
				'decision',
				[
					['refund', 'Refund it', 'The customer gets €240 back to their card within 3 days.'],
					['replace', 'Send a replacement', 'A new lamp ships today. No refund.']
				],
				'refund'
			),
			warning: null,
			assignee: me,
			timeoutMs: 20 * H,
			onTimeout: 'fail'
		},
		'order 0987'
	);
	mk('Approve partner discounts', 300, {
		label: 'Give Brightwave a 15% discount on their renewal?',
		message: 'Discounts above 10% need a team lead. Brightwave sold 41 licences this year.',
		context: [
			['Partner', 'Brightwave Solutions'],
			['Renewal', '€38,400 a year'],
			['Asked for', '15%'],
			['Usual', '10%']
		],
		actionKey: 'ask_discount',
		questionTemplate: 'Give [Partner] a [Asked for] discount on their renewal?',
		factTypes: {
			Partner: 'text',
			Renewal: 'money',
			'Asked for': 'text',
			Usual: 'text'
		},
		factValues: {
			Partner: 'Brightwave Solutions',
			Renewal: 38400,
			'Asked for': '15%',
			Usual: '10%'
		},
		responseSchema: choice(
			'decision',
			[
				['fifteen', 'Give 15%', 'The renewal quote goes out today at €32,640.'],
				['ten', 'Offer 10%', 'The renewal quote goes out today at €34,560, with a note from you.']
			],
			'ten'
		),
		warning: null,
		assignee: { kind: 'team', id: 't_ops' },
		timeoutMs: 40 * H,
		onTimeout: 'remind'
	});
	mk('Pause keywords over budget', 75, {
		label: 'Pause "lamp sale" ads in DACH for the rest of the month?',
		message: 'The keyword has spent 94% of its monthly budget with 9 days to go.',
		context: [
			['Keyword', 'lamp sale'],
			['Spent', '€1,880 of €2,000'],
			['Region', 'DACH']
		],
		actionKey: 'ask_pause_ads',
		questionTemplate: 'Pause "[Keyword]" ads in [Region] for the rest of the month?',
		factTypes: {
			Keyword: 'text',
			Spent: 'money',
			Region: 'text'
		},
		factValues: {
			Keyword: 'lamp sale',
			Spent: 1880,
			Region: 'DACH'
		},
		responseSchema: choice(
			'decision',
			[
				['pause', 'Pause it', 'The ads stop now and start again on the 1st.'],
				['raise', 'Raise the budget by €500', 'The ads keep running. The new budget is €2,500.']
			],
			'pause'
		),
		warning: null,
		assignee: { kind: 'team', id: 't_mkt' },
		timeoutMs: 8 * H,
		onTimeout: 'fail'
	});
	// A bare wait step, as today's platform can already express it: a label, a
	// message, context, and an enum with raw values. No names or effects for the
	// answers, no warning, nobody assigned, and the step fails on timeout.
	mk('Approve return requests', 1440, {
		label: 'Accept the return of order 1077?',
		message: '',
		context: [
			['return_reason', 'Arrived after the event'],
			['refund_amount', '€89.00'],
			['days_since_delivery', '41']
		],
		actionKey: 'ask_return',
		questionTemplate: 'Accept the return of order 1077?',
		factTypes: {
			return_reason: 'text',
			refund_amount: 'money',
			days_since_delivery: 'number'
		},
		factValues: {
			return_reason: 'Arrived after the event',
			refund_amount: 89,
			days_since_delivery: 41
		},
		responseSchema: { decision: { type: 'string', required: true, enum: ['approve', 'reject'] } },
		warning: null,
		assignee: null,
		timeoutMs: 72 * H,
		onTimeout: null
	});
	db.runs.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

function seedWorkflowPlans(db: Db) {
	db.plans ??= {};
	const wfByName = (name: string) => db.workflows.find((x) => x.name === name);
	const tblId = (name: string) => db.tables.find((x) => x.name === name)?.id;
	const inv = tblId('Inventory');
	const po = tblId('Purchase orders');
	const shipments = tblId('Shipments');
	const bills = tblId('Vendor bills');
	const returnsTbl = tblId('Returns');
	const ordersTbl = tblId('Orders');

	// 1. wf_reorder: 6 operational steps + Finish end pill + pinned & unpinned notes
	const wfReorder = db.workflows.find((x) => x.id === 'wf_reorder');
	if (wfReorder) {
		const plan: ExecutionPlan = {
			entryPoint: 'step-1',
			inputSchema: {
				warehouse: { type: 'string', label: 'Warehouse', default: 'Leipzig' },
				min_buffer_days: { type: 'integer', label: 'Buffer days', default: 7 }
			},
			notes: [
				{ id: 'note_top', text: 'Runs every hour during warehouse opening hours.' },
				{
					id: 'note_supplier',
					text: 'Uses Lumen Supply API; retries 3 times on timeout.',
					anchorStepId: 'step-3'
				}
			],
			steps: {
				'step-1': {
					id: 'step-1',
					name: 'Read stock levels',
					stepType: 'Table',
					tableId: inv,
					action: 'query',
					inputMapping: {
						warehouse: {
							type: 'reference',
							stepId: '__input',
							path: 'warehouse',
							default: 'Leipzig'
						}
					},
					outputs: {
						rows: { type: 'immediate', value: [{ sku: 'LMP-ARC-01', qty: 4, reorderPoint: 15 }] }
					},
					next: 'step-2'
				},
				'step-2': {
					id: 'step-2',
					name: 'Find items below threshold',
					stepType: 'Condition',
					condition: {
						logic: 'and',
						rules: [
							{
								fact: { type: 'reference', stepId: 'step-1', path: 'rows.0.qty' },
								op: 'lt',
								value: { type: 'immediate', value: 15 }
							}
						]
					},
					onTrue: 'step-3',
					onFalse: 'finish-done'
				},
				'step-3': {
					id: 'step-3',
					name: 'Order from supplier',
					stepType: 'Http',
					connectionId: 'c_supplier',
					action: 'create_order',
					maxRetries: 3,
					retryDelayMs: 2000,
					timeoutMs: 30000,
					inputMapping: {
						supplier: { type: 'immediate', value: 'Lumen Supply' },
						items: { type: 'reference', stepId: 'step-1', path: 'rows' }
					},
					next: 'step-4'
				},
				'step-4': {
					id: 'step-4',
					name: 'Record the order',
					stepType: 'Table',
					tableId: po,
					action: 'insert',
					inputMapping: {
						purchase_order: { type: 'reference', stepId: 'step-3', path: 'order_number' }
					},
					next: 'step-5'
				},
				'step-5': {
					id: 'step-5',
					name: 'Tell the warehouse',
					stepType: 'Slack',
					connectionId: 'c_slack',
					action: 'post_message',
					inputMapping: {
						channel: { type: 'immediate', value: '#warehouse' },
						text: { type: 'template', template: 'Ordered stock for {{step-1.rows.0.sku}}' }
					},
					next: 'step-6'
				},
				'step-6': {
					id: 'step-6',
					name: 'Update the forecast',
					stepType: 'Table',
					tableId: inv,
					action: 'update',
					next: 'finish-done'
				},
				'finish-done': {
					id: 'finish-done',
					name: 'Done',
					stepType: 'Finish',
					outputs: {
						purchase_order: { type: 'reference', stepId: 'step-4', path: 'id' },
						updated: { type: 'immediate', value: true }
					}
				}
			}
		};
		db.plans[wfReorder.id] = { live: plan };
		for (const r of db.runs) {
			if (r.workflowId !== wfReorder.id) continue;
			r.payload = { warehouse: 'Leipzig', triggeredAt: r.startedAt };
			if (!r.runLabel && r.id !== 'run_8f2c41') {
				r.runLabel = 'hourly reorder';
			}
		}
	}

	// 2. Decision workflows: WaitForSignal + Switch + onWait + warning
	const wfSplit = wfByName('Split shipments when stock is short');
	if (wfSplit) {
		db.plans[wfSplit.id] = {
			live: {
				entryPoint: 'step-1',
				inputSchema: {
					order_id: { type: 'string', label: 'Order', default: '#1042' },
					customer: { type: 'string', label: 'Customer', default: 'Jana Weber, Leipzig' },
					in_stock: { type: 'string', label: 'In stock', default: 'Lamp, 2 brackets' },
					back_friday: { type: 'string', label: 'Back Friday', default: 'Oak shelf' },
					extra_shipping: { type: 'number', label: 'Extra shipping', default: 6.9 }
				},
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Read open shipment',
						stepType: 'Table',
						tableId: shipments,
						action: 'query',
						inputMapping: {
							order_id: { type: 'reference', stepId: '__input', path: 'order_id' }
						},
						next: 'step-helper'
					},
					'step-helper': {
						id: 'step-helper',
						name: 'Current timestamp',
						stepType: 'CurrentTimestamp',
						next: 'step-ask-split'
					},
					'step-ask-split': {
						id: 'step-ask-split',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_split',
						mode: 'choice',
						label: 'Ship order [Order] in two parts?',
						message:
							'One item is out of stock until Friday. The workflow asks before splitting a shipment because it costs extra.',
						context: {
							Order: { type: 'reference', stepId: '__input', path: 'order_id' },
							Customer: { type: 'reference', stepId: '__input', path: 'customer' },
							'In stock': { type: 'reference', stepId: '__input', path: 'in_stock' },
							'Back Friday': { type: 'reference', stepId: '__input', path: 'back_friday' },
							'Extra shipping': { type: 'reference', stepId: '__input', path: 'extra_shipping' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['split', 'wait'],
								enumOptions: [
									{
										value: 'split',
										label: 'Split it',
										description:
											'Lamp and brackets ship today. The shelf ships Friday. €6.90 extra.'
									},
									{
										value: 'wait',
										label: 'Wait for Friday',
										description:
											'The whole order ships Friday. The customer gets an email saying so.'
									}
								],
								default: 'split'
							}
						},
						assignee: { kind: 'person', personId: 'u_me', name: 'Lena Fischer' },
						timeoutMs: 21 * 3_600_000,
						onTimeout: 'remind',
						onWait: 'step-notify-warehouse',
						next: 'step-route'
					},
					'step-notify-warehouse': {
						id: 'step-notify-warehouse',
						name: 'Post in #fulfilment',
						stepType: 'Slack',
						connectionId: 'c_slack',
						action: 'post_message',
						inputMapping: {
							channel: { type: 'immediate', value: '#fulfilment' },
							text: { type: 'immediate', value: 'Waiting on split decision' }
						}
					},
					'step-route': {
						id: 'step-route',
						name: 'Route by answer',
						stepType: 'Switch',
						cases: [
							{ value: 'split', label: 'Split it', next: 'step-dhl-split' },
							{ value: 'wait', label: 'Wait for Friday', next: 'step-email-wait' }
						],
						defaultCase: 'finish-done'
					},
					'step-dhl-split': {
						id: 'step-dhl-split',
						name: 'Create split DHL label',
						stepType: 'Http',
						connectionId: 'c_dhl',
						action: 'create_shipment',
						next: 'finish-done'
					},
					'step-email-wait': {
						id: 'step-email-wait',
						name: 'Email customer about Friday',
						stepType: 'Gmail',
						connectionId: 'c_gmail',
						action: 'send_email',
						next: 'finish-done'
					},
					'finish-done': {
						id: 'finish-done',
						name: 'Done',
						stepType: 'Finish',
						outputs: {
							decision: { type: 'reference', stepId: 'step-ask-split', path: 'decision' }
						}
					}
				}
			}
		};
		for (const r of db.runs) {
			if (r.workflowId !== wfSplit.id) continue;
			r.payload ??= {
				Order: '#1042',
				Customer: 'Jana Weber, Leipzig',
				'In stock': 'Lamp, 2 brackets',
				'Back Friday': 'Oak shelf',
				'Extra shipping': 6.9
			};
			if (!r.runLabel) r.runLabel = 'order 1042';
		}
	}

	const wfPayBill = wfByName('Pay approved vendor bills');
	if (wfPayBill) {
		db.plans[wfPayBill.id] = {
			live: {
				entryPoint: 'step-1',
				inputSchema: {
					supplier: { type: 'string', label: 'Supplier', default: 'Nordlicht Leuchten GmbH' },
					bill: { type: 'string', label: 'Bill', default: 'NL-2026-1187' },
					amount: { type: 'number', label: 'Amount', default: 4820 },
					purchase_order: { type: 'string', label: 'Purchase order', default: 'None found' }
				},
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Match bill to purchase order',
						stepType: 'Table',
						tableId: bills,
						action: 'query',
						next: 'step-ask-pay-bill'
					},
					'step-ask-pay-bill': {
						id: 'step-ask-pay-bill',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_pay_bill',
						mode: 'choice',
						label: "Pay [Supplier]'s bill of [Amount]?",
						message: 'Bills over €2,500 are paid only after someone in Finance agrees.',
						context: {
							Supplier: { type: 'reference', stepId: '__input', path: 'supplier' },
							Bill: { type: 'reference', stepId: '__input', path: 'bill' },
							Amount: { type: 'reference', stepId: '__input', path: 'amount' },
							Due: { type: 'immediate', value: 'in 6 days' },
							'Purchase order': { type: 'reference', stepId: '__input', path: 'purchase_order' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['pay', 'hold', 'reject'],
								enumOptions: [
									{
										value: 'pay',
										label: 'Pay it',
										description: 'The bill is paid on its due date and booked to the ledger.'
									},
									{
										value: 'hold',
										label: 'Hold and ask Nordlicht',
										description:
											'The bill is not paid. Nordlicht gets an email asking for the purchase order number.'
									},
									{
										value: 'reject',
										label: 'Reject it',
										description: 'The bill is marked rejected and not paid. Nordlicht is told why.'
									}
								],
								default: 'hold'
							}
						},
						warning: {
							fact: 'Purchase order',
							op: 'eq',
							value: 'None found',
							text: 'No purchase order matches this bill. The last bill from Nordlicht was €2,150.'
						},
						assignee: { kind: 'person', personId: 'u_me', name: 'Lena Fischer' },
						timeoutMs: 48 * 3_600_000,
						onTimeout: 'remind',
						next: 'step-route'
					},
					'step-route': {
						id: 'step-route',
						name: 'Route by answer',
						stepType: 'Switch',
						cases: [
							{ value: 'pay', label: 'Pay it', next: 'step-bank-pay' },
							{ value: 'hold', label: 'Hold and ask Nordlicht', next: 'step-email-hold' },
							{ value: 'reject', label: 'Reject it', next: 'step-err-reject' }
						],
						defaultCase: 'finish-done'
					},
					'step-bank-pay': {
						id: 'step-bank-pay',
						name: 'Schedule Commerzbank transfer',
						stepType: 'Http',
						connectionId: 'c_bank',
						action: 'transfer',
						next: 'finish-done'
					},
					'step-email-hold': {
						id: 'step-email-hold',
						name: 'Ask vendor for PO number',
						stepType: 'Gmail',
						connectionId: 'c_gmail',
						action: 'send_email',
						next: 'finish-done'
					},
					'step-err-reject': {
						id: 'step-err-reject',
						name: 'Reject unapproved bill',
						stepType: 'Error',
						errorCode: 'BUDGET_REJECTED',
						errorMessage: 'Bill was rejected during approval.',
						errorKind: 'permanent'
					},
					'finish-done': {
						id: 'finish-done',
						name: 'Done',
						stepType: 'Finish'
					}
				}
			}
		};
	}

	const wfRefund = wfByName('Refund returned orders');
	if (wfRefund) {
		db.plans[wfRefund.id] = {
			live: {
				entryPoint: 'step-1',
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Look up return',
						stepType: 'Table',
						tableId: returnsTbl,
						action: 'query',
						next: 'step-ask-refund'
					},
					'step-ask-refund': {
						id: 'step-ask-refund',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_refund',
						mode: 'choice',
						label: 'Refund [Refund] to [Customer] for a damaged lamp?',
						message: 'Refunds over €200 need a person to agree. The photos show a cracked shade.',
						context: {
							Order: { type: 'immediate', value: '#0987' },
							Customer: { type: 'immediate', value: 'Tomás Ruiz, Madrid' },
							Item: { type: 'immediate', value: 'Arc floor lamp' },
							Refund: { type: 'immediate', value: '€240.00' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['refund', 'replace'],
								enumOptions: [
									{
										value: 'refund',
										label: 'Refund it',
										description: 'The customer gets €240 back to their card within 3 days.'
									},
									{
										value: 'replace',
										label: 'Send a replacement',
										description: 'A new lamp ships today. No refund.'
									}
								],
								default: 'refund'
							}
						},
						assignee: { kind: 'person', personId: 'u_me', name: 'Lena Fischer' },
						timeoutMs: 20 * 3_600_000,
						onTimeout: 'fail',
						next: 'step-route'
					},
					'step-route': {
						id: 'step-route',
						name: 'Route by answer',
						stepType: 'Switch',
						cases: [
							{ value: 'refund', label: 'Refund it', next: 'step-stripe-refund' },
							{ value: 'replace', label: 'Send a replacement', next: 'step-dhl-replace' }
						],
						defaultCase: 'finish-done'
					},
					'step-stripe-refund': {
						id: 'step-stripe-refund',
						name: 'Issue Stripe refund',
						stepType: 'Http',
						connectionId: 'c_stripe',
						action: 'refund',
						next: 'finish-done'
					},
					'step-dhl-replace': {
						id: 'step-dhl-replace',
						name: 'Ship replacement lamp',
						stepType: 'Http',
						connectionId: 'c_dhl',
						action: 'create_shipment',
						next: 'finish-done'
					},
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	const wfDiscount = wfByName('Approve partner discounts');
	if (wfDiscount) {
		db.plans[wfDiscount.id] = {
			live: {
				entryPoint: 'step-1',
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Fetch partner renewal',
						stepType: 'Http',
						connectionId: 'c_salesforce',
						action: 'get_deal',
						next: 'step-ask-discount'
					},
					'step-ask-discount': {
						id: 'step-ask-discount',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_discount',
						mode: 'choice',
						label: 'Give [Partner] a [Asked for] discount on their renewal?',
						message: 'Discounts above 10% need a team lead. Brightwave sold 41 licences this year.',
						context: {
							Partner: { type: 'immediate', value: 'Brightwave Solutions' },
							Renewal: { type: 'immediate', value: '€38,400 a year' },
							'Asked for': { type: 'immediate', value: '15%' },
							Usual: { type: 'immediate', value: '10%' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['fifteen', 'ten'],
								enumOptions: [
									{
										value: 'fifteen',
										label: 'Give 15%',
										description: 'The renewal quote goes out today at €32,640.'
									},
									{
										value: 'ten',
										label: 'Offer 10%',
										description:
											'The renewal quote goes out today at €34,560, with a note from you.'
									}
								],
								default: 'ten'
							}
						},
						assignee: { kind: 'team', teamId: 't_ops', teamName: 'Operations leads' },
						timeoutMs: 40 * 3_600_000,
						onTimeout: 'remind',
						next: 'step-route'
					},
					'step-route': {
						id: 'step-route',
						name: 'Route by answer',
						stepType: 'Switch',
						cases: [
							{ value: 'fifteen', label: 'Give 15%', next: 'step-send-quote' },
							{ value: 'ten', label: 'Offer 10%', next: 'step-send-quote' }
						],
						defaultCase: 'finish-done'
					},
					'step-send-quote': {
						id: 'step-send-quote',
						name: 'Update renewal quote',
						stepType: 'Http',
						connectionId: 'c_salesforce',
						action: 'update_quote',
						next: 'finish-done'
					},
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	const wfPauseAds = wfByName('Pause keywords over budget');
	if (wfPauseAds) {
		db.plans[wfPauseAds.id] = {
			live: {
				entryPoint: 'step-1',
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Read campaign spend',
						stepType: 'Http',
						connectionId: 'c_gads',
						action: 'get_spend',
						next: 'step-ask-pause-ads'
					},
					'step-ask-pause-ads': {
						id: 'step-ask-pause-ads',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_pause_ads',
						mode: 'choice',
						label: 'Pause "[Keyword]" ads in [Region] for the rest of the month?',
						message: 'The keyword has spent 94% of its monthly budget with 9 days to go.',
						context: {
							Keyword: { type: 'immediate', value: 'lamp sale' },
							Spent: { type: 'immediate', value: '€1,880 of €2,000' },
							Region: { type: 'immediate', value: 'DACH' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['pause', 'raise'],
								enumOptions: [
									{
										value: 'pause',
										label: 'Pause it',
										description: 'The ads stop now and start again on the 1st.'
									},
									{
										value: 'raise',
										label: 'Raise the budget by €500',
										description: 'The ads keep running. The new budget is €2,500.'
									}
								],
								default: 'pause'
							}
						},
						assignee: { kind: 'team', teamId: 't_mkt', teamName: 'Marketing' },
						timeoutMs: 8 * 3_600_000,
						onTimeout: 'fail',
						next: 'step-route'
					},
					'step-route': {
						id: 'step-route',
						name: 'Route by answer',
						stepType: 'Switch',
						cases: [
							{ value: 'pause', label: 'Pause it', next: 'step-pause' },
							{ value: 'raise', label: 'Raise the budget by €500', next: 'step-raise' }
						],
						defaultCase: 'finish-done'
					},
					'step-pause': {
						id: 'step-pause',
						name: 'Pause Google Ads keyword',
						stepType: 'Http',
						connectionId: 'c_gads',
						action: 'pause_keyword',
						next: 'finish-done'
					},
					'step-raise': {
						id: 'step-raise',
						name: 'Raise monthly budget',
						stepType: 'Http',
						connectionId: 'c_gads',
						action: 'update_budget',
						next: 'finish-done'
					},
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	const wfReturn = wfByName('Approve return requests');
	if (wfReturn) {
		db.plans[wfReturn.id] = {
			live: {
				entryPoint: 'step-1',
				steps: {
					'step-1': {
						id: 'step-1',
						name: 'Read return request',
						stepType: 'Table',
						tableId: returnsTbl,
						action: 'query',
						next: 'step-ask-return'
					},
					'step-ask-return': {
						id: 'step-ask-return',
						name: 'Ask a person',
						stepType: 'WaitForSignal',
						actionKey: 'ask_return',
						mode: 'choice',
						label: 'Accept the return of order 1077?',
						message: '',
						context: {
							return_reason: { type: 'immediate', value: 'Arrived after the event' },
							refund_amount: { type: 'immediate', value: '€89.00' },
							days_since_delivery: { type: 'immediate', value: '41' }
						},
						responseSchema: {
							decision: {
								type: 'string',
								required: true,
								enum: ['approve', 'reject']
							}
						},
						assignee: null,
						timeoutMs: 72 * 3_600_000,
						onTimeout: 'fail',
						next: 'finish-done'
					},
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	// 3. Pattern showcase workflows
	const wfConfirm = wfByName('Confirm new orders');
	const wfInvoice = wfByName('Create invoice');
	if (wfConfirm && wfInvoice) {
		wfInvoice.version = Math.max(wfInvoice.version, 4);
		db.plans[wfConfirm.id] = {
			live: {
				entryPoint: 'step-check-order',
				inputSchema: {
					order_id: { type: 'string', label: 'Order', default: '#2091' },
					total: { type: 'number', label: 'Total', default: 320 }
				},
				steps: {
					'step-check-order': {
						id: 'step-check-order',
						name: 'Order is paid',
						stepType: 'Condition',
						condition: {
							logic: 'and',
							rules: [
								{
									fact: { type: 'reference', stepId: '__input', path: 'total' },
									op: 'gt',
									value: { type: 'immediate', value: 0 }
								}
							]
						},
						onTrue: 'step-parallel',
						onFalse: 'finish-done'
					},
					'step-parallel': {
						id: 'step-parallel',
						name: 'Update systems at once',
						stepType: 'Parallel',
						branches: [
							{ id: 'b_crm', label: 'Update CRM', entryPoint: 'step-crm' },
							{ id: 'b_invoice', label: 'Invoice', entryPoint: 'step-embed-invoice' }
						],
						joinStepId: 'step-notify-slack'
					},
					'step-crm': {
						id: 'step-crm',
						name: 'Update Salesforce deal',
						stepType: 'Http',
						connectionId: 'c_salesforce',
						action: 'update_deal',
						onError: 'step-error-notify',
						next: 'step-notify-slack'
					},
					'step-embed-invoice': {
						id: 'step-embed-invoice',
						name: 'Create invoice',
						stepType: 'EmbedWorkflow',
						workflowId: wfInvoice.id,
						pinnedVersion: 2,
						inputMapping: {
							order_id: { type: 'reference', stepId: '__input', path: 'order_id' }
						},
						next: 'step-notify-slack'
					},
					'step-error-notify': {
						id: 'step-error-notify',
						name: 'Notify Sales ops',
						stepType: 'Slack',
						connectionId: 'c_slack',
						action: 'post_message'
					},
					'step-notify-slack': {
						id: 'step-notify-slack',
						name: 'Confirm in #orders',
						stepType: 'Slack',
						connectionId: 'c_slack',
						action: 'post_message',
						next: 'finish-done'
					},
					'finish-done': {
						id: 'finish-done',
						name: 'Done',
						stepType: 'Finish',
						outputs: {
							order_id: { type: 'reference', stepId: '__input', path: 'order_id' }
						}
					}
				}
			}
		};
	}

	const wfTranslate = wfByName('Translate articles for DACH');
	if (wfTranslate) {
		db.plans[wfTranslate.id] = {
			live: {
				entryPoint: 'step-fetch-articles',
				steps: {
					'step-fetch-articles': {
						id: 'step-fetch-articles',
						name: 'Find untranslated articles',
						stepType: 'Table',
						tableId: ordersTbl,
						action: 'query',
						next: 'step-for-each'
					},
					'step-for-each': {
						id: 'step-for-each',
						name: 'Translate each article',
						stepType: 'Split',
						items: { type: 'reference', stepId: 'step-fetch-articles', path: 'rows' },
						parallel: true,
						maxConcurrency: 3,
						onItemError: 'continue',
						loopBody: 'step-ai-translate',
						next: 'step-post-summary'
					},
					'step-ai-translate': {
						id: 'step-ai-translate',
						name: 'Translate to German',
						stepType: 'AiAgent',
						model: 'claude-sonnet-4-5',
						instructions: 'Translate the article clearly for DACH readers.',
						message: { type: 'template', template: 'Translate {{__loop.item.title}}' },
						tools: ['tool_glossary'],
						memory: ['mem_style'],
						mcpToolsets: ['mcp_deepl'],
						outputSchema: {
							title_de: { type: 'string', label: 'German title', required: true },
							body_de: { type: 'string', label: 'German body', required: true }
						},
						next: 'finish-item'
					},
					tool_glossary: {
						id: 'tool_glossary',
						name: 'Look up glossary',
						stepType: 'Table',
						tableId: ordersTbl,
						action: 'query'
					},
					mem_style: {
						id: 'mem_style',
						name: 'Brand style guide',
						stepType: 'GetState'
					},
					mcp_deepl: {
						id: 'mcp_deepl',
						name: 'DeepL terminology',
						stepType: 'Http',
						connectionId: 'c_hubspot',
						action: 'glossary'
					},
					'finish-item': {
						id: 'finish-item',
						name: 'Translated',
						stepType: 'Finish',
						outputs: {
							title_de: { type: 'reference', stepId: 'step-ai-translate', path: 'title_de' }
						}
					},
					'step-post-summary': {
						id: 'step-post-summary',
						name: 'Post summary to #content',
						stepType: 'Slack',
						connectionId: 'c_slack',
						action: 'post_message',
						next: 'finish-done'
					},
					'finish-done': {
						id: 'finish-done',
						name: 'Done',
						stepType: 'Finish',
						outputs: {
							translated_count: {
								type: 'reference',
								stepId: 'step-for-each',
								path: 'completedCount'
							}
						}
					}
				}
			}
		};
	}

	const wfChase = wfByName("Chase customers who haven't paid after 30 days");
	if (wfChase) {
		db.plans[wfChase.id] = {
			live: {
				entryPoint: 'step-query-overdue',
				steps: {
					'step-query-overdue': {
						id: 'step-query-overdue',
						name: 'Find overdue invoices',
						stepType: 'Http',
						connectionId: 'c_stripe',
						action: 'list_overdue',
						conditionalPaths: [
							{
								priority: 1,
								condition: {
									logic: 'and',
									rules: [
										{
											fact: { type: 'reference', stepId: 'step-query-overdue', path: 'amount' },
											op: 'gte',
											value: { type: 'immediate', value: 5000 }
										}
									]
								},
								next: 'step-slack-vip'
							}
						],
						next: 'step-while-unpaid'
					},
					'step-slack-vip': {
						id: 'step-slack-vip',
						name: 'Alert Finance lead',
						stepType: 'Slack',
						connectionId: 'c_slack',
						action: 'post_message',
						next: 'finish-vip'
					},
					'finish-vip': { id: 'finish-vip', name: 'Escalated', stepType: 'Finish' },
					'step-while-unpaid': {
						id: 'step-while-unpaid',
						name: 'Follow up until paid',
						stepType: 'While',
						maxIterations: 20,
						condition: {
							logic: 'and',
							rules: [
								{
									fact: { type: 'reference', stepId: 'step-query-overdue', path: 'unpaid' },
									op: 'eq',
									value: { type: 'immediate', value: true }
								}
							]
						},
						loopBody: 'step-wait-days',
						next: 'finish-done'
					},
					'step-wait-days': {
						id: 'step-wait-days',
						name: 'Wait 7 days',
						stepType: 'Delay',
						durationMs: 7 * 86_400_000,
						next: 'step-send-reminder'
					},
					'step-send-reminder': {
						id: 'step-send-reminder',
						name: 'Send reminder email',
						stepType: 'Gmail',
						connectionId: 'c_gmail',
						action: 'send_email',
						next: 'finish-round'
					},
					'finish-round': { id: 'finish-round', name: 'Round done', stepType: 'Finish' },
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	const wfCountStock = wfByName('Count stock nightly');
	if (wfCountStock) {
		db.plans[wfCountStock.id] = {
			live: {
				entryPoint: 'step-lookup-warehouse',
				steps: {
					'step-lookup-warehouse': {
						id: 'step-lookup-warehouse',
						name: 'Pick warehouse region',
						stepType: 'Switch',
						cases: [
							{
								value: 'DE',
								label: 'Germany',
								outputs: { warehouse: { type: 'immediate', value: 'Leipzig' } }
							},
							{
								value: 'AT',
								label: 'Austria',
								outputs: { warehouse: { type: 'immediate', value: 'Vienna' } }
							}
						],
						next: 'step-filter'
					},
					'step-filter': {
						id: 'step-filter',
						name: 'Keep active SKUs',
						stepType: 'Filter',
						condition: {
							logic: 'and',
							rules: [
								{
									fact: { type: 'reference', stepId: 'step-lookup-warehouse', path: 'warehouse' },
									op: 'exists'
								}
							]
						},
						next: 'step-wait-children'
					},
					'step-wait-children': {
						id: 'step-wait-children',
						name: 'Wait for shelf counts',
						stepType: 'WaitForInstances',
						waitForMode: 'all',
						onError: 'step-stock-error',
						next: 'finish-done'
					},
					'step-stock-error': {
						id: 'step-stock-error',
						name: 'Stock sync failed',
						stepType: 'Error',
						errorCode: 'STOCK_SYNC_ERROR',
						errorMessage: 'Warehouse scanner did not report in time.',
						errorKind: 'temporary'
					},
					'finish-done': { id: 'finish-done', name: 'Done', stepType: 'Finish' }
				}
			}
		};
	}

	// Populate sample payloads on latest 3 runs per workflow (plus all waiting runs) where absent
	const seenCount = new Map<Id, number>();
	for (const r of db.runs) {
		const count = seenCount.get(r.workflowId) ?? 0;
		const isWaiting = r.status === 'suspended';
		if (count >= 3 && !isWaiting) continue;
		if (count < 3) seenCount.set(r.workflowId, count + 1);
		if (r.payload == null) {
			const schema = db.plans?.[r.workflowId]?.live?.inputSchema;
			if (schema && Object.keys(schema).length > 0) {
				const fromSchema: Record<string, unknown> = {};
				for (const [k, field] of Object.entries(schema)) {
					if (field.default !== undefined) fromSchema[k] = field.default;
				}
				r.payload = fromSchema;
			} else if (r.state && Object.keys(r.state).length > 0) {
				r.payload = { ...r.state };
			} else {
				r.payload = {
					order: '#1043',
					amount: 189,
					customer: 'Jana Weber',
					warehouse: 'Leipzig'
				};
			}
		}
		if (!r.runLabel) {
			r.runLabel = r.startedBy;
		}
	}
}
