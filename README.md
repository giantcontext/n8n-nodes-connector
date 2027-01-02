# Giant Context for n8n

Run [Giant Context](https://giantcontext.com) from [n8n](https://n8n.io) workflows. The Giant Context node offers every operation the Giant Context SDKs offer, across every app and the platform around them: people and segments, and the CRM's companies and activities; forms and their submissions; emails, sends, headers and footers; chat conversations and their hand-offs to a person; social posts and the accounts they publish to; the knowledge base and the developer docs; the website's pages, posts, layouts, dialogs, domains and signed-in visitors, and the builder that edits them; Mind's ideas, plans and drafts; files, collections, variables and analytics; legal documents, redirects and well-known files; members, invitations, service accounts and API keys; and workflow runs, versions and the trash. The Giant Context Trigger starts a workflow when a form is answered, a contact joins, a chat visitor asks for a person, a draft is ready or a post goes live.

It is a free, open-source n8n community node package, and it depends on nothing but n8n.

[![npm version](https://img.shields.io/npm/v/@giantcontext/n8n-nodes-connector.svg)](https://www.npmjs.com/package/@giantcontext/n8n-nodes-connector)

| Resource      | Link                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| npm           | [npmjs.com/package/@giantcontext/n8n-nodes-connector](https://www.npmjs.com/package/@giantcontext/n8n-nodes-connector) |
| GitHub        | [github.com/giantcontext/n8n-nodes-connector](https://github.com/giantcontext/n8n-nodes-connector)                     |
| API reference | [giantcontext.com/en/developers](https://giantcontext.com/en/developers)                                               |
| Platform      | [giantcontext.com](https://giantcontext.com)                                                                           |

## Install

In n8n, open **Settings > Community Nodes**, choose **Install** and enter `@giantcontext/n8n-nodes-connector`. The [n8n guide](https://docs.n8n.io/integrations/community-nodes/installation/) covers the other ways.

## Credentials

1. In the Giant Context console, open **API keys** in your account menu and create a key. For a shared n8n, use a key from a service account, so the workflows keep running when a person leaves.
2. In n8n, add a **Giant Context API** credential and paste the key. It starts with `gct_`.

The key acts with the roles of the person or service account it belongs to, so an operation their role does not allow is refused.

## Giant Context

Choose a resource, then an operation. The resources and operations are the ones in the [API reference](https://giantcontext.com/en/developers), with the same names.

- **Project** picks the organization and project an operation works in. In an expression, give it as `organizationId/projectId`.
- **App** picks the app of an operation that works in one, such as a form or a website post. Leave it empty to use the project's active app of that type.
- Fields an operation needs are shown on the node. The rest are under **Options** (what it reads by) and **Additional Fields** (what it writes).
- A list operation reads one page of **Limit** rows, or every page with **Return All**.
- An operation that answers more than ten fields has **Simplify**, on by default, which keeps the ten a workflow reaches for first: the id, name, email, status and dates. Turn it off for every field.
- A delete answers `{"deleted": true}`, with the count when the API gives one.
- A field that takes words in several languages takes plain text, or a JSON object such as `{"en": "Hello", "fr": "Bonjour"}`.
- A list of words or numbers takes the values with commas between them, or a JSON list such as `["hero", "text"]`.
- A date and time with no time zone, as n8n's date picker gives it, is read in the workflow's time zone.

**People > Create or Update by Email** finds a person by their address. It creates them when nobody has it, and otherwise updates them, adding tags and custom fields without removing the ones they have.

Some operations spend your Giant Context balance or reach people: a new draft uses credits, and an email send goes to its recipients. They behave as they do in the console.

## What it offers

Every resource and its operations, by the id the [API reference](https://giantcontext.com/en/developers) gives them. In the node, an operation is named from its id, a list as Get Many: `listPeople` is **Get Many People**, with the API's summary under it.

<!-- OPERATIONS_START -->

- **Analytics** (1): `getAnalyticsReport`
- **API Keys** (2): `listMyApiKeys`, `listOrganizationApiKeys`
- **App Members** (2): `getAppMember`, `listAppMembers`
- **Bug Reports** (2): `listBugReportComments`, `listMyBugReports`
- **Builder** (17): `createContent`, `deleteContent`, `deleteElement`, `getContent`, `getContentOutline`, `getContentRegister`, `getContentText`, `insertElement`, `listContents`, `moveElement`, `publishContent`, `searchContent`, `setContentVisibility`, `unpublishContent`, `updateContent`, `updateContentMeta`, `updateElement`
- **Chat** (8): `getChatConversation`, `getChatConversationTimeline`, `getChatDocument`, `listChatConversations`, `listChatEscalations`, `releaseChatConversation`, `replyToChatConversation`, `takeOverChatConversation`
- **Collections** (7): `createCollectionItem`, `deleteCollectionItem`, `getCollectionItem`, `getCollectionRegister`, `listCollectionItems`, `listCollectionReaders`, `updateCollectionItem`
- **Content Versions** (3): `getContentVersion`, `listContentVersions`, `restoreContentVersion`
- **CRM** (14): `createCrmDeal`, `deleteCrmDeal`, `getCrmActivity`, `getCrmCompany`, `getCrmDeal`, `getCrmDealReport`, `listCrmActivities`, `listCrmCompanies`, `listCrmCompanyActivities`, `listCrmCompanyContacts`, `listCrmCompanyTimeline`, `listCrmDeals`, `logCrmActivity`, `updateCrmDeal`
- **Developers** (12): `createDevelopersDoc`, `createDevelopersDocCategory`, `deleteDevelopersDoc`, `deleteDevelopersDocCategory`, `getDevelopersDoc`, `getDevelopersDocCategory`, `getDevelopersSyncLogs`, `listDevelopersDocCategories`, `listDevelopersDocs`, `updateDevelopersDocCategoryMeta`, `updateDevelopersDocMeta`, `updateDevelopersLandingMeta`
- **Drafts** (8): `archiveDraft`, `createEditDraft`, `deleteDraft`, `generateEditDraft`, `generateNewDraft`, `getDraft`, `listDrafts`, `unarchiveDraft`
- **Email** (21): `cancelEmailNewsletter`, `createEmailFooter`, `createEmailHeader`, `createEmailNewsletter`, `createEmailSend`, `deleteEmail`, `deleteEmailFooter`, `deleteEmailHeader`, `getContactEmailTimeline`, `getEmail`, `getEmailFooter`, `getEmailHeader`, `getEmailSend`, `listEmailFooters`, `listEmailHeaders`, `listEmailNewsletters`, `listEmailSends`, `listEmails`, `sendTransactionalEmail`, `updateEmailMeta`, `updateEmailSend`
- **Feature Requests** (3): `listFeatureRequestComments`, `listMyFeatureRequests`, `listPopularFeatureRequests`
- **Forms** (8): `deleteForm`, `exportFormSubmissions`, `getForm`, `getFormBlockedSubmissions`, `getFormSubmission`, `listFormSubmissions`, `listForms`, `updateFormMeta`
- **Health** (1): `getHealthEcho`
- **Ideas** (8): `approveIdea`, `archiveIdea`, `dismissIdea`, `getIdea`, `getMindStatus`, `listIdeas`, `startIdeaGeneration`, `unarchiveIdea`
- **Invitations** (3): `getOrganizationInvitation`, `listOrganizationInvitations`, `resendOrganizationInvitation`
- **KB** (11): `createKbArticle`, `createKbCategory`, `deleteKbArticle`, `deleteKbCategory`, `getKbArticle`, `getKbCategory`, `listKbArticles`, `listKbCategories`, `updateKbArticleMeta`, `updateKbCategoryMeta`, `updateKbLandingMeta`
- **Me** (6): `getMe`, `listMyActivities`, `listMyInvitations`, `listMyNotifications`, `listMyOrganizations`, `listMySuspensionMessages`
- **Organization Members** (5): `getOrganizationMember`, `listMemberAppMemberships`, `listMemberProjectMemberships`, `listOrganizationMemberActivities`, `listOrganizationMembers`
- **Organizations** (4): `getOrganization`, `getOrganizationBySlug`, `getServiceAccount`, `listServiceAccounts`
- **People** (24): `approveSegment`, `createPerson`, `createSegment`, `deleteSegment`, `erasePerson`, `getPerson`, `getPersonByEmail`, `getPersonPropertyKeys`, `getSegment`, `getSegmentPreview`, `identify`, `importPeople`, `listErasures`, `listPeople`, `listPersonTimeline`, `listSegmentMembers`, `listSegments`, `mergePersonPropertyKeys`, `setPersonField`, `tagPerson`, `track`, `untagPerson`, `updatePerson`, `updateSegment`
- **Plans** (6): `approvePlan`, `archivePlan`, `getPlan`, `listPlans`, `rejectPlan`, `unarchivePlan`
- **Project Apps** (6): `getAppSettings`, `getProjectApp`, `getProjectAppBySlug`, `listDeletedProjectApps`, `listProjectApps`, `updateAppSettings`
- **Project Branding** (2): `getProjectBranding`, `listProjectBrandings`
- **Project Domains** (2): `getDomainVerificationInstructions`, `listProjectDomains`
- **Project Files** (16): `deleteFile`, `emptyFileTrash`, `fixFileConflict`, `getFile`, `listFileConflicts`, `listFileReferences`, `listFileTrash`, `listFiles`, `openFile`, `permanentDeleteFileTrashItem`, `replaceFileContent`, `restoreFileTrashItem`, `saveFile`, `saveFilesFromUrls`, `searchFiles`, `updateFile`
- **Project Foundation** (3): `getProjectFoundation`, `linkProjectFoundation`, `unlinkProjectFoundation`
- **Project Legal Documents** (5): `createProjectLegalDocument`, `getProjectLegalDocument`, `listProjectLegalDocuments`, `publishProjectLegalDocument`, `updateProjectLegalDocument`
- **Project Members** (2): `getProjectMember`, `listProjectMembers`
- **Project Redirects** (2): `getProjectRedirect`, `listProjectRedirects`
- **Project Trash** (6): `emptyProjectTrash`, `getProjectTrashItem`, `listProjectTrash`, `permanentDeleteProjectTrashItem`, `restoreProjectTrashBatch`, `restoreProjectTrashItem`
- **Project Vars** (5): `createProjectVar`, `deleteProjectVar`, `getProjectVar`, `listProjectVars`, `updateProjectVar`
- **Project Well-Known Files** (2): `getProjectWellKnownFile`, `listProjectWellKnownFiles`
- **Project Workflows** (5): `createWorkflowRun`, `dismissFinishedWorkflowRuns`, `dismissWorkflowRun`, `getWorkflowRun`, `listWorkflowRuns`
- **Projects** (6): `cleanUpMind`, `getProject`, `getProjectBySlug`, `listProjectUrls`, `listProjects`, `searchSources`
- **Socials** (7): `draftSocialPost`, `forgetSocialEngagementAccount`, `getSocialPublishTarget`, `listSocialPublishTargets`, `publishSocialPost`, `replaceSocialPublishTargetCredentials`, `updateSocialPublishTarget`
- **Website** (51): `createWebsiteDialog`, `createWebsiteFooter`, `createWebsiteHeader`, `createWebsiteLayout`, `createWebsitePage`, `createWebsitePost`, `createWebsiteSidebar`, `deleteWebsiteDialog`, `deleteWebsiteFooter`, `deleteWebsiteHeader`, `deleteWebsiteLayout`, `deleteWebsitePage`, `deleteWebsitePost`, `deleteWebsiteSidebar`, `getWebsiteBlogPage`, `getWebsiteConsentSettings`, `getWebsiteCustomDomain`, `getWebsiteDialog`, `getWebsiteFooter`, `getWebsiteHeader`, `getWebsiteLanding`, `getWebsiteLayout`, `getWebsiteNotFoundPage`, `getWebsitePage`, `getWebsitePost`, `getWebsiteSidebar`, `getWebsiteSignInPage`, `getWebsiteTrackingSettings`, `getWebsiteUrls`, `getWebsiteViewerApple`, `getWebsiteViewerAuth`, `getWebsiteViewerSso`, `inviteWebsiteViewer`, `listWebsiteCustomDomains`, `listWebsiteDialogs`, `listWebsiteFooters`, `listWebsiteHeaders`, `listWebsiteLayouts`, `listWebsitePages`, `listWebsitePosts`, `listWebsiteSidebars`, `listWebsiteTags`, `listWebsiteViewers`, `removeWebsiteViewer`, `submitContentToSearchEngines`, `updateWebsiteBlogPageMeta`, `updateWebsiteLandingMeta`, `updateWebsiteNotFoundPageMeta`, `updateWebsitePageMeta`, `updateWebsitePostMeta`, `updateWebsiteSignInPageMeta`

<!-- OPERATIONS_END -->

## Giant Context Trigger

n8n checks Giant Context on the schedule you set and starts the workflow once for each new entry, oldest first. The first check records what is already there, so old entries never start a workflow.

| Event                  | Starts when                                                   |
| ---------------------- | ------------------------------------------------------------- |
| Form Submitted         | Someone sends a form, any form or the one you choose          |
| Contact Created        | A new contact joins the project                               |
| Chat Asks for a Person | A visitor asks the chat for a person and leaves their details |
| Draft Ready            | A draft finishes and waits for a review                       |
| Post Published         | A blog post goes live                                         |

A check makes at least one API request. Choose a longer interval when a minute's delay doesn't matter.

## Example workflow

A form answer creates the contact, or updates the one who has that address.

1. **Giant Context Trigger**, event **Form Submitted**, on any form or the one you choose. With **Simplify** on, each item carries the form's answers under `answers`.
2. **Giant Context**, resource **People**, operation **Create or Update by Email**. Set **Email** to `{{ $json.answers.email }}`, and under **Additional Fields** set **First Name** to `{{ $json.answers.firstName }}` and **Tags** to `website-form`.

To import it, copy the JSON below and paste it onto the n8n canvas. Then choose your credential and project on both nodes, and change `answers.email` and `answers.firstName` to the names of your form's fields.

```json
{
	"nodes": [
		{
			"name": "Form Submitted",
			"type": "@giantcontext/n8n-nodes-connector.giantContextTrigger",
			"typeVersion": 1,
			"position": [0, 0],
			"parameters": {
				"pollTimes": { "item": [{ "mode": "everyMinute" }] },
				"project": "",
				"event": "formSubmitted",
				"formId": "any",
				"simple": true
			}
		},
		{
			"name": "Create or Update Contact",
			"type": "@giantcontext/n8n-nodes-connector.giantContext",
			"typeVersion": 1,
			"position": [260, 0],
			"parameters": {
				"resource": "people",
				"operation": "upsertPerson",
				"project": "",
				"email": "={{ $json.answers.email }}",
				"additionalFields": {
					"firstName": "={{ $json.answers.firstName }}",
					"tags": "website-form"
				}
			}
		}
	],
	"connections": {
		"Form Submitted": {
			"main": [[{ "node": "Create or Update Contact", "type": "main", "index": 0 }]]
		}
	}
}
```

## Development

```bash
npm ci          # installs from the lockfile, with legacy peer deps (.npmrc)
npm run dev     # n8n with these nodes loaded
npm run lint    # n8n's own lint, in strict mode
npm test        # vitest
npm run build   # dist/, what npm publishes
```

| Path                                         | Holds                                                                 |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `nodes/GiantContext/operations.generated.ts` | Every operation: its method, path and fields. Generated, never edited |
| `nodes/GiantContext/descriptions.ts`         | The node's fields, built from the operations                          |
| `nodes/GiantContext/GiantContext.node.ts`    | Running an operation, and Create or Update by Email                   |
| `nodes/GiantContext/GenericFunctions.ts`     | Requests, paging, and the lists the pickers show                      |
| `nodes/GiantContextTrigger/`                 | The trigger, and `changes.ts`, which sends each entry once            |
| `credentials/GiantContextApi.credentials.ts` | The API key, exchanged for a session token                            |
| `nodes/**/__unit__/`                         | The tests                                                             |

`operations.generated.ts` is written in the Giant Context monorepo from the API's OpenAPI spec, with the same rule that picks the SDKs' operations, and this repository is a copy of that directory. A change to it here is overwritten by the next release.

`every-operation-sends-what-its-route-takes.test.ts` runs every operation through the node with each field filled, and checks the request against the operation's method, path, query and body. In the monorepo, a test that boots the API fails when this file no longer matches the routes.

Releases are tagged by the monorepo with the Giant Context release name, such as `2027.1.12`, and `.github/workflows/publish.yml` publishes each tag to npm with provenance.

## License

[MIT](LICENSE)
