import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialDataDecryptedObject,
	ICredentialTestRequest,
	ICredentialType,
	IDataObject,
	IHttpRequestHelper,
	INodeProperties,
} from 'n8n-workflow';

export class GiantContextApi implements ICredentialType {
	name = 'giantContextApi';

	displayName = 'Giant Context API';

	icon: Icon = {
		light: 'file:../icons/giantcontext.svg',
		dark: 'file:../icons/giantcontext.dark.svg',
	};

	documentationUrl =
		'https://github.com/giantcontext/n8n-nodes-connector?tab=readme-ov-file#credentials';

	properties: INodeProperties[] = [
		{
			// Filled by preAuthentication and refreshed by n8n when the API answers 401.
			displayName: 'Session Token',
			name: 'sessionToken',
			type: 'hidden',
			typeOptions: { expirable: true, password: true },
			default: '',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'gct_...',
			description:
				'Create one in the Giant Context console under API keys in your account menu, or on a service account',
		},
		{
			displayName: 'API URL',
			name: 'baseUrl',
			type: 'string',
			required: true,
			default: 'https://api.giantcontext.com',
		},
	];

	async preAuthentication(
		this: IHttpRequestHelper,
		credentials: ICredentialDataDecryptedObject,
	): Promise<IDataObject> {
		const baseUrl = String(credentials.baseUrl).replace(/\/+$/, '');
		const { token } = (await this.helpers.httpRequest({
			method: 'POST',
			url: `${baseUrl}/auth/token`,
			body: { apiKey: credentials.apiKey },
			json: true,
		})) as { token: string };
		return { sessionToken: token };
	}

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: { headers: { Authorization: '=Bearer {{$credentials.sessionToken}}' } },
	};

	test: ICredentialTestRequest = {
		request: { baseURL: '={{$credentials.baseUrl.replace(new RegExp("/+$"), "")}}', url: '/me' },
	};
}
