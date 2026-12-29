/**
 * THE NODE READS AS N8N ASKS. n8n's UX guidelines, held on the operations the
 * node writes from the API: a name in Title Case with a list as "Get Many", an
 * action in sentence case, a delete that answers `{ deleted: true }`, and a
 * Simplify switch on an operation that answers more than ten fields.
 */

import type { INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { actionOf, operationNameOf, properties, simplifiedFieldsOf } from '../descriptions';
import { GiantContext } from '../GiantContext.node';
import { operations } from '../operations.generated';
import { fakeContext, page } from './fake-n8n';

const optionsOf = (resource: string): INodePropertyOptions[] =>
	(properties.find(
		(property) =>
			property.name === 'operation' && property.displayOptions?.show?.resource?.includes(resource),
	)?.options ?? []) as INodePropertyOptions[];

const resources = (properties.find((property) => property.name === 'resource')?.options ??
	[]) as INodePropertyOptions[];

const generated = resources.flatMap((resource) =>
	optionsOf(String(resource.value)).filter((option) => String(option.value) in operations),
);

const person = {
	id: 'person-1',
	projectId: 'proj-1',
	firstName: 'Ada',
	lastName: 'Lovelace',
	email: 'ada@example.com',
	emailSubscribed: false,
	phone: '+1 555 0100',
	title: 'Engineer',
	department: 'R&D',
	status: 'active',
	source: 'website',
	properties: { plan: 'pro' },
	tags: ['vip'],
	locale: 'en',
	lastActivityAt: '2026-12-28T00:00:00.000Z',
	createdAt: '2026-12-01T00:00:00.000Z',
	updatedAt: '2026-12-28T00:00:00.000Z',
	company: null,
};

const listPeople = {
	resource: 'people',
	operation: 'listPeople',
	project: 'org-1/proj-1',
	returnAll: false,
	limit: 50,
	options: {},
};

describe('an operation', () => {
	it('is named in Title Case, a list as Get Many', () => {
		expect(operationNameOf('listPeople')).toBe('Get Many People');
		expect(operationNameOf('listCrmCompanies')).toBe('Get Many CRM Companies');
		expect(operationNameOf('createPerson')).toBe('Create Person');
		expect(operationNameOf('getMe')).toBe('Get Me');
	});

	it('takes its action in sentence case, keeping acronyms', () => {
		expect(actionOf('Get Many CRM Companies')).toBe('Get many CRM companies');
		expect(optionsOf('people').find((option) => option.value === 'listPeople')).toEqual({
			name: 'Get Many People',
			value: 'listPeople',
			action: 'Get many people',
			description: 'List people',
		});
	});

	it('of every resource: a Title Case name, a sentence case action, the API summary', () => {
		const misnamed = generated.filter((option) => {
			const words = option.name.split(' ');
			const [first, ...rest] = String(option.action).split(' ');
			return (
				!words.every((word) => /^[A-Z0-9]/.test(word)) ||
				!/^[A-Z]/.test(first) ||
				!rest.every((word) => word === word.toLowerCase() || word === word.toUpperCase()) ||
				option.description !== operations[option.value as keyof typeof operations].summary
			);
		});
		expect(misnamed).toEqual([]);
		expect(generated.length).toBe(Object.keys(operations).length);
	});

	it('has a name no other operation of its resource has', () => {
		const twice = resources.flatMap((resource) => {
			const names = optionsOf(String(resource.value)).map((option) => option.name);
			return names.filter((name, index) => names.indexOf(name) !== index);
		});
		expect(twice).toEqual([]);
	});
});

describe('a delete', () => {
	it('answers deleted, with the count the API gives', async () => {
		const { execute } = fakeContext(
			{ resource: 'projectTrash', operation: 'emptyProjectTrash', project: 'org-1/proj-1' },
			() => ({ deletedCount: 3 }),
		);
		const [output] = await new GiantContext().execute.call(execute);
		expect(output.map((item) => item.json)).toEqual([{ deleted: true, deletedCount: 3 }]);
	});

	it('is told by its id, so releasing a chat over DELETE answers what the API said', async () => {
		expect(operations.releaseChatConversation.method).toBe('DELETE');
		const { execute } = fakeContext(
			{
				resource: 'chat',
				operation: 'releaseChatConversation',
				project: 'org-1/proj-1',
				app: 'app-1',
				conversationId: 'conversation-1',
			},
			() => ({ success: true, message: 'Released' }),
		);
		const [output] = await new GiantContext().execute.call(execute);
		expect(output.map((item) => item.json)).toEqual([{ success: true, message: 'Released' }]);
	});
});

describe('Simplify', () => {
	it('keeps the ten fields a reader reaches for first', () => {
		expect(simplifiedFieldsOf(operations.listPeople)).toEqual([
			'id',
			'firstName',
			'lastName',
			'email',
			'title',
			'phone',
			'status',
			'createdAt',
			'updatedAt',
			'emailSubscribed',
		]);
	});

	it('is on by default, and off it returns every field', async () => {
		const on = fakeContext(listPeople, () => page([person]));
		const [simple] = await new GiantContext().execute.call(on.execute);
		expect(Object.keys(simple[0].json)).toEqual(simplifiedFieldsOf(operations.listPeople));

		const off = fakeContext({ ...listPeople, simple: false }, () => page([person]));
		const [raw] = await new GiantContext().execute.call(off.execute);
		expect(raw[0].json).toEqual(person);
	});

	it('is offered only where an operation answers more than ten fields, and never on a delete', () => {
		const shown = properties.find((property) => property.name === 'simple')?.displayOptions?.show
			?.operation as string[];
		const over = Object.values(operations)
			.filter((operation) => (operation.returns?.length ?? 0) > 10)
			.filter((operation) => !/^(delete|permanentDelete|empty)[A-Z]/.test(operation.id))
			.map((operation) => operation.id);
		expect(shown).toContain('listPeople');
		expect(shown).not.toContain('emptyProjectTrash');
		expect([...shown].sort()).toEqual([...over].sort());
	});
});
