import fs from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {isDeepStrictEqual, promisify} from 'node:util';
import {joinFrontmatter, loadRegistry, splitFrontmatter, updateFrontmatter} from '../shared/registry.mjs';
const exec=promisify(execFile);
// Every ID is checkpointed immediately, so retry after a partial failure reuses resources.
export async function initHQ({guild,reg,hqRoot,reload=()=>{}}){
  if(guild.id!==reg.guildId)throw new Error('등록된 서버가 아닙니다.');
  const file=path.join(hqRoot,'config','discord.md');let config=reg.discord;
  await guild.channels.fetch();
  const category=async(key,name)=>{
    let ch=config.categories?.[key] && guild.channels.cache.get(config.categories[key]);
    if(!ch)ch=guild.channels.cache.find(x=>x.type===4&&x.name===name);
    if(!ch)ch=await guild.channels.create({name,type:4,reason:'HJ !hq init'});
    config=updateFrontmatter(file,d=>{d.categories??={};d.categories[key]=ch.id;});reload();return ch;
  };
  const hq=await category('hq','HQ');const projects=await category('projects','PROJECTS');const archive=await category('archive','ARCHIVE');
  const text=async(key,name,parent)=>{
    let ch=config.channels?.[key]&&guild.channels.cache.get(config.channels[key]);
    if(!ch)ch=guild.channels.cache.find(x=>x.type===0&&x.name===name);
    if(!ch)ch=await guild.channels.create({name,type:0,parent:parent.id,reason:'HJ !hq init'});
    if(ch.parentId!==parent.id)await ch.setParent(parent.id,{lockPermissions:false});
    config=updateFrontmatter(file,d=>{d.channels??={};d.channels[key]=ch.id;});reload();return ch;
  };
  const home=await text('hq','hq',hq);const alerts=await text('hq_alerts','hq-alerts',hq);const keep=new Set([home.id,alerts.id]);
  for(const p of reg.projects){
    // hq 프로젝트의 채널은 #hq 자체다. PROJECTS로 옮기거나 새로 만들지 않는다(dev 스레드는 !project new hq로 만든다).
    if(p.slug==='hq')continue;
    if(p.status!=='active'){
      // Preserve existing paused channels in place, without provisioning or enabling them.
      if(p.channelId)keep.add(p.channelId);
      continue;
    }
    let ch=p.channelId?await guild.channels.fetch(p.channelId):guild.channels.cache.find(x=>x.type===0&&x.name===p.slug);
    if(!ch)ch=await guild.channels.create({name:p.slug,type:0,parent:projects.id,reason:'HJ !hq init'});
    keep.add(ch.id);if(ch.parentId!==projects.id)await ch.setParent(projects.id,{lockPermissions:false});
    config=updateFrontmatter(file,d=>{d.project_channels??={};d.project_channels[p.slug]={channel_id:ch.id,dev_thread_id:p.devThreadId};});reload();
    let thread=p.devThreadId?await guild.channels.fetch(p.devThreadId):null;
    if(!thread){await ch.threads.fetchActive();thread=ch.threads.cache.find(x=>x.name==='dev');}
    if(!thread)thread=await ch.threads.create({name:'dev',autoArchiveDuration:10080,reason:'HJ !hq init'});
    config=updateFrontmatter(file,d=>{d.project_channels[p.slug].dev_thread_id=thread.id;});reload();
  }
  for(const ch of guild.channels.cache.values())if(ch.type===0&&!keep.has(ch.id)&&ch.parentId!==archive.id)await ch.setParent(archive.id,{lockPermissions:false});
  return {hqChannelId:home.id,alertsChannelId:alerts.id};
}
export function validateProject(slug,repo){if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(slug)||!/^[-\w.]+\/[-\w.]+$/.test(repo))throw new Error('형식: !project new <소문자-slug> <owner/repo>');}
const CONFIG_FILE = 'config/discord.md';
const COMMIT_SUBJECT = 'Configure Discord project registry';
const ID = /^[0-9]+$/;
const stages = {
  preflight: '레지스트리를 반영할 hq main 체크아웃과 원격을 확인하지 못했습니다.',
  channel: '프로젝트 채널을 확인하거나 만들지 못했습니다.',
  registry: 'Discord 채널 또는 dev 스레드 ID를 로컬 레지스트리에 기록하지 못했습니다.',
  thread: 'dev 스레드를 확인하거나 만들지 못했습니다.',
  commit: '로컬 레지스트리 변경을 커밋하지 못했습니다.',
  sync: '원격 main의 변경과 레지스트리 커밋을 합치지 못했습니다.',
  push: '레지스트리 커밋을 원격 main에 반영하지 못했습니다.',
};

