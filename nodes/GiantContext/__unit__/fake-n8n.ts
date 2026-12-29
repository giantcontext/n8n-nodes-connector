/**
 * Just enough of n8n to run a node: the parameters a workflow set, the
 * credential, the workflow's time zone, and an HTTP helper that records each
 * request and answers it. It also records the address each request goes to,
 * with its query written the way n8n writes one: a list as `key[0]=` unless
 * the request asks for another form.
 */

import type { IDataObject, IExecuteFunctions, IPollFunctions } from 'n8n-workflow';

export const baseUrl = 'https://api.example.test';

/** The workflow's zone. Halifax is four hours behind UTC in January. */
export const timeZone = 'America/Halifax';

type ArrayFormat = 'indices' | 'brackets' | 'repeat' | 'comma';

const queryOf = (qs: IDataObject = {}, arrayFormat: ArrayFormat = 'indices'): string => {
	const query = new URLSearchParams();
	for (const [key, value] of Object.entries(qs)) {
		if (value === undefined) continue;
		if (!Array.isArray(value)) {
			query.append(key, String(value));
		} else if (arrayFormat === 'comma') {
			query.append(key, value.join(','));
		} else {
			value.forEach((item, index) => {
				const name =
					arrayFormat === 'repeat'
						? key
						: arrayFormat === 'brackets'
							? `${key}[]`
							: `${key}[${index}]`;
				query.append(name, String(item));
			});
		}
	}
	const text = query.toString();
	return text ? `?${text}` : '';
};

export interface Sent {
	method: string;
	path: string;
	qs?: IDataObject;
	body?: IDataObject;
}

export type Answer = (sent: Sent) => unknown;

interface Options {
	items?: number;
	mode?: 'manual' | 'trigger';
	saved?: IDataObject;
}

/** A context whose `getNodeParameter` reads `parameters`, and whose requests `answer` replies to. */
export const fakeContext = (
	parameters: IDataObject,
	answer: Answer,
	{ items = 1, mode = 'trigger', saved = {} }: Options = {},
) => {
	const sent: Sent[] = [];
	const urls: string[] = [];
	const node = {
		id: 'node-1',
		name: 'Giant Context',
		type: 'giantContext',
		typeVersion: 1,
		position: [0, 0] as [number, number],
		parameters: {},
	};
	const read = (name: string, fallback?: unknown) => {
		if (name in parameters) return parameters[name];
		if (fallback !== undefined) return fallback;
		throw new Error(`The test set no parameter ${name}`);
	};
	const context = {
		getNode: () => node,
		getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
		getCurrentNodeParameter: (name: string) => parameters[name],
		getCredentials: async () => ({ apiKey: 'gct_test', baseUrl: `${baseUrl}/` }),
		getMode: () => mode,
		getWorkflowStaticData: () => saved,
		getTimezone: () => timeZone,
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (
				_credential: string,
				options: {
					method: string;
					url: string;
					qs?: IDataObject;
					arrayFormat?: ArrayFormat;
					body?: IDataObject;
				},
			) => {
				urls.push(
					`${options.url.slice(baseUrl.length)}${queryOf(options.qs, options.arrayFormat)}`,
				);
				const one: Sent = {
					method: options.method,
					path: options.url.slice(baseUrl.length),
					...(options.qs && Object.keys(options.qs).length ? { qs: options.qs } : {}),
					...(options.body ? { body: options.body } : {}),
				};
				sent.push(one);
				return answer(one);
			},
			returnJsonArray: (data: IDataObject | IDataObject[]) =>
				(Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (rows: Array<{ json: IDataObject }>) => rows,
		},
	};
	// An action reads a parameter for an item, a poll for the whole node.
	const execute = {
		...context,
		getNodeParameter: (name: string, _item: number, fallback?: unknown) => read(name, fallback),
	};
	const poll = {
		...context,
		getNodeParameter: (name: string, fallback?: unknown) => read(name, fallback),
	};
	return {
		sent,
		urls,
		saved,
		execute: execute as unknown as IExecuteFunctions,
		poll: poll as unknown as IPollFunctions,
	};
};

/** One page of rows, as every list in the API answers. */
export const page = (data: IDataObject[]) => ({ data, meta: { page: 1, pageCount: 1 } });

/** What the API answers for a row that is not there. */
export const notFound = () => {
	throw Object.assign(new Error('Not found'), { httpCode: '404' });
};
