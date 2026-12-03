// The mock server's evaluator for pure Runtara Lisp expressions: what
// `POST /api/runtime/expressions/evaluate` and the REPL answer with when the console runs
// on the in-page mock. The real engine compiles an expression and runs it with no effects;
// the browser's validator no longer evaluates anything, so the mock reads and evaluates the
// pure part of the language itself: literals, `let` with destructuring, `if`/`when`/`cond`/
// `case`, `fn` and `#(...)`, threading, and the core, `str/`, `math/` functions a workflow's
// pure bindings use. Anything it cannot read or does not know fails as the engine would:
// `success: false` with a reason.

// ------------------------------------------------------------------ values

class Keyword {
	constructor(readonly name: string) {}
	toString(): string {
		return `:${this.name}`;
	}
}

class Sym {
	constructor(readonly name: string) {}
}

/** A list form as read: `(f a b)`. Vectors are arrays, maps are `MapForm`, sets `SetForm`. */
class ListForm {
	constructor(readonly items: Form[]) {}
}
class VectorForm {
	constructor(readonly items: Form[]) {}
}
class MapForm {
	constructor(readonly entries: [Form, Form][]) {}
}
class SetForm {
	constructor(readonly items: Form[]) {}
}

type Form =
	null | boolean | number | string | Keyword | Sym | ListForm | VectorForm | MapForm | SetForm;

/** A runtime map: keys keep their kind (a keyword `:a` and the string "a" are different keys). */
class LMap {
	constructor(readonly entries: Map<string, [Value, Value]> = new Map()) {}
	static keyOf(k: Value): string {
		if (k instanceof Keyword) return `k:${k.name}`;
		if (typeof k === 'string') return `s:${k}`;
		return `v:${JSON.stringify(toJson(k))}`;
	}
	get(k: Value): Value | undefined {
		return this.entries.get(LMap.keyOf(k))?.[1];
	}
	has(k: Value): boolean {
		return this.entries.has(LMap.keyOf(k));
	}
	assoc(k: Value, v: Value): LMap {
		const next = new Map(this.entries);
		next.set(LMap.keyOf(k), [k, v]);
		return new LMap(next);
	}
	dissoc(k: Value): LMap {
		const next = new Map(this.entries);
		next.delete(LMap.keyOf(k));
		return new LMap(next);
	}
	keys(): Value[] {
		return [...this.entries.values()].map(([k]) => k);
	}
	vals(): Value[] {
		return [...this.entries.values()].map(([, v]) => v);
	}
	get size(): number {
		return this.entries.size;
	}
}

class LSet {
	constructor(readonly items: Value[]) {}
	has(v: Value): boolean {
		return this.items.some((x) => equal(x, v));
	}
}

type Fn = (...args: Value[]) => Value;

type Value = null | boolean | number | string | Keyword | Value[] | LMap | LSet | Fn;

class EvalError extends Error {}

class Recur {
	constructor(readonly args: Value[]) {}
}

// ------------------------------------------------------------------ reader

const DELIMS = new Set(['(', ')', '[', ']', '{', '}', '"', ';', '@', '^', "'", '`', '~']);

class Reader {
	private i = 0;
	constructor(private readonly src: string) {}

	private skip(): void {
		const s = this.src;
		for (;;) {
			const c = s[this.i];
			if (c === undefined) return;
			if (c === ';') {
				while (this.i < s.length && s[this.i] !== '\n') this.i++;
			} else if (/[\s,]/.test(c)) {
				this.i++;
			} else if (c === '#' && s[this.i + 1] === '_') {
				this.i += 2;
				this.read();
			} else return;
		}
	}

	atEnd(): boolean {
		this.skip();
		return this.i >= this.src.length;
	}

	readAll(): Form[] {
		const forms: Form[] = [];
		while (!this.atEnd()) forms.push(this.read());
		return forms;
	}

	private until(close: string): Form[] {
		const items: Form[] = [];
		for (;;) {
			this.skip();
			if (this.i >= this.src.length)
				throw new EvalError(`unexpected end of input: missing \`${close}\``);
			if (this.src[this.i] === close) {
				this.i++;
				return items;
			}
			items.push(this.read());
		}
	}

	read(): Form {
		this.skip();
		const s = this.src;
		const c = s[this.i];
		if (c === undefined) throw new EvalError('unexpected end of input');
		if (c === '(') {
			this.i++;
			return new ListForm(this.until(')'));
		}
		if (c === '[') {
			this.i++;
			return new VectorForm(this.until(']'));
		}
		if (c === '{') {
			this.i++;
			const items = this.until('}');
			if (items.length % 2) throw new EvalError('a map literal needs an even number of forms');
			const entries: [Form, Form][] = [];
			for (let k = 0; k < items.length; k += 2) entries.push([items[k], items[k + 1]]);
			return new MapForm(entries);
		}
		if (c === ')' || c === ']' || c === '}') throw new EvalError(`unmatched delimiter \`${c}\``);
		if (c === '"') return this.readString();
		if (c === '@') {
			this.i++;
			return new ListForm([new Sym('deref'), this.read()]);
		}
		if (c === "'") {
			this.i++;
			return new ListForm([new Sym('quote'), this.read()]);
		}
		if (c === '^') {
			this.i++;
			this.read(); // metadata: options of a step, not part of a pure value
			return this.read();
		}
		if (c === '#') {
			const n = s[this.i + 1];
			if (n === '{') {
				this.i += 2;
				return new SetForm(this.until('}'));
			}
			if (n === '(') {
				this.i += 2;
				return anonymousFn(new ListForm(this.until(')')));
			}
		}
		return this.readAtom();
	}

