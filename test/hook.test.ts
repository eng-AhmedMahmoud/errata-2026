import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { hookExitCode } from '../src/benches/web.ts';

// The page only models the scripts. Here the real ones run in bash.
const which = (tool: string) => {
  try {
    return execFileSync('/bin/sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};
const jq = which('jq');
const withoutJq = mkdtempSync(join(tmpdir(), 'errata-bin-'));
const withJq = mkdtempSync(join(tmpdir(), 'errata-bin-'));
for (const dir of [withoutJq, withJq]) symlinkSync(which('cat'), join(dir, 'cat'));
if (jq) symlinkSync(jq, join(withJq, 'jq'));
after(() => {
  for (const dir of [withoutJq, withJq]) rmSync(dir, { recursive: true });
});

const run = (script: string, path: string, bin: string) =>
  spawnSync('/bin/bash', [new URL(`../hooks/${script}`, import.meta.url).pathname], {
    input: JSON.stringify({ tool_input: { file_path: path } }),
    env: { PATH: bin },
  }).status;

for (const [version, script] of [['published', 'as-published.sh'], ['corrected', 'corrected.sh']] as const) {
  for (const path of ['.env', 'app/.env.local', 'server.key', '.env.example', 'src/index.ts']) {
    test(`${script} without jq: ${path}`, () => {
      assert.equal(run(script, path, withoutJq), hookExitCode(version, path, false));
    });
    test(`${script} with jq: ${path}`, { skip: !jq && 'jq is not installed' }, () => {
      assert.equal(run(script, path, withJq), hookExitCode(version, path, true));
    });
  }
}
