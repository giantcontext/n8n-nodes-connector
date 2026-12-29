import type {
	IDataObject,
	IExecuteFunctions,
	INodeProperties,
	INodePropertyOptions,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import type { Call } from './GenericFunctions';
import { projectOf } from './GenericFunctions';
import type { Field, Operation, OperationId } from './operations.generated';
import { operations, resources } from './operations.generated';

/*
 * The node's resources, operations and fields, written from the generated
 * operations: a resource for each API tag, an operation for each SDK
 * operation, and a field for each of its path, query and body parameters.
 * Organization, project and app ids are chosen from lists; a list operation
 * reads every page or a limit; optional parameters sit under Options (query)
 * and Additional Fields (body). Only Create or Update by Email is written by
 * hand, because the API has no single operation for it.
 *
 * Names follow n8n's UX guidelines: an operation's name is its id in Title
 * Case with a list as "Get Many", its action the same in sentence case, and
 * its description the API's summary. An operation that answers more than ten
 * fields offers Simplify, which keeps the ten `simplifiedFieldsOf` picks.
 */

export const upsertPerson = 'upsertPerson';

const acronyms = new Set([
	'ai',
	'api',
	'css',
	'dns',
	'html',
	'id',
	'ids',
	'json',
	'kb',
	'mcp',
	'sdk',
	'seo',
	'sso',
	'url',
	'urls',
	'uuid',
	'crm',
]);

/** "organizationId" reads "Organization ID", "website_page" reads "Website Page". */
export const labelOf = (name: string): string =>
	name
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.split(/[\s_\-:./]+/)
		.filter(Boolean)
		.map((word) =>
			acronyms.has(word.toLowerCase())
				? word.toLowerCase() === 'ids'
					? 'IDs'
					: word.toUpperCase()
				: word.charAt(0).toUpperCase() + word.slice(1),
		)
		.join(' ');

/** A resource's value: "Project Well-Known Files" is "projectWellKnownFiles". */
export const resourceValueOf = (name: string): string => {
	const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
	return words
		.map((word, index) =>
			index === 0 ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
		)
		.join('');
};

const all = Object.values(operations);

const verbs: Record<string, string> = { list: 'Get Many' };

/** "listPeople" is "Get Many People", "createPerson" is "Create Person". */
export const operationNameOf = (id: string): string => {
	const [, verb = id, rest = ''] = /^([a-z]+)(.*)$/.exec(id) ?? [];
	const named = verbs[verb] ?? verb.charAt(0).toUpperCase() + verb.slice(1);
	return [named, labelOf(rest)].filter(Boolean).join(' ');
};

/** The name in sentence case, keeping acronyms: "Get many CRM companies". */
export const actionOf = (name: string): string =>
	name
		.split(' ')
		.map((word, index) =>
			index === 0 || (word.length > 1 && word === word.toUpperCase()) ? word : word.toLowerCase(),
		)
		.join(' ');

/** A delete by its id, whatever its method: n8n answers one with `{ deleted: true }`. */
export const isDelete = (operation: Operation): boolean =>
	/^(delete|permanentDelete|empty)[A-Z]/.test(operation.id);

export const simplifiedSize = 10;

// The fields a reader reaches for first, in that order; the rest follow the API's order, other ids and heavy fields last.
const usefulFirst = [
	'id',
	'name',
	'firstName',
	'lastName',
	'email',
	'title',
	'phone',
	'subject',
	'status',
	'type',
	'slug',
	'url',
	'createdAt',
	'updatedAt',
];

// Bodies and maps that make an item heavy, kept out of the ten unless nothing else is left.
const heavy = new Set([
	'content',
	'html',
	'css',
	'js',
	'locales',
	'settings',
	'properties',
	'metadata',
	'data',
	'body',
	'blocks',
	'payload',
]);

/** The ten fields Simplify keeps, or none when the operation answers ten or fewer. */
export const simplifiedFieldsOf = (operation: Operation): string[] => {
	const returns = operation.returns ?? [];
	if (isDelete(operation) || returns.length <= simplifiedSize) return [];
	const first = usefulFirst.filter((name) => returns.includes(name));
	const rest = returns.filter((name) => !first.includes(name));
	const isOtherId = (name: string) => /(Id|Ids|Uid)$/.test(name);
	return [
		...first,
		...rest.filter((name) => !heavy.has(name) && !isOtherId(name)),
		...rest.filter((name) => !heavy.has(name) && isOtherId(name)),
		...rest.filter((name) => heavy.has(name)),
	].slice(0, simplifiedSize);
};

const hasPath = (operation: Operation, name: string) =>
	operation.fields.some((field) => field.in === 'path' && field.name === name);

/** The path parameters a picker fills: Project names both ids, Organization one, App the app. */
export const pickedBy = (operation: Operation): Set<string> => {
	const picked = new Set<string>();
	if (hasPath(operation, 'organizationId') && hasPath(operation, 'projectId')) {
		picked.add('organizationId').add('projectId');
		if (hasPath(operation, 'appId')) picked.add('appId');
	} else if (hasPath(operation, 'organizationId')) {
		picked.add('organizationId');
	}
	return picked;
};

const paged = new Set(['page', 'pageSize']);

const reserved = new Set([
	'resource',
	'operation',
	'project',
	'organization',
	'app',
	'returnAll',
	'limit',
	'simple',
	'options',
	'additionalFields',
]);

/** The fields an operation asks for on their own: unpicked path ids, then the required query and body fields. */
export const askedFor = (operation: Operation): Field[] => {
	const picked = pickedBy(operation);
	return operation.fields.filter(
		(field) =>
			(field.in === 'path' && !picked.has(field.name)) ||
			(field.in !== 'path' && field.required && !(operation.paginated && paged.has(field.name))),
	);
};

const optionalIn = (operation: Operation, place: 'query' | 'body'): Field[] =>
	operation.fields.filter(
		(field) =>
			field.in === place &&
			!field.required &&
			!(operation.paginated && place === 'query' && paged.has(field.name)),
	);

/** A field's parameter name: its own, unless a node parameter or a field elsewhere in the operation has it. */
export const parameterOf = (operation: Operation, field: Field): string => {
	const twice =
		operation.fields.filter((other) => other.name === field.name && other.in !== 'path').length > 1;
	return reserved.has(field.name) || twice
		? `${field.in}${field.name.charAt(0).toUpperCase()}${field.name.slice(1)}`
		: field.name;
};

/** A list of words or numbers, which a workflow types with commas between. */
const isPlainList = (field: Field) =>
	field.type === 'array' &&
	!field.itemChoices &&
	(field.itemType === 'string' || field.itemType === 'number');

const asJson = (field: Field) =>
	field.type === 'object' || (field.type === 'array' && !field.itemChoices && !isPlainList(field));

const defaultOf = (field: Field): INodeProperties['default'] => {
	if (field.choices) {
		return field.default !== undefined && field.choices.includes(String(field.default))
			? String(field.default)
			: field.choices[0];
	}
	if (field.type === 'array' && field.itemChoices) return [];
	if (asJson(field)) return field.type === 'array' ? '[]' : '{}';
	if (field.type === 'number') return typeof field.default === 'number' ? field.default : 0;
	if (field.type === 'boolean') return typeof field.default === 'boolean' ? field.default : false;
	return field.default === undefined ? '' : String(field.default);
};

const describe = (field: Field): string | undefined => {
	const words = field.description?.replace(/\.$/, '');
	if (isPlainList(field)) {
		const extra = 'Separate values with commas, or give a JSON list';
		return words ? `${words}. ${extra}` : extra;
	}
	if (field.alsoAccepts?.includes('object') && field.type === 'string') {
		const extra = 'Text, or a JSON object such as {"en": "…", "fr": "…"}';
		return words ? `${words}. ${extra}` : extra;
	}
	return words;
};

const propertyOf = (field: Field, name: string): INodeProperties => {
	const property: INodeProperties = {
		displayName: labelOf(field.name),
		name,
		type: 'string',
		default: defaultOf(field),
	};
	const words = describe(field);
	if (words) property.description = words;
	if (field.choices) {
		property.type = 'options';
		property.options = field.choices.map((value) => ({ name: labelOf(value) || value, value }));
	} else if (field.type === 'array' && field.itemChoices) {
		property.type = 'multiOptions';
		property.options = field.itemChoices.map((value) => ({ name: labelOf(value) || value, value }));
	} else if (asJson(field)) {
		property.type = 'json';
	} else if (field.type === 'number') {
		property.type = 'number';
	} else if (field.type === 'boolean') {
		property.type = 'boolean';
	} else if (field.format === 'date-time') {
		property.type = 'dateTime';
	}
	return property;
};

const sortByName = <T extends { name: string }>(items: T[]): T[] =>
	[...items].sort((a, b) => a.name.localeCompare(b.name));

const idsWhere = (test: (operation: Operation) => boolean): string[] =>
	all.filter(test).map((operation) => operation.id);

const forOperations = (ids: string[]) => ({ show: { operation: ids } });

const defaultResource = resources.some((resource) => resource.name === 'People')
	? resourceValueOf('People')
	: resourceValueOf(resources[0].name);

const resourceProperty: INodeProperties = {
	displayName: 'Resource',
	name: 'resource',
	type: 'options',
	noDataExpression: true,
	options: sortByName(
		resources.map((resource) => ({
			name: resource.name,
			value: resourceValueOf(resource.name),
			...(resource.description ? { description: resource.description } : {}),
		})),
	),
	default: defaultResource,
};

const operationProperties: INodeProperties[] = resources.map((resource) => {
	const value = resourceValueOf(resource.name);
	const options: INodePropertyOptions[] = all
		.filter((operation) => operation.resource === resource.name)
		.map((operation) => {
			const name = operationNameOf(operation.id);
			return {
				name,
				value: operation.id,
				action: actionOf(name),
				description: operation.summary,
			};
		});
	if (resource.name === 'People') {
		options.push({
			name: 'Create or Update by Email',
			value: upsertPerson,
			action: 'Create or update person by email',
			description:
				'Find the person with this address and update them, or create them when there is none. Tags and custom fields are added to the ones they have.',
		});
	}
	const sorted = sortByName(options);
	return {
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [value] } },
		options: sorted,
		default: String(sorted[0].value),
	};
});

