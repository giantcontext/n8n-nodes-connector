import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

import type { Operation, OperationId } from './operations.generated';
import { operations } from './operations.generated';

type Context = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

export type AppType = 'chat' | 'crm' | 'email' | 'forms' | 'website';

export interface Call {
	path?: { [name: string]: string };
	query?: IDataObject;
	body?: IDataObject;
}

interface Page {
	data: IDataObject[];
	meta: { page: number; pageCount: number };
}

// The largest page the API serves.
export const largestPage = 100;

/** An operation's path with its parameters in place. A missing one is refused rather than sent as "undefined". */
export function pathOf(
	this: Context,
	operation: Operation,
	values: { [name: string]: string } = {},
	itemIndex?: number,
): string {
	return operation.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
		const value = values[name];
		if (value === undefined || value === '') {
			throw new NodeOperationError(this.getNode(), `${operation.summary} needs ${name}`, {
				itemIndex,
			});
		}
		return encodeURIComponent(value);
	});
}

export async function request(
	this: Context,
	id: OperationId,
	call: Call = {},
	itemIndex?: number,
): Promise<IDataObject> {
	const operation = operations[id];
	const credentials = await this.getCredentials('giantContextApi');
	const url = `${String(credentials.baseUrl).replace(/\/+$/, '')}${pathOf.call(this, operation, call.path, itemIndex)}`;
	try {
		const answer = (await this.helpers.httpRequestWithAuthentication.call(this, 'giantContextApi', {
			method: operation.method,
			url,
			qs: call.query,
			// A list goes as the key once per value, the one form the API reads as a list.
			arrayFormat: 'repeat',
			body: call.body,
			json: true,
		})) as IDataObject | string | undefined;
		// A delete answers 204 with no body.
		return answer && typeof answer === 'object' ? answer : { success: true };
	} catch (error) {
		throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
	}
}

/** Reads pages until `limit` rows are in hand, `isDone` says stop, or the list ends. */
export async function requestPages(
	this: Context,
	id: OperationId,
	call: Call = {},
	limit = Infinity,
	isDone: (rows: IDataObject[]) => boolean = () => false,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const pageSize = Math.min(limit, largestPage);
	const rows: IDataObject[] = [];
	for (let page = 1; ; page++) {
		const answer = (await request.call(
			this,
			id,
			{ ...call, query: { ...call.query, page, pageSize } },
			itemIndex,
		)) as unknown as Page;
		rows.push(...answer.data);
		if (rows.length >= limit) return rows.slice(0, limit);
		if (!answer.data.length || page >= answer.meta.pageCount || isDone(answer.data)) return rows;
	}
}

export interface Project {
	organizationId: string;
	projectId: string;
}

/** The Project field holds "organizationId/projectId", so one choice names both. */
export function projectOf(this: Context, project: string, itemIndex?: number): Project {
	const [organizationId, projectId, ...rest] = String(project).trim().split('/');
	if (!organizationId || !projectId || rest.length) {
		throw new NodeOperationError(
			this.getNode(),
			'Choose a project, or give one as "organizationId/projectId"',
			{ itemIndex },
		);
	}
	return { organizationId, projectId };
}

/** The app type an operation's path names, as in `/apps/forms/{appId}`. */
export const appTypeOf = (operation: Operation): string | undefined =>
	/\/apps\/([a-z-]+)\/\{appId\}/.exec(operation.path)?.[1];

/** The project's active app of a type, which an app's operations need by id. */
export async function appOf(
	this: Context,
	project: Project,
	appType: string,
	itemIndex?: number,
): Promise<string> {
	const [app] = await requestPages.call(
		this,
		'listProjectApps',
		{ path: { ...project }, query: { appType, isActive: true } },
		1,
		undefined,
		itemIndex,
	);
	if (!app) {
		throw new NodeOperationError(this.getNode(), `This project has no active ${appType} app`, {
			itemIndex,
		});
	}
	return String(app.id);
}

export async function getOrganizations(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const organizations = await requestPages.call(this, 'listMyOrganizations');
	return organizations
		.map((organization) => ({ name: String(organization.name), value: String(organization.id) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getProjects(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const organizations = await requestPages.call(this, 'listMyOrganizations');
	const lists = await Promise.all(
		organizations.map(async (organization) => {
			const projects = await requestPages.call(this, 'listProjects', {
				path: { organizationId: String(organization.id) },
			});
			return projects.map((project) => ({
				name:
					organizations.length > 1
						? `${String(project.name)} (${String(organization.name)})`
						: String(project.name),
				value: `${String(organization.id)}/${String(project.id)}`,
			}));
		}),
	);
	return lists.flat().sort((a, b) => a.name.localeCompare(b.name));
}

/** The project's apps of the type the chosen operation works on. */
export async function getApps(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const project = projectOf.call(this, this.getCurrentNodeParameter('project') as string);
	const id = this.getCurrentNodeParameter('operation') as OperationId;
	const appType = operations[id] ? appTypeOf(operations[id]) : undefined;
	const apps = await requestPages.call(this, 'listProjectApps', {
		path: { ...project },
		query: appType ? { appType } : {},
	});
	return apps.map((app) => ({ name: String(app.name), value: String(app.id) }));
}

export async function getForms(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const project = projectOf.call(this, this.getCurrentNodeParameter('project') as string);
	const appId = await appOf.call(this, project, 'forms');
	const forms = await requestPages.call(this, 'listForms', {
		path: { ...project, appId },
		query: { lite: true },
	});
	return forms.map((form) => ({ name: String(form.name), value: String(form.id) }));
}

export function simplifySubmission(row: IDataObject, formName?: string): IDataObject {
	const metadata = (row.metadata ?? {}) as IDataObject;
	return {
		id: row.id,
		formId: row.formId,
		...(formName ? { formName } : {}),
		personId: row.personId ?? null,
		answers: row.data ?? {},
		page: metadata.referer ?? null,
		source: metadata.source ?? null,
		tags: metadata.tags ?? [],
		createdAt: row.createdAt,
	};
}

export function simplifyDraft(row: IDataObject): IDataObject {
	const { id, name, status, contentType, isEdit, qualityScore, previewImageUrl } = row;
	return {
		id,
		name,
		status,
		contentType,
		isEdit,
		qualityScore,
		previewImageUrl,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}
