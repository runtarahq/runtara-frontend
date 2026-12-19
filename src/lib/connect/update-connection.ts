// Changing a connection in place (connection-credentials brief): its id stays, so every workflow
// bound to it keeps working with the new key. The form starts from the connection's edit
// projection; a secret is never shown, only whether it is set, and is sent sealed.
//
// The update is one request sent twice: first for seal's offer (POST /connections/{id}/offer),
// then, with the sealed secrets added, as the save (PUT /connections/{id}). Both derive their
// policy from the request, so it must not change between them.
import { ApiRequestError, core } from '#lib/api/client.js';
import type {
	ConnectionDetail,
	ConnectionEditProjection,
	ConnectionFormField,
	ConnectionType,
	SealOffer,
	UpdateConnectionRequest
} from '#lib/api/types.js';
import { evalCondition, primitiveStr } from './form-conditions';
import { sealSecrets } from './seal';

/** How a field takes part in an edit. */
export type EditKind =
	/** A secret: never shown; "Set · Replace", sent sealed under `write`. */
	| 'secret'
	/** A value that can be read and changed, sent under `set`. */
	| 'value'
	/** Read only: shown, never sent. */
	| 'shown';

export type EditControl = 'text' | 'number' | 'checkbox' | 'select' | 'textarea' | 'password';

export interface EditField {
	name: string;
	field: ConnectionFormField;
	kind: EditKind;
	control: EditControl;
	options: { value: string; label: string }[];
	/** Sealed in the browser before it is sent (the type's `sealedFields`). */
	sealed: boolean;
	/** Trimmed before it is sealed (the type's `trimmedFields`). */
	trimmed: boolean;
}

function optionsOf(f: ConnectionFormField): { value: string; label: string }[] {
	if (f.control?.options?.length)
		return f.control.options.map((o) => ({ value: primitiveStr(o.value), label: o.label }));
	return (f.enumValues ?? []).map((v) => ({ value: primitiveStr(v), label: primitiveStr(v) }));
}

/** The type's fields, in its order, each with how an edit treats it. */
export function editFields(type: ConnectionType): EditField[] {
	const all = Object.entries(type.formDefinition.fields ?? {}).sort(
		([, a], [, b]) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
	);
	const sealed = new Set(type.sealedFields ?? all.filter(([, f]) => f.secret).map(([n]) => n));
	const trimmed = new Set(type.trimmedFields ?? []);
	return all.map(([name, field]) => {
		const kind: EditKind =
			sealed.has(name) || field.secret || field.access === 'write'
				? 'secret'
				: field.access === 'read'
					? 'shown'
					: 'value';
		const options = optionsOf(field);
		const control: EditControl =
			kind === 'secret'
				? field.control?.kind === 'secret_textarea'
					? 'textarea'
					: 'password'
				: options.length || field.control?.kind === 'select'
					? 'select'
					: field.type === 'boolean'
						? 'checkbox'
						: field.type === 'array' || field.control?.kind === 'textarea'
							? 'textarea'
							: field.type === 'number' || field.type === 'integer'
								? 'number'
								: 'text';
		return {
			name,
			field,
			kind,
			control,
			options,
			sealed: sealed.has(name),
			trimmed: trimmed.has(name)
		};
	});
}

/** A stored value as the form shows it: lists one per line, yes/no as a boolean. */
function draftOf(f: EditField, v: unknown): string | boolean {
	if (f.control === 'checkbox') return v === true;
	if (Array.isArray(v)) return v.map(primitiveStr).filter(Boolean).join('\n');
	return primitiveStr(v);
}

/** The form's starting values: what the connection holds now, for fields that are not secrets. */
export function initialValues(
	fields: EditField[],
	projection: ConnectionEditProjection
): Record<string, string | boolean> {
	const out: Record<string, string | boolean> = {};
	for (const f of fields) {
		if (f.kind === 'secret') continue;
		out[f.name] = draftOf(f, projection.values?.[f.name]);
	}
	return out;
}

