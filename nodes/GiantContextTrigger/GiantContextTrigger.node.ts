import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import type { Call } from '../GiantContext/GenericFunctions';
import {
	appOf,
	getForms,
	getProjects,
	projectOf,
	requestPages,
	simplifyDraft,
	simplifySubmission,
} from '../GiantContext/GenericFunctions';
import type { OperationId } from '../GiantContext/operations.generated';
import type { Cursor } from './changes';
import { cutoff, takeNew } from './changes';

type Event = 'chatRequested' | 'contactCreated' | 'draftReady' | 'formSubmitted' | 'postPublished';

interface State extends IDataObject {
	/** What this state was built for. Changing the node's settings starts over. */
	scope?: string;
	cursors?: { [key: string]: Cursor };
	counts?: { [formId: string]: number };
	ids?: string[];
}

const anyForm = 'any';

/** Rows newest first, back to the cursor. */
async function readBack(
	context: IPollFunctions,
	id: OperationId,
	call: Call,
	field: string,
	cursor: Cursor | undefined,
	baseline: boolean,
): Promise<IDataObject[]> {
	const from = cutoff(cursor);
	return await requestPages.call(
		context,
		id,
		{ ...call, query: { sort: `${field}:desc`, ...call.query } },
		Infinity,
		// The first check only needs the newest page, to know where "new" starts.
		(rows) => baseline || Date.parse(String(rows[rows.length - 1][field])) < from,
	);
}

export class GiantContextTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Giant Context Trigger',
		name: 'giantContextTrigger',
		icon: {
			light: 'file:../../icons/giantcontext.svg',
			dark: 'file:../../icons/giantcontext.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Starts a workflow when something happens in Giant Context',
		defaults: { name: 'Giant Context Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'giantContextApi', required: true }],
		properties: [
			{
				displayName: 'Project Name or ID',
				name: 'project',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getProjects' },
				required: true,
				default: '',
				description:
					'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Chat Asks for a Person',
						value: 'chatRequested',
						description: 'A visitor asked the chat for a person and left their details',
					},
					{
						name: 'Contact Created',
						value: 'contactCreated',
						description: 'A new contact joined the project',
					},
					{
						name: 'Draft Ready',
						value: 'draftReady',
						description: 'A draft finished and waits for a review',
					},
					{
						name: 'Form Submitted',
						value: 'formSubmitted',
						description: 'Someone sent a form on your site',
					},
					{
						name: 'Post Published',
						value: 'postPublished',
						description: 'A blog post went live',
					},
				],
				default: 'formSubmitted',
			},
			{
				displayName: 'Form Name or ID',
				name: 'formId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getFormsOrAny', loadOptionsDependsOn: ['project'] },
				required: true,
				displayOptions: { show: { event: ['formSubmitted'] } },
				default: anyForm,
				description:
					'Leave on Any Form to watch them all. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Simplify',
				name: 'simple',
				type: 'boolean',
				displayOptions: { show: { event: ['draftReady', 'formSubmitted'] } },
				default: true,
				description:
					'Whether to return a simplified version of the response instead of the raw data',
			},
		],
	};

	methods = {
		loadOptions: {
			getProjects,
			async getFormsOrAny(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return [{ name: 'Any Form', value: anyForm }, ...(await getForms.call(this))];
			},
		},
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const event = this.getNodeParameter('event') as Event;
		const project = projectOf.call(this, this.getNodeParameter('project') as string);
		const formId =
			event === 'formSubmitted' ? (this.getNodeParameter('formId', anyForm) as string) : '';
		const simple = this.getNodeParameter('simple', true) as boolean;
		const manual = this.getMode() === 'manual';

		const saved = this.getWorkflowStaticData('node') as State;
		const scope = [event, project.organizationId, project.projectId, formId].join('|');
		// The first check records what is already there, so old entries never start a workflow.
		const baseline = manual || saved.scope !== scope;
		const next: State = { scope };
		const found: IDataObject[] = [];

		const byTime = async (
			key: string,
			id: OperationId,
			call: Call,
			field: string,
			map = (row: IDataObject) => row,
		) => {
			// A form added after the first check has no cursor: everything in it is new.
			const cursor = baseline ? undefined : saved.cursors?.[key];
			const rows = await readBack(this, id, call, field, cursor, baseline);
			const change = takeNew(rows, field, cursor);
			next.cursors = { ...next.cursors, [key]: change.cursor };
			if (manual) found.push(...rows.map(map));
			else if (!baseline) found.push(...change.fresh.map(map));
		};

		const byStatus = async (
			id: OperationId,
			call: Call,
			status: string,
			map = (row: IDataObject) => row,
		) => {
			const rows = await requestPages.call(
				this,
				id,
				{ ...call, query: { status, lite: true } },
				manual ? 1 : Infinity,
			);
			const before = new Set(saved.ids);
			next.ids = rows.map((row) => String(row.id));
			if (manual) found.push(...rows.map(map));
			else if (!baseline) {
				found.push(
					...rows
						.filter((row) => !before.has(String(row.id)))
						.reverse()
						.map(map),
				);
			}
		};

		const path = { ...project };
		if (event === 'contactCreated') {
			await byTime('contacts', 'listPeople', { path }, 'createdAt');
		} else if (event === 'chatRequested') {
			const appId = await appOf.call(this, project, 'chat');
			await byTime(
				'chat',
				'listChatEscalations',
				{ path: { ...path, appId }, query: { status: 'submitted' } },
				'submittedAt',
			);
		} else if (event === 'draftReady') {
			await byStatus('listDrafts', { path }, 'ready', simple ? simplifyDraft : undefined);
		} else if (event === 'postPublished') {
			const appId = await appOf.call(this, project, 'website');
			await byStatus('listWebsitePosts', { path: { ...path, appId } }, 'published');
		} else {
			const appId = await appOf.call(this, project, 'forms');
			const forms = (
				await requestPages.call(this, 'listForms', {
					path: { ...path, appId },
					query: { lite: true },
				})
			).filter((form) => formId === anyForm || form.id === formId);
			next.counts = {};
			for (const form of forms) {
				const id = String(form.id);
				const count = Number(form.submissionCount ?? -1);
				next.counts[id] = count;
				// Each form keeps its own cursor, so a quiet form costs no request and loses nothing.
				if (!baseline && count >= 0 && saved.counts?.[id] === count && saved.cursors?.[id]) {
					next.cursors = { ...next.cursors, [id]: saved.cursors[id] };
					continue;
				}
				await byTime(
					id,
					'listFormSubmissions',
					{ path: { ...path, appId, formId: id }, query: { lite: false } },
					'createdAt',
					(row) => (simple ? simplifySubmission(row, String(form.name)) : row),
				);
			}
			found.sort((a, b) => Date.parse(String(a.createdAt)) - Date.parse(String(b.createdAt)));
			if (manual) found.reverse();
		}

		if (manual) return found.length ? [this.helpers.returnJsonArray(found.slice(0, 1))] : null;

		Object.assign(saved, { cursors: undefined, counts: undefined, ids: undefined }, next);
		return found.length ? [this.helpers.returnJsonArray(found)] : null;
	}
}
