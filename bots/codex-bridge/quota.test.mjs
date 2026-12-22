import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {QuotaMonitor, readBusinessQuota} from './quota.mjs';
import {ProfileServers} from './profiles.mjs';

const account = (id, planType = 'business') => ({userId: id, account: {type: 'chatgpt', email: `${id}@example.test`, planType}});
const limits = (primary, secondary) => ({rateLimits: {primary: {usedPercent: primary}, secondary: {usedPercent: secondary}}});
const usage = (used, ordinaryUsageAllowed = true) => ({used, ordinaryUsageAllowed});
const absent = {active: null, alternate: null, validatedAccounts: 0};

function profileFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-quota-test-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const homes = ['first', 'second'].map(name => fs.realpathSync.native(fs.mkdirSync(path.join(dir, name), {recursive: true})));
  const [first, second] = homes;
  const business = {home: first, homes};
  const data = new Map([[first, {account: account('user-1'), quota: limits(25, 101)}],
    [second, {account: account('user-2'), quota: limits(100, 0)}]]);
  const calls = [];
  const profiles = {routing: () => ({profiles: {business}}), businessQuotaHomes: ProfileServers.prototype.businessQuotaHomes, factory: home => ({
    initialize() { calls.push([home, 'initialize']); },
    request(method, args) {
      calls.push([home, method, args]);
      return method === 'account/read' ? data.get(home).account : data.get(home).quota;
    },
    close() { calls.push([home, 'close']); },
  })};
  return {profiles, business, data, first, second, calls};
}

test('quota probes use only the two configured App Servers and retain no account identifiers', async t => {
  const {profiles, first, second, calls} = profileFixture(t);
  const snapshot = await readBusinessQuota(profiles, new AbortController().signal);
  assert.deepEqual(snapshot, {active: usage(101, null), alternate: usage(100, null), validatedAccounts: 2});
  for (const home of [first, second]) assert.deepEqual(calls.filter(call => call[0] === home), [
    [home, 'initialize'], [home, 'account/read', {refreshToken: false}], [home, 'account/rateLimits/read', undefined], [home, 'close'],
  ]);
});

test('quota never proves both exhausted from an absent, invalid, or duplicated Business account', async t => {
  const {profiles, business, data, first, second, calls} = profileFixture(t);
  const signal = new AbortController().signal;
  for (const alternate of [account('user-1'), account('user-1', 'plus'), {account: {type: 'apiKey'}},
    {account: {type: 'chatgpt', planType: 'business'}}]) {
    data.get(second).account = alternate;
    assert.deepEqual(await readBusinessQuota(profiles, signal), {active: usage(101, null), alternate: null, validatedAccounts: 1});
  }
  data.get(second).account = account('user-2');
  for (const quota of [undefined, limits(100, '100'), limits(100, -1)]) {
    data.get(second).quota = quota;
    assert.equal((await readBusinessQuota(profiles, signal)).alternate, null);
  }
  const alias = path.join(path.dirname(first), 'alias');
  fs.symlinkSync(first, alias, 'junction');
  business.homes = [first, alias]; calls.length = 0;
  assert.equal((await readBusinessQuota(profiles, signal)).alternate, null);
  assert.ok(calls.every(([home]) => home === first));
  business.home = path.join(path.dirname(first), 'absent');
  assert.deepEqual(await readBusinessQuota(profiles, signal), absent);
});

test('App Server Codex-specific window wins over a legacy unrelated bucket', async t => {
  const {profiles, first, data} = profileFixture(t);
  data.get(first).quota = {...limits(100, 100), ordinaryUsageAllowed: true,
    rateLimitsByLimitId: {codex: {limitId: 'codex', primary: {usedPercent: 12}, secondary: null}}};
  assert.deepEqual((await readBusinessQuota(profiles, new AbortController().signal)).active, usage(12));
});

test('quota candidate selection uses existing discovery only without an explicit homes list', async t => {
  const {profiles, business, data, first, second, calls} = profileFixture(t);
  const root = path.dirname(first);
  profiles.routing = () => ({managedAccountsRoot: root, profiles: {business}});
  profiles.discoverFailover = true;
  const encoded = Buffer.from(JSON.stringify({'https://api.openai.com/auth': {chatgpt_plan_type: 'business'}})).toString('base64url');
  for (const home of [first, second]) {
    fs.writeFileSync(path.join(home, 'auth.json'), JSON.stringify({tokens: {id_token: `fixture.${encoded}.fixture`}}));
  }
  const signal = new AbortController().signal;
  business.homes = [first];
  assert.equal((await readBusinessQuota(profiles, signal)).validatedAccounts, 1);
  assert.ok(calls.every(([home]) => home === first));
  delete business.homes;
  assert.equal((await readBusinessQuota(profiles, signal)).validatedAccounts, 2);
  assert.ok(calls.some(([home]) => home === second));
  data.get(second).account = account('user-1');
  assert.equal((await readBusinessQuota(profiles, signal)).validatedAccounts, 1);
});