	private readString(): string {
		const s = this.src;
		let out = '';
		this.i++;
		for (;;) {
			const c = s[this.i++];
			if (c === undefined) throw new EvalError('unterminated string');
			if (c === '"') return out;
			if (c === '\\') {
				const e = s[this.i++];
				out += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e;
			} else out += c;
		}
	}

	private readAtom(): Form {
		const s = this.src;
		const start = this.i;
		while (this.i < s.length && !/[\s,]/.test(s[this.i]) && !DELIMS.has(s[this.i])) this.i++;
		const tok = s.slice(start, this.i);
		if (!tok) throw new EvalError(`unexpected \`${s[this.i]}\``);
		if (tok === 'nil') return null;
		if (tok === 'true') return true;
		if (tok === 'false') return false;
		if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(tok)) return Number(tok);
		if (/^[+-]?\d+\/\d+$/.test(tok)) {
			const [a, b] = tok.split('/').map(Number);
			return a / b;
		}
		if (tok.startsWith(':')) return new Keyword(tok.replace(/^::?/, ''));
		return new Sym(tok);
	}
}

/** `#(+ % 1)` as `(fn [%1] (+ %1 1))`. */
function anonymousFn(body: ListForm): Form {
	let max = 0;
	let rest = false;
	const walk = (f: Form): Form => {
		if (f instanceof Sym) {
			if (f.name === '%' || f.name === '%1') {
				max = Math.max(max, 1);
				return new Sym('%1');
			}
			const m = /^%(\d+)$/.exec(f.name);
			if (m) max = Math.max(max, Number(m[1]));
			if (f.name === '%&') rest = true;
			return f;
		}
		if (f instanceof ListForm) return new ListForm(f.items.map(walk));
		if (f instanceof VectorForm) return new VectorForm(f.items.map(walk));
		if (f instanceof MapForm) return new MapForm(f.entries.map(([k, v]) => [walk(k), walk(v)]));
		if (f instanceof SetForm) return new SetForm(f.items.map(walk));
		return f;
	};
	const walked = walk(body);
	const params: Form[] = Array.from({ length: max }, (_, k) => new Sym(`%${k + 1}`));
	if (rest) params.push(new Sym('&'), new Sym('%&'));
	return new ListForm([new Sym('fn'), new VectorForm(params), walked]);
}

// ------------------------------------------------------------------ environment

class Env {
	private readonly vars = new Map<string, Value>();
	constructor(private readonly parent: Env | null = null) {}
	lookup(name: string): { found: boolean; value?: Value } {
		if (this.vars.has(name)) return { found: true, value: this.vars.get(name)! };
		return this.parent ? this.parent.lookup(name) : { found: false };
	}
	set(name: string, value: Value): void {
		this.vars.set(name, value);
	}
	child(): Env {
		return new Env(this);
	}
}

// ------------------------------------------------------------------ helpers

function truthy(v: Value): boolean {
	return v !== null && v !== false;
}

function seq(v: Value): Value[] {
	if (v === null) return [];
	if (Array.isArray(v)) return v;
	if (typeof v === 'string') return [...v];
	if (v instanceof LMap) return [...v.entries.values()].map(([k, x]) => [k, x]);
	if (v instanceof LSet) return v.items;
	throw new EvalError(`don't know how to create a sequence from ${typeName(v)}`);
}

function typeName(v: Value): string {
	if (v === null) return 'nil';
	if (v instanceof Keyword) return 'keyword';
	if (v instanceof LMap) return 'map';
	if (v instanceof LSet) return 'set';
	if (Array.isArray(v)) return 'vector';
	if (typeof v === 'function') return 'function';
	return typeof v;
}

function equal(a: Value, b: Value): boolean {
	if (a === b) return true;
	if (a instanceof Keyword && b instanceof Keyword) return a.name === b.name;
	if (Array.isArray(a) && Array.isArray(b))
		return a.length === b.length && a.every((x, k) => equal(x, b[k]));
	if (a instanceof LMap && b instanceof LMap)
		return (
			a.size === b.size &&
			[...a.entries.entries()].every(
				([k, [, v]]) => b.entries.has(k) && equal(v, b.entries.get(k)![1])
			)
		);
	if (a instanceof LSet && b instanceof LSet)
		return a.items.length === b.items.length && a.items.every((x) => b.has(x));
	return false;
}

function num(v: Value, op: string): number {
	if (typeof v !== 'number') throw new EvalError(`\`${op}\` expects numbers, got ${typeName(v)}`);
	return v;
}

function show(v: Value): string {
	if (v === null) return '';
	if (typeof v === 'string') return v;
	return printValue(v);
}

function printValue(v: Value): string {
	if (v === null) return 'nil';
	if (typeof v === 'string') return JSON.stringify(v);
	if (typeof v === 'number' || typeof v === 'boolean') return String(v);
	if (v instanceof Keyword) return `:${v.name}`;
	if (Array.isArray(v)) return `[${v.map(printValue).join(' ')}]`;
	if (v instanceof LSet) return `#{${v.items.map(printValue).join(' ')}}`;
	if (v instanceof LMap)
		return `{${[...v.entries.values()].map(([k, x]) => `${printValue(k)} ${printValue(x)}`).join(', ')}}`;
	return '#function';
}

