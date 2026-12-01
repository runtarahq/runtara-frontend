// "fresh": a new tenant before setup. Only the top space exists.
import type { Db } from '../db';
import { emptyDb } from './build';

export function freshFixture(): Db {
	return emptyDb('fresh', 'Acme', false);
}
