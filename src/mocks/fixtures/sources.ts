// DSL 4.0 Lisp sources for the demo workflows, so the Workflow Studio opens each one as the
// steps its workflow page lists instead of an empty stub.
//
// The headline workflows (the ones acme.ts gives a plan, a waiting decision or a hand-off with
// special logic) are written by hand below. Every other workflow gets a source built from the
// steps the fixture declares for it. Either way the workflow's declared steps end up carrying
// the ids the source gives them, so the workflow page, the canvas and the runs the mock records
// all name the same steps.
//
// Agents and capabilities used here exist in AGENT_CATALOG_MOCK (src/mocks/repl.ts): app calls
// go through `http/http-request` with the app's connection, tables through `tables/*`, Slack
// through `slack/post-message` and email through `email/send-email`.
import type { Id } from '#lib/api/types.js';
import type { Db, StepDef, WorkflowRec } from '../db';

/** A workflow's source and the steps it declares, ids included. */
export interface WorkflowSource {
	source: string;
	steps: StepDef[];
}

/** Sets `lispSource` (and the matching step ids) on every workflow in the database. */
export function applyWorkflowSources(db: Db): void {
	for (const wf of db.workflows) {
		const authored = HAND_WRITTEN[wf.name]?.(wf, db) ?? generateSource(wf, db);
		wf.lispSource = authored.source;
		wf.steps = authored.steps;
		const used = authored.steps.flatMap((st) => (st.connectionId ? [st.connectionId] : []));
		if (used.length) wf.connectionIds = [...new Set(used)];
	}
}

// ---------------------------------------------------------------- helpers

/** A Lisp string literal. */
const str = (s: string) => JSON.stringify(s);

/** "Look it up in Google Ads" → "look-it-up-in-google-ads". */
export function slug(s: string): string {
	return (
		s
			.toLowerCase()
			.normalize('NFKD')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'step'
	);
}

const nsOf = (wf: WorkflowRec) => `workflow.${slug(wf.name)}`;

function tableName(db: Db, id: Id | undefined): string {
	return db.tables.find((t) => t.id === id)?.name ?? 'Records';
}

function tableIdByName(db: Db, name: string): Id | undefined {
	return db.tables.find((t) => t.name === name)?.id;
}

function appTitle(db: Db, id: Id | undefined): string {
	return db.connections.find((c) => c.id === id)?.title ?? 'the app';
}

function spaceName(db: Db, wf: WorkflowRec): string {
	return db.spaces.find((s) => s.id === wf.spaceId)?.name ?? 'general';
}

/** Where each app's API lives, for the generated lookups. */
const APP_API: Record<Id, string> = {
	c_hubspot: 'https://api.hubapi.com/crm/v3/objects/contacts/',
	c_gads: 'https://googleads.googleapis.com/v17/customers/4410387712/campaigns/',
	c_linkedin: 'https://api.linkedin.com/rest/posts/',
	c_salesforce: 'https://acme.my.salesforce.com/services/data/v61.0/sobjects/Opportunity/',
	c_shopify: 'https://acme-outdoor.myshopify.com/admin/api/2024-10/orders/',
	c_supplier: 'https://api.lumen-supply.example/v2/orders/',
	c_dhl: 'https://api-eu.dhl.com/parcel/de/shipping/v2/orders/',
	c_bank: 'https://api.commerzbank.com/accounts-api/v3/transactions/',
	c_datev: 'https://accounting.api.datev.de/platform/v2/clients/acme/documents/',
	c_zendesk: 'https://acme.zendesk.com/api/v2/tickets/',
	c_stripe: 'https://api.stripe.com/v1/charges/',
	c_personio: 'https://api.personio.de/v1/company/employees/',
	c_jira: 'https://acme.atlassian.net/rest/api/3/issue/',
	c_github: 'https://api.github.com/repos/acme/shop/pulls/',
	c_docusign: 'https://eu.docusign.net/restapi/v2.1/accounts/acme/envelopes/',
	c_snowflake: 'https://acme.eu-central-1.snowflakecomputing.com/api/v2/statements/',
	c_okta: 'https://acme.okta.com/api/v1/users/',
	c_gmail: 'https://gmail.googleapis.com/gmail/v1/users/me/messages/',
	c_slack: 'https://slack.com/api/conversations.history?channel='
};

/** The `:inputs` a workflow takes, from how it starts. */
function inputsFor(wf: WorkflowRec): string | null {
	switch (wf.start?.type) {
		case 'schedule':
			return null;
		case 'email':
			return `{:from {:type :string :description "Who sent the email"}
            :subject {:type :string}
            :attachments {:type :array}}`;
		default:
			return `{:id {:type :string :description "The record that started the run"}
            :payload {:type :object}}`;
	}
}

function configBlock(wf: WorkflowRec, extra: string[] = []): string {
	const lines = [`{:name ${str(wf.name)}`, ...extra, ':durable true'];
	const inputs = inputsFor(wf);
	if (inputs) lines.push(`:inputs ${inputs}`);
	return `(def config\n  ${lines.join('\n   ')}})`;
}

