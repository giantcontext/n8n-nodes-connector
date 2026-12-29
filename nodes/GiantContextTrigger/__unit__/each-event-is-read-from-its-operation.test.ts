/**
 * EACH EVENT IS READ FROM ITS OPERATION. The trigger polls the operations the
 * generated file names: a new contact from List People, a form answer from
 * each form's submissions, found through the project's forms app. The first
 * check only records where "new" starts, so a workflow never starts for an
 * entry that was there before it was turned on.
 */

import type { IDataObject } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { fakeContext, page } from '../../GiantContext/__unit__/fake-n8n';
import { GiantContextTrigger } from '../GiantContextTrigger.node';

const project = '/organizations/org-1/projects/proj-1';

const at = (minute: number) => new Date(Date.UTC(2027, 0, 1, 0, minute)).toISOString();

const poll = async (
	parameters: IDataObject,
	rows: (path: string) => IDataObject[],
	saved: IDataObject,
) => {
	const { poll: context, sent } = fakeContext(parameters, (one) => page(rows(one.path)), { saved });
	const found = await new GiantContextTrigger().poll.call(context);
	return { found: found?.[0].map((item) => item.json) ?? null, sent };
};

describe('a contact created event', () => {
	const parameters = { event: 'contactCreated', project: 'org-1/proj-1' };

	it('records where new starts, then starts the workflow for each new contact', async () => {
		const saved: IDataObject = {};
		let people = [{ id: 'old', createdAt: at(1) }];
		const first = await poll(parameters, () => people, saved);
		expect(first.found).toBeNull();
		expect(first.sent[0]).toMatchObject({
			method: 'GET',
			path: `${project}/people`,
			qs: { sort: 'createdAt:desc' },
		});

		people = [{ id: 'new', createdAt: at(2) }, ...people];
		const second = await poll(parameters, () => people, saved);
		expect(second.found).toEqual([{ id: 'new', createdAt: at(2) }]);
	});
});

describe('a form submitted event', () => {
	const parameters = {
		event: 'formSubmitted',
		project: 'org-1/proj-1',
		formId: 'any',
		simple: false,
	};

	it("reads each form's submissions through the project's forms app", async () => {
		const saved: IDataObject = {};
		let answers = [{ id: 'old', formId: 'form-1', createdAt: at(1) }];
		let count = 1;
		const rows = (path: string): IDataObject[] => {
			if (path.endsWith('/apps')) return [{ id: 'forms-app' }];
			if (path.endsWith('/forms'))
				return [{ id: 'form-1', name: 'Contact', submissionCount: count }];
			return answers;
		};
		const first = await poll(parameters, rows, saved);
		expect(first.found).toBeNull();
		expect(first.sent.map((one) => one.path)).toEqual([
			`${project}/apps`,
			`${project}/apps/forms/forms-app/forms`,
			`${project}/apps/forms/forms-app/forms/form-1/submissions`,
		]);

		answers = [{ id: 'new', formId: 'form-1', createdAt: at(2) }, ...answers];
		count = 2;
		const second = await poll(parameters, rows, saved);
		expect(second.found).toEqual([{ id: 'new', formId: 'form-1', createdAt: at(2) }]);
	});
});
