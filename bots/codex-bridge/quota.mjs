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
  return {
    used: Math.max(...windows.map(window => window.usedPercent)),
    ordinaryUsageAllowed: typeof result.ordinaryUsageAllowed === 'boolean' ? result.ordinaryUsageAllowed : null,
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
    if (previous === 'tony' && (active.used >= 100 || !active.ordinaryUsageAllowed) && !alternate?.ordinaryUsageAllowed) return null;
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
  constructor({read, state, persist, now = Date.now, intervalMs = QUOTA_SAMPLE_INTERVAL_MS, timeoutMs = PROBE_TIMEOUT_MS}) {
    this.read = read;
    this.persist = persist;
    this.now = now;
    this.intervalMs = intervalMs;
    this.timeoutMs = timeoutMs;
    this.state = savedState(state);
    this.current = null;
    this.pending = null;
    this.lastSample = -Infinity;
    this.notifying = new Set();
  }

  sample() {
    if (this.pending) return this.pending;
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
      if (!quotas || controller.signal.aborted) return null;
      const phase = observedPhase(quotas, this.state.phase);
      if (!phase) return null;
      if (phase !== this.state.phase) {
        const state = {phase, previous: this.state.phase, revision: this.state.revision + 1, notified: []};
        this.persist(state);
        this.state = state;
      }
      this.current = {phase, quotas};
      return this.current;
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
    const text = this.current?.phase === phase && NOTICES[phase];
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
