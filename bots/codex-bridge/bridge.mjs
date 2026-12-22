import { Client, GatewayIntentBits, Partials, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { AppServer, chunks, codexCommand } from './rpc.mjs';
import { configuredPath, dpapi, isMac, macDiscordToken, readMacEnv } from '../shared/host-settings.mjs';
import {Registry, locate} from '../shared/registry.mjs';
import {classify, ExchangeCounter, refreshProjectRoute} from '../shared/routing.mjs';
import {LaneJobs} from '../shared/lane-jobs.mjs';
import {executionContext, trustedAttachmentSource, canRequestApproval, permissionsResponse, OUTSIDE_PATH_TOOL, outsidePathTool, outsidePathCommand, canApproveOutsidePath} from './policy.mjs';
import { configureRouting, ProfileServers, selectProfile, profileSessionKey, isUsageLimit } from './profiles.mjs';
import {QuotaMonitor, QUOTA_SAMPLE_INTERVAL_MS, readBusinessQuota} from './quota.mjs';
import {QuotaIdleGate, quotaIssue, recordQuotaHandoff} from './quota-handoff.mjs';
import {assertThreadPolicy, openThread} from './sessions.mjs';
import { startWatchdog, discordReady } from '../shared/watchdog.mjs';
import {AttachmentStore, attachmentList, stageAttachmentFiles} from './attachments.mjs';
import {capPermissionProfileEnabled, macWorkspaceThreadOptions, validateOutsidePath} from './workspace-profile.mjs';
import {prepareGitTransport} from './git-transport.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const settings = isMac ? readMacEnv() : {};
// #70: custom permission profiles are off by default until Codex accepts them again.
const pathProfile = capPermissionProfileEnabled({isMac, settings, env: process.env});
const privateDir = configuredPath('BRIDGE_PRIVATE_DIR', settings) || (isMac ? path.join(root, 'private') : 'C:/Users/styne/orca/discord-codex/private');
const hqRoot = configuredPath('HQ_ROOT', settings) || (isMac ? path.resolve(root, '../..') : 'C:/Users/styne/orca/hq');
const registry = new Registry(hqRoot);
const exchanges = new ExchangeCounter();
fs.mkdirSync(privateDir, {recursive: true});
const configPath = path.join(privateDir, 'config.json');
const statePath = path.join(privateDir, 'state.json');
const workspace = hqRoot;
const accountHome = os.homedir();
const gitTransport = isMac ? prepareGitTransport(accountHome) : undefined;
const readJSON = (p, fallback) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } };
function save(p, value) { fs.writeFileSync(p + '.tmp', JSON.stringify(value, null, 2)); fs.renameSync(p + '.tmp', p); }
const check = process.argv.includes('--check');
const envToken = isMac && !check ? macDiscordToken(settings, 'CODEX_DISCORD_BOT_TOKEN') : null;
const routingPath = path.join(privateDir, 'routing.json');
const savedRouting = readJSON(routingPath, null);
const routing = configureRouting(savedRouting, {accountsRoot: configuredPath('CODEX_ACCOUNTS_ROOT', settings), workspace});
if (routing !== savedRouting) save(routingPath, routing);
const executable = configuredPath('CODEX_EXECUTABLE', settings);
const command = codexCommand({env: {...process.env, CODEX_EXECUTABLE: executable}});
const rpc = new ProfileServers(routingPath, home => new AppServer(command,
  {env: {CODEX_HOME: home}, experimentalApi: isMac}));
function sensitiveAccountRoots() {
  const current = rpc.routing();
  const accounts = Object.values(current.profiles ?? {});
  return [current.managedAccountsRoot,
    ...accounts.flatMap(account => [account?.home, ...(Array.isArray(account?.homes) ? account.homes : [])])].filter(Boolean);
}
const pathPolicy = candidate => validateOutsidePath({...candidate, home: accountHome, privateDir, hqRoot,
  sensitiveRoots: sensitiveAccountRoots()});
function threadOptions({cwd, readOnly, attachmentDirectory, grant}) {
  if (pathProfile) return macWorkspaceThreadOptions({home: accountHome, cwd, hqRoot, privateDir,
    sensitiveRoots: sensitiveAccountRoots(), readOnly, attachmentDirectory, grant, gitTransport});
  return {cwd, sandbox: readOnly ? 'read-only' : 'workspace-write', approvalPolicy: readOnly ? 'never' : 'on-request', approvalsReviewer: 'auto_review'};
}
await rpc.initialize();
const account = await rpc.request('account/read', {refreshToken: false});
if (!account.account) throw new Error(`Codex 로그인이 필요합니다: ${isMac ? 'codex' : 'codex.cmd'} login`);
if (check) {
  const options = {...threadOptions({cwd: workspace, readOnly: false}), ephemeral: true};
  const t = await rpc.request('thread/start', options);
  assertThreadPolicy(t, options);
  console.log(JSON.stringify({appServer: 'ok', accountType: account.account.type, thread: !!t.thread.id, workspace}));
  rpc.close(); process.exit(0);
}

