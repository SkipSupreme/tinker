import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'scripts/**/*.test.ts'],
    globals: false,
    // The auth tests hash passwords many times over, and hashing is slow on
    // purpose. The 5s default fails them on a busy machine.
    testTimeout: 30_000,
  },
});
