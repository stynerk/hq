import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';

const SANDBOX = '/usr/bin/sandbox-exec';
const QUOTED = JSON.stringify;
const ignoreCase = pattern => pattern.replace(/[a-z]/g, character => `[${character}${character.toUpperCase()}]`);
function escapedPattern(value) {
  if (!/^[A-Za-z0-9/_. -]+$/.test(value)) throw new Error('Unsupported sandbox worktree path');
  return value.replaceAll('.', '[.]');
}

function ancestors(directory) {
  const entries = [];
  let parent = path.dirname(directory);
  while (!entries.includes(parent)) {
    entries.push(parent);
    parent = path.dirname(parent);
  }
  return entries;
}

export function agyNodeTestSandbox({worktree, scratch, node, home, gitExecutables = []}) {
  const blocked = [...new Set(['/Users', '/Volumes', '/private/tmp', '/private/var/folders', home])];
  const literals = [...new Set([node, ...ancestors(worktree), ...ancestors(scratch)])];
  const inWorktree = `^${escapedPattern(worktree)}/`;
  const inDirectory = `${inWorktree}([^/]+/)*`;
  const protectedPaths = [
    `${inDirectory}${ignoreCase('[.]env([./]|$)')}`,
    `${inDirectory}${ignoreCase('([.]git|[.]ssh|[.]aws|[.]gnupg|[.]codex|[.]claude|[.]gemini|private)(/|$)')}`,
    `${inDirectory}${ignoreCase('(auth|credentials|secrets?|tokens?)[.](json|toml|ya?ml|txt)$')}`,
    `${inWorktree}.*${ignoreCase('[.](pem|key|p12|pfx|ppk)$')}`,
  ];
  return [
    '(version 1)', '(allow default)', '(deny network*)',
    `(deny file-read-data ${blocked.map(value => `(subpath ${QUOTED(value)})`).join(' ')})`,
    `(allow file-read-data (subpath ${QUOTED(worktree)}) (subpath ${QUOTED(scratch)}) ${literals.map(value => `(literal ${QUOTED(value)})`).join(' ')})`,
    `(deny file-read-data ${protectedPaths.map(value => `(regex #${QUOTED(value)})`).join(' ')})`,
    '(deny file-write*)', `(allow file-write* (subpath ${QUOTED(scratch)}) (literal "/dev/null"))`,
    '(deny process-exec)',
    `(allow process-exec ${[node, ...gitExecutables].map(value => `(literal ${QUOTED(value)})`).join(' ')})`,
  ].join('\n');
}

/** Only a trusted repository preset supplies test entry points. The model never selects a command. */
export async function runAgyNodeTests(worktree, entries, {timeoutMs = 120_000} = {}) {
  if (process.platform !== 'darwin' || !fs.existsSync(SANDBOX) || !entries.length) return false;
  const root = fs.realpathSync.native(worktree);
  const home = fs.realpathSync.native(os.homedir());
  const node = fs.realpathSync.native(process.execPath);
  const scratch = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hq-agy-test-')));
  try {
    // Existing integration tests run Git against local synthetic repositories.
    const gitCore = '/opt/homebrew/opt/git/libexec/git-core';
    const gitHelpers = ['git', 'git-receive-pack', 'git-upload-pack', 'git-pack-objects', 'git-index-pack', 'git-unpack-objects'];
    const gitExecutables = ['/opt/homebrew/bin/git', '/bin/sh', '/bin/bash', ...gitHelpers.map(name => path.join(gitCore, name))]
      .filter(file => fs.existsSync(file)).map(file => fs.realpathSync.native(file));
    const args = entries.map(entry => {
      const testFile = path.resolve(root, entry);
      const relative = path.relative(root, testFile);
      if (!relative || path.isAbsolute(relative) || relative.startsWith('..') || fs.realpathSync.native(testFile) !== testFile ||
          !fs.lstatSync(testFile).isFile()) throw new Error('Invalid test entry point');
      return testFile;
    });
    const profile = agyNodeTestSandbox({worktree:root, scratch, node, home, gitExecutables});
    return await new Promise(resolve => {
      const child = spawn(SANDBOX, ['-p', profile, node, '--test', ...args], {
        cwd: root,
        env: {PATH: '/opt/homebrew/bin:/usr/bin:/bin', TMPDIR: scratch, HOME: scratch, CI: '1', GIT_CONFIG_NOSYSTEM: '1'},
        stdio: 'ignore', detached: true,
      });
      let timedOut = false;
      const stop = () => {
        if (!child.pid) return;
        try { process.kill(-child.pid, 'SIGKILL'); } catch {}
      };
      const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
      child.once('error', () => { clearTimeout(timer); resolve(false); });
      child.once('close', code => { clearTimeout(timer); stop(); resolve(!timedOut && code === 0); });
    });
  } catch { return false; }
  finally { fs.rmSync(scratch, {recursive: true, force: true}); }
}
