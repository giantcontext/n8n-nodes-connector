/**
 * EVERY OPERATION SENDS WHAT ITS ROUTE TAKES. The node offers every operation
 * the Giant Context SDKs do, read off the generated operations file, and each
 * one runs here for real: a workflow fills every field the node shows for it,
 * the node executes, and the request it sends is held against the route's
 * record, down to the address it goes to. So a field the node drops, a path
 * id it leaves out, a query parameter sent as a body field, a list written in
 * a form the API does not read, a date sent without its zone, or a name two
 * fields fight over fails here for the one operation it breaks.
 */

import type { IDataObject } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { askedFor, isDelete, parameterOf, pickedBy } from '../descriptions';
import { GiantContext } from '../GiantContext.node';
import type { Field, Operation } from '../operations.generated';
import { operations } from '../operations.generated';
import { fakeContext, page } from './fake-n8n';

// A time as n8n's date picker writes it, in the workflow's zone, and that time in UTC.
const pickedTime = '2027-01-05T09:00:00';
const pickedTimeInUtc = '2027-01-05T13:00:00.000Z';

const ids = { organizationId: 'org-1', projectId: 'proj-1', appId: 'app-1' };

const isPlainList = (field: Field) =>
	field.type === 'array' &&
	!field.itemChoices &&
	(field.itemType === 'string' || field.itemType === 'number');

const sampleOf = (field: Field): unknown => {
	if (field.choices) return field.choices[0];
	if (field.format === 'date-time') return pickedTime;
	if (isPlainList(field)) return field.itemType === 'number' ? '1, 2' : 'one, two';
	if (field.type === 'array')
		return field.itemChoices ? [field.itemChoices[0]] : '[{"key":"value"}]';
	if (field.type === 'object') return '{"key":"value"}';
	if (field.type === 'number') return 2;
	if (field.type === 'boolean') return true;
	return `${field.name}-value`;
};

const sentOf = (field: Field): unknown => {
	if (field.format === 'date-time') return pickedTimeInUtc;
	if (isPlainList(field)) return field.itemType === 'number' ? [1, 2] : ['one', 'two'];
	const sample = sampleOf(field);
	return typeof sample === 'string' &&
		(field.type === 'object' || (field.type === 'array' && !field.itemChoices))
		? JSON.parse(sample)
		: sample;
};

const paged = (operation: Operation, field: Field) =>
	operation.paginated &&
	field.in === 'query' &&
	(field.name === 'page' || field.name === 'pageSize');

const optional = (operation: Operation, place: 'query' | 'body') =>
	operation.fields.filter(
		(field) => field.in === place && !field.required && !paged(operation, field),
	);

/** What a workflow sets to run an operation with every field filled. */
const parametersOf = (operation: Operation): IDataObject => {
	const picked = pickedBy(operation);
	const parameters: IDataObject = { operation: operation.id, returnAll: false, limit: 1 };
	if (picked.has('projectId')) parameters.project = `${ids.organizationId}/${ids.projectId}`;
	else if (picked.has('organizationId')) parameters.organization = ids.organizationId;
	if (picked.has('appId')) parameters.app = ids.appId;
	for (const field of askedFor(operation)) {
		parameters[parameterOf(operation, field)] = sampleOf(field);
	}
	const query = optional(operation, 'query');
	if (query.length)
		parameters.options = Object.fromEntries(query.map((field) => [field.name, sampleOf(field)]));
	const body = optional(operation, 'body');
	if (body.length) {
		parameters.additionalFields = Object.fromEntries(
			body.map((field) => [field.name, sampleOf(field)]),
		);
	}
	return parameters;
};

/** The request the route's record says that workflow makes. */
const expectedOf = (operation: Operation) => {
	const path = operation.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
		const field = operation.fields.find((one) => one.in === 'path' && one.name === name);
		const value = name in ids ? ids[name as keyof typeof ids] : field ? sentOf(field) : '';
		return encodeURIComponent(String(value));
	});
	const qs: IDataObject = {};
	const body: IDataObject = {};
	for (const field of operation.fields) {
		if (field.in === 'query' && !paged(operation, field)) qs[field.name] = sentOf(field);
		if (field.in === 'body') body[field.name] = sentOf(field);
	}
	if (operation.paginated) Object.assign(qs, { page: 1, pageSize: 1 });
	const hasBody = operation.fields.some((field) => field.in === 'body');
	return {
		method: operation.method,
		path,
		...(Object.keys(qs).length ? { qs } : {}),
		...(hasBody ? { body } : {}),
	};
};

/** An address as the API reads it: a key sent more than once is a list, and Fastify's parser reads no other form as one. */
const readOf = (url: string) => {
	const [path, search = ''] = url.split('?');
	const query = new URLSearchParams(search);
	const read: { [key: string]: string | string[] } = {};
	for (const key of new Set(query.keys())) {
		const values = query.getAll(key);
		read[key] = values.length > 1 ? values : values[0];
	}
	return { path, query: read };
};

const wordsOf = (qs: IDataObject = {}) =>
	Object.fromEntries(
		Object.entries(qs).map(([key, value]) => [
			key,
			Array.isArray(value)
				? value.length > 1
					? value.map(String)
					: String(value[0])
				: String(value),
		]),
	);

const all = Object.values(operations);

describe('the node', () => {
	it('offers every operation the SDKs do', () => {
		expect(all.length).toBeGreaterThan(250);
	});

	it.each(all.map((operation) => [operation.id, operation] as const))(
		'sends %s as its route takes it',
		async (_id, operation) => {
			const { execute, sent, urls } = fakeContext(parametersOf(operation), () =>
				operation.paginated ? page([{ id: 'row-1' }]) : { id: 'row-1' },
			);
			const [output] = await new GiantContext().execute.call(execute);
			const expected = expectedOf(operation);
			expect(sent).toEqual([expected]);
			expect(urls.map(readOf)).toEqual([{ path: expected.path, query: wordsOf(expected.qs) }]);
			expect(output.map((item) => item.json)).toEqual([
				isDelete(operation) ? { deleted: true } : { id: 'row-1' },
			]);
		},
	);
});

describe('an app operation', () => {
	const operation = all.find((one) => pickedBy(one).has('appId'));
	if (!operation) throw new Error('no operation works on an app');

	it("uses the project's active app of its type when none is chosen", async () => {
		const parameters = parametersOf(operation);
		delete parameters.app;
		const { execute, sent } = fakeContext(parameters, (one) =>
			one.path.endsWith('/apps') ? page([{ id: 'found-app' }]) : page([{ id: 'row-1' }]),
		);
		await new GiantContext().execute.call(execute);
		expect(sent[0]).toMatchObject({
			method: 'GET',
			path: `/organizations/${ids.organizationId}/projects/${ids.projectId}/apps`,
			qs: { appType: expect.any(String), isActive: true },
		});
		expect(sent[1].path).toContain('/found-app');
	});
});

describe('a list operation', () => {
	const operation = operations.listPeople;

	it('reads every page when asked for all', async () => {
		const pages = [
			{ data: [{ id: 'a' }], meta: { page: 1, pageCount: 2 } },
			{ data: [{ id: 'b' }], meta: { page: 2, pageCount: 2 } },
		];
		const { execute, sent } = fakeContext(
			{ ...parametersOf(operation), returnAll: true },
			(one) => pages[Number(one.qs?.page) - 1],
		);
		const [output] = await new GiantContext().execute.call(execute);
		expect(output.map((item) => item.json.id)).toEqual(['a', 'b']);
		expect(sent.map((one) => one.qs?.pageSize)).toEqual([100, 100]);
	});
});