/** Indents every line after the first by `n` spaces. */
const indent = (s: string, n: number) => s.split('\n').join('\n' + ' '.repeat(n));

/** `{:k v\n :k2 v2}`, one entry per line, nested values kept aligned. */
function lispMap(entries: [string, string][]): string {
	const body = entries.map(([k, v]) => `${k} ${indent(v, k.length + 1 + 1)}`);
	return `{${body.join('\n ')}}`;
}

/** `(f arg1\n   arg2)`: every argument after the first aligned under the first. */
function call(fn: string, ...args: string[]): string {
	const pad = fn.length + 2;
	return `(${fn} ${args.map((a) => indent(a, pad)).join('\n' + ' '.repeat(pad))})`;
}

// ---------------------------------------------------------------- generated

/**
 * A source built from the declared steps: read what arrived, look it up in the app, decide,
 * then do the rest (save to a table, hand off to another workflow, post to Slack) when the
 * lookup found something.
 */
export function generateSource(wf: WorkflowRec, db: Db): WorkflowSource {
	const requires = new Map<string, string>([['runtara.core', 'wf']]);
	const steps: StepDef[] = wf.steps.map((st) => ({ ...st }));
	const channel = `#${slug(spaceName(db, wf))}`;

	// Every step gets an id: its name in kebab case.
	const used = new Set<string>();
	for (const st of steps) {
		let id = slug(st.name);
		for (let n = 2; used.has(id); n++) id = `${slug(st.name)}-${n}`;
		used.add(id);
		st.stepId = id;
	}

	let input = 'data';
	let lookup = null as string | null;
	const emit = (st: StepDef): { bind: string; expr: string } => {
		const opts = (...more: [string, string][]) =>
			lispMap([[':id', str(st.stepId!)], [':name', str(st.name)], ...more]);
		const conn: [string, string][] = st.connectionId ? [[':connection', str(st.connectionId)]] : [];
		const details = lookup ? `(:body ${lookup})` : input;
		switch (st.type) {
			case 'Transform': {
				requires.set('transform', 'transform');
				const keys =
					wf.start?.type === 'email' ? '["from" "subject" "attachments"]' : '["id" "payload"]';
				input = 'arrived';
				return {
					bind: 'arrived',
					expr: call(
						'transform/pick-fields',
						lispMap([
							[':input', 'data'],
							[':keys', keys]
						]),
						opts()
					)
				};
			}
			case 'Http': {
				requires.set('http', 'http');
				const base = APP_API[st.connectionId ?? ''] ?? 'https://api.example.com/records/';
				const key = wf.start?.type === 'email' ? ':subject' : ':id';
				lookup = 'found';
				return {
					bind: 'found',
					expr: call(
						'http/http-request',
						lispMap([
							[':method', '"GET"'],
							[':url', `(str ${str(base)} (${key} ${input}))`]
						]),
						opts(...conn, [':max-retries', '2'], [':retry-delay-ms', '1000'])
					)
				};
			}
			case 'Table': {
				requires.set('tables', 'tables');
				return {
					bind: 'saved',
					expr: call(
						'tables/insert-row',
						lispMap([
							[':table', str(tableName(db, st.tableId))],
							[
								':row',
								lispMap([
									[':source', str(appTitle(db, wf.connectionIds[0]))],
									[':details', details]
								])
							]
						]),
						opts()
					)
				};
			}
			case 'Workflow': {
				const target = db.workflows.find((x) => x.id === wf.calls);
				const alias = slug(st.name);
				requires.set(`workflow.${target?.id ?? 'child'}`, alias);
				return {
					bind: 'handed-off',
					expr: call(`${alias}/run`, lispMap([[':details', details]]), opts())
				};
			}
			case 'Slack': {
				requires.set('slack', 'slack');
				return {
					bind: '_',
					expr: call(
						'slack/post-message',
						lispMap([
							[':channel', str(channel)],
							[':text', `(str ${str(wf.name + ': done for ')} (:id ${input}))`]
						]),
						opts(...conn)
					)
				};
			}
			case 'Log':
				return {
					bind: '_',
					expr: call(
						'wf/log',
						':info',
						`(str ${str(wf.name + ': handled ')} (:id ${input}))`,
						opts()
					)
				};
			default: {
				// Anything else the fixture invents later: an app call on its connection.
				requires.set('http', 'http');
				return {
					bind: '_',
					expr: call(
						'http/http-request',
						lispMap([
							[':method', '"POST"'],
							[':url', '"https://api.example.com/actions"']
						]),
						opts(...conn)
					)
				};
			}
		}
	};

	const condIdx = steps.findIndex((st) => st.type === 'Condition');
	const before = condIdx < 0 ? steps : steps.slice(0, condIdx);
	const after = condIdx < 0 ? [] : steps.slice(condIdx + 1);

	const bindings: string[] = before.map((st) => {
		const { bind, expr } = emit(st);
		return `${bind} ${indent(expr, bind.length + 1)}`;
	});

	let result = `{:id (:id ${input}) :status (:status ${lookup ?? input})}`;
	if (condIdx >= 0) {
		const cond = steps[condIdx];
		cond.stepId = 'decide-what-to-do';
		if (after.length === 0) {
			// Deciding needs something to decide on: write the outcome down.
			const note: StepDef = {
				stepId: 'note-the-outcome',
				name: 'Note the outcome',
				type: 'Log',
				kindLabel: 'Log'
			};
			after.push(note);
			steps.push(note);
		}
		const inner = after.map((st) => {
			const { bind, expr } = emit(st);
			return `${bind} ${indent(expr, bind.length + 1)}`;
		});
		const test = lookup ? `(= (:status ${lookup}) 200)` : `(some? (:id ${input}))`;
		const branch = `(if ${test}\n  (let [${indent(inner.join('\n'), 8)}]\n    {:handled true})\n  {:handled false})`;
		bindings.push(`decide-what-to-do\n${branch}`);
		result = `{:id (:id ${input}) :outcome decide-what-to-do}`;
	}

	const requireLines = [...requires.entries()].map(([ns, alias]) => `[${ns} :as ${alias}]`);
	const source = `(ns ${nsOf(wf)}
  (:require ${requireLines.join('\n            ')}))

${configBlock(wf)}

(defn run [data]
  (let [${indent(bindings.join('\n'), 8)}]
    ${result}))
`;
	return { source, steps };
}