class ProvisionFailure extends Error {
  constructor(stage, progress, message = stages[stage]) {
    super(message);
    this.stage = stage;
    Object.assign(this, progress);
  }
}

export function provisionProjectError(error, guildId) {
  if (!(error instanceof ProvisionFailure)) return '프로젝트 등록을 완료하지 못했습니다.';
  const links = [];
  if (ID.test(guildId || '')) {
    if (ID.test(error.channelId || '')) links.push(`프로젝트 채널 https://discord.com/channels/${guildId}/${error.channelId}`);
    if (ID.test(error.devThreadId || '')) links.push(`dev 스레드 https://discord.com/channels/${guildId}/${error.devThreadId}`);
  }
  return [error.message, ...links].join('\n');
}

function projectText(hqRoot, slug, repo) {
  return joinFrontmatter({slug, title: slug, status:'active', repo,
    local_path: path.join(path.dirname(hqRoot),slug).replaceAll('\\','/'),
    discord: {channel_id:null,dev_thread_id:null}, agents: {service_pm:{name:'Tony',persona:null},dev_pm:{name:'Cap',persona:null}}, gates:[]},
    `\n# ${slug}\n\n신규 프로젝트. 목표·범위·성공 지표는 총괄이 playbooks/new-project.md에 따라 정리한다.\n`);
}

function checkpoint(hqRoot, slug, progress) {
  const file = path.join(hqRoot, CONFIG_FILE);
  const original = fs.readFileSync(file,'utf8');
  const {data, body} = splitFrontmatter(original);
  data.project_channels ??= {};
  const previous = Object.hasOwn(data.project_channels, slug) ? data.project_channels[slug] : {};
  data.project_channels[slug] = {...previous, channel_id:progress.channelId, dev_thread_id:progress.devThreadId ?? null};
  const next = joinFrontmatter(data, body);
  if (next === original) return;
  const dir = fs.mkdtempSync(path.join(path.dirname(file), '.discord-registry-'));
  try {
    const temp = path.join(dir, 'discord.md');
    fs.writeFileSync(temp, next, {mode:fs.statSync(file).mode & 0o777});
    fs.renameSync(temp, file);
  } finally { fs.rmSync(dir, {recursive:true,force:true}); }
}

async function fetchChannel(guild, id) {
  try { return await guild.channels.fetch(id, {force:true}); }
  catch (error) { if (Number(error.code) === 10003) return null; throw error; }
}

function unique(candidates, stage, progress) {
  if (candidates.size > 1) throw new ProvisionFailure(stage, progress, '같은 이름의 Discord 대상이 여러 개 있습니다. 기존 채널 또는 스레드를 먼저 확인해 주세요.');
  return candidates.values().next().value;
}

