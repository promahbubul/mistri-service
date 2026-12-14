import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Integration tests share one test database: run files one at a time.
    fileParallelism: false,
    // The test database is remote (Hostinger MariaDB): allow for network latency.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
