import { describe, expect, it } from 'vitest';
import { inCommentOrString } from './completions';

describe('inCommentOrString', () => {
	it('tells prose (comments, strings) from code', () => {
		expect(inCommentOrString('  ;; reorder low st')).toBe(true);
		expect(inCommentOrString('(wf/log :info "Reorder ')).toBe(true);
		expect(inCommentOrString('(wf/log :info "a;b" (str')).toBe(false);
		expect(inCommentOrString('(let [x (ma')).toBe(false);
		expect(inCommentOrString('(str "a \\" b" (co')).toBe(false);
	});
});
