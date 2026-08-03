import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { dedupe: ['graphql'] },
  test: {
    include: ['apps/*/src/**/*.test.{ts,tsx}', 'packages/*/src/**/*.test.{ts,tsx}'],
    environment: 'node',
    globals: false,
    server: { deps: { inline: [/graphql/] } },
  },
});
