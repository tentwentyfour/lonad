import {
  defineConfig,
  type ViteUserConfig,
} from 'vitest/config';

const COVERAGE_THRESHOLD = 100;

const config: ViteUserConfig = defineConfig({
  ssr: {
    resolve: {
      conditions: ['lonad-source'],
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    typecheck: {
      enabled: true,
      include: ['test/types/**/*.test-d.ts'],
      tsconfig: './tsconfig.json',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      thresholds: {
        lines: COVERAGE_THRESHOLD,
        branches: COVERAGE_THRESHOLD,
        functions: COVERAGE_THRESHOLD,
      },
    },
  },
});

export default config;
