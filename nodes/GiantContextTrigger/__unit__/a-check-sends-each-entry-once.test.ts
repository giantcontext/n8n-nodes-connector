/**
 * A CHECK SENDS EACH ENTRY ONCE, OLDEST FIRST. The trigger polls, and rows can
 * commit a little out of order, so each check reads back an overlap and drops
 * the ids it already sent. `takeNew` is that rule: a row is never missed for
 * committing late and never sent twice for falling inside the overlap.
 */

import { describe, expect, it } from 'vitest';

import { takeNew } from '../changes';

const row = (id: string, minute: number) => ({
	id,
	createdAt: new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString(),
});

const ids = (rows: Array<{ id?: unknown }>) => rows.map(({ id }) => id);

describe('a check of a list', () => {
	it('sends each row once, oldest first', () => {
		const first = takeNew([row('b', 11), row('a', 10)], 'createdAt');
		expect(ids(first.fresh)).toEqual(['a', 'b']);
		const second = takeNew([row('c', 12), row('b', 11), row('a', 10)], 'createdAt', first.cursor);
		expect(ids(second.fresh)).toEqual(['c']);
	});

	it('picks up a row that commits late with an older time', () => {
		const { cursor } = takeNew([row('b', 11)], 'createdAt');
		expect(ids(takeNew([row('b', 11), row('late', 9)], 'createdAt', cursor).fresh)).toEqual([
			'late',
		]);
	});

	it('ignores rows from before the overlap', () => {
		const { cursor } = takeNew([row('b', 30)], 'createdAt');
		expect(takeNew([row('b', 30), row('old', 1)], 'createdAt', cursor).fresh).toEqual([]);
	});

	it('treats the first row of an empty project as new', () => {
		const { cursor } = takeNew([], 'createdAt');
		expect(ids(takeNew([row('a', 1)], 'createdAt', cursor).fresh)).toEqual(['a']);
	});

	it('keeps its place when the list comes back empty', () => {
		const { cursor } = takeNew([row('a', 10)], 'createdAt');
		const after = takeNew([], 'createdAt', cursor);
		expect(after.cursor).toEqual(cursor);
		expect(takeNew([row('a', 10)], 'createdAt', after.cursor).fresh).toEqual([]);
	});
});
