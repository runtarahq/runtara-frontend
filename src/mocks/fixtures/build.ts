// Helpers for building fixture databases.
import type { Dimension, Id, Space } from '#lib/api/types.js';
import { slugify } from '#lib/domain/tree.js';
import { nextId, type Db } from '../db';

export function emptyDb(fixture: Db['fixture'], name: string, finished: boolean): Db {
	const now = new Date().toISOString();
	const top: Space = {
		id: 'sp_top',
		name,
		slug: '',
		parentId: null,
		dimensionId: null,
		path: [],
		icon: null,
		createdAt: now
	};
	return {
		fixture,
		seq: 1000,
		workspace: {
			tenantId: name.toLowerCase(),
			name,
			description: '',
			topSpaceId: top.id,
			timeZone: 'Europe/Berlin',
			host: `https://${name.toLowerCase()}.runtara.com`,
			me: { id: 'u_me', name: 'Lena Fischer', initials: 'LF', teamIds: [] }
		},
		dimensions: [],
		spaces: [top],
		workflows: [],
		connections: [],
		tables: [],
		runs: [],
		steps: {},
		decisions: [],
		teams: {},
		starts: {},
		onboarding: {
			setup: {
				page: 1,
				areas: [],
				somethingElse: '',
				company: { name: '', description: '' },
				structure: null,
				invitations: [],
				finished
			},
			aiTool: null,
			aiStatus: 'none',
			aiConnectedAt: null,
			gettingStartedDismissed: false,
			members: 1,
			structure: null,
			areas: []
		}
	};
}

export function addDimension(
	db: Db,
	d: Omit<Dimension, 'id' | 'position'> & { id?: Id }
): Dimension {
	const dim: Dimension = { ...d, id: d.id ?? nextId(db, 'dim'), position: db.dimensions.length };
	db.dimensions.push(dim);
	return dim;
}

export function addSpace(
	db: Db,
	name: string,
	parentId: Id,
	dimensionId: Id,
	id?: Id,
	createdAt = new Date().toISOString(),
	icon: string | null = null
): Space {
	const parent = db.spaces.find((s) => s.id === parentId);
	if (!parent) throw new Error(`No parent ${parentId}`);
	const space: Space = {
		id: id ?? nextId(db, 'sp'),
		name,
		slug: uniqueSlug(db, parentId, slugify(name)),
		parentId,
		dimensionId,
		path: [...parent.path, { id: parent.id, name: parent.name, slug: parent.slug }],
		icon,
		createdAt
	};
	db.spaces.push(space);
	return space;
}

function uniqueSlug(db: Db, parentId: Id, base: string): string {
	const taken = new Set(db.spaces.filter((s) => s.parentId === parentId).map((s) => s.slug));
	let slug = base;
	let i = 2;
	while (taken.has(slug)) slug = `${base}-${i++}`;
	return slug;
}