function getIn(coll: Value, key: Value, dflt: Value = null): Value {
	if (coll instanceof LMap) return coll.has(key) ? coll.get(key)! : dflt;
	if (Array.isArray(coll) && typeof key === 'number')
		return key >= 0 && key < coll.length ? coll[key] : dflt;
	if (coll instanceof LSet) return coll.has(key) ? key : dflt;
	if (typeof coll === 'string' && typeof key === 'number') return coll[key] ?? dflt;
	return dflt;
}

function assocIn(coll: Value, key: Value, v: Value): Value {
	if (coll === null) return new LMap().assoc(key, v);
	if (coll instanceof LMap) return coll.assoc(key, v);
	if (Array.isArray(coll) && typeof key === 'number') {
		const next = [...coll];
		next[key] = v;
		return next;
	}
	throw new EvalError(`cannot assoc on ${typeName(coll)}`);
}

function call(f: Value, args: Value[]): Value {
	if (typeof f === 'function') return (f as Fn)(...args);
	if (f instanceof Keyword) return getIn(args[0] ?? null, f, args[1] ?? null);
	if (f instanceof LMap) return getIn(f, args[0] ?? null, args[1] ?? null);
	if (f instanceof LSet) return f.has(args[0] ?? null) ? args[0] : null;
	throw new EvalError(`${typeName(f)} cannot be called as a function`);
}

// ------------------------------------------------------------------ core functions

function compare(a: Value, b: Value): number {
	if (typeof a === 'number' && typeof b === 'number') return a - b;
	if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
	if (a instanceof Keyword && b instanceof Keyword)
		return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
	if (a === null) return b === null ? 0 : -1;
	if (b === null) return 1;
	throw new EvalError(`cannot compare ${typeName(a)} with ${typeName(b)}`);
}

function chain(op: string, test: (a: number, b: number) => boolean): Fn {
	return (...xs) => {
		for (let k = 0; k + 1 < xs.length; k++)
			if (!test(num(xs[k], op), num(xs[k + 1], op))) return false;
		return true;
	};
}

function toMap(v: Value): LMap {
	if (v === null) return new LMap();
	if (v instanceof LMap) return v;
	throw new EvalError(`expected a map, got ${typeName(v)}`);
}

function conj(coll: Value, ...xs: Value[]): Value {
	if (coll === null) return [...xs];
	if (Array.isArray(coll)) return [...coll, ...xs];
	if (coll instanceof LSet) return new LSet([...coll.items, ...xs.filter((x) => !coll.has(x))]);
	if (coll instanceof LMap) {
		let m = coll;
		for (const x of xs) {
			if (x instanceof LMap) for (const [k, v] of x.entries.values()) m = m.assoc(k, v);
			else if (Array.isArray(x) && x.length === 2) m = m.assoc(x[0], x[1]);
			else throw new EvalError('conj on a map expects [k v] pairs or maps');
		}
		return m;
	}
	throw new EvalError(`cannot conj onto ${typeName(coll)}`);
}

