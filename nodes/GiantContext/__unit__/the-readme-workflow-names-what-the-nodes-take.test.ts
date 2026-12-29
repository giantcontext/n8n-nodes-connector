/**
 * THE README'S WORKFLOW NAMES WHAT THE NODES TAKE. The example a reader pastes
 * onto the canvas is held against the nodes themselves: each node's type is
 * this package's, every parameter it sets is one that node has, and every
 * choice it makes is one the node offers. So a renamed operation or field
 * fails here, not in a reader's n8n.
 */

import type { INodeProperties, INodePropertyCollection, INodePropertyOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { name as packageName } from '../../../package.json';
import readme from '../../../README.md?raw';
import { GiantContextTrigger } from '../../GiantContextTrigger/GiantContextTrigger.node';
import { GiantContext } from '../GiantContext.node';

const section = readme.slice(readme.indexOf('## Example workflow'));
const block = /```json\n([\s\S]*?)\n```/.exec(section)?.[1] ?? '';

interface Pasted {
	name: string;
	type: string;
	parameters: Record<string, unknown>;
}
const workflow = JSON.parse(block) as {
	nodes: Pasted[];
	connections: Record<string, { main: { node: string }[][] }>;
};

const nodes = [new GiantContextTrigger(), new GiantContext()];
const byType = new Map(nodes.map((node) => [`${packageName}.${node.description.name}`, node]));

// The properties shown for these parameters, as n8n shows them.
const shownFor = (properties: INodeProperties[], parameters: Record<string, unknown>) =>
	properties.filter((property) =>
		Object.entries(property.displayOptions?.show ?? {}).every(([key, values]) =>
			(values as unknown[]).includes(parameters[key]),
		),
	);

describe("the README's example workflow", () => {
	it('is there, with two nodes joined', () => {
		expect(workflow.nodes.map((node) => node.type)).toEqual([
			`${packageName}.giantContextTrigger`,
			`${packageName}.giantContext`,
		]);
		expect(workflow.connections['Form Submitted'].main[0][0].node).toBe('Create or Update Contact');
	});

	it.each(workflow.nodes.map((node) => [node.name, node] as const))(
		'%s sets only what its node takes, with choices it offers',
		(_name, pasted) => {
			const node = byType.get(pasted.type);
			expect(node).toBeDefined();
			const shown = shownFor(node?.description.properties ?? [], pasted.parameters);
			const wrong: string[] = [];
			for (const [key, value] of Object.entries(pasted.parameters)) {
				if (key === 'pollTimes' && node?.description.polling) continue;
				const property = shown.find((one) => one.name === key);
				if (!property) {
					wrong.push(`${key} is not shown`);
					continue;
				}
				if (property.type === 'options' && !property.typeOptions?.loadOptionsMethod) {
					const values = (property.options as INodePropertyOptions[]).map((one) => one.value);
					if (!values.includes(value as string)) wrong.push(`${key} has no ${String(value)}`);
				}
				if (property.type === 'collection') {
					const names = (property.options as (INodeProperties | INodePropertyCollection)[]).map(
						(one) => one.name,
					);
					for (const field of Object.keys(value as object)) {
						if (!names.includes(field)) wrong.push(`${key}.${field} is not offered`);
					}
				}
			}
			expect(wrong).toEqual([]);
		},
	);
});
