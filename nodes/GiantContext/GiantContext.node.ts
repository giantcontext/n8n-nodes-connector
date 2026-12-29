import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { callOf, isDelete, properties, simplifiedFieldsOf, upsertPerson } from './descriptions';
import type { Project } from './GenericFunctions';
import {
	appOf,
	appTypeOf,
	getApps,
	getOrganizations,
	getProjects,
	projectOf,
	request,
	requestPages,
} from './GenericFunctions';
import type { OperationId } from './operations.generated';
import { operations } from './operations.generated';

const pairs = (collection: IDataObject | undefined) =>
	((collection?.field ?? []) as Array<{ key: string; value: string }>).filter(({ key }) => key);

async function findPerson(
	context: IExecuteFunctions,
	project: Project,
	email: string,
	itemIndex: number,
): Promise<IDataObject | undefined> {
	try {
		return await request.call(
			context,
			'getPersonByEmail',
			{ path: { ...project }, query: { email } },
			itemIndex,
		);
	} catch (error) {
		if (error instanceof NodeApiError && error.httpCode === '404') return undefined;
		throw new NodeApiError(context.getNode(), error as JsonObject, { itemIndex });
	}
}

async function upsert(
	context: IExecuteFunctions,
	project: Project,
	email: string,
	fields: IDataObject,
	itemIndex: number,
): Promise<IDataObject> {
	const { customFields, tags, ...plain } = fields;
	const custom = pairs(customFields as IDataObject | undefined);
	const tagList = String(tags ?? '')
		.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean);
	const existing = await findPerson(context, project, email, itemIndex);

	if (!existing) {
		const created = await request.call(
			context,
			'createPerson',
			{
				path: { ...project },
				body: {
					firstName: '',
					lastName: '',
					...plain,
					email,
					...(tagList.length ? { tags: tagList } : {}),
					...(custom.length
						? { properties: Object.fromEntries(custom.map(({ key, value }) => [key, value])) }
						: {}),
				},
			},
			itemIndex,
		);
		return { ...created, isNew: true };
	}

	// Tags and custom fields go one at a time, so the ones already on the person stay.
	const person = { ...project, personId: String(existing.id) };
	if (Object.keys(plain).length) {
		await request.call(context, 'updatePerson', { path: person, body: plain }, itemIndex);
	}
	for (const tag of tagList) {
		await request.call(context, 'tagPerson', { path: person, body: { tag } }, itemIndex);
	}
	for (const { key, value } of custom) {
		await request.call(
			context,
			'setPersonField',
			{ path: person, body: { key, value } },
			itemIndex,
		);
	}
	return {
		...(await request.call(context, 'getPerson', { path: person }, itemIndex)),
		isNew: false,
	};
}

/** A delete says it deleted, and keeps a count when the API gives one. */
const deletedOf = (answer: IDataObject): IDataObject => ({
	deleted: true,
	...Object.fromEntries(Object.entries(answer).filter(([, value]) => typeof value === 'number')),
});

/** Only the fields Simplify keeps, of those the item has. */
const simplified = (row: IDataObject, fields: string[]): IDataObject =>
	Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]]));

/** A list answer's rows as items, and any other answer as one. */
const rowsOf = (answer: IDataObject): IDataObject | IDataObject[] => {
	const keys = Object.keys(answer);
	return Array.isArray(answer.data) && keys.every((key) => key === 'data' || key === 'meta')
		? (answer.data as IDataObject[])
		: answer;
};

export class GiantContext implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Giant Context',
		name: 'giantContext',
		icon: {
			light: 'file:../../icons/giantcontext.svg',
			dark: 'file:../../icons/giantcontext.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Use everything the Giant Context API offers: contacts, sites, email, forms, chat, drafts and more',
		defaults: { name: 'Giant Context' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'giantContextApi', required: true }],
		properties,
	};

	methods = { loadOptions: { getApps, getOrganizations, getProjects } };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const output: INodeExecutionData[] = [];
		const apps = new Map<string, string>();

		for (let i = 0; i < items.length; i++) {
			try {
				const chosen = this.getNodeParameter('operation', i) as string;
				let result: IDataObject | IDataObject[];
				if (chosen === upsertPerson) {
					const project = projectOf.call(this, this.getNodeParameter('project', i) as string, i);
					const email = String(this.getNodeParameter('email', i)).trim();
					const fields = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
					result = await upsert(this, project, email, fields, i);
				} else if (chosen in operations) {
					const id = chosen as OperationId;
					const operation = operations[id];
					const appIdOf = async (organizationId: string, projectId: string) => {
						const appType = appTypeOf(operation) ?? '';
						const key = `${organizationId}/${projectId}/${appType}`;
						const found =
							apps.get(key) ?? (await appOf.call(this, { organizationId, projectId }, appType, i));
						apps.set(key, found);
						return found;
					};
					const call = await callOf.call(this, id, i, appIdOf);
					if (operation.paginated) {
						const limit = (this.getNodeParameter('returnAll', i) as boolean)
							? Infinity
							: (this.getNodeParameter('limit', i) as number);
						result = await requestPages.call(this, id, call, limit, undefined, i);
					} else if (isDelete(operation)) {
						result = deletedOf(await request.call(this, id, call, i));
					} else {
						result = rowsOf(await request.call(this, id, call, i));
					}
					const kept = simplifiedFieldsOf(operation);
					if (kept.length && (this.getNodeParameter('simple', i, true) as boolean)) {
						result = Array.isArray(result)
							? result.map((row) => simplified(row, kept))
							: simplified(result, kept);
					}
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation ${chosen}`, {
						itemIndex: i,
					});
				}

				output.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(result), {
						itemData: { item: i },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					output.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex: i });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}
		return [output];
	}
}
