import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile, execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {Collection} from 'discord.js';
import {initHQ,newProject,commitRegistry,provisionProject,provisionProjectError} from './provision.mjs';
import {joinFrontmatter,splitFrontmatter,loadRegistry} from '../shared/registry.mjs';
function fixture(){const root=fs.mkdtempSync(path.join(os.tmpdir(),'hq-provision-'));for(const d of ['config','projects','agents'])fs.mkdirSync(path.join(root,d));fs.writeFileSync(path.join(root,'config','discord.md'),joinFrontmatter({guild_id:'guild',owner:{user_id:'owner'},bots:{},channels:{},categories:{}},'\nBody stays.\n'));return root;}
function mockGuild(){let n=0;const cache=new Collection();const guild={id:'guild',channels:{cache,async fetch(id){if(!id)return cache;return cache.get(id)||null;},async create({name,type,parent}){const ch={id:String(++n),name,type,parentId:parent,async setParent(id){this.parentId=id;},threads:{cache:new Collection(),async fetchActive(){return {threads:this.cache.filter(thread=>!thread.archived)};},async fetchArchived(){return {threads:this.cache.filter(thread=>thread.archived),hasMore:false};},async create({name}){const t={id:String(++n),name,parentId:ch.id,type:11};this.cache.set(t.id,t);cache.set(t.id,t);return t;}}};cache.set(ch.id,ch);return ch;}}};return guild;}
test('HQ init provisions only active projects and leaves paused channels and registry untouched',async()=>{
 const root=fixture();try{
  const guild=mockGuild();
  for(const [slug,status,channelId] of [['onemorestep','active',null],['paused-new','paused',null],['paused-existing','paused','existing']]){
   fs.writeFileSync(path.join(root,'projects',slug+'.md'),joinFrontmatter({slug,status,repo:'owner/'+slug,discord:{channel_id:channelId,dev_thread_id:null}},'\nPreserved project.\n'));
  }
  const preserved=['onemorestep','paused-new','paused-existing'].map(slug=>({file:path.join(root,'projects',slug+'.md'),raw:fs.readFileSync(path.join(root,'projects',slug+'.md'),'utf8')}));
  const existing={id:'existing',name:'paused-existing',type:0,parentId:'original',async setParent(){throw new Error('Paused channel must stay in place');}};guild.channels.cache.set(existing.id,existing);
  for(let i=0;i<2;i++)await initHQ({guild,reg:loadRegistry(root),hqRoot:root});
  const reg=loadRegistry(root);const active=reg.projects.find(p=>p.slug==='onemorestep');assert.ok(active.channelId);assert.ok(active.devThreadId);
  assert.equal(reg.discord.project_channels.onemorestep.dev_thread_id,active.devThreadId);
  assert.equal(guild.channels.cache.find(c=>c.name==='paused-new'),undefined);assert.equal(existing.parentId,'original');
  for(const {file,raw} of preserved)assert.equal(fs.readFileSync(file,'utf8'),raw);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('HQ provisioning retry reuses channels and preserves body, never deletes',async()=>{const root=fixture();try{const guild=mockGuild();guild.channels.cache.set('old',{id:'old',name:'old',type:0,async setParent(id){this.parentId=id;}});await initHQ({guild,reg:loadRegistry(root),hqRoot:root});const count=guild.channels.cache.size;await initHQ({guild,reg:loadRegistry(root),hqRoot:root});assert.equal(guild.channels.cache.size,count);assert.ok(guild.channels.cache.has('old'));assert.equal(splitFrontmatter(fs.readFileSync(path.join(root,'config/discord.md'),'utf8')).body,'\nBody stays.\n');}finally{fs.rmSync(root,{recursive:true});}});
test('new project retry reuses channel and dev thread',async()=>{const root=fixture();try{const guild=mockGuild();await initHQ({guild,reg:loadRegistry(root),hqRoot:root});const create=()=>newProject({guild,reg:loadRegistry(root),hqRoot:root,slug:'test-app',repo:'owner/test'});const first=await create();const count=guild.channels.cache.size;assert.deepEqual(await create(),first);assert.equal(guild.channels.cache.size,count);const reg=loadRegistry(root);assert.equal(reg.projects[0].repo,'owner/test');assert.equal(reg.discord.project_channels['test-app'].channel_id,first.channelId);assert.deepEqual(splitFrontmatter(fs.readFileSync(path.join(root,'projects/test-app.md'),'utf8')).data.discord,{channel_id:null,dev_thread_id:null});}finally{fs.rmSync(root,{recursive:true});}});
const exec = promisify(execFile);
function git(root,...args) {
  return execFileSync('git',['-C',root,'-c','user.name=Fixture','-c','user.email=fixture@example.test',...args],
    {encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
}

async function gitFixture(t) {
  const root = fixture();
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(),'hq-provision-origin-'));
  t.after(() => {fs.rmSync(root,{recursive:true,force:true});fs.rmSync(sandbox,{recursive:true,force:true});});
  const bare = path.join(sandbox,'origin.git');
  const peer = path.join(sandbox,'other');
  const guild = mockGuild();
  await initHQ({guild,reg:loadRegistry(root),hqRoot:root});
  git(sandbox,'init','--bare','-b','main',bare);
  git(root,'init','-b','main');
  git(root,'config','user.name','Fixture');
  git(root,'config','user.email','fixture@example.test');
  git(root,'add','.');
  git(root,'commit','-m','Fixture');
  git(root,'remote','add','origin',bare);
  git(root,'push','origin','main');
  git(sandbox,'clone',bare,peer);
  const options = () => ({guild,reg:loadRegistry(root),hqRoot:root,slug:'test-app',repo:'owner/test'});
  return {root,bare,peer,guild,options};
}

function publishOther(peer,name) {
  fs.writeFileSync(path.join(peer,name),'other update');
  git(peer,'add',name);
  git(peer,'commit','-m','Other update');
  git(peer,'push','origin','main');
  return git(peer,'rev-parse','HEAD');
}

test('provision publishes only the registry after synchronizing remote main and preserves existing values', async t => {
  const {root,bare,peer,guild,options} = await gitFixture(t);
  const upstream = publishOther(peer,'other.md');
  const first = await provisionProject(options());
  assert.ok(first.channelId);
  assert.ok(first.devThreadId);
  assert.equal(git(bare,'rev-parse','HEAD^'),upstream);
  const head = git(bare,'rev-parse','HEAD');
  assert.deepEqual(git(bare,'show','--format=','--name-only','HEAD').split('\n').sort(),['config/discord.md','projects/test-app.md']);
  assert.equal(fs.readFileSync(path.join(root,'other.md'),'utf8'),'other update');
  const count = guild.channels.cache.size;
  assert.deepEqual(await provisionProject(options()),first);
  assert.equal(guild.channels.cache.size,count);
  assert.equal(git(bare,'rev-parse','HEAD'),head);
});

test('retry pushes an existing registry-only commit after origin advances and reuses Discord IDs', async t => {
  const {root,bare,peer,guild,options} = await gitFixture(t);
  await assert.rejects(provisionProject(options(),{execFn:(cmd,args,opts) => {
    if (args.includes('push')) throw new Error('synthetic private network diagnostic');
    return exec(cmd,args,opts);
  }}), error => {
    assert.equal(error.stage,'push');
    const report = provisionProjectError(error,'1234');
    assert.match(report,/원격 main/);
    assert.match(report,new RegExp(`https://discord.com/channels/1234/${error.channelId}\\b`));
    assert.match(report,new RegExp(`https://discord.com/channels/1234/${error.devThreadId}\\b`));
    assert.doesNotMatch(report,/synthetic|diagnostic/);
    return true;
  });
  const count = guild.channels.cache.size;
  const upstream = publishOther(peer,'concurrent.md');
  const result = await provisionProject(options());
  assert.equal(git(bare,'rev-parse','HEAD^'),upstream);
  assert.equal(guild.channels.cache.size,count);
  assert.equal(loadRegistry(root).projects[0].devThreadId,result.devThreadId);
});

test('registry commit refuses wrong branch, unrelated changes and inherited commits even with the generated subject', async t => {
  const {root,bare,guild,options} = await gitFixture(t);
  const head = git(bare,'rev-parse','HEAD');
  const count = guild.channels.cache.size;
  git(root,'checkout','-b','other-topic');
  await assert.rejects(provisionProject(options()),/main/);
  git(root,'checkout','main');
  fs.writeFileSync(path.join(root,'foreign.md'),'foreign');
  await assert.rejects(provisionProject(options()),/관련 없는/);
  git(root,'add','foreign.md');
  git(root,'commit','-m','Configure Discord project registry');
  await assert.rejects(provisionProject(options()),/관련 없는/);
  assert.equal(git(bare,'rev-parse','HEAD'),head);
  assert.equal(guild.channels.cache.size,count);
});

test('HQ init may commit a cleanly scoped registry update with the shared Git routine', async t => {
  const {root,bare} = await gitFixture(t);
  const configFile=path.join(root,'config/discord.md');
  const {data,body}=splitFrontmatter(fs.readFileSync(configFile,'utf8'));
  data.categories.projects='1234';
  fs.writeFileSync(configFile,joinFrontmatter(data,body));
  await commitRegistry(root,['config/discord.md']);
  assert.equal(splitFrontmatter(git(bare,'show','HEAD:config/discord.md')).data.categories.projects,'1234');
});

test('retry uses an archived dev thread after an ambiguous create response without creating another', async t => {
  const {guild,options} = await gitFixture(t);
  const create = guild.channels.create.bind(guild.channels);
  guild.channels.create = async params => {
    const channel = await create(params);
    const createDev = channel.threads.create.bind(channel.threads);
    channel.threads.create = async threadOptions => {
      const thread = await createDev(threadOptions);
      thread.archived=true;
      throw new Error('synthetic lost create response');
    };
    return channel;
  };
  await assert.rejects(provisionProject(options()),error=>error.stage==='thread' && !!error.channelId);
  const count = guild.channels.cache.size;
  const result = await provisionProject(options());
  assert.equal(guild.channels.cache.size,count);
  assert.equal(guild.channels.cache.get(result.devThreadId).archived,true);
});

test('retry reuses a created dev thread after the registry checkpoint fails and reports both IDs', async t => {
  const {root,guild,options} = await gitFixture(t);
  const rename = fs.renameSync;
  let failCheckpoint = true;
  t.mock.method(fs,'renameSync',(from,to) => {
    if (failCheckpoint && to === path.join(root,'config/discord.md') && guild.channels.cache.some(ch => ch.name === 'dev')) {
      failCheckpoint = false;
      throw new Error('synthetic registry failure');
    }
    return rename(from,to);
  });
  await assert.rejects(provisionProject(options()),error=>error.stage==='registry' && !!error.channelId && !!error.devThreadId);
  assert.equal(loadRegistry(root).projects[0].devThreadId,null);
  const count = guild.channels.cache.size;
  assert.ok((await provisionProject(options())).devThreadId);
  assert.equal(guild.channels.cache.size,count);
});

test('provision refuses a same-name text channel outside PROJECTS and never moves it', async t => {
  const {guild,options} = await gitFixture(t);
  const channel = await guild.channels.create({name:'test-app',type:0,parent:'other-parent'});
  const count = guild.channels.cache.size;
  await assert.rejects(provisionProject(options()),/다른 카테고리/);
  assert.equal(channel.parentId,'other-parent');
  assert.equal(guild.channels.cache.size,count);
});

test('remote registry authorization changes stop provisioning before Discord mutation', async t => {
  const {peer,guild,options} = await gitFixture(t);
  const original = options();
  const configFile=path.join(peer,'config/discord.md');
  const {data,body}=splitFrontmatter(fs.readFileSync(configFile,'utf8'));
  data.owner.user_id='changed';
  fs.writeFileSync(configFile,joinFrontmatter(data,body));
  git(peer,'add','config/discord.md');
  git(peer,'commit','-m','Change registry authority');
  git(peer,'push','origin','main');
  const channels = guild.channels.cache.size;
  await assert.rejects(provisionProject(original),/등록 권한/);
  assert.equal(guild.channels.cache.size,channels);
});
