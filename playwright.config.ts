import { defineConfig } from '@playwright/test';

const PORT = 8797;

/** 실제 Chromium 으로 빌드한 웹 앱과 체험 묶음을 돌린다. AI 는 Mock 이다. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'ko-KR',
    viewport: { width: 1180, height: 800 },
    actionTimeout: 5_000,
  },
  webServer: [
    {
      command: 'npm run build && npm start',
      url: `http://127.0.0.1:${PORT}/api/status`,
      env: { LLM_PROVIDER: 'mock', PORT: String(PORT), REQUESTS_PER_MINUTE: '1000' },
      timeout: 60_000,
    },
    {
      command: `npm run preview:artifact -- --host 127.0.0.1 --port ${PORT + 1} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${PORT + 1}/`,
      timeout: 60_000,
    },
  ],
});