const CORE: Record<string, Fn> = {
	'+': (...xs) => xs.reduce<number>((a, x) => a + num(x, '+'), 0),
	'*': (...xs) => xs.reduce<number>((a, x) => a * num(x, '*'), 1),
	'-': (...xs) => {
		if (!xs.length) throw new EvalError('`-` expects at least one argument');
		const [h, ...t] = xs.map((x) => num(x, '-'));
		return t.length ? t.reduce((a, x) => a - x, h) : -h;
	},
	'/': (...xs) => {
		const [h, ...t] = xs.map((x) => num(x, '/'));
		if (!t.length) return 1 / h;
		return t.reduce((a, x) => {
			if (x === 0) throw new EvalError('divide by zero');
			return a / x;
		}, h);
	},
	quot: (a, b) => Math.trunc(num(a, 'quot') / num(b, 'quot')),
	rem: (a, b) => num(a, 'rem') % num(b, 'rem'),
	mod: (a, b) => {
		const m = num(a, 'mod') % num(b, 'mod');
		return m !== 0 && Math.sign(m) !== Math.sign(b as number) ? m + (b as number) : m;
	},
	inc: (a) => num(a, 'inc') + 1,
	dec: (a) => num(a, 'dec') - 1,
	max: (...xs) => Math.max(...xs.map((x) => num(x, 'max'))),
	min: (...xs) => Math.min(...xs.map((x) => num(x, 'min'))),
	abs: (a) => Math.abs(num(a, 'abs')),
	'=': (...xs) => xs.every((x) => equal(x, xs[0])),
	'not=': (...xs) => !xs.every((x) => equal(x, xs[0])),
	'<': chain('<', (a, b) => a < b),
	'>': chain('>', (a, b) => a > b),
	'<=': chain('<=', (a, b) => a <= b),
	'>=': chain('>=', (a, b) => a >= b),
	compare: (a, b) => Math.sign(compare(a, b)),
	not: (a) => !truthy(a),
	identity: (a) => a,
	str: (...xs) => xs.map(show).join(''),
	subs: (s, a, b) => show(s).slice(num(a, 'subs'), b === undefined ? undefined : num(b, 'subs')),
	count: (c) => (c === null ? 0 : c instanceof LMap ? c.size : seq(c).length),
	get: (c, k, d) => getIn(c, k, d ?? null),
	'get-in': (c, ks, d) => {
		let cur: Value = c;
		for (const k of seq(ks)) {
			const missing = {} as unknown as Value;
			cur = getIn(cur, k, missing);
			if (cur === missing) return d ?? null;
		}
		return cur;
	},
	assoc: (c, ...kvs) => {
		let cur = c;
		for (let k = 0; k < kvs.length; k += 2) cur = assocIn(cur, kvs[k], kvs[k + 1] ?? null);
		return cur;
	},
	'assoc-in': (c, ks, v) => {
		const keys = seq(ks);
		const go = (cur: Value, k: number): Value =>
			k === keys.length - 1
				? assocIn(cur, keys[k], v)
				: assocIn(cur, keys[k], go(getIn(cur, keys[k]), k + 1));
		return keys.length ? go(c, 0) : c;
	},
	dissoc: (c, ...ks) => ks.reduce<Value>((m, k) => toMap(m).dissoc(k), c ?? new LMap()),
	update: (c, k, f, ...args) => assocIn(c, k, call(f, [getIn(c, k), ...args])),
	'update-in': (c, ks, f, ...args) => {
		const keys = seq(ks);
		const go = (cur: Value, k: number): Value =>
			assocIn(
				cur,
				keys[k],
				k === keys.length - 1
					? call(f, [getIn(cur, keys[k]), ...args])
					: go(getIn(cur, keys[k]), k + 1)
			);
		return keys.length ? go(c, 0) : c;
	},
	merge: (...ms) =>
		ms.reduce<Value>((acc, m) => (m === null ? acc : conj(acc ?? new LMap(), m)), null),
	keys: (m) => (m === null ? null : toMap(m).keys()),
	vals: (m) => (m === null ? null : toMap(m).vals()),
	'select-keys': (m, ks) => {
		let out = new LMap();
		for (const k of seq(ks)) if (m instanceof LMap && m.has(k)) out = out.assoc(k, m.get(k)!);
		return out;
	},
	'contains?': (c, k) =>
		c instanceof LMap
			? c.has(k)
			: c instanceof LSet
				? c.has(k)
				: Array.isArray(c)
					? typeof k === 'number' && k >= 0 && k < c.length
					: false,
	first: (c) => seq(c)[0] ?? null,
	second: (c) => seq(c)[1] ?? null,
	last: (c) => {
		const s = seq(c);
		return s.length ? s[s.length - 1] : null;
	},
	rest: (c) => seq(c).slice(1),
	next: (c) => {
		const r = seq(c).slice(1);
		return r.length ? r : null;
	},
	nth: (c, n, d) => {
		const s = seq(c);
		const k = num(n, 'nth');
		if (k < 0 || k >= s.length) {
			if (d !== undefined) return d;
			throw new EvalError('index out of bounds');
		}
		return s[k];
	},
	cons: (x, c) => [x, ...seq(c)],
	conj: (c, ...xs) => conj(c, ...xs),
	concat: (...cs) => cs.flatMap((c) => seq(c)),
	into: (to, from) => conj(to, ...seq(from)),
	vec: (c) => [...seq(c)],
	vector: (...xs) => xs,
	list: (...xs) => xs,
	'hash-map': (...kvs) => {
		let m = new LMap();
		for (let k = 0; k < kvs.length; k += 2) m = m.assoc(kvs[k], kvs[k + 1] ?? null);
		return m;
	},
	'hash-set': (...xs) => new LSet(xs.filter((x, k) => xs.findIndex((y) => equal(x, y)) === k)),
	set: (c) => {
		const xs = seq(c);
		return new LSet(xs.filter((x, k) => xs.findIndex((y) => equal(x, y)) === k));
	},
	map: (f, ...cs) => mapN(f, cs),
	mapv: (f, ...cs) => mapN(f, cs),
	'map-indexed': (f, c) => seq(c).map((x, k) => call(f, [k, x])),
	mapcat: (f, c) => seq(c).flatMap((x) => seq(call(f, [x]))),
	filter: (f, c) => seq(c).filter((x) => truthy(call(f, [x]))),
	filterv: (f, c) => seq(c).filter((x) => truthy(call(f, [x]))),
	remove: (f, c) => seq(c).filter((x) => !truthy(call(f, [x]))),
	keep: (f, c) =>
		seq(c)
			.map((x) => call(f, [x]))
			.filter((x) => x !== null),
	reduce: (...args) => {
		const [f, ...rest] = args;
		const [init, xs] = rest.length === 1 ? [undefined, seq(rest[0])] : [rest[0], seq(rest[1])];
		if (init === undefined) {
			if (!xs.length) return call(f, []);
			return xs.slice(1).reduce<Value>((a, x) => call(f, [a, x]), xs[0]);
		}
		return xs.reduce<Value>((a, x) => call(f, [a, x]), init);
	},
	'reduce-kv': (f, init, m) =>
		[...toMap(m).entries.values()].reduce<Value>((a, [k, v]) => call(f, [a, k, v]), init),
	range: (...args) => {
		const [a, b, step] =
			args.length === 1
				? [0, num(args[0], 'range'), 1]
				: [
						num(args[0], 'range'),
						num(args[1], 'range'),
						args[2] === undefined ? 1 : num(args[2], 'range')
					];
		if (step === 0) throw new EvalError('`range` step must not be 0');
		const out: number[] = [];
		for (let x = a; step > 0 ? x < b : x > b; x += step) {
			out.push(x);
			if (out.length > 100_000) throw new EvalError('limit: range too large');
		}
		return out;
	},
	take: (n, c) => seq(c).slice(0, Math.max(0, num(n, 'take'))),
	drop: (n, c) => seq(c).slice(Math.max(0, num(n, 'drop'))),
	sort: (...args) => {
		const [cmp, c] = args.length === 1 ? [null, args[0]] : args;
		return [...seq(c)].sort((a, b) => (cmp ? num(call(cmp, [a, b]), 'sort') : compare(a, b)));
	},
	'sort-by': (f, c) => [...seq(c)].sort((a, b) => compare(call(f, [a]), call(f, [b]))),
	reverse: (c) => [...seq(c)].reverse(),
	distinct: (c) => {
		const xs = seq(c);
		return xs.filter((x, k) => xs.findIndex((y) => equal(x, y)) === k);
	},
	'group-by': (f, c) => {
		let m = new LMap();
		for (const x of seq(c)) {
			const k = call(f, [x]);
			m = m.assoc(k, [...((m.get(k) as Value[] | undefined) ?? []), x]);
		}
		return m;
	},
	frequencies: (c) => {
		let m = new LMap();
		for (const x of seq(c)) m = m.assoc(x, ((m.get(x) as number | undefined) ?? 0) + 1);
		return m;
	},
	some: (f, c) => {
		for (const x of seq(c)) {
			const r = call(f, [x]);
			if (truthy(r)) return r;
		}
		return null;
	},
	'every?': (f, c) => seq(c).every((x) => truthy(call(f, [x]))),
	'empty?': (c) => c === null || seq(c).length === 0 || (c instanceof LMap && c.size === 0),
	'not-empty': (c) =>
		c === null || (c instanceof LMap ? c.size === 0 : seq(c).length === 0) ? null : c,
	'nil?': (x) => x === null,
	'some?': (x) => x !== null,
	'string?': (x) => typeof x === 'string',
	'number?': (x) => typeof x === 'number',
	'int?': (x) => typeof x === 'number' && Number.isInteger(x),
	'integer?': (x) => typeof x === 'number' && Number.isInteger(x),
	'boolean?': (x) => typeof x === 'boolean',
	'keyword?': (x) => x instanceof Keyword,
	'map?': (x) => x instanceof LMap,
	'vector?': (x) => Array.isArray(x),
	'coll?': (x) => Array.isArray(x) || x instanceof LMap || x instanceof LSet,
	'fn?': (x) => typeof x === 'function',
	'zero?': (x) => num(x, 'zero?') === 0,
	'pos?': (x) => num(x, 'pos?') > 0,
	'neg?': (x) => num(x, 'neg?') < 0,
	'even?': (x) => num(x, 'even?') % 2 === 0,
	'odd?': (x) => Math.abs(num(x, 'odd?') % 2) === 1,
	'true?': (x) => x === true,
	'false?': (x) => x === false,
	keyword: (x) => (x instanceof Keyword ? x : new Keyword(show(x))),
	name: (x) => (x instanceof Keyword ? x.name : show(x)),
	apply: (f, ...args) => call(f, [...args.slice(0, -1), ...seq(args[args.length - 1] ?? null)]),
	partial:
		(f, ...a) =>
		(...b) =>
			call(f, [...a, ...b]),
	comp:
		(...fs) =>
		(...args) => {
			if (!fs.length) return args[0] ?? null;
			let v = call(fs[fs.length - 1], args);
			for (let k = fs.length - 2; k >= 0; k--) v = call(fs[k], [v]);
			return v;
		},
	constantly: (x) => () => x,
	deref: (x) => x,
	int: (x) => Math.trunc(num(x, 'int')),
	long: (x) => Math.trunc(num(x, 'long')),
	double: (x) => num(x, 'double'),
	'parse-long': (s) => (/^[+-]?\d+$/.test(show(s)) ? Number(show(s)) : null),
	'parse-double': (s) =>
		Number.isFinite(Number(show(s))) && show(s).trim() !== '' ? Number(show(s)) : null,
	'str/upper-case': (s) => show(s).toUpperCase(),
	'str/lower-case': (s) => show(s).toLowerCase(),
	'str/capitalize': (s) => {
		const t = show(s);
		return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
	},
	'str/trim': (s) => show(s).trim(),
	'str/blank?': (s) => s === null || show(s).trim() === '',
	'str/join': (...args) => {
		const [sep, c] = args.length === 1 ? ['', args[0]] : args;
		return seq(c).map(show).join(show(sep));
	},
	'str/split': (s, re) => show(s).split(show(re)),
	'str/starts-with?': (s, p) => show(s).startsWith(show(p)),
	'str/ends-with?': (s, p) => show(s).endsWith(show(p)),
	'str/includes?': (s, p) => show(s).includes(show(p)),
	'str/replace': (s, a, b) => show(s).split(show(a)).join(show(b)),
	'math/round': (x) => Math.round(num(x, 'math/round')),
	'math/floor': (x) => Math.floor(num(x, 'math/floor')),
	'math/ceil': (x) => Math.ceil(num(x, 'math/ceil')),
	'math/pow': (a, b) => Math.pow(num(a, 'math/pow'), num(b, 'math/pow')),
	'math/sqrt': (x) => Math.sqrt(num(x, 'math/sqrt')),
	'math/abs': (x) => Math.abs(num(x, 'math/abs'))
};