let config = readJSON(configPath, null), client = null;
if (isMac) config = {attachments: config?.attachments, botId: registry.get().codexBotId, ownerId: registry.get().ownerId};
const attachmentStore = new AttachmentStore(path.join(privateDir, 'attachments'), config?.attachments);
let state = readJSON(statePath, {threadId: null});
state.sessions ??= {};
// Preserve the legacy conversation only for the owner's DM, never a server channel.
if (state.threadId && config && !state.sessions[`dm:${config.ownerId}`]) {
  state.sessions[`dm:${config.ownerId}`] = state.threadId;
  delete state.threadId; save(statePath, state);
}
let runtimeStatus = '설정 대기', lastError = null;
const jobs = new LaneJobs({seen: state.seen || [], persist: seen => {state.seen = seen; save(statePath, state);}});
const quotaPath = path.join(privateDir, 'codex-quota.json');
let savedQuota;
try { savedQuota = readJSON(quotaPath, null); }
catch { console.error('Codex 한도 상태를 읽지 못했습니다.'); }
const quota = new QuotaMonitor({read: signal => readBusinessQuota(rpc, signal), state: savedQuota,
  persist: value => save(quotaPath, value), forcedPhase: settings.CAP_ENGINE_STAGE ?? process.env.CAP_ENGINE_STAGE,
  beforeTransition: transition => recordQuotaHandoff(transition, state.quotaIssues ?? {}, () => {
    const reg = registry.get();
    return reg.errors.length || registry.lastError ? null : reg;
  })});
