/**
 * A PICKED TIME IS READ IN THE WORKFLOW'S ZONE. n8n's date picker writes a
 * wall-clock time with no zone, and the API takes only a time with one. The
 * node reads it in the workflow's zone, on whichever side of a daylight change
 * it falls.
 */

import { describe, expect, it } from 'vitest';

import { utcOf } from '../descriptions';

describe('a picked time', () => {
	it('is four hours behind UTC in a Halifax winter, and three in its summer', () => {
		expect(utcOf('2027-01-05T09:00:00', 'America/Halifax')).toBe('2027-01-05T13:00:00.000Z');
		expect(utcOf('2027-07-05T09:00:00', 'America/Halifax')).toBe('2027-07-05T12:00:00.000Z');
	});

	it('lands on the right side of the night the clocks change', () => {
		expect(utcOf('2027-03-14T01:30:00', 'America/Halifax')).toBe('2027-03-14T05:30:00.000Z');
		expect(utcOf('2027-03-14T03:30:00', 'America/Halifax')).toBe('2027-03-14T06:30:00.000Z');
	});

	it('keeps a date with no time, and refuses what is not a date', () => {
		expect(utcOf('2027-01-05', 'UTC')).toBe('2027-01-05T00:00:00.000Z');
		expect(utcOf('next tuesday', 'UTC')).toBeUndefined();
	});
});
