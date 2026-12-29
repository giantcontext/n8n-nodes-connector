import type { IDataObject } from 'n8n-workflow';

/** Rows can commit a little out of order, so each check looks back this far and drops the ids it already sent. */
export const overlapMs = 5 * 60 * 1000;

export interface Cursor extends IDataObject {
	since: string;
	seen: string[];
}

const time = (row: IDataObject, field: string) => Date.parse(String(row[field] ?? ''));

/** The moment a check has to read back to. An empty cursor reads everything. */
export const cutoff = (cursor?: Cursor) =>
	cursor?.since ? Date.parse(cursor.since) - overlapMs : -Infinity;

/** Splits newest-first rows into the ones not sent yet, oldest first, and the cursor for the next check. */
export function takeNew(
	rows: IDataObject[],
	field: string,
	cursor: Cursor = { since: '', seen: [] },
): { fresh: IDataObject[]; cursor: Cursor } {
	const seen = new Set(cursor.seen);
	const from = cutoff(cursor);
	const recent = [...new Map(rows.map((row) => [String(row.id), row])).values()].filter(
		(row) => time(row, field) >= from,
	);
	// An empty answer moves nothing, so the ids already sent stay known.
	if (!recent.length) return { fresh: [], cursor };
	const fresh = recent
		.filter((row) => !seen.has(String(row.id)))
		.sort((a, b) => time(a, field) - time(b, field));
	const newest = recent.reduce(
		(latest, row) =>
			!latest || time(row, field) > Date.parse(latest) ? String(row[field]) : latest,
		cursor.since,
	);
	const keepFrom = cutoff({ since: newest, seen: [] });
	return {
		fresh,
		cursor: {
			since: newest,
			seen: recent.filter((row) => time(row, field) >= keepFrom).map((row) => String(row.id)),
		},
	};
}