// ---------------------------------------------------------------- hand-written

type Author = (wf: WorkflowRec, db: Db) => WorkflowSource;

const HOUR = 3_600_000;

const HAND_WRITTEN: Record<string, Author> = {
	'Re-order stock below threshold': (wf) => {
		const [read, find, order, record, tell, update] = wf.steps;
		const steps: StepDef[] = [
			{ ...read, stepId: 'step_1' },
			{ ...find, stepId: 'find-items-below-threshold' },
			{ ...order, stepId: 'step_3' },
			{ ...record, stepId: 'step_4' },
			{ ...tell, stepId: 'step_5' },
			{ ...update, stepId: 'step_6' }
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]
            [http :as http]
            [slack :as slack]))

;; Runs every hour during warehouse opening hours.
(def config
  {:name ${str(wf.name)}
   :description "Orders stock from Lumen Supply when an item falls below its reorder point."
   :durable true
   :inputs {:warehouse {:type :string :label "Warehouse" :default "Leipzig"}
            :min_buffer_days {:type :integer :label "Buffer days" :default 7}}})

(defn run [data]
  (let [stock (tables/query-rows {:table "Inventory"
                                  :where {:warehouse (:warehouse data)}}
                                 {:id "step_1" :name "Read stock levels"})
        low (filter (fn [row] (< (:qty row) (:reorderPoint row))) (:rows stock))
        find-items-below-threshold
        (if (pos? (count low))
          (let [;; Uses Lumen Supply API; retries 3 times on timeout.
                order (http/http-request {:method "POST"
                                          :url "https://api.lumen-supply.example/v2/orders"
                                          :body {:supplier "Lumen Supply"
                                                 :warehouse (:warehouse data)
                                                 :items low}}
                                         {:id "step_3"
                                          :name "Order from supplier"
                                          :connection "${order.connectionId}"
                                          :max-retries 3
                                          :retry-delay-ms 2000
                                          :timeout-ms 30000})
                po (tables/insert-row {:table "Purchase orders"
                                       :row {:order_number (:order_number (:body order))
                                             :supplier "Lumen Supply"
                                             :items (count low)}}
                                      {:id "step_4" :name "Record the order"})
                _ (slack/post-message {:channel "#warehouse"
                                       :text (str "Ordered stock for " (:sku (first low)))}
                                      {:id "step_5" :name "Tell the warehouse" :connection "c_slack"})
                _ (tables/update-rows {:table "Inventory"
                                       :where {:sku (mapv :sku low)}
                                       :set {:on_order true
                                             :buffer_days (:min_buffer_days data)}}
                                      {:id "step_6" :name "Update the forecast"})]
            {:purchase_order (:id po) :updated true})
          {:purchase_order nil :updated false})]
    find-items-below-threshold))