function mapN(f: Value, cs: Value[]): Value[] {
	const seqs = cs.map(seq);
	const n = seqs.length ? Math.min(...seqs.map((s) => s.length)) : 0;
	return Array.from({ length: n }, (_, k) =>
		call(
			f,
			seqs.map((s) => s[k])
		)
	);
}

// ------------------------------------------------------------------ evaluator

interface Budget {
	fuel: number;
}

function spend(b: Budget): void {
	if (--b.fuel < 0) throw new EvalError('limit: the expression ran past what it may use');
}

function bindPattern(pattern: Form, value: Value, env: Env, b: Budget): void {
	if (pattern instanceof Sym) {
		if (pattern.name !== '_') env.set(pattern.name, value);
		return;
	}
	if (pattern instanceof VectorForm) {
		const items = value === null ? [] : seq(value);
		let k = 0;
		for (let p = 0; p < pattern.items.length; p++) {
			const pat = pattern.items[p];
			if (pat instanceof Sym && pat.name === '&') {
				bindPattern(pattern.items[++p], items.slice(k), env, b);
				k = items.length;
			} else if (pat instanceof Keyword && pat.name === 'as') {
				bindPattern(pattern.items[++p], value, env, b);
			} else {
				bindPattern(pat, items[k++] ?? null, env, b);
			}
		}
		return;
	}
	if (pattern instanceof MapForm) {
		const m = value instanceof LMap ? value : value === null ? new LMap() : toMap(value);
		const defaults = new Map<string, Form>();
		for (const [k, v] of pattern.entries)
			if (k instanceof Keyword && k.name === 'or' && v instanceof MapForm)
				for (const [dk, dv] of v.entries) if (dk instanceof Sym) defaults.set(dk.name, dv);
		const bindKey = (sym: Sym, key: Value) => {
			const found = m.has(key) ? m.get(key)! : undefined;
			const local = sym.name.includes('/') ? sym.name.split('/').pop()! : sym.name;
			if (found !== undefined && found !== null) env.set(local, found);
			else if (defaults.has(local)) env.set(local, evaluate(defaults.get(local)!, env, b));
			else env.set(local, found ?? null);
		};
		for (const [k, v] of pattern.entries) {
			if (k instanceof Keyword) {
				if (k.name === 'keys' && v instanceof VectorForm)
					for (const s of v.items)
						if (s instanceof Sym) bindKey(s, new Keyword(s.name.split('/').pop()!));
				if (k.name === 'strs' && v instanceof VectorForm)
					for (const s of v.items) if (s instanceof Sym) bindKey(s, s.name);
				if (k.name === 'as') bindPattern(v, value, env, b);
				continue;
			}
			// `{local :key}` / nested `{{:keys [a]} :key}`
			const key = evaluate(v, env, b);
			if (k instanceof Sym) bindKey(k, key);
			else bindPattern(k, m.has(key) ? m.get(key)! : null, env, b);
		}
		return;
	}
	throw new EvalError('unsupported binding form');
}