async function findDevThread(channel, progress) {
  const candidates = new Map();
  const add = threads => {
    for (const thread of threads.values()) {
      if (thread.parentId === channel.id && thread.name === 'dev' && thread.type === 11) candidates.set(thread.id, thread);
    }
  };
  const active = await channel.threads.fetchActive(false);
  add(active?.threads ?? channel.threads.cache);
  let before;
  for (;;) {
    const result = await channel.threads.fetchArchived({type:'public', before, limit:100}, false);
    add(result.threads);
    if (!result.hasMore) return unique(candidates, 'thread', progress);
    const last = [...result.threads.values()].at(-1)?.archivedAt;
    if (!(last instanceof Date) || !Number.isFinite(last.valueOf()) || (before && last >= before)) {
      throw new ProvisionFailure('thread', progress);
    }
    before = last;
  }
}

export async function newProject({guild,reg,hqRoot,slug,repo,reload=()=>{}, progress={}}){
  validateProject(slug,repo);
  if (guild.id !== reg.guildId) throw new ProvisionFailure('preflight', progress, '등록된 서버가 아닙니다.');
  const exists = reg.projects.find(project => project.slug === slug);
  if (exists && exists.repo !== repo) throw new ProvisionFailure('preflight', progress, '이미 다른 저장소에 연결된 slug입니다.');
  const parent = reg.discord.categories?.projects;
  if (!parent && slug !== 'hq') throw new ProvisionFailure('preflight', progress, '먼저 !hq init을 실행하세요.');
  const file = path.join(hqRoot, 'projects', slug + '.md');
  let stage = 'registry';
  try {
    if (!fs.existsSync(file)) fs.writeFileSync(file, projectText(hqRoot, slug, repo), {flag:'wx'});
    stage = 'channel';
    const channels = await guild.channels.fetch();
    const registered = exists?.channelId ?? (slug === 'hq' ? reg.hqChannelId : null);
    let channel = registered ? await fetchChannel(guild, registered) : null;
    if (channel && channel.type !== 0) throw new ProvisionFailure(stage, progress);
    if (!channel && slug === 'hq') throw new ProvisionFailure(stage, progress, '먼저 !hq init으로 #hq 채널을 준비하세요.');
    if (!channel) {
      const sameName = [...channels.values()].filter(item => item.type === 0 && item.name === slug);
      const candidates = new Map(sameName.filter(item => item.parentId === parent).map(item => [item.id,item]));
      channel = unique(candidates, stage, progress);
      if (!channel && sameName.length) throw new ProvisionFailure(stage, progress, '다른 카테고리에 같은 이름의 채널이 있습니다. 기존 채널을 먼저 확인해 주세요.');
      if (channel && reg.byChannel.get(channel.id)?.project.slug && reg.byChannel.get(channel.id).project.slug !== slug) {
        throw new ProvisionFailure(stage, progress, '같은 이름의 채널이 다른 프로젝트에 등록되어 있습니다.');
      }
    }
    if (!channel) channel = await guild.channels.create({name:slug,type:0,parent,reason:'HJ !project new'});
    progress.channelId = channel.id;
    stage = 'thread';
    let thread = exists?.devThreadId ? await fetchChannel(guild, exists.devThreadId) : null;
    if (thread && (thread.parentId !== channel.id || thread.type !== 11)) throw new ProvisionFailure(stage, progress);
    stage = 'registry';
    progress.devThreadId = thread?.id;
    checkpoint(hqRoot, slug, progress);
    reload();
    stage = 'thread';
    thread ??= await findDevThread(channel, progress);
    if (!thread) thread = await channel.threads.create({name:'dev',autoArchiveDuration:10080,reason:'HJ !project new'});
    progress.devThreadId = thread.id;
    stage = 'registry';
    checkpoint(hqRoot, slug, progress);
    reload();
    return {channelId:channel.id, threadId:thread.id};
  } catch (error) {
    if (error instanceof ProvisionFailure) throw error;
    throw new ProvisionFailure(stage, progress);
  }
}

function gitRegistry(hqRoot, execFn) {
  return async (...args) => (await execFn('git', ['-C',hqRoot,...args], {
    timeout: 25_000, maxBuffer: 1024 * 1024, windowsHide:true,
    env:{...process.env, GIT_TERMINAL_PROMPT:'0', GIT_EDITOR:'true'},
  })).stdout;
}

