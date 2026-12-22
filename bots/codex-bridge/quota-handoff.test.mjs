import test from 'node:test';
import assert from 'node:assert/strict';
import {QuotaIdleGate, quotaIssue, recordQuotaHandoff} from './quota-handoff.mjs';
import {QuotaMonitor} from './quota.mjs';

const project = {slug: 'project', repo: 'example/project', status: 'active', devThreadId: '4'};
const reg = {guildId: '1', ownerId: '2', claudeBotId: '3', projects: [project]};
const message = {guildId: '1', author: {id: '3', bot: true}, channel: {id: '4'}};
const route = {mode: 'execute', place: 'dev', keyword: {keyword: 'TASK_READY', issue: 11}, project};
const record = {...quotaIssue(route, message, reg), status: 'interrupted'};
const transition = {phase: 'tony', previous: 'save', revision: 2};
const endpoint = 'repos/example/project/issues/11';

test('job starts join a pending idle checkpoint and active lanes cannot start a new one', async () => {
  let busy = true;
  let calls = 0;
  let finishSample;
  const sample = () => {calls++; return new Promise(resolve => {finishSample = resolve;});};
  const gate = new QuotaIdleGate({busy: () => busy, sample});
  assert.equal(gate.run(), null);
  busy = false;
  const firstStart = gate.run();
  busy = true;
  const secondStart = gate.run();
  assert.equal(firstStart, secondStart);
  await Promise.resolve();
  assert.equal(calls, 1);
  finishSample('done');
  assert.equal(await secondStart, 'done');
  assert.equal(gate.run(), null);
});

test('only a live registered Tony execution request determines the issue to update', () => {
  assert.equal(record.issue, 11);
  for (const changed of [{...route, mode: 'owner'}, {...route, place: 'main'}, {...route, keyword: {keyword: 'hello', issue: 11}},
    {...route, project: {...project, repo: '../elsewhere'}}, {...route, keyword: {keyword: 'TASK_READY', issue: 0}}]) {
    assert.equal(quotaIssue(changed, message, reg), null);
  }
  for (const changed of [{...message, webhookId: '5'}, {...message, guildId:'0'}, {...message, author:{id:'3',bot:false}},
    {...message, author: {id: '5', bot: true}}, {...message, channel: {id: '5'}}]) {
    assert.equal(quotaIssue(route, changed, reg), null);
  }
});

test('writes the fixed progress summary before transition and verifies repository and retry marker', async () => {
  let posts = 0;
  const run = async (cmd, args, options) => {
    assert.equal(cmd, 'gh');
    assert.deepEqual(args.slice(0, 3), ['api', '--hostname', 'github.com']);
    assert.equal(options.timeout, 5000);
    if (args[3] === 'user') return {stdout: 'fixture-user'};
    if (args[3] === endpoint) return {stdout: 'open'};
    assert.equal(args[3], `${endpoint}/comments`);
    if (args.includes('--paginate')) {
      assert.match(args.at(-1), /fixture-user.*hq-quota-handoff:2:save:tony/);
      return {stdout: posts ? '112' : ''};
    }
    assert.equal(args[args.indexOf('--method') + 1], 'POST');
    const body = args[args.indexOf('--raw-field') + 1];
    assert.match(body, /마지막 Cap 요청은 중지 상태/);
    assert.doesNotMatch(body, /synthetic credentials|raw task/);
    posts++;
    return {stdout: '112'};
  };
  const records = {project: {...record, request: 'raw task', private: 'synthetic credentials'}};
  assert.equal(await recordQuotaHandoff(transition, records, () => reg, run), true);
  assert.equal(await recordQuotaHandoff(transition, records, () => reg, run), true);
  assert.equal(posts, 1);
  assert.equal(await recordQuotaHandoff(transition, records, () => ({...reg, projects: [{...project, repo:'other/target'}]}), assert.fail), true);
  assert.equal(await recordQuotaHandoff(transition, records, () => reg, async () => {throw new Error('synthetic private detail');}), false);
});

test('transition waits for the issue record, retains its revision on failure, and bypasses writes in forced mode', async () => {
  const active = {used: 100, ordinaryUsageAllowed: false};
  let calls = 0;
  const writes = [];
  const monitor = new QuotaMonitor({intervalMs: 0, state: {phase: 'save', revision: 1},
    read: async () => ({active, alternate: active}),
    beforeTransition: async next => {assert.deepEqual(next, {...transition, notified: []}); return ++calls > 1;},
    persist: next => writes.push(next)});
  await monitor.sample();
  assert.equal(await monitor.sample(), null);
  assert.equal(monitor.state.phase, 'save');
  assert.deepEqual(writes, []);
  assert.equal((await monitor.sample()).phase, 'tony');
  assert.deepEqual(writes, [{...transition, notified: []}]);
  const forced = new QuotaMonitor({forcedPhase: 'tony', read: assert.fail, persist() {}, beforeTransition: assert.fail});
  assert.equal((await forced.sample()).phase, 'tony');
});
