import { describe, expect, it } from 'vitest';
import { createEngine } from '../../mocks/runtime';
import { cutLine, flattenGroups, groupBySubSpace, groupFootnote } from './cuts';

describe('cuts', () => {
	const e = createEngine('acme');

	it('groups a space by the other dimension, nested, with the none row last', () => {
		const { dimension, rows } = e.groups('sp_marketing', 'dim_region');
		expect(dimension.name).toBe('Region');
		expect(rows.map((r) => r.label)).toEqual(['EMEA', 'Americas', 'APAC', 'No region']);
		expect(rows[0].note).toBe('DACH, CEE, Nordics, UK');
		expect(flattenGroups(rows).map((x) => `${x.depth}:${x.row.label}`)).toEqual([
			'0:EMEA',
			'1:DACH',
			'1:CEE',
			'1:Nordics',
			'1:UK',
			'0:Americas',
			'0:APAC',
			'0:No region'
		]);
		expect(rows.at(-1)!.note).toBe('Work for every region');
	});

	it('covers the whole subtree: a DACH workflow in Paid › Search counts in Marketing’s DACH row', () => {
		const dach = flattenGroups(e.groups('sp_marketing', 'dim_region').rows).find(
			(x) => x.row.label === 'DACH'
		)!.row;
		expect(dach.rollup.workflows).toBe(3);
		const overview = e.overview({ spaceId: 'sp_marketing', cut: 'sp_dach' });
		expect(overview.workflows.map((w) => w.spacePath).sort()).toEqual([
			'',
			'Content',
			'Paid › Search'
		]);
	});

	it('every workflow is in exactly one region row or the none row', () => {
		const { rows } = e.groups('sp_marketing', 'dim_region');
		const top = rows.reduce((n, r) => n + r.rollup.workflows, 0);
		expect(top).toBe(e.rollup({ spaceId: 'sp_marketing' }).workflows);
	});

	it('groups a region by function from the other side', () => {
		const labels = e.groups('sp_dach', 'dim_function').rows.map((r) => r.label);
		expect(labels[0]).toBe('Marketing');
		expect(labels.at(-1)).toBe('No function');
	});

	it('says what the grouped and narrowed views mean', () => {
		const { rows } = e.groups('sp_marketing', 'dim_region');
		expect(groupFootnote(rows, 'region', 'No region')).toBe(
			'EMEA includes everything in DACH, CEE, Nordics and UK. No region is work that is not tagged with any region.'
		);
		expect(cutLine('Marketing', 'DACH', 3, 141)).toBe(
			'Tagged both Marketing and DACH · 3 workflows · 141 runs today'
		);
		expect(cutLine('Marketing', 'DACH', 1, 1)).toBe(
			'Tagged both Marketing and DACH · 1 workflow · 1 run today'
		);
	});

	it('groups a long cut list by the space’s own sub-spaces, direct items first', () => {
		const item = (spacePath: string) => ({ spacePath });
		const short = [item(''), item('Paid › Search'), item('Content')];
		expect(groupBySubSpace(short)).toBeNull();
		const long = [
			item('Paid › Search'),
			item(''),
			item('Content'),
			item('Paid'),
			...Array.from({ length: 5 }, () => item('Content'))
		];
		const g = groupBySubSpace(long)!;
		expect(g.map((x) => [x.key, x.items.length])).toEqual([
			['', 1],
			['Content', 6],
			['Paid', 2]
		]);
		expect(groupBySubSpace(Array.from({ length: 9 }, () => item('Content')))).toBeNull();
	});
});
