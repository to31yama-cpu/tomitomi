import { defineConfig } from '@playwright/test';
// PW_CHROME に実行ファイルを渡すと、入っている Chrome を使う
const exe = process.env.PW_CHROME;
const phone = { viewport: { width: 390, height: 800 }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', hasTouch: true };
export default defineConfig({
  testDir: 'tests',
  outputDir: process.env.PW_OUT || 'test-results',
  timeout: 30000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:8124', ...phone },
  webServer: { command: 'node tests/server.mjs', url: 'http://127.0.0.1:8124/', reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: exe ? { executablePath: exe } : {} } },
    { name: 'webkit', use: { browserName: 'webkit' } }
  ]
});