`;
		return { source, steps };
	},

	'Split shipments when stock is short': (wf, db) => {
		const steps: StepDef[] = [
			{
				stepId: 'step_1',
				name: 'Read open shipment',
				type: 'Table',
				kindLabel: 'Table · Shipments',
				tableId: tableIdByName(db, 'Shipments')
			},
			waitStep('step_ask_split'),
			slackStep('step_notify_warehouse', 'Post in #fulfilment'),
			logStep('step_route', 'Log the answer'),
			switchStep('route-by-answer'),
			httpStep('step_dhl_split', 'Create split DHL label', 'c_dhl', db),
			gmailStep('step_email_wait', 'Email customer about Friday')
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]
            [http :as http]
            [slack :as slack]
            [email :as email]))

(def config
  {:name ${str(wf.name)}
   :description "Asks before splitting a shipment, because a second parcel costs extra."
   :durable true
   :inputs {:order_id {:type :string :label "Order" :default "#1042"}
            :customer {:type :string :label "Customer" :default "Jana Weber, Leipzig"}
            :in_stock {:type :string :label "In stock" :default "Lamp, 2 brackets"}
            :back_friday {:type :string :label "Back Friday" :default "Oak shelf"}
            :extra_shipping {:type :number :label "Extra shipping" :default 6.9}}})

(defn run [data]
  (let [shipment (tables/query-rows {:table "Shipments" :where {:order_id (:order_id data)}}
                                    {:id "step_1" :name "Read open shipment"})
        answer (wf/wait-for-signal
                 {:timeout-ms ${21 * HOUR}
                  :action {:key "ask_split"
                           :context {:order (:order_id data)
                                     :customer (:customer data)
                                     :in-stock (:in_stock data)
                                     :back-friday (:back_friday data)
                                     :extra-shipping (:extra_shipping data)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Ship order in two parts?"
                                               :enum ["split" "wait"]}}}
                 {:id "step_ask_split"
                  :name "Ask a person"
                  :on-wait (fn [signal]
                             (slack/post-message {:channel "#fulfilment"
                                                  :text "Waiting on split decision"}
                                                 {:id "step_notify_warehouse"
                                                  :name "Post in #fulfilment"
                                                  :connection "c_slack"}))})
        _ (wf/log :info (str "Order " (:order_id data) ": " (:decision answer))
                  {:id "step_route" :name "Log the answer"})
        route-by-answer
        (case (:decision answer)
          "split" (http/http-request {:method "POST"
                                      :url "https://api-eu.dhl.com/parcel/de/shipping/v2/orders"
                                      :body {:order (:order_id data)
                                             :parcels [(:in_stock data) (:back_friday data)]}}
                                     {:id "step_dhl_split"
                                      :name "Create split DHL label"
                                      :connection "c_dhl"})
          "wait" (email/send-email {:to (:email (first (:rows shipment)))
                                    :subject (str "Your order " (:order_id data) " ships on Friday")
                                    :body "Everything in your order ships together on Friday."}
                                   {:id "step_email_wait"
                                    :name "Email customer about Friday"
                                    :connection "c_gmail"})
          nil)]
    {:decision (:decision answer) :shipped route-by-answer}))
`;
		return { source, steps };
	},

	'Pay approved vendor bills': (wf, db) => {
		const steps: StepDef[] = [
			{
				stepId: 'step_1',
				name: 'Match bill to purchase order',
				type: 'Table',
				kindLabel: 'Table · Vendor bills',
				tableId: tableIdByName(db, 'Vendor bills')
			},
			waitStep('step_ask_pay_bill'),
			logStep('step_route', 'Log the answer'),
			switchStep('route-by-answer'),
			httpStep('step_bank_pay', 'Schedule Commerzbank transfer', 'c_bank', db),
			gmailStep('step_email_hold', 'Ask vendor for PO number'),
			{
				stepId: 'step_err_reject',
				name: 'Reject unapproved bill',
				type: 'Error',
				kindLabel: 'Error'
			}
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]
            [http :as http]
            [email :as email]))

;; Bills over €2,500 are paid only after someone in Finance agrees.
(def config
  {:name ${str(wf.name)}
   :description "Pays vendor bills once Finance agrees, and asks the vendor when no purchase order matches."
   :durable true
   :inputs {:supplier {:type :string :label "Supplier" :default "Nordlicht Leuchten GmbH"}
            :bill {:type :string :label "Bill" :default "NL-2026-1187"}
            :amount {:type :number :label "Amount" :default 4820}
            :purchase_order {:type :string :label "Purchase order" :default "None found"}}})

(defn run [data]
  (let [matched (tables/query-rows {:table "Vendor bills" :where {:bill (:bill data)}}
                                   {:id "step_1" :name "Match bill to purchase order"})
        answer (wf/wait-for-signal
                 {:timeout-ms ${48 * HOUR}
                  :action {:key "ask_pay_bill"
                           :context {:supplier (:supplier data)
                                     :bill (:bill data)
                                     :amount (:amount data)
                                     :due "in 6 days"
                                     :purchase-order (:purchase_order data)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Pay the bill?"
                                               :enum ["pay" "hold" "reject"]}}}
                 {:id "step_ask_pay_bill"
                  :name "Ask a person"})
        _ (wf/log :info (str "Bill " (:bill data) ": " (:decision answer))
                  {:id "step_route" :name "Log the answer"})
        route-by-answer
        (case (:decision answer)
          "pay" (http/http-request {:method "POST"
                                    :url "https://api.commerzbank.com/payments-api/v1/transfers"
                                    :body {:creditor (:supplier data)
                                           :amount (:amount data)
                                           :reference (:bill data)}}
                                   {:id "step_bank_pay"
                                    :name "Schedule Commerzbank transfer"
                                    :connection "c_bank"})
          "hold" (email/send-email {:to "billing@nordlicht-leuchten.de"
                                    :subject (str "Purchase order for bill " (:bill data) "?")
                                    :body "We could not match your bill to a purchase order. Which order is it for?"}
                                   {:id "step_email_hold"
                                    :name "Ask vendor for PO number"
                                    :connection "c_gmail"})
          "reject" (fail {:category :permanent
                          :code "BUDGET_REJECTED"
                          :message "Bill was rejected during approval."
                          :id "step_err_reject"
                          :name "Reject unapproved bill"})
          nil)]
    {:bill (:bill data) :matched (count (:rows matched)) :result route-by-answer}))
