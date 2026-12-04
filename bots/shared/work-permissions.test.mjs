import assert from 'node:assert/strict';
import {posix} from 'node:path';
import test from 'node:test';
import {codexProtectedWorkGlobs} from './work-permissions.mjs';

test('Codex work deny globs protect credentials while allowing the exact example basename', () => {
  const patterns = codexProtectedWorkGlobs();
  const denied = file => patterns.some(pattern => posix.matchesGlob(file, pattern));
  for (const file of [
    '.env', 'hq/bots/.env', 'other/sub/.env.', 'other/sub/.env.dev',
    'other/sub/.env.e', 'other/sub/.env.exampl', 'other/sub/.env.examplx',
    'other/sub/.env.example.more', 'other/sub/.env.예시',
    'other/sub/tls.pem', 'other/sub/tls.key', 'bots/claude-relay/private',
    'other/.env.local/scoped-data', 'other/tls.key/scoped-data',
    'hq/bots/codex-bridge/private/sub/state.json',
  ]) assert.ok(denied(file), file);

  for (const file of [
    '.env.example', 'other/sub/.env.example', 'other/sub/env.example',
    'other/sub/README.md', 'bots/claude-relay/runtime.mjs',
  ]) assert.ok(!denied(file), file);
});