function makeFn(params: VectorForm, body: Form[], env: Env, b: Budget, name?: string): Fn {
	const f: Fn = (...args) => {
		for (;;) {
			const local = env.child();
			if (name) local.set(name, f);
			bindPattern(params, args, local, b);
			let result: Value = null;
			for (const form of body) result = evaluate(form, local, b);
			if (result instanceof Recur) {
				args = result.args;
				continue;
			}
			return result;
		}
	};
	return f;
}

const SPECIAL = new Set([
	'quote',
	'if',
	'if-not',
	'when',
	'when-not',
	'if-let',
	'when-let',
	'if-some',
	'when-some',
	'cond',
	'condp',
	'case',
	'do',
	'let',
	'let*',
	'loop',
	'recur',
	'fn',
	'fn*',
	'and',
	'or',
	'->',
	'->>',
	'some->',
	'some->>',
	'cond->',
	'cond->>',
	'as->',
	'doto',
	'comment'
]);

function evalBody(forms: Form[], env: Env, b: Budget): Value {
	let result: Value = null;
	for (const f of forms) result = evaluate(f, env, b);
	return result;
}

function threadInto(form: Form, value: Form, last: boolean): Form {
	if (form instanceof ListForm)
		return new ListForm(
			last ? [...form.items, value] : [form.items[0], value, ...form.items.slice(1)]
		);
	return new ListForm([form, value]);
}

/** A value already evaluated, put back as a form when threading forms over it. */
class Quoted {
	constructor(readonly value: Value) {}
}