`;
		return { source, steps };
	},

	'Refund returned orders': (wf, db) => {
		const target = db.workflows.find((x) => x.id === wf.calls);
		const steps: StepDef[] = [
			{
				stepId: 'step_1',
				name: 'Look up return',
				type: 'Table',
				kindLabel: 'Table · Returns',
				tableId: tableIdByName(db, 'Returns')
			},
			waitStep('step_ask_refund'),
			logStep('step_route', 'Log the answer'),
			switchStep('route-by-answer'),
			{
				stepId: 'step_issue_refunds',
				name: target?.name ?? 'Issue refunds',
				type: 'Workflow',
				kindLabel: 'Workflow'
			},
			httpStep('step_dhl_replace', 'Ship replacement lamp', 'c_dhl', db)
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]
            [http :as http]
            [workflow.${target?.id ?? 'issue-refunds'} :as issue-refunds]))

;; Refunds over €200 need a person to agree.
(def config
  {:name ${str(wf.name)}
   :description "Refunds or replaces a returned order, and hands refunds to Finance."
   :durable true
   :inputs {:order_id {:type :string :label "Order" :default "#0987"}
            :customer {:type :string :label "Customer" :default "Tomás Ruiz, Madrid"}
            :item {:type :string :label "Item" :default "Arc floor lamp"}
            :refund {:type :number :label "Refund" :default 240}}})

(defn run [data]
  (let [returned (tables/query-rows {:table "Returns" :where {:order_id (:order_id data)}}
                                    {:id "step_1" :name "Look up return"})
        answer (wf/wait-for-signal
                 {:timeout-ms ${20 * HOUR}
                  :action {:key "ask_refund"
                           :context {:order (:order_id data)
                                     :customer (:customer data)
                                     :item (:item data)
                                     :refund (:refund data)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Refund or replace?"
                                               :enum ["refund" "replace"]}}}
                 {:id "step_ask_refund"
                  :name "Ask a person"})
        _ (wf/log :info (str "Return " (:order_id data) ": " (:decision answer))
                  {:id "step_route" :name "Log the answer"})
        route-by-answer
        (case (:decision answer)
          "refund" (issue-refunds/run {:order_id (:order_id data)
                                       :amount (:refund data)
                                       :reason (:reason (first (:rows returned)))}
                                      {:id "step_issue_refunds" :name ${str(target?.name ?? 'Issue refunds')}})
          "replace" (http/http-request {:method "POST"
                                        :url "https://api-eu.dhl.com/parcel/de/shipping/v2/orders"
                                        :body {:order (:order_id data) :item (:item data)}}
                                       {:id "step_dhl_replace"
                                        :name "Ship replacement lamp"
                                        :connection "c_dhl"})
          nil)]
    {:order_id (:order_id data) :decision (:decision answer) :result route-by-answer}))
`;
		return { source, steps };
	},

	'Approve partner discounts': (wf, db) => {
		const steps: StepDef[] = [
			httpStep('step_1', 'Fetch partner renewal', 'c_salesforce', db),
			waitStep('step_ask_discount'),
			httpStep('step_send_quote', 'Update renewal quote', 'c_salesforce', db)
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [http :as http]))

;; Discounts above 10% need a team lead.
(def config
  {:name ${str(wf.name)}
   :description "Asks a team lead before a partner gets more than the usual renewal discount."
   :durable true
   :inputs {:deal_id {:type :string :label "Renewal" :default "006Q900000Brightwave"}}
   :variables {:usualDiscount {:type :integer :value 10}}})

(defn run [data {:keys [variables]}]
  (let [renewal (http/http-request {:method "GET"
                                    :url (str "https://acme.my.salesforce.com/services/data/v61.0/sobjects/Opportunity/"
                                              (:deal_id data))}
                                   {:id "step_1" :name "Fetch partner renewal" :connection "c_salesforce"})
        answer (wf/wait-for-signal
                 {:timeout-ms ${40 * HOUR}
                  :action {:key "ask_discount"
                           :context {:partner (:AccountName (:body renewal))
                                     :renewal (:Amount (:body renewal))
                                     :asked-for (:Requested_Discount__c (:body renewal))
                                     :usual (:usualDiscount variables)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Discount"
                                               :enum ["fifteen" "ten"]}}}
                 {:id "step_ask_discount"
                  :name "Ask a person"})
        discount (if (= (:decision answer) "fifteen") 15 (:usualDiscount variables))
        quote (http/http-request {:method "PATCH"
                                  :url (str "https://acme.my.salesforce.com/services/data/v61.0/sobjects/Quote/"
                                            (:QuoteId (:body renewal)))
                                  :body {:Discount discount}}
                                 {:id "step_send_quote" :name "Update renewal quote" :connection "c_salesforce"})]
    {:discount discount :quote (:status quote)}))
