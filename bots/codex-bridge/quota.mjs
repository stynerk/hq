import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {isBusinessPlan} from './profiles.mjs';

export const QUOTA_SAMPLE_INTERVAL_MS = 60_000;
const PROBE_TIMEOUT_MS = 5_000;
const PHASES = new Set(['normal', 'save', 'tony']);
const NOTICES = {
  save: '현재 Codex Business 계정이 사용 한도 90%에 도달했습니다.',
  tony: 'Codex Business 두 계정의 사용 한도가 모두 소진됐습니다.',
  normal: 'Codex 사용량이 회복됐습니다. Cap 복귀를 확인해 주세요.',
};

function accountHome(candidate) {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate)) return null;
  try {
    const home = fs.realpathSync.native(candidate);
    return fs.statSync(home).isDirectory() ? home : null;
  } catch { return null; }
}

function usageWindow(result) {
  const limits = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  if (!limits || (limits.limitId != null && limits.limitId !== 'codex')) return null;
  const windows = [limits.primary, limits.secondary].filter(window => window != null);
  if (!windows.length || windows.some(({usedPercent}) => !Number.isFinite(usedPercent) || usedPercent < 0)) return null;
  const exhausted = windows.filter(window => window.usedPercent >= 100);
  const resetsAt = exhausted.length && exhausted.every(window => Number.isSafeInteger(window.resetsAt) && window.resetsAt > 0)
    ? Math.max(...exhausted.map(window => window.resetsAt)) : null;
  return {
    used: Math.max(...windows.map(window => window.usedPercent)),
    ordinaryUsageAllowed: typeof result.ordinaryUsageAllowed === 'boolean' ? result.ordinaryUsageAllowed : null,
    ...(resetsAt && {resetsAt}),
  };
}

async function probeAccount(home, factory, signal) {
  let server;
  let closed = false;
  const close = () => {
    if (!server || closed) return;
    closed = true;
    try { server.close(); } catch {}
  };
  try {
    signal.throwIfAborted();
    server = factory(home);
    signal.addEventListener('abort', close, {once: true});
    await server.initialize();
    signal.throwIfAborted();
    const {account, userId} = await server.request('account/read', {refreshToken: false});
    if (account?.type !== 'chatgpt' || !isBusinessPlan(account.planType)) return null;
    signal.throwIfAborted();
    const usage = usageWindow(await server.request('account/rateLimits/read'));
    if (signal.aborted) return null;
    return {usage, userId: typeof userId === 'string' ? userId.trim() : '',
      email: typeof account.email === 'string' ? account.email.trim().toLowerCase() : ''};
  } catch { return null; }
  finally { signal.removeEventListener('abort', close); close(); }
}

function distinctAccounts(active, alternate) {
  if (!active || !alternate || (active.email && active.email === alternate.email)) return false;
  if (active.userId && alternate.userId) return active.userId !== alternate.userId;
  return !!active.email && !!alternate.email;
}

export async function readBusinessQuota(profiles, signal) {
  const routing = profiles.routing();
  const settings = routing.profiles?.business;
  const activeHome = accountHome(settings?.home);
  if (!activeHome) return {active: null, alternate: null, validatedAccounts: 0};
  let configured;
  try { configured = profiles.businessQuotaHomes(routing); } catch { configured = []; }
  const candidates = [...new Set(configured.map(accountHome).filter(home => home && home !== activeHome))];
  const [active, firstAlternate] = await Promise.all([
    probeAccount(activeHome, profiles.factory, signal),
    candidates.length && probeAccount(candidates[0], profiles.factory, signal),
  ]);
  let alternate = distinctAccounts(active, firstAlternate) ? firstAlternate : null;
  if (active && !alternate) {
    for (const home of candidates.slice(1)) {
      if (signal.aborted) break;
      const account = await probeAccount(home, profiles.factory, signal);
      if (distinctAccounts(active, account)) { alternate = account; break; }
    }
  }
  const current = profiles.routing();
  if (signal.aborted || accountHome(current.profiles?.business?.home) !== activeHome ||
      JSON.stringify(current.profiles?.business?.homes) !== JSON.stringify(settings.homes) ||
      current.managedAccountsRoot !== routing.managedAccountsRoot) return {active: null, alternate: null, validatedAccounts: 0};
  return {active: active?.usage ?? null, alternate: alternate?.usage ?? null,
    validatedAccounts: Number(!!active) + Number(!!alternate)};
}

function observedPhase({active, alternate}, previous) {
  if (!active) return null;
  if (active.used >= 100 && alternate?.used >= 100) return 'tony';
  if (active.used >= 90) {
    if (previous === 'tony' && ![active, alternate].some(account => account?.ordinaryUsageAllowed && account.used < 100)) return null;
    return 'save';
  }
  // A pre-existing phase only recovers with positive server evidence.
  if (active.ordinaryUsageAllowed === false) return null;
  return previous === 'normal' || active.ordinaryUsageAllowed ? 'normal' : null;
}

