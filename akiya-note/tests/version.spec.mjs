import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
test('ファイルを直したら版の番号も変わっている', () => {
  execFileSync('node', [fileURLToPath(new URL('./stamp.mjs', import.meta.url)), '--check']);
  expect(1).toBe(1);
});