`;
		return { source, steps };
	},

	'Pause keywords over budget': (wf, db) => {
		const steps: StepDef[] = [
			httpStep('step_1', 'Read campaign spend', 'c_gads', db),
			waitStep('step_ask_pause_ads'),
			logStep('step_route', 'Log the answer'),
			switchStep('route-by-answer'),
			httpStep('step_pause', 'Pause Google Ads keyword', 'c_gads', db),
			httpStep('step_raise', 'Raise monthly budget', 'c_gads', db)
		];
		const ads = 'https://googleads.googleapis.com/v17/customers/4410387712';
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [http :as http]))

(def config
  {:name ${str(wf.name)}
   :description "Asks Marketing before a keyword runs past its monthly budget."
   :durable true
   :inputs {:keyword {:type :string :label "Keyword" :default "lamp sale"}
            :region {:type :string :label "Region" :default "DACH"}}})

(defn run [data]
  (let [spend (http/http-request {:method "GET"
                                  :url (str "${ads}/keywordSpend?keyword=" (:keyword data))}
                                 {:id "step_1" :name "Read campaign spend" :connection "c_gads"})
        answer (wf/wait-for-signal
                 {:timeout-ms ${8 * HOUR}
                  :action {:key "ask_pause_ads"
                           :context {:keyword (:keyword data)
                                     :spent (:spent (:body spend))
                                     :region (:region data)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Pause or raise?"
                                               :enum ["pause" "raise"]}}}
                 {:id "step_ask_pause_ads"
                  :name "Ask a person"})
        _ (wf/log :info (str "Keyword " (:keyword data) ": " (:decision answer))
                  {:id "step_route" :name "Log the answer"})
        route-by-answer
        (case (:decision answer)
          "pause" (http/http-request {:method "POST"
                                      :url "${ads}/adGroupCriteria:mutate"
                                      :body {:keyword (:keyword data) :status "PAUSED"}}
                                     {:id "step_pause" :name "Pause Google Ads keyword" :connection "c_gads"})
          "raise" (http/http-request {:method "POST"
                                      :url "${ads}/campaignBudgets:mutate"
                                      :body {:keyword (:keyword data) :amount_micros 2500000000}}
                                     {:id "step_raise" :name "Raise monthly budget" :connection "c_gads"})
          nil)]
    {:keyword (:keyword data) :decision (:decision answer) :result (:status route-by-answer)}))
`;
		return { source, steps };
	},

	'Approve return requests': (wf, db) => {
		const steps: StepDef[] = [
			{
				stepId: 'step_1',
				name: 'Read return request',
				type: 'Table',
				kindLabel: 'Table · Returns',
				tableId: tableIdByName(db, 'Returns')
			},
			waitStep('step_ask_return'),
			{
				stepId: 'step_save_decision',
				name: 'Save the decision',
				type: 'Table',
				kindLabel: 'Table · Returns',
				tableId: tableIdByName(db, 'Returns')
			}
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]))

(def config
  {:name ${str(wf.name)}
   :description "Asks a person about returns that arrive late."
   :durable true
   :inputs {:order_id {:type :string :label "Order" :default "1077"}}})

(defn run [data]
  (let [request (tables/query-rows {:table "Returns" :where {:order_id (:order_id data)}}
                                   {:id "step_1" :name "Read return request"})
        row (first (:rows request))
        answer (wf/wait-for-signal
                 {:timeout-ms ${72 * HOUR}
                  :action {:key "ask_return"
                           :context {:return-reason (:reason row)
                                     :refund-amount (:amount row)
                                     :days-since-delivery (:days_since_delivery row)}}
                  :response-schema {:decision {:type :string
                                               :required true
                                               :label "Accept the return?"
                                               :enum ["approve" "reject"]}}}
                 {:id "step_ask_return"
                  :name "Ask a person"})
        _ (tables/update-rows {:table "Returns"
                               :where {:order_id (:order_id data)}
                               :set {:status (:decision answer)}}
                              {:id "step_save_decision" :name "Save the decision"})]
    {:order_id (:order_id data) :decision (:decision answer)}))