const entries = output => output.split('\0').filter(Boolean);

async function checkLocal(git, files, progress) {
  if ((await git('branch','--show-current')).trim() !== 'main') {
    throw new ProvisionFailure('preflight', progress, 'hq main 체크아웃에서 레지스트리를 반영할 수 있습니다.');
  }
  const dirty = entries(await git('status','--porcelain=v1','-z','--untracked-files=all'));
  if (dirty.some(line => !/^(?: M|M |MM|A |AM|\?\?) /.test(line) || !files.has(line.slice(3)))) {
    throw new ProvisionFailure('preflight', progress, '관련 없는 hq 변경이 있어 레지스트리 반영을 보류했습니다.');
  }
  return dirty.length > 0;
}

function allowedConfig(before, after, scope) {
  const a = splitFrontmatter(before), b = splitFrontmatter(after);
  if (a.body !== b.body) return false;
  if (!scope) {
    for (const key of ['categories','channels','project_channels']) {delete a.data[key];delete b.data[key];}
    return isDeepStrictEqual(a.data,b.data);
  }
  const {slug} = scope;
  const previous = Object.hasOwn(a.data.project_channels ?? {}, slug) ? a.data.project_channels[slug] : {};
  const current = Object.hasOwn(b.data.project_channels ?? {}, slug) ? b.data.project_channels[slug] : {};
  const rest = ({channel_id,dev_thread_id,...fields} = {}) => fields;
  if (!ID.test(current.channel_id || '') || (current.dev_thread_id !== null && !ID.test(current.dev_thread_id || '')) ||
      !isDeepStrictEqual(rest(previous),rest(current))) return false;
  for (const {data} of [a,b]) {
    if (data.project_channels) delete data.project_channels[slug];
    if (!Object.keys(data.project_channels ?? {}).length) delete data.project_channels;
  }
  return isDeepStrictEqual(a.data,b.data);
}

async function checkChanges(git, base, end, files, scope, progress) {
  const changed = entries(await git('diff','--name-only','--no-renames','-z',base,end,'--'));
  const reject = () => new ProvisionFailure('preflight', progress, '관련 없는 hq 커밋 또는 레지스트리 변경이 있어 푸시를 보류했습니다.');
  if (changed.some(file => !files.has(file))) throw reject();
  if (changed.includes(CONFIG_FILE) && !allowedConfig(await git('show',`${base}:${CONFIG_FILE}`), await git('show',`${end}:${CONFIG_FILE}`), scope)) throw reject();
  if (scope && changed.includes(scope.projectFile)) {
    const existed = (await git('ls-tree','--name-only',base,'--',scope.projectFile)).trim();
    if (existed || await git('show',`${end}:${scope.projectFile}`) !== scope.projectText) throw reject();
  }
  return changed.length > 0;
}

async function checkPending(git, remote, files, scope, progress, head='HEAD') {
  const remaining = (await git('rev-list','--max-count=21',`${remote}..${head}`)).trim().split('\n').filter(Boolean);
  const reject = () => new ProvisionFailure('preflight', progress, '원격에 없는 관련 없는 hq 커밋이 있어 푸시를 보류했습니다.');
  if (remaining.length > 20) throw reject();
  for (const commit of remaining) {
    const [parent, extra] = (await git('show','-s','--format=%P',commit)).trim().split(' ');
    const subject = (await git('show','-s','--format=%s',commit)).trim();
    if (!parent || extra || subject !== COMMIT_SUBJECT || !await checkChanges(git,parent,commit,files,scope,progress)) throw reject();
  }
  return remaining.length > 0;
}

async function checked(stage, progress, run) {
  try { return await run(); }
  catch (error) { if (error instanceof ProvisionFailure) throw error; throw new ProvisionFailure(stage, progress); }
}