const projectIds = [...idsWhere((operation) => pickedBy(operation).has('projectId')), upsertPerson];
const organizationIds = idsWhere(
	(operation) => pickedBy(operation).has('organizationId') && !pickedBy(operation).has('projectId'),
);
const appIds = idsWhere((operation) => pickedBy(operation).has('appId'));
const pagedIds = idsWhere((operation) => operation.paginated);

const pickers: INodeProperties[] = [
	{
		displayName: 'Organization Name or ID',
		name: 'organization',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getOrganizations' },
		required: true,
		displayOptions: forOperations(organizationIds),
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
	},
	{
		displayName: 'Project Name or ID',
		name: 'project',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getProjects' },
		required: true,
		displayOptions: forOperations(projectIds),
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		hint: 'An expression gives the project as "organizationId/projectId"',
	},
	{
		displayName: 'App Name or ID',
		name: 'app',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getApps', loadOptionsDependsOn: ['project', 'operation'] },
		displayOptions: forOperations(appIds),
		default: '',
		description:
			'Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
		hint: "Leave empty for the project's active app of this type",
	},
];

const paging: INodeProperties[] = [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: forOperations(pagedIds),
		default: false,
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		displayOptions: { show: { operation: pagedIds, returnAll: [false] } },
		default: 50,
		description: 'Max number of results to return',
	},
];