`;
		return { source, steps };
	},

	'Confirm new orders': (wf, db) => {
		const invoice = db.workflows.find((x) => x.name === 'Create invoice');
		const steps: StepDef[] = [
			{ stepId: 'order-is-paid', name: 'Order is paid', type: 'Condition', kindLabel: 'Condition' },
			{
				stepId: 'update-systems-at-once',
				name: 'Update systems at once',
				type: 'Parallel',
				kindLabel: 'Parallel'
			},
			httpStep('step_crm', 'Update Salesforce deal', 'c_salesforce', db),
			slackStep('step_error_notify', 'Notify Sales ops'),
			{
				stepId: 'step_embed_invoice',
				name: 'Create invoice',
				type: 'Workflow',
				kindLabel: 'Workflow'
			},
			slackStep('step_notify_slack', 'Confirm in #orders')
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [http :as http]
            [slack :as slack]
            [workflow.${invoice?.id ?? 'create-invoice'} :as create-invoice]))

(def config
  {:name ${str(wf.name)}
   :description "Updates Salesforce and creates the invoice for every paid order, then confirms it in #orders."
   :durable true
   :inputs {:order_id {:type :string :label "Order" :default "#2091"}
            :total {:type :number :label "Total" :default 320}}})

(defn run [data]
  (let [order-is-paid
        (if (> (:total data) 0)
          (let [update-systems-at-once
                (let [crm (future
                            (try
                              (fn []
                                (http/http-request {:method "PATCH"
                                                    :url (str "https://acme.my.salesforce.com/services/data/v61.0/sobjects/Opportunity/"
                                                              (:order_id data))
                                                    :body {:StageName "Closed Won"}}
                                                   {:id "step_crm"
                                                    :name "Update Salesforce deal"
                                                    :connection "c_salesforce"}))
                              (fn [err]
                                (slack/post-message {:channel "#sales-ops"
                                                     :text (str "Could not update the deal for " (:order_id data))}
                                                    {:id "step_error_notify"
                                                     :name "Notify Sales ops"
                                                     :connection "c_slack"}))))
                      invoice (future
                                (create-invoice/run {:order_id (:order_id data) :total (:total data)}
                                                    {:id "step_embed_invoice" :name "Create invoice" :version 2}))]
                  {:crm @crm :invoice @invoice})
                _ (slack/post-message {:channel "#orders"
                                       :text (str "Order " (:order_id data) " confirmed")}
                                      {:id "step_notify_slack" :name "Confirm in #orders" :connection "c_slack"})]
            {:confirmed true :invoice (:invoice update-systems-at-once)})
          {:confirmed false})]
    {:order_id (:order_id data) :result order-is-paid}))
`;
		return { source, steps };
	},

	'Translate articles for DACH': (wf, db) => {
		const steps: StepDef[] = [
			{
				stepId: 'step_fetch_articles',
				name: 'Find untranslated articles',
				type: 'Table',
				kindLabel: 'Table · Editorial calendar',
				tableId: tableIdByName(db, 'Editorial calendar')
			},
			{
				stepId: 'step_for_each',
				name: 'Translate each article',
				type: 'Split',
				kindLabel: 'For each'
			},
			{
				stepId: 'step_ai_translate',
				name: 'Translate to German',
				type: 'AiAgent',
				kindLabel: 'AI agent'
			},
			slackStep('step_post_summary', 'Post summary to #content')
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]
            [slack :as slack]))

(def config
  {:name ${str(wf.name)}
   :description "Translates new articles into German for DACH readers, three at a time."
   :durable true
   :inputs {:language {:type :string :label "Language" :default "de"}}})

(defn run [data]
  (let [articles (tables/query-rows {:table "Editorial calendar"
                                     :where {:status "published" :translated_de false}}
                                    {:id "step_fetch_articles" :name "Find untranslated articles"})
        translated ^{:id "step_for_each"
                     :name "Translate each article"
                     :parallelism 3}
                   (pmap
                     (fn [article]
                       (wf/ai-agent
                         {:model "claude-sonnet-4-5"
                          :system "Translate the article clearly for DACH readers. Keep product names in English."
                          :user (str "Translate " (:title article) "\\n\\n" (:body article))
                          :tools {:glossary {:tool-type :agent
                                             :description "Look up glossary"
                                             :agent-id "tables"
                                             :capability-id "query-rows"}}
                          :output-schema {:title_de {:type :string :label "German title" :required true}
                                          :body_de {:type :string :label "German body" :required true}}}
                         {:id "step_ai_translate"
                          :name "Translate to German"}))
                     (:rows articles))
        _ (slack/post-message {:channel "#content"
                               :text (str "Translated " (count translated) " articles for DACH")}
                              {:id "step_post_summary" :name "Post summary to #content" :connection "c_slack"})]
    {:translated_count (count translated)}))
