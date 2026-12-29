/**
 * EVERY OPERATION IS ON THE NODE, ONCE, UNDER ITS RESOURCE. n8n shows a field
 * when its display rules match the chosen resource and operation, so the
 * node's description is held here: each resource offers its operations, each
 * operation appears under exactly one resource, a field never names an
 * operation that is not there, a choice's default is one of its choices, and
 * no operation shows two fields of one name.
 */

import type { INodeProperties } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { labelOf, resourceValueOf, upsertPerson } from '../descriptions';
import { GiantContext } from '../GiantContext.node';
import { operations, resources } from '../operations.generated';

const { properties } = new GiantContext().description;
const all = Object.values(operations);
const known = new Set<string>([...all.map((operation) => operation.id), upsertPerson]);

const shown = (property: INodeProperties, resource: string, operation: string) => {
	const show = property.displayOptions?.show;
	if (!show) return true;
	return (
		(!show.resource || show.resource.includes(resource)) &&
		(!show.operation || show.operation.includes(operation))
	);
};

describe("the node's description", () => {
	it('offers a resource for every resource the operations fall under', () => {
		const resource = properties.find((property) => property.name === 'resource');
		expect(resource?.options?.map((option) => 'value' in option && option.value)).toEqual(
			expect.arrayContaining(resources.map((one) => resourceValueOf(one.name))),
		);
		expect(resource?.default).toBe('people');
	});

	it('offers each operation once, under the resource its tag names', () => {
		const listed = properties
			.filter((property) => property.name === 'operation')
			.flatMap((property) =>
				(property.options ?? []).map((option) => ({
					resource: property.displayOptions?.show?.resource?.[0],
					value: 'value' in option ? option.value : undefined,
				})),
			);
		for (const operation of all) {
			expect(listed.filter((one) => one.value === operation.id)).toEqual([
				{ resource: resourceValueOf(operation.resource), value: operation.id },
			]);
		}
	});

	it('names only operations that are there', () => {
		for (const property of properties) {
			for (const value of property.displayOptions?.show?.operation ?? []) {
				expect(known.has(String(value)), `${property.name} names ${String(value)}`).toBe(true);
			}
		}
	});

	it('defaults every choice to one of its choices', () => {
		for (const property of properties.filter((one) => one.type === 'options' && one.options)) {
			if (property.typeOptions?.loadOptionsMethod) continue;
			const values = (property.options ?? []).map((option) =>
				'value' in option ? option.value : undefined,
			);
			expect(values, property.name).toContain(property.default);
		}
	});

	it('shows no operation two fields of one name', () => {
		for (const operation of all) {
			const resource = resourceValueOf(operation.resource);
			const names = properties
				.filter((property) => property.name !== 'operation')
				.filter((property) => shown(property, resource, operation.id))
				.map((property) => property.name);
			expect(
				names.filter((name, index) => names.indexOf(name) !== index),
				operation.id,
			).toEqual([]);
		}
	});

	it('labels a field the way n8n does', () => {
		expect(labelOf('organizationId')).toBe('Organization ID');
		expect(labelOf('website_page')).toBe('Website Page');
		expect(labelOf('seoTitle')).toBe('SEO Title');
		expect(resourceValueOf('Project Well-Known Files')).toBe('projectWellKnownFiles');
	});
});