/** A typed draft as the connection stores it: numbers as numbers, lists as lists. */
function typedOf(f: EditField, draft: string | boolean | undefined): unknown {
	if (f.control === 'checkbox') return draft === true;
	const raw = typeof draft === 'string' ? draft : '';
	if (f.field.type === 'array')
		return raw
			.split(/\r?\n/)
			.map((l) => l.trim())
			.filter(Boolean);
	if (f.field.type === 'number' || f.field.type === 'integer') {
		const t = raw.trim();
		const n = Number(t);
		return t && !Number.isNaN(n) ? n : t;
	}
	return raw.trim();
}

/** Which fields show now, given what has been typed. */
/** One line of a connection's settings as its page shows them: never a secret's value. */
export interface SettingLine {
	name: string;
	label: string;
	value: string;
	secret: boolean;
}

/**
 * What a connection is set to, for its page (SYN-981): the visible fields that are not secrets,
 * with their values (an option's label, Yes/No for a switch), then each secret as only whether
 * it is set. Empty values are left out.
 */
export function settingsOf(
	fields: EditField[],
	projection: ConnectionEditProjection
): SettingLine[] {
	const values = initialValues(fields, projection);
	const out: SettingLine[] = [];
	for (const f of visibleFields(fields, values)) {
		const label = f.field.label?.trim() || f.name;
		if (f.kind === 'secret') {
			const set = projection.secretState?.[f.name]?.configured === true;
			out.push({ name: f.name, label, value: set ? 'Set' : 'Not set', secret: true });
			continue;
		}
		const v = values[f.name];
		if (f.control === 'checkbox') {
			out.push({ name: f.name, label, value: v === true ? 'Yes' : 'No', secret: false });
			continue;
		}
		const text = typeof v === 'string' ? v.trim() : '';
		if (!text) continue;
		const option = f.options.find((o) => o.value === text);
		out.push({
			name: f.name,
			label,
			value: option ? option.label : text.replace(/\n/g, ', '),
			secret: false
		});
	}
	return out;
}

export function visibleFields(
	fields: EditField[],
	values: Record<string, string | boolean>
): EditField[] {
	return fields.filter((f) => evalCondition(f.field.conditions?.visible, values));
}

export interface EditDraft {
	version: string;
	title: string;
	originalTitle: string;
	fields: EditField[];
	/** Values of the fields that are not secrets, as they were and as they are now. */
	original: Record<string, string | boolean>;
	values: Record<string, string | boolean>;
	/** New secrets, typed only for the ones being replaced. A blank one is left as it is. */
	secrets: Record<string, string>;
	/** Secrets cleared on purpose. Only clearable ones are sent. */
	clearing: string[];
	secretState: ConnectionEditProjection['secretState'];
}

export interface BuiltUpdate {
	/** The request for both the offer and the save. It never holds a secret's value. */
	request: UpdateConnectionRequest;
	/** The sealed secrets it enters, by field name. */
	toSeal: string[];
	/** Whether anything changes at all. */
	changes: boolean;
}

/** The update request: changed values under `set`, `$entered` markers under `write`. */
export function buildUpdate(d: EditDraft): BuiltUpdate {
	const set: Record<string, unknown> = {};
	const write: Record<string, unknown> = {};
	const clear: string[] = [];
	const toSeal: string[] = [];
	for (const f of visibleFields(d.fields, d.values)) {
		if (f.kind === 'shown') continue;
		if (f.kind === 'value') {
			const now = typedOf(f, d.values[f.name]);
			if (JSON.stringify(now) !== JSON.stringify(typedOf(f, d.original[f.name]))) set[f.name] = now;
			continue;
		}
		if (d.clearing.includes(f.name)) {
			if (d.secretState[f.name]?.clearable) clear.push(f.name);
			continue;
		}
		// A blank secret means "leave it as it is", never "clear it".
		const typed = d.secrets[f.name] ?? '';
		if (!typed.trim()) continue;
		if (f.sealed) {
			write[f.name] = { $entered: true };
			toSeal.push(f.name);
		} else write[f.name] = f.trimmed ? typed.trim() : typed;
	}
	const request: UpdateConnectionRequest = { version: d.version };
	const title = d.title.trim();
	if (title && title !== d.originalTitle) request.title = title;
	const patch: NonNullable<UpdateConnectionRequest['connectionParameterPatch']> = {};
	if (Object.keys(set).length) patch.set = set;
	if (Object.keys(write).length) patch.write = write;
	if (clear.length) patch.clear = clear;
	if (Object.keys(patch).length) request.connectionParameterPatch = patch;
	return {
		request,
		toSeal,
		changes: request.title !== undefined || request.connectionParameterPatch !== undefined
	};
}