`;
		return { source, steps };
	},

	"Chase customers who haven't paid after 30 days": (wf, db) => {
		const steps: StepDef[] = [
			httpStep('step_query_overdue', 'Find overdue invoices', 'c_stripe', db),
			{
				stepId: 'escalate-large-amounts',
				name: 'Escalate large amounts',
				type: 'Condition',
				kindLabel: 'Condition'
			},
			slackStep('step_slack_vip', 'Alert Finance lead'),
			{
				stepId: 'step_while_unpaid',
				name: 'Follow up until paid',
				type: 'While',
				kindLabel: 'Repeat while'
			},
			{ stepId: 'step_wait_days', name: 'Wait 7 days', type: 'Delay', kindLabel: 'Wait' },
			gmailStep('step_send_reminder', 'Send reminder email'),
			httpStep('step_check_paid', 'Check if paid', 'c_stripe', db)
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [http :as http]
            [slack :as slack]
            [email :as email]))

(def config
  {:name ${str(wf.name)}
   :description "Reminds customers every week until an overdue invoice is paid; large amounts go to the Finance lead."
   :durable true
   :inputs {:invoice_id {:type :string :label "Invoice"}
            :customer_email {:type :string :label "Customer email"}}
   :variables {:vipThreshold {:type :number :value 5000}}})

(defn run [data {:keys [variables]}]
  (let [overdue (http/http-request {:method "GET"
                                    :url (str "https://api.stripe.com/v1/invoices/" (:invoice_id data))}
                                   {:id "step_query_overdue" :name "Find overdue invoices" :connection "c_stripe"})
        amount (/ (:amount_remaining (:body overdue)) 100)
        escalate-large-amounts
        (if (>= amount (:vipThreshold variables))
          (slack/post-message {:channel "#finance"
                               :text (str "Overdue invoice " (:invoice_id data) " for " amount " EUR")}
                              {:id "step_slack_vip" :name "Alert Finance lead" :connection "c_slack"})
          ^{:id "step_while_unpaid" :name "Follow up until paid"}
          (loop [prev nil idx 0]
            (if (and (< idx 20) (not (:paid prev)))
              (recur
                (do
                  (wf/delay ${7 * 24 * HOUR} {:id "step_wait_days" :name "Wait 7 days"})
                  (email/send-email {:to (:customer_email data)
                                     :subject (str "Reminder: invoice " (:invoice_id data) " is overdue")
                                     :body (str "Please pay the " amount " EUR still open on your invoice.")}
                                    {:id "step_send_reminder" :name "Send reminder email" :connection "c_gmail"})
                  (let [latest (http/http-request {:method "GET"
                                                   :url (str "https://api.stripe.com/v1/invoices/" (:invoice_id data))}
                                                  {:id "step_check_paid" :name "Check if paid" :connection "c_stripe"})]
                    {:paid (= (:status (:body latest)) "paid") :round idx}))
                (inc idx))
              prev)))]
    {:invoice_id (:invoice_id data) :amount amount :result escalate-large-amounts}))
`;
		return { source, steps };
	},

	'Count stock nightly': (wf, db) => {
		const inventory = tableIdByName(db, 'Inventory');
		const steps: StepDef[] = [
			{
				stepId: 'step_read_stock',
				name: 'Read stock levels',
				type: 'Table',
				kindLabel: 'Table · Inventory',
				tableId: inventory
			},
			{
				stepId: 'step_wait_children',
				name: 'Wait for shelf counts',
				type: 'WaitForInstances',
				kindLabel: 'Wait for runs'
			},
			{ stepId: 'step_stock_error', name: 'Stock sync failed', type: 'Error', kindLabel: 'Error' },
			{
				stepId: 'step_save_counts',
				name: 'Save the counts',
				type: 'Table',
				kindLabel: 'Table · Inventory',
				tableId: inventory
			}
		];
		const source = `(ns ${nsOf(wf)}
  (:require [runtara.core :as wf]
            [tables :as tables]))

(def config
  {:name ${str(wf.name)}
   :description "Counts every active SKU in the warehouse each night and saves the counts."
   :durable true
   :inputs {:country {:type :string :label "Country" :default "DE"}
            :scanner_runs {:type :array :label "Shelf scanner runs"}}})

(defn run [data]
  (let [warehouse (case (:country data)
                    "DE" "Leipzig"
                    "AT" "Vienna"
                    "Leipzig")
        stock (tables/query-rows {:table "Inventory" :where {:warehouse warehouse}}
                                 {:id "step_read_stock" :name "Read stock levels"})
        active (filter (fn [row] (:active row)) (:rows stock))
        counts (try
                 (fn []
                   (wf/wait-for-instances (:scanner_runs data)
                                          {:id "step_wait_children"
                                           :name "Wait for shelf counts"
                                           :mode :all
                                           :deadline-ms ${2 * HOUR}}))
                 (fn [err]
                   (let [reason (or (:message err) "no report")]
                     (fail {:category :transient
                            :code "STOCK_SYNC_ERROR"
                            :message (str "Warehouse scanner did not report in time: " reason)
                            :id "step_stock_error"
                            :name "Stock sync failed"}))))
        _ (tables/update-rows {:table "Inventory"
                               :where {:warehouse warehouse :sku (mapv :sku active)}
                               :set {:counts counts}}
                              {:id "step_save_counts" :name "Save the counts"})]
    {:warehouse warehouse :counted (count active)}))
`;
		return { source, steps };
	}
};

// ---------------------------------------------------------------- step defs

function waitStep(stepId: Id): StepDef {
	return { stepId, name: 'Ask a person', type: 'WaitForSignal', kindLabel: 'Waiting on a person' };
}

function slackStep(stepId: Id, name: string): StepDef {
	return { stepId, name, type: 'Slack', kindLabel: 'Slack', connectionId: 'c_slack' };
}

function gmailStep(stepId: Id, name: string): StepDef {
	return { stepId, name, type: 'Gmail', kindLabel: 'Gmail', connectionId: 'c_gmail' };
}

function logStep(stepId: Id, name: string): StepDef {
	return { stepId, name, type: 'Log', kindLabel: 'Log' };
}

function switchStep(stepId: Id): StepDef {
	return { stepId, name: 'Route by answer', type: 'Switch', kindLabel: 'Switch' };
}

function httpStep(stepId: Id, name: string, connectionId: Id, db: Db): StepDef {
	return {
		stepId,
		name,
		type: 'Http',
		kindLabel: `HTTP · ${appTitle(db, connectionId)}`,
		connectionId
	};
}
