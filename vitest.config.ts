import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Generous limits: on a busy Windows/OneDrive machine single tests have
    // passed in isolation but exceeded the 5 s default under load. A timeout
    // is never a pass -- assertions still fail fast.
    testTimeout: 20_000,
    hookTimeout: 30_000,
    projects: [
      {
        test: {
          name: 'client',
          environment: 'jsdom',
          // Vitest 5 runs projects with different maxWorkers in separate groups:
          // client + shared first (group 0), then the server suites (group 1).
          sequence: { groupOrder: 0 },
          globals: true,
          setupFiles: ['./src/test/setup.ts'],
          // The public website (src/site) is plain JavaScript; its tests are too.
          include: ['src/**/*.test.{ts,tsx}', 'src/site/**/*.test.{js,jsx}'],
          exclude: ['src/shared/**', 'src/server/**'],
        },
        resolve: {
          alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            '@ims/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
          },
        },
      },
      {
        test: {
          name: 'shared',
          environment: 'node',
          sequence: { groupOrder: 0 },
          include: ['src/shared/**/*.test.ts'],
        },
        resolve: {
          alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            '@ims/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
          },
        },
      },
      {
        test: {
          name: 'server',
          environment: 'node',
          include: ['tests/**/*.test.ts'],
          env: {
            NODE_ENV: 'test',
            DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://postgres:postgres@127.0.0.1:5432/qaroo_india_test',
            LOG_LEVEL: 'silent',
            INSTITUTE_TIMEZONE: 'Asia/Kolkata',
            JOBS_ENABLED: 'false',
            EMAIL_TRANSPORT: 'log',
            STORAGE_DIR: './storage-test',
            LOGIN_RATE_LIMIT_MAX: '1000',
            RATE_LIMIT_MAX: '100000',
            CRON_SECRET: 'test-only-cron-secret-0123456789',
          },
          pool: 'forks',
          maxWorkers: 1,
          sequence: { groupOrder: 1 },
        },
        resolve: {
          alias: {
            '@': fileURLToPath(new URL('./src', import.meta.url)),
            '@ims/shared': fileURLToPath(new URL('./src/shared/index.ts', import.meta.url)),
          },
        },
      },
    ],
  },
});