const simplifiedIds = idsWhere((operation) => simplifiedFieldsOf(operation).length > 0);

const simplify: INodeProperties = {
	displayName: 'Simplify',
	name: 'simple',
	type: 'boolean',
	displayOptions: forOperations(simplifiedIds),
	default: true,
	description: 'Whether to return a simplified version of the response instead of the raw data',
};

const fieldProperties: INodeProperties[] = all.flatMap((operation) => {
	const show = {
		show: { resource: [resourceValueOf(operation.resource)], operation: [operation.id] },
	};
	const asked = askedFor(operation).map((field) => ({
		...propertyOf(field, parameterOf(operation, field)),
		required: true,
		displayOptions: show,
	}));
	const collections: INodeProperties[] = [];
	const query = optionalIn(operation, 'query');
	if (query.length) {
		collections.push({
			displayName: 'Options',
			name: 'options',
			type: 'collection',
			placeholder: 'Add Option',
			displayOptions: show,
			default: {},
			options: sortByName(query.map((field) => propertyOf(field, field.name))),
		});
	}
	const body = optionalIn(operation, 'body');
	if (body.length) {
		collections.push({
			displayName: 'Additional Fields',
			name: 'additionalFields',
			type: 'collection',
			placeholder: 'Add Field',
			displayOptions: show,
			default: {},
			options: sortByName(body.map((field) => propertyOf(field, field.name))),
		});
	}
	return [...asked, ...collections];
});