function savedState(state) {
  if (!PHASES.has(state?.phase) || !Number.isSafeInteger(state.revision) || state.revision < 0) {
    return {phase: 'normal', revision: 0, notified: []};
  }
  return {phase: state.phase, previous: PHASES.has(state.previous) ? state.previous : undefined, revision: state.revision,
    notified: Array.isArray(state.notified) ? state.notified.filter(id => typeof id === 'string' && /^[0-9]+$/.test(id)) : []};
}

export class QuotaMonitor {
  constructor({read, state, persist, now = Date.now, intervalMs = QUOTA_SAMPLE_INTERVAL_MS, timeoutMs = PROBE_TIMEOUT_MS,
    forcedPhase, beforeTransition = async () => true}) {
    this.read = read;
    this.persist = persist;
    this.now = now;
    this.intervalMs = intervalMs;
    this.timeoutMs = timeoutMs;
    this.beforeTransition = beforeTransition;
    this.state = savedState(state);
    this.current = null;
    this.pending = null;
    this.lastSample = -Infinity;
    this.notifying = new Set();
    this.forcedPhase = PHASES.has(forcedPhase) ? forcedPhase : null;
    this.candidate = null;
  }

  async observe(phase, quotas) {
    if (phase === this.state.phase) this.candidate = null;
    else if (!phase) this.candidate = null;
    else if (!this.forcedPhase && this.candidate !== phase) this.candidate = phase;
    else {
      const state = {phase, previous: this.state.phase, revision: this.state.revision + 1, notified: []};
      if (!this.forcedPhase && !await this.beforeTransition(state)) {
        this.current = null;
        return null;
      }
      this.persist(state);
      this.state = state;
      this.candidate = null;
    }
    this.current = phase ? {phase: this.state.phase, quotas} : null;
    return this.current;
  }

  sample() {
    if (this.pending) return this.pending;
    if (this.forcedPhase) {
      this.pending = Promise.resolve().then(() => this.observe(this.forcedPhase, null)).finally(() => {this.pending = null;});
      return this.pending;
    }
    if (this.now() - this.lastSample < this.intervalMs) return Promise.resolve(this.current);
    this.lastSample = this.now();
    this.current = null;
    const controller = new AbortController();
    const operation = new Promise(resolve => {
      const timeout = setTimeout(() => { controller.abort(); resolve(null); }, this.timeoutMs);
      void Promise.resolve().then(() => this.read(controller.signal)).then(resolve, () => resolve(null))
        .finally(() => clearTimeout(timeout));
    });
    this.pending = operation.then(quotas => {
      const valid = quotas && !controller.signal.aborted;
      return this.observe(valid ? observedPhase(quotas, this.state.phase) : null, valid ? quotas : null);
    }).finally(() => { this.pending = null; });
    return this.pending;
  }

  markNotified(revision, channelId) {
    if (revision !== this.state.revision || typeof channelId !== 'string' || !/^[0-9]+$/.test(channelId) || this.state.notified.includes(channelId)) return false;
    const state = {...this.state, notified: [...(this.state.notified ?? []), channelId]};
    this.persist(state);
    this.state = state;
    return true;
  }

  async notifyDevThreads(projects, deliver) {
    const {phase, revision} = this.state;
    const recoveredInSave = this.state.previous === 'tony' && phase === 'save';
    const notice = revision > 0 && this.current?.phase === phase && (recoveredInSave
      ? 'Codex 사용량이 회복됐습니다. 절약 단계에서 Cap 복귀를 확인해 주세요.' : NOTICES[phase]);
    const {active, alternate} = this.current?.quotas ?? {};
    const expected = phase === 'tony' && active?.resetsAt && alternate?.resetsAt
      ? ` 예상 회복 시각 <t:${Math.min(active.resetsAt, alternate.resetsAt)}:F>.` : '';
    const text = notice && (this.forcedPhase ? '[단계 시험] ' + notice : notice + expected);
    if (!text) return;
    const channels = new Set(projects.filter(project => project.status === 'active').map(project => project.devThreadId));
    await Promise.allSettled([...channels].map(async channelId => {
      if (typeof channelId !== 'string' || !/^[0-9]+$/.test(channelId) || this.state.notified.includes(channelId)) return;
      const key = `${revision}:${channelId}`;
      if (this.notifying.has(key)) return;
      this.notifying.add(key);
      try {
        const nonce = createHash('sha256').update(`hq-codex-quota:${key}`).digest('hex').slice(0, 25);
        if (await deliver(channelId, text, nonce, revision)) this.markNotified(revision, channelId);
      } finally { this.notifying.delete(key); }
    }));
  }
}