function sampleQuota() {
  return quota.sample().then(snapshot => {
    if (snapshot && discordReady(client)) {
      const reg = registry.get();
      if (!reg.errors.length && !registry.lastError) void quota.notifyDevThreads(reg.projects, deliverQuotaNotice);
    }
    return snapshot;
  }).catch(() => { console.error('Codex 한도 상태를 저장하지 못했습니다.'); });
}
const quotaIdle = new QuotaIdleGate({busy: () => jobs.anyBusy(), sample: sampleQuota});
function sampleIdleQuota() { void quotaIdle.run(); }
function saveQuotaIssue(issue, status) {
  if (!issue) return;
  const next = {...state, quotaIssues: {...state.quotaIssues, [issue.project]: {...issue, status}}};
  save(statePath, next);
  state = next;
}
const approvals = new Map();
const send = async (channel, text, extra = {}) => {
  for (const content of chunks(text)) await channel.send({content, allowedMentions: {parse: []}, ...extra});
};
async function deliverQuotaNotice(channelId, text, nonce, revision) {
  const bot = client;
  if (!discordReady(bot)) return false;
  const channel = await bot.channels.fetch(channelId);
  const reg = registry.get();
  const where = reg.byChannel.get(channelId);
  if (bot !== client || !discordReady(bot) || !quota.current || quota.state.revision !== revision ||
      reg.errors.length || registry.lastError || reg.codexBotId !== bot.user.id || !channel?.isThread() ||
      channel.guildId !== reg.guildId || where?.kind !== 'dev' || where.project.status !== 'active' ||
      channel.parentId !== where.project.channelId) return false;
  await send(channel, text, {nonce, enforceNonce: true});
  return true;
}
const approvalButtons = key => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`approve:${key}`).setLabel('이번 요청 허용').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId(`deny:${key}`).setLabel('거절').setStyle(ButtonStyle.Danger));
const pathToolReply = (id, success, text) => rpc.respond(id, {success, contentItems: [{type: 'inputText', text}]});
function cleanupAttachmentFiles(cleanup) {
  try { cleanup?.(); } catch { console.error('Cap 첨부 작업 파일을 정리하지 못했습니다.'); }
}
function finishCanceledApproval(entry) {
  if (entry.id === undefined) return;
  const response = entry.pathRequest ? pathToolReply(entry.id, false, '경로 승인 요청이 취소되었습니다.') :
    rpc.respond(entry.id, {decision: 'cancel'});
  void response.catch(() => {});
}
function clearApprovals(threadId) {
  for (const [key, entry] of approvals) {
    if (threadId && entry.threadId !== threadId) continue;
    clearTimeout(entry.timer);
    finishCanceledApproval(entry);
    approvals.delete(key);
  }
}
function clearLanePathApprovals(lane) {
  for (const [key, entry] of approvals) {
    if (entry.lane !== lane) continue;
    clearTimeout(entry.timer);
    approvals.delete(key);
    finishCanceledApproval(entry);
  }
}
async function showPathApproval({id, lane, m, route, active, grant: requested}) {
  const grant = pathPolicy(requested);
  const reg = registry.get();
  const channel = m.channel;
  const key = crypto.randomBytes(10).toString('hex');
  const entry = {id, pathRequest: true, grant, ownerId: reg.ownerId, lane, epoch: lane.epoch,
    channelId: channel.id, active, m, route, threadId: active?.threadId};
  entry.timer = setTimeout(() => {
    if (!approvals.delete(key)) return;
    finishCanceledApproval(entry);
    void send(channel, '경로 승인 시간이 지나 요청을 취소했습니다.').catch(() => {});
  }, 5 * 60 * 1000);
  approvals.set(key, entry);
  try {
    await send(channel, `Cap 외부 경로 승인 · ${grant.access === 'write' ? '읽기·쓰기' : '읽기'} · 한 요청\n${JSON.stringify(grant.path)}`,
      {components: [approvalButtons(key)]});
  } catch (error) {
    if (approvals.delete(key)) {
      clearTimeout(entry.timer);
      throw error;
    }
  }
}
rpc.on('disconnected', profile => {
  runtimeStatus = 'Codex 연결 끊김 — 프로그램을 재시작하세요';
  for (const lane of jobs.lanes.values()) {
    if (lane.active?.profile !== profile) continue;
    if (lane.active.typing) clearInterval(lane.active.typing);
    cleanupAttachmentFiles(lane.active.cleanup);
    void send(lane.active.channel, runtimeStatus).catch(() => {});
    clearApprovals(lane.active.threadId); lane.active = null; lane.queue.length = 0;
  }
  // A supervised restart avoids leaving disconnected profiles and queues stuck.
  process.exitCode = 1; setImmediate(shutdown);
});
rpc.on('request', msg => {
  void handleRequest(msg).catch(() => {
    try { rpc.send({id: msg.id, error: {code: -32603, message: 'Discord approval delivery failed'}}); } catch {}
  });
});
async function handleRequest(msg) {
  const {id, method, params: p} = msg;
  const lane = jobs.find(p?.threadId);
  const active = lane?.active;
  if (method === 'item/tool/call' && p?.tool === OUTSIDE_PATH_TOOL) {
    const args = p.arguments;
    if (!pathProfile || !active || active.readOnly || active.grant || active.pathAsked ||
        msg.profile !== active.profile || p.turnId !== active.turnId || active.epoch !== lane.epoch ||
        !args || Object.keys(args).length !== 2 || !Object.hasOwn(args, 'path') || !Object.hasOwn(args, 'access')) {
      return pathToolReply(id, false, '이 요청에는 추가 경로 승인을 사용할 수 없습니다.');
    }
    active.pathAsked = true;
    try { await showPathApproval({id, lane, active, m: active.m, route: active.route, grant: args}); }
    catch { await pathToolReply(id, false, '경로를 검증하거나 승인 요청을 표시하지 못했습니다.'); }
    return;
  }
  if (pathProfile && ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval'].includes(method)) {
    return rpc.respond(id, {decision: 'decline'});
  }
  if (active && !canRequestApproval(active) && ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval'].includes(method)) { rpc.respond(id, {decision: 'decline'}); return; }
  if (active && msg.profile === active.profile && p.threadId === active.threadId && ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval'].includes(method)) {
    const key = crypto.randomBytes(10).toString('hex');
    const timer = setTimeout(() => {
      if (!approvals.has(key)) return;
      approvals.delete(key); rpc.respond(id, {decision: 'cancel'});
      void send(active?.channel || channel, '승인 시간이 지나 요청을 취소했습니다.').catch(() => {});
    }, 5 * 60 * 1000);
    const channel = active.channel;
    approvals.set(key, {id, timer, threadId: p.threadId, channelId: channel.id});
    const detail = JSON.stringify({command: p.command, cwd: p.cwd, reason: p.reason, grantRoot: p.grantRoot});
    await send(channel, `Codex 승인 요청\n${detail.slice(0, 1500)}`, {components: [approvalButtons(key)]});
  } else if (method === 'item/permissions/requestApproval') {
    rpc.respond(id, permissionsResponse(pathProfile ? null : active, p));
  }
  else if (method === 'mcpServer/elicitation/request') rpc.respond(id, {action: 'decline', content: null});
  else if (method === 'item/tool/requestUserInput') {
    rpc.respond(id, {answers: {}});
    if (active) await send(active.channel, 'Codex가 추가 입력을 요청했습니다. 질문에 대한 답을 다음 메시지로 보내 주세요.\n' + JSON.stringify(p.questions).slice(0, 1400));
  } else rpc.send({id, error: {code: -32601, message: 'This request is not supported by the Discord bridge'}});
}
rpc.on('notification', msg => {
  void handleNotification(msg).catch(() => { lastError = 'Discord 응답 전송 실패'; console.error(lastError); });
});
async function handleNotification({method, params: p, profile}) {
  const lane = jobs.find(p?.threadId);
  const active = lane?.active;
  if (!active || profile !== active.profile || p.threadId !== active.threadId) return;
  if (method === 'turn/started') active.turnId = p.turn.id;
  if (method === 'item/completed' && p.item.type === 'agentMessage') active.messages.set(p.item.id, p.item.text);
  if (method === 'turn/completed') {
    const done = active; clearApprovals(done.threadId);
    const status = ['completed', 'failed', 'interrupted'].includes(p.turn.status) ? p.turn.status : 'failed';
    try { saveQuotaIssue(done.issue, status); } catch { console.error('Codex 작업 상태를 저장하지 못했습니다.'); }
    if (done.typing) clearInterval(done.typing);
    cleanupAttachmentFiles(done.cleanup);
    if (done.grant) void rpc.request('thread/unsubscribe', {threadId: done.threadId}).catch(() => {});
    const answer = [...done.messages.values()].join('\n\n');
    if (p.turn.status === 'failed' && isUsageLimit(p.turn.error) && !done.retried && !done.grant && !done.pathAsked) {
      lane.active = null; void failover(done.m, done.route, lane, p.turn.error); return;
    }
    if (done.nextGrant && p.turn.status === 'completed' && done.epoch === lane.epoch) {
      lane.queue.unshift({m: done.m, route: done.route, grant: done.nextGrant});
    }
    try {
    await send(done.channel, answer || (p.turn.status === 'interrupted' ? '작업을 중지했습니다.' : p.turn.error?.message || '작업을 완료했습니다.'));
    if (p.turn.status === 'failed' && answer) await send(done.channel, '작업 실패: ' + (p.turn.error?.message || '원인 확인 필요'));
    } finally { lane.active = null; drain(lane); }

  }
}
async function startDiscord() {
  if (client) { client.destroy(); client = null; }
  if (config.botId !== registry.get().codexBotId || config.ownerId !== registry.get().ownerId) throw new Error('기존 봇 설정과 레지스트리 ID가 다릅니다. 설정 페이지를 확인하세요.');
  const token = isMac ? envToken : await dpapi(config.tokenEncrypted, true);
  const bot = new Client({intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.MessageContent], partials: [Partials.Channel]});
  bot.on('error', () => { lastError = 'Discord 연결 오류'; });
  bot.on('shardDisconnect', () => { runtimeStatus = 'Discord 재연결 중'; });
  bot.on('shardReady', () => { runtimeStatus = 'Discord 연결됨'; });
  bot.once('clientReady', () => { runtimeStatus = 'Discord 연결됨'; if (bot.user.id !== registry.get().codexBotId) { console.error('Codex bot identity mismatch'); bot.destroy(); process.exitCode = 1; if (isMac) setImmediate(shutdown); } else console.log(`Discord bot connected; registry routing enabled.${isMac ? ` Cap permission profile: ${pathProfile ? 'on' : 'off (#70)'}` : ''}`); });
  bot.on('messageCreate', message => { void handleMessage(message).catch(async () => {
    lastError = '요청 처리 실패 — !status로 연결 상태를 확인하세요.';
    await send(message.channel, lastError).catch(() => {});
  }); });
  bot.on('interactionCreate', interaction => { void handleInteraction(interaction).catch(() => {}); });
  try { await bot.login(token); client = bot; } catch { bot.destroy(); runtimeStatus = 'Discord 로그인 실패: 토큰과 Message Content Intent를 확인하세요'; throw new Error(runtimeStatus); }
}
async function handleInteraction(i) {
  const reg = registry.get();
  if (!i.isButton() || reg.errors.length || registry.lastError || i.user.id !== reg.ownerId) return;
  const [action, key] = i.customId.split(':');
  const entry = approvals.get(key);
  if (!entry || entry.channelId !== i.channelId || !['approve', 'deny'].includes(action)) {
    await i.reply({content: '만료된 승인 요청입니다.', flags: 64}); return;
  }
  clearTimeout(entry.timer); approvals.delete(key);
  if (entry.pathRequest) {
    if (!canApproveOutsidePath(entry, {userId: i.user.id, ownerId: reg.ownerId, channelId: i.channelId})) {
      finishCanceledApproval(entry);
      return i.update({content: '만료된 경로 승인 요청입니다.', components: []});
    }
    let grant;
    try { if (action === 'approve') grant = pathPolicy(entry.grant); } catch {}
    const valid = grant && grant.path === entry.grant.path && grant.access === entry.grant.access;
    if (!valid) {
      finishCanceledApproval(entry);
      return i.update({content: action === 'deny' ? '거절했습니다.' : '경로가 바뀌어 승인을 취소했습니다.', components: []});
    }
    try { await i.update({content: '승인했습니다. 지정 경로로 한 번만 실행합니다.', components: []}); }
    catch (error) { finishCanceledApproval(entry); throw error; }
    if (entry.lane.epoch !== entry.epoch || (entry.active && entry.lane.active !== entry.active)) {
      finishCanceledApproval(entry);
      return;
    }
    if (entry.active) {
      entry.active.nextGrant = {...grant, ownerId: entry.ownerId};
      await pathToolReply(entry.id, true, 'HJ가 경로를 승인했습니다. 이 턴을 끝내면 브리지가 원래 요청을 승인된 별도 실행으로 이어갑니다.');
    } else {
      entry.lane.queue.unshift({m: entry.m, route: entry.route, grant: {...grant, ownerId: entry.ownerId}});
      drain(entry.lane);
    }
    return;
  }
  rpc.respond(entry.id, {decision: action === 'approve' ? 'accept' : 'decline'});
  await i.update({content: action === 'approve' ? '승인했습니다.' : '거절했습니다.', components: []});
}
function drain(lane) {
  if (lane.active || lane.starting) return;
  const next = lane.queue.shift();
  if (next) void executeMessage(next.m, next.route, lane, {grant: next.grant}).catch(() => {});
  else sampleIdleQuota();
}
async function handleMessage(m) {
  const reg = registry.get();
  if (reg.errors.length || registry.lastError) return;
  if (locate(reg, m.channel)) exchanges.record(m, {ownerId: reg.ownerId, botIds: [reg.claudeBotId, reg.codexBotId]});
  let repliesToSelf = false;
  if (m.author.id === reg.ownerId && m.reference?.messageId) {
    try { repliesToSelf = (await m.fetchReference()).author.id === reg.codexBotId; } catch {}
  }
  const route = classify(m, {self: 'codex', reg, repliesToSelf, exchangeCount: exchanges.count(m)});
  if (route.kind === 'ignore') return;
  if (!jobs.claim(m.id)) return;
  if (route.kind === 'unregistered') return; // playbooks/discord.md 2절: 채널에서는 아무도 답하지 않는다. #hq 알림은 Tony가 한다.
  if (route.kind === 'loop-limit') {
    if (exchanges.warnOnce(m)) await send(m.channel, '봇끼리 6회 초과, 서비스PM이 owner-decision으로 올려 주세요');
    return;
  }
  const laneId = route.lane || 'hq';
  const lane = jobs.get(laneId);
  if (route.kind === 'command') {
    if (route.text === '!status') return send(m.channel, `${runtimeStatus}\n프로젝트: ${laneId}\n작업 폴더: ${route.project?.localPath || hqRoot}\n작업 중: ${!!lane.active || lane.starting} / 대기: ${lane.queue.length}\nCodex 한도 단계: ${quota.state.phase}`);
    if (route.text === '!stop') {
      const active = jobs.stop(laneId).active;
      clearLanePathApprovals(lane);
      if (active?.turnId) await rpc.request('turn/interrupt', {threadId: active.threadId, turnId: active.turnId});
      return send(m.channel, '이 프로젝트의 대기 작업을 취소하고 진행 중인 작업에 중지를 요청했습니다.');
    }
    if (route.text === '!new') {
      if (lane.active || lane.starting) return send(m.channel, '먼저 !stop으로 작업을 중지하세요.');
      clearLanePathApprovals(lane);
      for (const key of Object.keys(state.sessions)) if (key.startsWith(`${laneId}|${m.channel.id}|`)) delete state.sessions[key];
      for (const mode of ['read','write']) attachmentStore.clear(`${laneId}|${m.channel.id}|${mode}|owner:${reg.ownerId}|bot:${reg.codexBotId}`);
      save(statePath, state); return send(m.channel, '이 채널의 세션과 첨부 참조를 초기화했습니다.');
    }
    if (pathProfile && /^!path(?:\s|$)/.test(route.text)) {
      const request = outsidePathCommand(route.text);
      const where = locate(reg, m.channel);
      if (!request || !where || route.scope !== 'project' || m.author.id !== reg.ownerId || m.author.bot) {
        return send(m.channel, '등록된 프로젝트 채널에서 HJ가 !path read|write /절대/경로를 첫 줄에, 요청 내용을 다음 줄에 적어 주세요.');
      }
      if ([...approvals.values()].some(entry => entry.lane === lane)) return send(m.channel, '이 프로젝트에서 이미 경로 승인을 기다리고 있습니다.');
      try {
        await showPathApproval({lane, m, grant: request.grant, route: {
          kind: 'chat', lane: where.project.slug, role: 'dev-pm', mode: 'owner',
          project: where.project, place: where.kind, text: request.task,
        }});
      } catch { await send(m.channel, '경로를 검증하거나 승인 요청을 표시하지 못했습니다.'); }
      return;
    }
    return send(m.channel, '!status / !new / !stop — 프로젝트 채널에서는 @Codex_bot 또는 !codex로 호출하세요.' +
      (pathProfile && route.scope === 'project' ? '\n외부 경로 승인은 !path read|write /절대/경로를 첫 줄에, 작업을 다음 줄에 적어 요청할 수 있습니다.' : ''));
  }
  if (lane.active || lane.starting) {
    if (lane.queue.length >= 20) return send(m.channel, '프로젝트 대기열이 가득 찼습니다. 완료 후 다시 요청하세요.');
    lane.queue.push({m, route}); return send(m.channel, '이 프로젝트의 대기열에 넣었습니다.');
  }
  await executeMessage(m, route, lane);
}
// 사용 한도에 걸리면 등록된 다른 business 계정으로 바꾸고 같은 요청을 한 번만 다시 시도한다.
async function failover(m, route, lane, error) {
  lane.starting = true;
  let next = null;
  try { next = rpc.rotateBusiness(); } catch {}
  if (!next) {
    lane.starting = false;
    await send(m.channel, `Codex 사용 한도: ${error?.message || '한도 초과'}\n전환할 다른 계정이 없습니다. 한도가 풀리면 다시 요청하세요.`).catch(() => {});
    return drain(lane);
  }
  await send(m.channel, `Codex 계정 한도에 걸려 다른 계정(${path.basename(next)})으로 바꿔 같은 요청을 다시 시도합니다.`).catch(() => {});
  lane.starting = false;
  return executeMessage(m, route, lane, {retried: true});
}
async function executeMessage(m, route, lane, {retried = false, grant} = {}) {
  const quotaSample = quotaIdle.run();
  lane.starting = true;
  const epoch = lane.epoch;
  let cleanup;
  let issue;
  try {
    await quotaSample?.catch(() => {});
    if (epoch !== lane.epoch) return;
    const reg = registry.get();
    route = refreshProjectRoute(route, reg, m.channel);
    const ctx = executionContext(route, reg, {bridgePathPolicy: pathProfile, approvedPath: grant?.path});
    const readOnly = ctx.sandbox === 'read-only';
    if (grant && (!pathProfile || readOnly || reg.ownerId !== grant.ownerId || registry.lastError)) {
      throw new Error('승인한 실행 범위를 유지할 수 없어 요청을 취소했습니다.');
    }
    const key = `${route.lane}|${m.channel.id}|${readOnly ? 'read' : 'write'}`;
    const attachmentScope = `${key}|owner:${reg.ownerId}|bot:${reg.codexBotId}`;
    const prompt = grant ? `${ctx.text}\n\n[브리지가 승인한 외부 경로]\n${JSON.stringify({path: grant.path, access: grant.access})}` : ctx.text;
    const prepared = await attachmentStore.prepare(m, attachmentScope, prompt,
      source => trustedAttachmentSource(source, reg, route), isMac ? stageAttachmentFiles : undefined,
      {imageOwnerId: reg.ownerId});
    cleanup = prepared.cleanup;
    if (prepared.errors.length) await send(m.channel, '첨부 처리 실패:\n' + prepared.errors.join('\n'));
    if (prepared.blocked || epoch !== lane.epoch) return;
    const hasImages = prepared.files.some(file => file.image);
    if (hasImages && (registry.get().ownerId !== reg.ownerId || registry.lastError)) return;
    if (grant && (registry.get().ownerId !== grant.ownerId || registry.lastError)) {
      throw new Error('승인한 실행 범위를 유지할 수 없어 요청을 취소했습니다.');
    }
    const validation = grant && pathPolicy({path: grant.path, access: grant.access});
    if (validation && (validation.path !== grant.path || validation.access !== grant.access)) {
      throw new Error('승인한 경로가 바뀌어 요청을 취소했습니다.');
    }
    const opts = {$profile: 'business', ...threadOptions({cwd: ctx.cwd, readOnly, attachmentDirectory: prepared.attachmentDirectory, grant: validation}),
      developerInstructions: ctx.developerInstructions};
    let opened;
    if (grant) {
      const result = await rpc.request('thread/start', {...opts, ephemeral: true});
      assertThreadPolicy(result, opts);
      opened = {threadId: result.thread.id};
    } else {
      // A loaded thread retains its original filesystem policy on resume.
      const sessionKey = pathProfile ? `${key}|${readOnly ? 'work-policy' : 'work-policy-v2'}` : isMac ? `${key}|default-sandbox` : key;
      opened = await openThread(rpc, state.sessions, sessionKey,
        {...opts, ...(pathProfile && !readOnly ? {dynamicTools: [outsidePathTool]} : {})}, () => save(statePath, state));
    }
    if (opened.reset) await send(m.channel, '이전 대화를 이 계정에서 찾지 못해 새 대화로 시작합니다. 진행 중이던 작업은 Issue·PR 기준으로 이어 갑니다.');
    if (epoch !== lane.epoch) return;
    const active = {m, route, retried, profile: 'business', readOnly, sandbox: ctx.sandbox, bridgePathPolicy: pathProfile,
      threadId: opened.threadId, channel: m.channel, messages: new Map(), turnId: null, cleanup, grant, epoch};
    lane.active = active;
    await m.channel.sendTyping();
    if (epoch !== lane.epoch) { lane.active = null; return; }
    active.typing = setInterval(() => {void m.channel.sendTyping().catch(() => {});}, 8000);
    const latest = registry.get();
    if (route.mode === 'execute' && !registry.lastError && !latest.errors.length) {
      issue = quotaIssue(refreshProjectRoute(route, latest, m.channel), m, latest);
      saveQuotaIssue(issue, 'running');
      active.issue = issue;
    }
    const result = await rpc.request('turn/start', {threadId: active.threadId, input: prepared.input});
    active.turnId = result.turn.id;
    cleanup = null;
    if (epoch !== lane.epoch && lane.active === active) await rpc.request('turn/interrupt', {threadId: active.threadId, turnId: active.turnId});
  } catch (e) {
    try { saveQuotaIssue(issue, 'failed'); } catch { console.error('Codex 작업 상태를 저장하지 못했습니다.'); }
    if (lane.active) clearApprovals(lane.active.threadId);
    if (lane.active?.typing) clearInterval(lane.active.typing);
    lane.active = null;
    // failover가 끝날 때까지 기다린다. 그 안의 재시도가 대기열을 직접 이어 가므로 아래 finally는 건너뛴다.
    if (isUsageLimit(e) && !retried && !grant) { lane.starting = false; await failover(m, route, lane, e); return; }
    await send(m.channel, `Codex 요청 실패: ${e.message}\n세션 오류라면 !new로 초기화하세요.`);
  } finally { cleanupAttachmentFiles(cleanup); if (lane.starting) { lane.starting = false; drain(lane); } }
}