const upsertShow = { show: { resource: [resourceValueOf('People')], operation: [upsertPerson] } };

const upsertProperties: INodeProperties[] = [
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		displayOptions: upsertShow,
		default: '',
		description: 'Email address of the person',
	},
	{
		displayName: 'A new person gets no marketing email until they confirm their address themselves',
		name: 'consentNotice',
		type: 'notice',
		displayOptions: upsertShow,
		default: '',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		displayOptions: upsertShow,
		default: {},
		options: [
			{
				displayName: 'Custom Fields',
				name: 'customFields',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Custom Field',
				default: {},
				options: [
					{
						displayName: 'Field',
						name: 'field',
						values: [
							{ displayName: 'Name', name: 'key', type: 'string', default: '' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '' },
						],
					},
				],
			},
			{ displayName: 'Department', name: 'department', type: 'string', default: '' },
			{ displayName: 'First Name', name: 'firstName', type: 'string', default: '' },
			{ displayName: 'Job Title', name: 'title', type: 'string', default: '' },
			{ displayName: 'Last Name', name: 'lastName', type: 'string', default: '' },
			{ displayName: 'Phone', name: 'phone', type: 'string', default: '' },
			{
				displayName: 'Tags',
				name: 'tags',
				type: 'string',
				default: '',
				description: 'Comma-separated. Added to the tags the person already has.',
			},
		],
	},
];

export const properties: INodeProperties[] = [
	resourceProperty,
	...operationProperties,
	...pickers,
	...upsertProperties,
	...fieldProperties,
	...paging,
	simplify,
];

// What a wall-clock time in a zone is in UTC. The offset is read twice, so a time beside a daylight change lands on the right side.
const offsetOf = (instant: number, timeZone: string): number => {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	}).formatToParts(new Date(instant));
	const part = (type: string) => Number(parts.find((one) => one.type === type)?.value);
	const wall = Date.UTC(
		part('year'),
		part('month') - 1,
		part('day'),
		part('hour'),
		part('minute'),
		part('second'),
	);
	return wall - Math.floor(instant / 1000) * 1000;
};

export const utcOf = (local: string, timeZone: string): string | undefined => {
	const match =
		/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3})\d*)?)?)?$/.exec(local);
	if (!match) return undefined;
	const [, year, month, day, hour = '0', minute = '0', second = '0', fraction = '0'] = match;
	const wall = Date.UTC(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hour),
		Number(minute),
		Number(second),
		Number(fraction.padEnd(3, '0')),
	);
	const first = wall - offsetOf(wall, timeZone);
	return new Date(wall - offsetOf(first, timeZone)).toISOString();
};

