import { defineConfig } from 'vitest/config';

import { skippedTestsFail } from './testing/skipped-tests-fail';

export default defineConfig({
	test: {
		reporters: ['default', skippedTestsFail],
		environment: 'node',
		include: ['nodes/**/__unit__/**/*.test.ts'],
	},
});
