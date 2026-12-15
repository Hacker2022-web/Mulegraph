import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  // Imports and timing experiments share one in-memory analyst session.
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:8011' },
  webServer: {
    command:
      'npm run build && uv run uvicorn server:app --host 127.0.0.1 --port 8011',
    url: 'http://127.0.0.1:8011',
  },
})
