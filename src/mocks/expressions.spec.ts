import { describe, expect, it } from 'vitest';
import { evaluateMockExpression, type MockEvaluateRequest } from './expressions';

function value(source: string, ctx: Omit<MockEvaluateRequest, 'source'> = {}) {
	const res = evaluateMockExpression({ source, ...ctx });
	if (!res.success) throw new Error(`${source}: ${res.error}`);
	return res.value;
}

describe('mock expression evaluator', () => {
	it('reads literals, arithmetic, comparisons and strings', () => {
		expect(value('(+ 10 32)')).toBe(42);
		expect(value('(- 10)')).toBe(-10);
		expect(value('(* 2 (/ 9 3))')).toBe(6);
		expect(value('(= [1 {:a 2}] [1 {:a 2}])')).toBe(true);
		expect(value('(< 1 2 3)')).toBe(true);
		expect(value('(str "a; \\"b\\" ;c") ; trailing comment')).toBe('a; "b" ;c');
		expect(value('(str "n=" 1 nil :k)')).toBe('n=1:k');
		expect(value('#{1 2 2}')).toEqual([1, 2]);
		expect(value('{:a 1 "b" [true nil]}')).toEqual({ a: 1, b: [true, null] });
	});

	it('reads data, variables, run and bindings, and keywords and maps as functions', () => {
		const ctx = {
			data: { amount: 100, order: { id: 'ORD-42' } },
			variables: { taxRate: 0.1 },
			run: { instanceId: 'run_1' },
			bindings: { x: 20 }
		};
		expect(value('(* (:amount data) (:taxRate variables))', ctx)).toBe(10);
		expect(value('(get-in data [:order :id])', ctx)).toBe('ORD-42');
		expect(value('(:missing data "dflt")', ctx)).toBe('dflt');
		expect(value('({:a 1} :a)', ctx)).toBe(1);
		expect(value('(:instanceId run)', ctx)).toBe('run_1');
		expect(value('(+ x 2)', ctx)).toBe(22);
	});

	it('evaluates a form against a form’s values', () => {
		expect(value('(= (:role form) "admin")', { form: { role: 'admin' } })).toBe(true);
		expect(value('(= role "admin")', { form: { role: 'viewer' } })).toBe(false);
	});

	it('destructures maps and vectors in let and fn, with :or defaults and & rest', () => {
		expect(value('(let [{:keys [a b] :or {b 5}} {:a 2}] (+ a b))')).toBe(7);
		expect(value('(let [{:keys [a] :or {a (* 2 y)}} {} y 5] a)', { bindings: { y: 5 } })).toBe(10);
		expect(value('(let [[x y & more] [1 2 3 4]] [x y more])')).toEqual([1, 2, [3, 4]]);
		expect(value('(let [[x [y z]] [1 [2 3]]] (+ x y z))')).toBe(6);
		expect(value('(let [{n :name :as all} {:name "a"}] [n (count all)])')).toEqual(['a', 1]);
		expect(value('((fn [{:keys [a]} b] (+ a b)) {:a 1} 2)')).toBe(3);
		expect(value('(let [x 1 x (+ x 1)] x)')).toBe(2);
	});

	it('branches, threads and maps over collections', () => {
		expect(value('(if (> 2 1) :yes :no)')).toBe('yes');
		expect(value('(cond (< 1 0) "a" :else "b")')).toBe('b');
		expect(value('(case "x" ("a" "x") 1 2)')).toBe(1);
		expect(value('(->> [1 2 3 4] (filter even?) (map inc) (reduce +))')).toBe(8);
		expect(value('(-> {:a 1} (assoc :b 2) (update :a + 10))')).toEqual({ a: 11, b: 2 });
		expect(value('(mapv #(* % %) [1 2 3])')).toEqual([1, 4, 9]);
		expect(value('(group-by :k [{:k "a" :v 1} {:k "a" :v 2}])')).toEqual({
			a: [
				{ k: 'a', v: 1 },
				{ k: 'a', v: 2 }
			]
		});
		expect(value('(loop [i 0 acc 0] (if (< i 4) (recur (inc i) (+ acc i)) acc))')).toBe(6);
		expect(value('(str/join ", " (map str/upper-case ["a" "b"]))')).toBe('A, B');
	});

	it('fails as the engine does on what it cannot read or resolve', () => {
		const unresolved = evaluateMockExpression({ source: '(+ undefined-repl-symbol 1)' });
		expect(unresolved.success).toBe(false);
		expect(unresolved.error).toContain('undefined-repl-symbol');
		expect(evaluateMockExpression({ source: '(+ 1' }).success).toBe(false);
		expect(evaluateMockExpression({ source: ')' }).success).toBe(false);
		expect(evaluateMockExpression({ source: '(+ 1 2) (+ 3 4)' }).success).toBe(false);
		const runaway = evaluateMockExpression({ source: '(loop [i 0] (recur (inc i)))' });
		expect(runaway).toMatchObject({ success: false, reason: 'limit' });
	});
});
