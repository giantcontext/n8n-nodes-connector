/**
 * A PERSON IS CREATED OR UPDATED BY EMAIL. Create or Update by Email is the one
 * operation the node writes by hand, because the API has none: it finds the
 * person by address, creates them when there is nobody, and otherwise updates
 * them, adding each tag and custom field one at a time so the ones they
 * already have stay.
 */

import { describe, expect, it } from 'vitest';

import { upsertPerson } from '../descriptions';
import { GiantContext } from '../GiantContext.node';
import { fakeContext, notFound } from './fake-n8n';

const project = '/organizations/org-1/projects/proj-1';

const parameters = {
	resource: 'people',
	operation: upsertPerson,
	project: 'org-1/proj-1',
	email: ' ada@example.com ',
	additionalFields: {
		firstName: 'Ada',
		tags: 'vip, paid',
		customFields: { field: [{ key: 'plan', value: 'pro' }] },
	},
};

describe('Create or Update by Email', () => {
	it('creates a person nobody has the address of', async () => {
		const { execute, sent } = fakeContext(parameters, (one) =>
			one.method === 'GET' ? notFound() : { id: 'person-1' },
		);
		const [output] = await new GiantContext().execute.call(execute);
		expect(sent).toEqual([
			{ method: 'GET', path: `${project}/people/by-email`, qs: { email: 'ada@example.com' } },
			{
				method: 'POST',
				path: `${project}/people`,
				body: {
					firstName: 'Ada',
					lastName: '',
					email: 'ada@example.com',
					tags: ['vip', 'paid'],
					properties: { plan: 'pro' },
				},
			},
		]);
		expect(output[0].json).toEqual({ id: 'person-1', isNew: true });
	});

	it('updates the person who has it, keeping the tags and fields they have', async () => {
		const { execute, sent } = fakeContext(parameters, (one) =>
			one.method === 'GET' ? { id: 'person-1', email: 'ada@example.com' } : { success: true },
		);
		const [output] = await new GiantContext().execute.call(execute);
		const person = `${project}/people/person-1`;
		expect(sent.slice(1)).toEqual([
			{ method: 'PATCH', path: person, body: { firstName: 'Ada' } },
			{ method: 'POST', path: `${person}/tags`, body: { tag: 'vip' } },
			{ method: 'POST', path: `${person}/tags`, body: { tag: 'paid' } },
			{ method: 'PUT', path: `${person}/fields`, body: { key: 'plan', value: 'pro' } },
			{ method: 'GET', path: person },
		]);
		expect(output[0].json).toMatchObject({ id: 'person-1', isNew: false });
	});
});