test('quota transitions at 90 and both 100, restores dedup state, and validates recovery', async () => {
  let saved, next, writes = 0;
  const monitor = state => new QuotaMonitor({state, intervalMs: 0, read: async () => next,
    persist: value => {saved = JSON.parse(JSON.stringify(value)); writes++;}});
  let quota = monitor();
  next = {active: usage(89), alternate: usage(100)};
  assert.equal((await quota.sample()).phase, 'normal');
  assert.equal(writes, 0);
  next = {active: usage(90), alternate: usage(100)};
  assert.equal((await quota.sample()).phase, 'normal');
  assert.equal((await quota.sample()).phase, 'save');
  assert.equal(quota.markNotified(1, '1234'), true);
  assert.equal(quota.markNotified(1, '1234'), false);
  quota = monitor(saved);
  assert.equal((await quota.sample()).phase, 'save');
  assert.equal(quota.markNotified(1, '1234'), false);
  assert.equal(writes, 2);
  next = {active: usage(100), alternate: null};
  assert.equal((await quota.sample()).phase, 'save');
  next = {active: usage(100), alternate: usage(100)};
  assert.equal((await quota.sample()).phase, 'save');
  assert.equal((await quota.sample()).phase, 'tony');
  assert.equal(quota.markNotified(1, '5678'), false);
  assert.equal(quota.markNotified(2, '1234'), true);
  next = {active: usage(89, null), alternate: null};
  assert.equal(await quota.sample(), null);
  assert.equal(saved.phase, 'tony');
  next = absent;
  assert.equal(await quota.sample(), null);
  assert.equal(saved.phase, 'tony');
  next = {active: usage(50), alternate: null};
  assert.equal((await quota.sample()).phase, 'tony');
  assert.equal((await quota.sample()).phase, 'normal');
  assert.deepEqual(saved, {phase: 'normal', previous: 'tony', revision: 3, notified: []});
});

test('quota coalesces concurrent reads, rate-limits samples and times out without stopping previous work', async () => {
  let now = 0, calls = 0, signal;
  const quota = new QuotaMonitor({now: () => now, intervalMs: 100, timeoutMs: 15, persist: assert.fail,
    read: async requestSignal => {calls++; signal = requestSignal; if(calls === 1) return new Promise(() => {}); throw new Error('synthetic private details');}});
  const pending = quota.sample();
  assert.equal(pending, quota.sample());
  assert.equal(await pending, null);
  assert.equal(signal.aborted, true);
  assert.equal(await quota.sample(), null);
  assert.equal(calls, 1);
  now += 100;
  assert.equal(await quota.sample(), null);
  assert.equal(calls, 2);
});

test('quota notices go to each active registered dev thread once per transition across retries and restart', async () => {
  let saved, active = usage(10), alternate = usage(0);
  const monitor = state => new QuotaMonitor({state, intervalMs: 0, read: async () => ({active, alternate}),
    persist: value => {saved = JSON.parse(JSON.stringify(value));}});
  let quota = monitor();
  const projects = [{status: 'active', devThreadId: '111'}, {status: 'active', devThreadId: '222'},
    {status: 'paused', devThreadId: '333'}, {status: 'active', devThreadId: null}, {status: 'active', devThreadId: '111'}];
  const deliveries = [];
  let retry = true;
  const deliver = async (id, text, nonce) => {
    deliveries.push({id, text, nonce});
    if (id === '222' && retry) {retry = false; throw new Error('synthetic send failure');}
    return true;
  };
  await quota.sample();
  await quota.notifyDevThreads(projects, deliver);
  assert.deepEqual(deliveries, []);
  active = usage(90);
  await quota.sample();
  await quota.sample();
  await Promise.all([quota.notifyDevThreads(projects, deliver), quota.notifyDevThreads(projects, deliver)]);
  assert.deepEqual(deliveries.map(({id})=>id), ['111', '222']);
  quota = monitor(saved);
  await quota.sample();
  await quota.notifyDevThreads(projects, deliver);
  assert.deepEqual(deliveries.map(({id})=>id), ['111', '222', '222']);
  assert.equal(deliveries[1].nonce, deliveries[2].nonce);
  assert.ok(deliveries.every(({text})=>text.includes('90%')));
  active = usage(100); alternate = usage(100);
  await quota.sample();
  await quota.sample();
  await quota.notifyDevThreads(projects, deliver);
  assert.deepEqual(deliveries.slice(3).map(({id})=>id), ['111', '222']);
  assert.notEqual(deliveries[2].nonce, deliveries[4].nonce);
});

test('an unavailable reading resets confirmation and stage overrides need no account request', async () => {
  let sample = {active: usage(90), alternate: usage(100)};
  const monitor = new QuotaMonitor({intervalMs: 0, read: async () => sample, persist: () => {}});
  assert.equal((await monitor.sample()).phase, 'normal');
  sample = absent;
  assert.equal(await monitor.sample(), null);
  sample = {active: usage(90), alternate: usage(100)};
  assert.equal((await monitor.sample()).phase, 'normal');
  assert.equal((await monitor.sample()).phase, 'save');
  for (const phase of ['normal', 'save', 'tony']) {
    const forced = new QuotaMonitor({forcedPhase:phase, read:assert.fail, persist:() => {}});
    assert.equal((await forced.sample()).phase, phase);
  }
});
