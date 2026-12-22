import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {parseAgyCodeArgs, stageAgyCodeChange} from './agy-code.mjs';
import {runAgyNodeTests} from './agy-code-tests.mjs';
import {runAgyCodeProposal} from './agy-run.mjs';

function fixture(t) {
  const folder = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hq-code-fixture-')));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  const repoRoot = path.join(folder, 'repo');
  const worktree = path.join(repoRoot, '.worktrees', 'issue-12');
  fs.mkdirSync(repoRoot);
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', ...args],
    {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
  git(repoRoot, 'init', '-b', 'main');
  fs.writeFileSync(path.join(repoRoot, '.gitignore'), '.worktrees/\n');
  fs.writeFileSync(path.join(repoRoot, 'source.mjs'), 'export const result = 1;\n');
  fs.writeFileSync(path.join(repoRoot, 'helper.mjs'), 'export const helper = 2;\n');
  fs.writeFileSync(path.join(repoRoot, '.env'), 'synthetic credential\n');
  git(repoRoot, 'add', '-A');
  git(repoRoot, 'commit', '-m', 'test fixture');
  git(repoRoot, 'worktree', 'add', '-b', 'issue-12-test', worktree);
  const scope = {repoRoot, issue: 12, branch: 'issue-12-test', task: 'Return the synthetic value.',
    inputFiles: ['source.mjs', 'helper.mjs'], editableFiles: ['source.mjs']};
  const read = (directory = worktree) => fs.readFileSync(path.join(directory, 'source.mjs'), 'utf8');
  return {folder, git, read, repoRoot, scope, worktree};
}

const proposal = (file = 'source.mjs') => JSON.stringify({changes: [{file, text: 'export const result = 2;\n'}]});

test('code mode requires the leading selector and deconstructs scope without a shell command', () => {
  const args = ['--mode', 'code', '--repo', '/work/repo', '--issue', '12', '--branch', 'issue-12-test',
    '--input', 'src.js', '--edit', 'src.js'];
  assert.deepEqual(parseAgyCodeArgs(args), {repoRoot: '/work/repo', issue: 12, branch: 'issue-12-test',
    inputFiles: ['src.js'], editableFiles: ['src.js']});
  assert.throws(() => parseAgyCodeArgs([...args, '--test-command', 'capture this']), /사용/);
  assert.throws(() => parseAgyCodeArgs(args.slice(2)), /사용/);
  assert.throws(() => parseAgyCodeArgs([...args, '--issue', '13']), /사용/);
});

test('only isolated, allowlisted code models receive prompts after matching init', async () => {
  const run = (model, reported = model, extra = '') => {
    let sent;
    const promise = runAgyCodeProposal('synthetic data', {model, env: {AGY_BIN: '/fixture/agy', PATH:'/fixture', SYNTHETIC_SECRET:'omit'},
      spawnFn: (exe, args, {cwd, env}) => {
        assert.equal(exe, '/fixture/agy');
        assert.equal(args[args.indexOf('--model') + 1], model);
        assert.equal(args[args.indexOf('--mode') + 1], 'plan');
        assert.ok(args.includes('--sandbox'));
        assert.deepEqual(env, {PATH: '/fixture'});
        const config = fs.readFileSync(path.join(cwd, '.agents', 'agents', 'hq-code-proposal-agent.md'), 'utf8');
        assert.match(config, /tools: \[send_message\]/);
        assert.match(config, /commandExecutionPolicy: off/);
        assert.match(config, /inheritMcp: false/);
        const child = new EventEmitter();
        child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.stdin = new PassThrough();
        child.stdin.on('data', input => { sent = JSON.parse(input.toString()).message.content; });
        child.stdin.on('finish', () => {
          child.stdout.end(`${extra}${JSON.stringify({event:'result', result:{status:'SUCCESS',response:proposal()}})}\n`);
          child.stderr.end(); setImmediate(() => child.emit('close', 0));
        });
        child.kill = () => { child.stdin.destroy(); child.stdout.end(); child.stderr.end(); setImmediate(() => child.emit('close', null)); };
        setImmediate(() => child.stdout.write(JSON.stringify({event:'init',init:{agent:'hq-code-proposal-agent',model:reported}})+'\n'));
        return child;
      }});
    return {promise, sent: () => sent};
  };
  for (const model of ['gemini-4-neon-medium', 'claude-opus-5-5-medium']) {
    const attempt = run(model);
    assert.equal(await attempt.promise, proposal());
    assert.equal(attempt.sent(), 'synthetic data');
  }
  const mismatch = run('gemini-4-neon-medium', 'different-model');
  await assert.rejects(mismatch.promise, /에이전트 또는 모델/);
  assert.equal(mismatch.sent(), undefined);
  const tool = JSON.stringify({event: 'step_update', step_update: {step_type: 'tool', tool_name: 'view_file'}})+'\n';
  await assert.rejects(run('gemini-4-neon-medium', undefined, tool).promise, /허용하지 않은 도구/);
  await assert.rejects(runAgyCodeProposal('test', {model: 'different-model', spawnFn: assert.fail}), /허용된 Antigravity 모델/);
});

test('trusted wrapper returns only a tested issue worktree and leaves the main checkout intact', async t => {
  const {git, read, repoRoot, scope, worktree} = fixture(t);
  const before = git(repoRoot, 'rev-parse', 'HEAD');
  const result = await stageAgyCodeChange(scope, {propose: async prompt => {
    assert.match(prompt, /source\.mjs/);
    assert.match(prompt, /helper\.mjs/);
    assert.doesNotMatch(prompt, /synthetic credential|\.env|hq-code-fixture/);
    return proposal();
  }, testRunner: async directory => {
    assert.equal(directory, worktree);
    assert.match(read(), /result = 2/);
    return true;
  }});
  assert.deepEqual(result, {branch: 'issue-12-test', worktree, files: ['source.mjs'], status: 'tested', execution: '2단계(agy:code)'});
  assert.equal(git(repoRoot, 'rev-parse', 'HEAD'), before);
  assert.match(read(repoRoot), /result = 1/);
});

test('fails before the proposal for dirty, foreign, untracked, protected, or wrong-branch scopes', async t => {
  const {repoRoot, scope, worktree} = fixture(t);
  const opts = {propose: assert.fail, testRunner: assert.fail};
  const cases = [
    {...scope, issue: 13}, {...scope, branch: 'main'}, {...scope, repoRoot: worktree},
    {...scope, inputFiles: ['.env']}, {...scope, inputFiles: ['../source.mjs']},
    {...scope, inputFiles: ['missing.mjs'], editableFiles: ['missing.mjs']},
  ];
  for (const current of cases) await assert.rejects(stageAgyCodeChange(current, opts), /작업 트리|일반 텍스트/);
  fs.appendFileSync(path.join(worktree, 'source.mjs'), '// dirty');
  await assert.rejects(stageAgyCodeChange(scope, opts), /작업 트리/);
  assert.match(fs.readFileSync(path.join(repoRoot, 'source.mjs'), 'utf8'), /result = 1;\n$/);
});

test('unapproved and ill-formed proposals leave files untouched and test failure restores them', async t => {
  const {git, read, scope, worktree} = fixture(t);
  for (const output of [proposal('helper.mjs'), proposal('../source.mjs'), proposal('.env'), 'invalid JSON']) {
    await assert.rejects(stageAgyCodeChange(scope, {propose: async () => output, testRunner: assert.fail}), /응답 형식/);
    assert.match(read(), /result = 1/);
  }
  await assert.rejects(stageAgyCodeChange(scope, {propose: async () => proposal(), testRunner: async () => false}), /테스트를 통과하지 못했습니다/);
  assert.match(read(), /result = 1/);
  assert.equal(git(worktree, 'status', '--porcelain'), '');
  await assert.rejects(stageAgyCodeChange(scope, {propose: assert.fail}), /격리 테스트 실행기/);
});

test('Mac test sandbox denies source writes, private files and sibling reads', {skip:process.platform !== 'darwin'}, async t => {
  const permission = spawnSync('/usr/bin/sandbox-exec', ['-p','(version 1)(allow default)','/usr/bin/true'], {encoding:'utf8'});
  if (['EPERM', 'EACCES'].includes(permission.error?.code) || /sandbox_apply: Operation not permitted/.test(permission.stderr)) {
    return t.skip('Cannot nest macOS sandbox profiles in this test environment');
  }
  assert.equal(permission.status, 0);
  const {folder, worktree} = fixture(t);
  const outside = path.join(folder, 'sibling.txt');
  fs.writeFileSync(outside, 'synthetic sibling data');
  fs.mkdirSync(path.join(worktree, 'private'));
  fs.writeFileSync(path.join(worktree, 'private', 'memo.txt'), 'synthetic private data');
  fs.writeFileSync(path.join(worktree, 'probe.test.mjs'), `
    import test from 'node:test';
    import assert from 'node:assert/strict';
    import fs from 'node:fs';
    import path from 'node:path';
    import net from 'node:net';
    test('safe sandbox', async () => {
      assert.match(fs.readFileSync('source.mjs', 'utf8'), /result = 1/);
      for (const file of ['.env', 'private/memo.txt', ${JSON.stringify(outside)}]) {
        assert.throws(() => fs.readFileSync(file), {code:'EPERM'});
      }
      assert.throws(() => fs.writeFileSync('source.mjs', 'tampered'), {code:'EPERM'});
      fs.writeFileSync(path.join(process.env.TMPDIR, 'test-file'), 'scratch');
      await new Promise((resolve, reject) => {
        const socket = net.createConnection({host:'127.0.0.1',port:9});
        socket.on('connect', () => reject(new Error('network unexpectedly available')));
        socket.on('error', error => { assert.match(error.code, /^EPERM$|^EACCES$/); resolve(); });
      });
    });
  `);
  assert.equal(await runAgyNodeTests(worktree, ['probe.test.mjs'], {timeoutMs:10_000}), true);
});