/** Needed fields left empty: secrets that are not set and not being entered, and values. */
export function missingFields(d: EditDraft): string[] {
	const out: string[] = [];
	for (const f of visibleFields(d.fields, d.values)) {
		const needed =
			!!f.field.required ||
			(!!f.field.conditions?.required && evalCondition(f.field.conditions.required, d.values));
		if (!needed || f.kind === 'shown') continue;
		if (f.kind === 'secret') {
			const set = d.secretState[f.name]?.configured && !d.clearing.includes(f.name);
			if (!set && !(d.secrets[f.name] ?? '').trim()) out.push(f.name);
		} else if (f.control !== 'checkbox' && !String(d.values[f.name] ?? '').trim()) out.push(f.name);
	}
	return out;
}

// ---------------------------------------------------------------- saving

/** An offer that has stopped being taken, or will before the save gets there. */
function stale(notAfter: number | null | undefined, now: number): boolean {
	return typeof notAfter === 'number' && notAfter * 1000 <= now + 5000;
}

function expiredOfferError(e: unknown): boolean {
	return (
		e instanceof ApiRequestError &&
		(e.status === 400 || e.status === 410 || e.status === 422) &&
		/offer|expired|not.?after/i.test(`${e.code} ${e.message}`)
	);
}

export interface SaveDeps {
	now?: () => number;
	seal?: (offer: SealOffer, secrets: Record<string, string>) => Promise<Record<string, unknown>>;
}

/**
 * Saves the update: offer, seal, save, in that order. `secret(name)` gives a secret's typed
 * value only when it is sealed. An offer is asked for at save time, and asked for again if it
 * has expired, so a form left open a while still saves.
 */
export async function saveUpdate(
	connectionId: string,
	built: BuiltUpdate,
	secret: (name: string) => string,
	deps: SaveDeps = {}
): Promise<ConnectionDetail> {
	const now = deps.now ?? Date.now;
	const seal = deps.seal ?? sealSecrets;
	if (!built.toSeal.length)
		return (await core.updateConnection(connectionId, built.request)).connection;
	for (let attempt = 0; ; attempt++) {
		let offer = await core.connectionUpdateOffer(connectionId, built.request);
		if (stale(offer.notAfter, now()))
			offer = await core.connectionUpdateOffer(connectionId, built.request);
		if (!offer.offer) throw new Error('The server did not offer a way to seal the new key.');
		const plain = Object.fromEntries(built.toSeal.map((n) => [offer.fields?.[n] ?? n, secret(n)]));
		const sealedSecrets = await seal(offer.offer, plain);
		try {
			return (await core.updateConnection(connectionId, { ...built.request, sealedSecrets }))
				.connection;
		} catch (e) {
			if (attempt === 0 && expiredOfferError(e)) continue;
			throw e;
		}
	}
}

// ---------------------------------------------------------------- errors

/** Someone saved the connection after it was opened: the version no longer matches. */
export function isConflict(e: unknown): boolean {
	return e instanceof ApiRequestError && e.status === 409;
}

/** The field a validation message names, by its name or its label. */
export function fieldOfError(message: string, fields: EditField[]): string | null {
	const m = message.toLowerCase();
	const words = (s: string) =>
		new RegExp(`(^|[^a-z0-9_])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9_])`, 'i');
	for (const f of fields) if (words(f.name.toLowerCase()).test(m)) return f.name;
	for (const f of fields)
		if (f.field.label && words(f.field.label.toLowerCase()).test(m)) return f.name;
	return null;
}
