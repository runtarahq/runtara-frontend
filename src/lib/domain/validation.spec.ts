import { describe, expect, it } from 'vitest';
import { createEngine } from '../../mocks/runtime';
import { checkSpaceName } from './validation';

describe('creating a space', () => {
	const t = createEngine('acme').tree();
	const team = 'dim_function';
	const region = 'dim_region';

	it('blocks a name that already exists in that parent, ignoring case and spaces', () => {
		expect(
			checkSpaceName(t, { name: ' content ', parentId: 'sp_marketing', dimensionId: team })
		).toEqual({
			ok: false,
			error: 'There is already a space called content here.'
		});
	});
	it('allows the same name in another parent', () => {
		expect(checkSpaceName(t, { name: 'Content', parentId: 'sp_sales', dimensionId: team })).toEqual(
			{ ok: true, warning: null }
		);
	});
	it('warns, but allows, a team space named like a region', () => {
		expect(
			checkSpaceName(t, { name: 'DACH', parentId: 'sp_marketing', dimensionId: team })
		).toEqual({
			ok: true,
			warning: 'DACH is already a region. Tag work with it instead of making a space for it.'
		});
	});
	it('blocks a region named like a team space', () => {
		expect(
			checkSpaceName(t, { name: 'Marketing', parentId: 'sp_top', dimensionId: region })
		).toEqual({
			ok: false,
			error: 'Marketing is already a team space. Pick another name for the region.'
		});
	});
	it('the server enforces the same rule', () => {
		const e = createEngine('acme');
		expect(() => e.createSpace({ name: 'Paid', parentId: 'sp_marketing' })).toThrow(
			'There is already a space called Paid here.'
		);
		expect(
			e.createSpace({ name: 'Partnerships', parentId: 'sp_marketing' }).path.map((p) => p.name)
		).toEqual(['Acme', 'Marketing']);
	});
	it('onboarding rejects duplicate values in one dimension', () => {
		const e = createEngine('fresh');
		expect(() =>
			e.createOrganisation({
				structure: 'team',
				dimensions: [
					{
						key: 'function',
						name: 'Function',
						noun: 'team',
						noneLabel: 'No function',
						values: ['Sales', 'sales']
					}
				]
			})
		).toThrow('Two spaces have the same name.');
		expect(e.db.spaces).toHaveLength(1);
	});
});