const setupKey = crypto.randomBytes(24).toString('hex');
const page = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Discord ↔ Codex</title><style>body{font:16px system-ui;background:#10151e;color:#e6edf7;max-width:640px;margin:60px auto;padding:24px}input,button{font:inherit;box-sizing:border-box;width:100%;padding:12px;margin:8px 0 20px;border-radius:8px}button{background:#83d9be;border:0;cursor:pointer}a{color:#83d9be}small{color:#b2c0d3}#status{white-space:pre-wrap}</style><h1>Discord ↔ Codex</h1><p>ChatGPT 계정으로 로그인한 Codex App Server를 연결합니다.</p><p>작업 폴더: HQ 프로젝트 레지스트리 · 지정한 사용자만 허용</p><p id="status">상태 확인 중…</p><form id="form"><label>별도 Discord 봇 토큰<input id="token" type="password" autocomplete="new-password" required></label><small>Claude 봇과 다른 봇을 사용하세요. Developer Portal → Bot → Message Content Intent 켜기.</small><p><a href="https://discord.com/developers/applications" target="_blank" rel="noreferrer">Discord Developer Portal 열기</a></p><label>본인의 Discord 사용자 ID<input id="owner" inputmode="numeric" pattern="[0-9]{17,20}" required></label><small>Discord 설정 → 고급 → 개발자 모드 → 본인 프로필에서 사용자 ID 복사.</small><button>저장하고 연결</button></form><p id="invite"></p><small>토큰은 Windows 계정의 DPAPI로 암호화해 이 PC에 저장합니다. 브라우저를 닫아도 프로그램이 실행 중이면 연결을 유지합니다.</small><script>const key=new URLSearchParams(location.search).get('key');async function status(){let r=await fetch('/status?key='+key);let s=await r.json();document.querySelector('#status').textContent=s.status+(s.error?'\\n'+s.error:'');if(s.botId){const a=document.createElement('a');a.href='https://discord.com/oauth2/authorize?client_id='+s.botId+'&scope=bot&permissions=274877975552';a.textContent='봇을 서버에 초대하기 → 이후 봇에게 DM 보내기';document.querySelector('#invite').replaceChildren(a)}}document.querySelector('#form').onsubmit=async e=>{e.preventDefault();let b=document.querySelector('button');b.disabled=true;try{let r=await fetch('/setup?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:document.querySelector('#token').value,ownerId:document.querySelector('#owner').value})});let s=await r.json();document.querySelector('#token').value='';if(!r.ok)alert(s.error);await status()}finally{b.disabled=false}};status();setInterval(status,5000)</script></html>`;
let configuring = false;
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  const url = new URL(req.url, 'http://127.0.0.1:38471');
  const origin = 'http://127.0.0.1:38471';
  const respond = (code, value) => { res.writeHead(code, {'Content-Type': 'application/json; charset=utf-8'}); res.end(JSON.stringify(value)); };
  if (req.headers.host !== '127.0.0.1:38471' || url.searchParams.get('key') !== setupKey) return respond(403, {error: 'Forbidden'});
  if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}); res.end(page); return; }
  if (req.method === 'GET' && url.pathname === '/status') return respond(200, {status: runtimeStatus, error: lastError, botId: config?.botId, guildCount: client?.guilds.cache.size || 0, busy: jobs.anyBusy(), accounts: rpc.accounts, approvalMode: 'auto_review', attachments: {enabled:true, ...attachmentStore.options}});
  if (req.method !== 'POST' || url.pathname !== '/setup' || req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return respond(403, {error: 'Forbidden'});
  if (configuring || jobs.anyBusy()) return respond(409, {error: '요청 처리 중입니다. 잠시 후 다시 시도하세요.'});
  configuring = true;
  try {
    let body = ''; for await (const chunk of req) { body += chunk; if (body.length > 8192) throw new Error('입력이 너무 깁니다.'); }
    let submitted;
    try { submitted = JSON.parse(body); } catch { throw new Error('설정 요청을 읽을 수 없습니다.'); }
    const {token, ownerId} = submitted || {};
    if (typeof token !== 'string' || !token.trim() || !/^\d{17,20}$/.test(ownerId)) throw new Error('봇 토큰과 본인 사용자 ID를 확인하세요.');
    let r;
    try {
      r = await fetch('https://discord.com/api/v10/users/@me', {headers: {Authorization: 'Bot ' + token.trim()}, signal: AbortSignal.timeout(15000)});
    } catch { throw new Error('Discord에 접속할 수 없습니다. 연결과 토큰 형식을 확인하세요.'); }
    if (!r.ok) throw new Error('Discord가 토큰을 거절했습니다. 새 봇 토큰을 확인하세요.');
    const bot = await r.json();
    const previous = config;
    if (ownerId !== registry.get().ownerId || bot.id !== registry.get().codexBotId) throw new Error('레지스트리의 owner/bot ID와 다릅니다.');
    config = {tokenEncrypted: await dpapi(token.trim()), ownerId, botId: bot.id, attachments: previous?.attachments || {}};
    try { await startDiscord(); } catch (e) { config = previous; throw e; }
    if (previous && previous.ownerId !== ownerId) { state = {sessions: {}}; save(statePath, state); }
    save(configPath, config); lastError = null;
    respond(200, {ok: true});
  } catch (e) { lastError = e.message; respond(400, {error: e.message}); }
  finally { configuring = false; }
});
server.on('error', () => { console.error('설정 포트 38471을 사용할 수 없습니다. 기존 실행을 확인하세요.'); rpc.close(); process.exit(1); });
if (process.platform === 'win32') server.listen(38471, '127.0.0.1', () => {
  const url = `http://127.0.0.1:38471/?key=${setupKey}`;
  fs.writeFileSync(path.join(privateDir, 'setup-url.txt'), url);
  console.log('Local setup ready on 127.0.0.1:38471');
});
if (config) {
  try { await startDiscord(); }
  catch (e) {
    lastError = e.message;
    if (isMac) {
      rpc.close();
      throw new Error('Discord 연결을 시작할 수 없습니다. 토큰, 연결과 레지스트리 설정을 확인하세요.');
    }
  }
}
// 디스코드 설정이 있을 때만 연결을 감시한다. 끊긴 채 살아 있으면 끝내고 run.ps1이 다시 띄운다.
if (config) startWatchdog({isReady: () => discordReady(client), exit: () => { process.exitCode = 1; shutdown(); }});
if (config) {
  sampleIdleQuota();
  setInterval(sampleIdleQuota, QUOTA_SAMPLE_INTERVAL_MS).unref();
}
function shutdown() { clearApprovals(); for (const lane of jobs.lanes.values()) { if (lane.active?.typing) clearInterval(lane.active.typing); cleanupAttachmentFiles(lane.active?.cleanup); lane.queue.length = 0; } client?.destroy(); rpc.close(); server.close(); process.exit(process.exitCode || 0); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