/** n8n's date picker sends a wall-clock time with no zone, which the API refuses: it is read in the workflow's zone. */
const dateOf = (
	context: IExecuteFunctions,
	field: Field,
	value: string,
	itemIndex: number,
): unknown => {
	const text = value.trim();
	if (!text) return field.nullable ? null : undefined;
	const zoned = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(text);
	const utc = zoned
		? Number.isNaN(Date.parse(text))
			? undefined
			: new Date(text).toISOString()
		: utcOf(text, context.getTimezone());
	if (utc === undefined) {
		throw new NodeOperationError(context.getNode(), `${labelOf(field.name)} is not a date`, {
			itemIndex,
		});
	}
	return utc;
};

const listOf = (
	context: IExecuteFunctions,
	field: Field,
	value: string,
	itemIndex: number,
): unknown => {
	const text = value.trim();
	if (!text) return undefined;
	const items = text.startsWith('[')
		? (parseJson(context, field, text, itemIndex) as unknown[])
		: text.split(',').map((item) => item.trim());
	return items
		.filter((item) => item !== '')
		.map((item) => (field.itemType === 'number' ? Number(item) : item));
};

const parseJson = (
	context: IExecuteFunctions,
	field: Field,
	value: string,
	itemIndex: number,
): unknown => {
	try {
		return JSON.parse(value) as unknown;
	} catch {
		throw new NodeOperationError(context.getNode(), `${labelOf(field.name)} is not valid JSON`, {
			itemIndex,
		});
	}
};

const valueOf = (
	context: IExecuteFunctions,
	field: Field,
	value: unknown,
	itemIndex: number,
): unknown => {
	if (field.format === 'date-time' && typeof value === 'string') {
		return dateOf(context, field, value, itemIndex);
	}
	if (isPlainList(field) && typeof value === 'string') {
		return listOf(context, field, value, itemIndex);
	}
	const json =
		asJson(field) ||
		(field.type === 'string' &&
			field.alsoAccepts?.includes('object') &&
			typeof value === 'string' &&
			value.trim().startsWith('{'));
	if (!json || typeof value !== 'string') return value;
	if (!value.trim()) return undefined;
	return parseJson(context, field, value, itemIndex);
};

/** What an item asks the operation for: its path ids, query and body, read off the node's fields. */
export async function callOf(
	this: IExecuteFunctions,
	id: OperationId,
	itemIndex: number,
	appIdOf: (organizationId: string, projectId: string) => Promise<string>,
): Promise<Call> {
	const operation = operations[id];
	const picked = pickedBy(operation);
	const path: { [name: string]: string } = {};
	if (picked.has('projectId')) {
		Object.assign(
			path,
			projectOf.call(this, this.getNodeParameter('project', itemIndex) as string, itemIndex),
		);
	} else if (picked.has('organizationId')) {
		path.organizationId = String(this.getNodeParameter('organization', itemIndex));
	}
	if (picked.has('appId')) {
		const chosen = String(this.getNodeParameter('app', itemIndex, '') ?? '').trim();
		path.appId = chosen || (await appIdOf(path.organizationId, path.projectId));
	}
	const query: IDataObject = {};
	const body: IDataObject = {};
	const put = (field: Field, value: unknown) => {
		const read = valueOf(this, field, value, itemIndex);
		// A query has no null: an empty value there is left out.
		if (read === undefined || (read === null && field.in === 'query')) return;
		if (field.in === 'path') path[field.name] = String(read);
		else if (field.in === 'query') query[field.name] = read as IDataObject[string];
		else body[field.name] = read as IDataObject[string];
	};
	for (const field of askedFor(operation)) {
		put(field, this.getNodeParameter(parameterOf(operation, field), itemIndex));
	}
	for (const [place, name] of [
		['query', 'options'],
		['body', 'additionalFields'],
	] as const) {
		const fields = optionalIn(operation, place);
		if (!fields.length) continue;
		const chosen = this.getNodeParameter(name, itemIndex, {}) as IDataObject;
		for (const field of fields) {
			if (chosen[field.name] !== undefined) put(field, chosen[field.name]);
		}
	}
	const hasBody = operation.fields.some((field) => field.in === 'body');
	return { path, query, ...(hasBody ? { body } : {}) };
}