function evaluate(form: Form | Quoted, env: Env, b: Budget): Value {
	spend(b);
	if (form instanceof Quoted) return form.value;
	if (
		form === null ||
		typeof form === 'boolean' ||
		typeof form === 'number' ||
		typeof form === 'string'
	)
		return form;
	if (form instanceof Keyword) return form;
	if (form instanceof Sym) {
		const found = env.lookup(form.name);
		if (found.found) return found.value!;
		const core =
			CORE[form.name] ??
			CORE[
				form.name.replace(/^clojure\.(string|core)\//, (_, ns) => (ns === 'string' ? 'str/' : ''))
			];
		if (core) return core;
		throw new EvalError(`Unable to resolve symbol: ${form.name} in this context`);
	}
	if (form instanceof VectorForm) return form.items.map((f) => evaluate(f, env, b));
	if (form instanceof SetForm) {
		const xs = form.items.map((f) => evaluate(f, env, b));
		return new LSet(xs.filter((x, k) => xs.findIndex((y) => equal(x, y)) === k));
	}
	if (form instanceof MapForm) {
		let m = new LMap();
		for (const [k, v] of form.entries) m = m.assoc(evaluate(k, env, b), evaluate(v, env, b));
		return m;
	}
	const items = form.items;
	if (!items.length) return [];
	const head = items[0];
	if (head instanceof Sym && SPECIAL.has(head.name) && !env.lookup(head.name).found) {
		const args = items.slice(1);
		switch (head.name) {
			case 'quote':
				return quoteValue(args[0] ?? null);
			case 'comment':
				return null;
			case 'if':
				return truthy(evaluate(args[0], env, b))
					? evaluate(args[1], env, b)
					: args.length > 2
						? evaluate(args[2], env, b)
						: null;
			case 'if-not':
				return !truthy(evaluate(args[0], env, b))
					? evaluate(args[1], env, b)
					: args.length > 2
						? evaluate(args[2], env, b)
						: null;
			case 'when':
				return truthy(evaluate(args[0], env, b)) ? evalBody(args.slice(1), env, b) : null;
			case 'when-not':
				return !truthy(evaluate(args[0], env, b)) ? evalBody(args.slice(1), env, b) : null;
			case 'if-let':
			case 'if-some':
			case 'when-let':
			case 'when-some': {
				const binding = args[0];
				if (!(binding instanceof VectorForm) || binding.items.length !== 2)
					throw new EvalError(`\`${head.name}\` expects one binding`);
				const v = evaluate(binding.items[1], env, b);
				const ok = head.name.endsWith('some') ? v !== null : truthy(v);
				const isWhen = head.name.startsWith('when');
				if (ok) {
					const local = env.child();
					bindPattern(binding.items[0], v, local, b);
					return isWhen ? evalBody(args.slice(1), local, b) : evaluate(args[1], local, b);
				}
				return isWhen ? null : args.length > 2 ? evaluate(args[2], env, b) : null;
			}
			case 'cond':
				for (let k = 0; k < args.length; k += 2) {
					const t = args[k];
					if ((t instanceof Keyword && t.name === 'else') || truthy(evaluate(t, env, b)))
						return evaluate(args[k + 1] ?? null, env, b);
				}
				return null;
			case 'condp': {
				const pred = evaluate(args[0], env, b);
				const expr = evaluate(args[1], env, b);
				const clauses = args.slice(2);
				for (let k = 0; k + 1 < clauses.length; k += 2)
					if (truthy(call(pred, [evaluate(clauses[k], env, b), expr])))
						return evaluate(clauses[k + 1], env, b);
				if (clauses.length % 2) return evaluate(clauses[clauses.length - 1], env, b);
				throw new EvalError('no matching clause in condp');
			}
			case 'case': {
				const v = evaluate(args[0], env, b);
				const clauses = args.slice(1);
				for (let k = 0; k + 1 < clauses.length; k += 2) {
					const test = clauses[k];
					const alts = test instanceof ListForm ? test.items : [test];
					if (alts.some((a) => equal(quoteValue(a), v))) return evaluate(clauses[k + 1], env, b);
				}
				if (clauses.length % 2) return evaluate(clauses[clauses.length - 1], env, b);
				throw new EvalError(`no matching clause: ${printValue(v)}`);
			}
			case 'do':
				return evalBody(args, env, b);
			case 'let':
			case 'let*':
			case 'loop': {
				const bindings = args[0];
				if (!(bindings instanceof VectorForm) || bindings.items.length % 2)
					throw new EvalError(`\`${head.name}\` expects a vector of bindings`);
				if (head.name === 'loop') {
					const names = bindings.items.filter((_, k) => k % 2 === 0);
					let values: Value[] = [];
					{
						const local = env.child();
						for (let k = 0; k < bindings.items.length; k += 2) {
							const v = evaluate(bindings.items[k + 1], local, b);
							bindPattern(bindings.items[k], v, local, b);
							values.push(v);
						}
					}
					for (;;) {
						const local = env.child();
						names.forEach((n, k) => bindPattern(n, values[k], local, b));
						const r = evalBody(args.slice(1), local, b);
						if (r instanceof Recur) {
							values = r.args;
							continue;
						}
						return r;
					}
				}
				const local = env.child();
				for (let k = 0; k < bindings.items.length; k += 2)
					bindPattern(bindings.items[k], evaluate(bindings.items[k + 1], local, b), local, b);
				return evalBody(args.slice(1), local, b);
			}
			case 'recur':
				return new Recur(args.map((a) => evaluate(a, env, b))) as unknown as Value;
			case 'fn':
			case 'fn*': {
				let rest = args;
				let name: string | undefined;
				if (rest[0] instanceof Sym) {
					name = rest[0].name;
					rest = rest.slice(1);
				}
				if (rest[0] instanceof VectorForm) return makeFn(rest[0], rest.slice(1), env, b, name);
				// multi-arity: (fn ([a] ...) ([a b] ...))
				const arities = rest.filter((r): r is ListForm => r instanceof ListForm);
				const fns = arities.map((a) => ({
					params: a.items[0] as VectorForm,
					fn: makeFn(a.items[0] as VectorForm, a.items.slice(1), env, b, name)
				}));
				return (...xs: Value[]) => {
					const exact = fns.find(
						(f) =>
							f.params.items.length === xs.length &&
							!f.params.items.some((p) => p instanceof Sym && p.name === '&')
					);
					const variadic = fns.find((f) =>
						f.params.items.some((p) => p instanceof Sym && p.name === '&')
					);
					const pick = exact ?? variadic;
					if (!pick) throw new EvalError(`wrong number of arguments (${xs.length})`);
					return pick.fn(...xs);
				};
			}
			case 'and': {
				let v: Value = true;
				for (const a of args) {
					v = evaluate(a, env, b);
					if (!truthy(v)) return v;
				}
				return v;
			}
			case 'or': {
				let v: Value = null;
				for (const a of args) {
					v = evaluate(a, env, b);
					if (truthy(v)) return v;
				}
				return v;
			}
			case '->':
			case '->>': {
				let v: Value = evaluate(args[0], env, b);
				for (const f of args.slice(1))
					v = evaluate(
						threadInto(f, new Quoted(v) as unknown as Form, head.name === '->>'),
						env,
						b
					);
				return v;
			}
			case 'some->':
			case 'some->>': {
				let v: Value = evaluate(args[0], env, b);
				for (const f of args.slice(1)) {
					if (v === null) return null;
					v = evaluate(
						threadInto(f, new Quoted(v) as unknown as Form, head.name === 'some->>'),
						env,
						b
					);
				}
				return v;
			}
			case 'cond->':
			case 'cond->>': {
				let v: Value = evaluate(args[0], env, b);
				const clauses = args.slice(1);
				for (let k = 0; k + 1 < clauses.length; k += 2)
					if (truthy(evaluate(clauses[k], env, b)))
						v = evaluate(
							threadInto(clauses[k + 1], new Quoted(v) as unknown as Form, head.name === 'cond->>'),
							env,
							b
						);
				return v;
			}
			case 'as->': {
				const local = env.child();
				let v = evaluate(args[0], env, b);
				const name = args[1];
				for (const f of args.slice(2)) {
					bindPattern(name, v, local, b);
					v = evaluate(f, local, b);
				}
				return v;
			}
			case 'doto':
				return evaluate(args[0], env, b);
		}
	}
	const f = evaluate(head, env, b);
	const argv = items.slice(1).map((a) => evaluate(a, env, b));
	return call(f, argv);
}

function quoteValue(form: Form): Value {
	if (form instanceof Sym) return form.name;
	if (form instanceof ListForm || form instanceof VectorForm) return form.items.map(quoteValue);
	if (form instanceof SetForm) return new LSet(form.items.map(quoteValue));
	if (form instanceof MapForm) {
		let m = new LMap();
		for (const [k, v] of form.entries) m = m.assoc(quoteValue(k), quoteValue(v));
		return m;
	}
	return form;
}

// ------------------------------------------------------------------ JSON in and out

function fromJson(v: unknown): Value {
	if (v === null || v === undefined) return null;
	if (Array.isArray(v)) return v.map(fromJson);
	if (typeof v === 'object') {
		let m = new LMap();
		for (const [k, x] of Object.entries(v as Record<string, unknown>))
			m = m.assoc(new Keyword(k), fromJson(x));
		return m;
	}
	if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
	return null;
}

function toJson(v: Value): unknown {
	if (v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean')
		return v;
	if (v instanceof Keyword) return v.name;
	if (Array.isArray(v)) return v.map(toJson);
	if (v instanceof LSet) return v.items.map(toJson);
	if (v instanceof LMap) {
		const out: Record<string, unknown> = {};
		for (const [k, x] of v.entries.values())
			out[k instanceof Keyword ? k.name : typeof k === 'string' ? k : printValue(k)] = toJson(x);
		return out;
	}
	throw new EvalError('a function is not a value the expression can give');
}

// ------------------------------------------------------------------ the endpoint

/** `POST /api/runtime/expressions/evaluate`'s request: as RuntaraRuntimeApi's EvaluateExpressionRequest. */
export interface MockEvaluateRequest {
	source: string;
	data?: unknown;
	variables?: unknown;
	run?: unknown;
	bindings?: Record<string, unknown>;
	form?: unknown;
}

export interface MockEvaluateResponse {
	success: boolean;
	value?: unknown;
	error?: string | null;
	reason?: string | null;
	diagnostic?: object | null;
	evalMs: number;
}

const FUEL = 200_000;

/** Evaluates one pure expression the way the engine's evaluate endpoint answers. */
export function evaluateMockExpression(req: MockEvaluateRequest): MockEvaluateResponse {
	const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
	const elapsed = () =>
		Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started);
	try {
		const forms = new Reader(req.source ?? '').readAll();
		if (forms.length !== 1)
			return {
				success: false,
				error: forms.length ? 'expected one expression' : 'an empty expression',
				diagnostic: { code: 'L001', severity: 'error', message: 'expected one expression' },
				evalMs: elapsed()
			};
		const env = new Env();
		if (req.form !== undefined) {
			const form = fromJson(req.form);
			env.set('form', form);
			if (form instanceof LMap)
				for (const [k, v] of form.entries.values()) if (k instanceof Keyword) env.set(k.name, v);
		} else {
			env.set('data', fromJson(req.data ?? {}));
			env.set('variables', fromJson(req.variables ?? {}));
			env.set('run', fromJson(req.run ?? {}));
			for (const [k, v] of Object.entries(req.bindings ?? {})) env.set(k, fromJson(v));
		}
		const value = evaluate(forms[0], env, { fuel: FUEL });
		if (value instanceof Recur) throw new EvalError('`recur` outside a loop');
		return { success: true, value: toJson(value), evalMs: elapsed() };
	} catch (e) {
		const message = e instanceof Error ? e.message : String(e);
		const limit = message.startsWith('limit:');
		return {
			success: false,
			error: message,
			reason: limit ? 'limit' : null,
			evalMs: elapsed()
		};
	}
}