async function syncRegistry(git, files, scope, progress) {
  await checked('preflight', progress, () => checkLocal(git,files,progress));
  const remote = await checked('sync', progress, async () => {
    await git('fetch','--no-tags','origin','refs/heads/main');
    return (await git('rev-parse','FETCH_HEAD')).trim();
  });
  await checked('preflight',progress, () => checkPending(git,remote,files,scope,progress));
  const dirty = await checked('preflight', progress, () => checkLocal(git,files,progress));
  if (!dirty) {
    await checked('sync',progress, async () => {
      const base = (await git('merge-base','HEAD',remote)).trim();
      if (base === (await git('rev-parse','HEAD')).trim() && base !== remote) await git('merge','--ff-only',remote);
    });
  }
  return remote;
}

export async function commitRegistry(hqRoot,files,{execFn=exec,scope,progress={}}={}){
  const git = gitRegistry(hqRoot,execFn);
  const allowed = new Set(files);
  if (!files.length || files.some(file => file !== CONFIG_FILE && !/^projects\/[a-z0-9][a-z0-9-]*\.md$/.test(file))) {
    throw new ProvisionFailure('preflight', progress);
  }
  const remote = await syncRegistry(git,allowed,scope,progress);
  await checked('commit',progress, async () => {
    await git('add','--',...files);
    const staged = (await git('write-tree')).trim();
    if (await checkChanges(git,'HEAD',staged,allowed,scope,progress)) await git('commit','-m',COMMIT_SUBJECT);
  });
  if (!await checked('preflight',progress, () => checkPending(git,remote,allowed,scope,progress))) return;
  await checked('sync',progress, async () => {
    const base = (await git('merge-base','HEAD',remote)).trim();
    if (base === remote) return;
    try { await git('rebase',remote); }
    catch {
      try { await git('rebase','--abort'); } catch {}
      throw new ProvisionFailure('sync',progress);
    }
  });
  const head = await checked('preflight',progress, async () => {
    if (await checkLocal(git,allowed,progress)) throw new ProvisionFailure('preflight',progress,'레지스트리 변경이 남아 있어 푸시를 보류했습니다.');
    return (await git('rev-parse','HEAD')).trim();
  });
  if (!await checked('preflight',progress, () => checkPending(git,remote,allowed,scope,progress,head))) return;
  await checked('push',progress, () => git('push','origin',`${head}:refs/heads/main`));
}

export async function provisionProject({guild,reg,hqRoot,slug,repo,reload=()=>{}},{execFn=exec}={}) {
  const progress = {};
  try { validateProject(slug,repo); }
  catch (error) { throw new ProvisionFailure('preflight', progress, error.message); }
  if (guild.id !== reg.guildId) throw new ProvisionFailure('preflight',progress,'등록된 서버가 아닙니다.');
  const existing = reg.projects.find(project => project.slug === slug && project.repo === repo);
  if (existing?.channelId) progress.channelId = existing.channelId;
  if (existing?.devThreadId) progress.devThreadId = existing.devThreadId;
  const projectFile = `projects/${slug}.md`;
  const files = [CONFIG_FILE,projectFile];
  const scope = {slug,projectFile,projectText:projectText(hqRoot,slug,repo)};
  await syncRegistry(gitRegistry(hqRoot,execFn),new Set(files),scope,progress);
  const current = await checked('preflight',progress, () => loadRegistry(hqRoot));
  if (current.errors.length || ['guildId','ownerId','claudeBotId','hqChannelId'].some(key => current[key] !== reg[key])) {
    throw new ProvisionFailure('preflight',progress,'등록 권한과 #hq 채널을 다시 확인한 뒤 요청해 주세요.');
  }
  await newProject({guild,reg:current,hqRoot,slug,repo,reload,progress});
  await commitRegistry(hqRoot,files,{execFn,scope,progress});
  await checked('registry',progress,reload);
  return progress;
}
