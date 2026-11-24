import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [mode, ...args] = process.argv.slice(2);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const lock = fileURLToPath(new URL('../playwright/.auth/full-run.lock', import.meta.url));
const account = process.env.SARAK_TEST_ACCOUNT ?? 'bahakk';
const report = process.env.SARAK_FULL_REPORT ?? (mode === 'manual'
  ? 'playwright-report/full'
  : 'playwright-report/scheduled/' + new Date().toISOString().replace(/[:.]/g, '-'));
const listOnly = args.includes('--list');

if (!listOnly) {
  mkdirSync(fileURLToPath(new URL('../playwright/.auth', import.meta.url)), { recursive: true, mode: 0o700 });
  try {
    mkdirSync(lock, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    console.error('다른 통합 실행이 진행 중이거나 종료 확인이 필요합니다. 중복 실행을 중단했습니다.');
    process.exit(1);
  }
}
try {
  const cli = fileURLToPath(new URL('../node_modules/@playwright/test/cli.js', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'test', ...args, ...(listOnly ? ['--reporter=line'] : [])], {
    cwd, stdio: 'inherit',
    env: { ...process.env, SARAK_FULL_MODE: mode, SARAK_NOTE_ACCOUNT: account, SARAK_CLUB_ACCOUNT: account,
      PLAYWRIGHT_HTML_OUTPUT_DIR: report },
  });
  if (result.error) throw result.error;
  if (!listOnly) console.log('통합 리포트: ' + report + '/index.html');
  process.exitCode = result.status ?? 1;
} finally {
  if (!listOnly) rmSync(lock, { recursive: true, force: true });
}
