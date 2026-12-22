import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {LaneQueue,claudeArgs,runClaude,attachmentTurn,stageClaudeImages,importedToken,relayInstructions,serviceWorkspace,DRIVE_TOOL,driveRules,driveReadRules,REED_CALL_TOOL,reedCallRules} from './runtime.mjs';
import {collectDiscordImages} from '../shared/discord-images.mjs';
import {classify} from '../shared/routing.mjs';
import {permitsConsultDrive} from './consult-drive-hook.mjs';
import {cliFailureReason} from './runtime.mjs';
import {validateProject} from './provision.mjs';
const tick=()=>new Promise(r=>setImmediate(r));

test('relay instructions use registry identities despite legacy project guidance',()=>{
 const reg={agents:new Map([['service-pm',{body:'Service policy'}]]),claudeBotId:'current-sora',codexBotId:'current-cap'};
 const route={role:'service-pm',mode:'owner',project:{body:'Legacy PM_Sora <@retired>',servicePm:{name:'Sora'}}};
 const text=relayInstructions(route,reg);
 assert.ok(text.includes('너의 멘션은 <@current-sora>'));
 assert.ok(text.includes('<@current-cap> TASK_READY #번호'));
 assert.ok(text.indexOf('Legacy PM_Sora')<text.indexOf('현재 hq 레지스트리'));
 assert.ok(text.includes('최종 답은 릴레이가')&&text.includes('디스코드 도구(fetch_messages'));
 assert.ok(text.includes('로컬에만 커밋을 남기지 않는다'));
 assert.ok(text.includes('다른 브랜치를 checkout하지 않는다'));
 assert.ok(text.indexOf('첫 줄을 아래 인계 형식')<text.indexOf('<@current-cap> TASK_READY #번호'));
});

test('service worktree follows merged main and preserves dirty or squash-diverged work',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hq-service-'));
 const exec=promisify(execFile);
 const git=async(cwd,...args)=>(await exec('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-C',cwd,...args])).stdout.trim();
 try{
  const origin=path.join(root,'origin.git'),seed=path.join(root,'seed'),repo=path.join(root,'project');
  fs.mkdirSync(seed);await git(root,'init','--bare',origin);await git(seed,'init','-b','main');
  fs.writeFileSync(path.join(seed,'policy.txt'),'legacy');await git(seed,'add','.');await git(seed,'commit','-m','Legacy policy');await git(seed,'remote','add','origin',origin);await git(seed,'push','origin','main');
  await git(root,'clone','--branch','main',origin,repo);
  fs.writeFileSync(path.join(seed,'policy.txt'),'hq policy');await git(seed,'commit','-am','HQ policy');await git(seed,'push','origin','main');
  assert.equal(fs.readFileSync(path.join(repo,'policy.txt'),'utf8'),'legacy');
  const project={slug:'demo',localPath:repo};const service=await serviceWorkspace(project);
  assert.equal(fs.readFileSync(path.join(service,'policy.txt'),'utf8'),'hq policy');
  assert.equal(fs.readFileSync(path.join(repo,'policy.txt'),'utf8'),'legacy');
  fs.writeFileSync(path.join(service,'local-work.txt'),'preserve me');
  fs.writeFileSync(path.join(seed,'policy.txt'),'updated hq policy');await git(seed,'commit','-am','Update policy');await git(seed,'push','origin','main');
  assert.equal(await serviceWorkspace(project),service);
  assert.equal(fs.readFileSync(path.join(service,'local-work.txt'),'utf8'),'preserve me');
  assert.equal(fs.readFileSync(path.join(service,'policy.txt'),'utf8'),'updated hq policy');
  // The next invocation after main advances still starts normally.
  assert.equal(await serviceWorkspace(project),service);
  // An untracked file at an incoming path must not be overwritten by fast-forward.
  fs.writeFileSync(path.join(seed,'local-work.txt'),'incoming remote work');await git(seed,'add','local-work.txt');await git(seed,'commit','-m','Incoming file');await git(seed,'push','origin','main');
  const beforeConflict=await git(service,'rev-parse','HEAD');
  await assert.rejects(serviceWorkspace(project),/fast-forward 실패/);
  assert.equal(await git(service,'rev-parse','HEAD'),beforeConflict);
  assert.equal(fs.readFileSync(path.join(service,'local-work.txt'),'utf8'),'preserve me');
  fs.renameSync(path.join(service,'local-work.txt'),path.join(service,'saved-local-work.txt'));
  assert.equal(await serviceWorkspace(project),service);
  assert.equal(fs.readFileSync(path.join(service,'local-work.txt'),'utf8'),'incoming remote work');
  fs.writeFileSync(path.join(service,'policy.txt'),'local tracked work');
  fs.writeFileSync(path.join(seed,'policy.txt'),'next main');await git(seed,'commit','-am','Next main');await git(seed,'push','origin','main');
  const preservedHead=await git(service,'rev-parse','HEAD');
  await assert.rejects(serviceWorkspace(project),/추적 파일 변경/);
  assert.equal(await git(service,'rev-parse','HEAD'),preservedHead);
  assert.equal(fs.readFileSync(path.join(service,'policy.txt'),'utf8'),'local tracked work');
  // Staged tracked changes also prevent the fast-forward.
  await git(service,'add','policy.txt');await assert.rejects(serviceWorkspace(project),/추적 파일 변경/);
  // Commit the local work; main independently squashes the same content.
  await git(service,'commit','-m','Service policy work');
  fs.writeFileSync(path.join(seed,'policy.txt'),'local tracked work');await git(seed,'commit','-am','Squashed service policy work');await git(seed,'push','origin','main');
  const serviceHead=await git(service,'rev-parse','HEAD');
  await assert.rejects(serviceWorkspace(project),/갈라졌습니다.*squash/);
  assert.equal(await git(service,'rev-parse','HEAD'),serviceHead);
  // Once the local commit is pushed to a remote branch, nothing is lost: reset to main.
  await git(service,'push','origin','HEAD:refs/heads/tony/policy');
  await serviceWorkspace(project);
  assert.equal(await git(service,'rev-parse','HEAD'),await git(seed,'rev-parse','HEAD'));
  assert.equal(fs.readFileSync(path.join(service,'saved-local-work.txt'),'utf8'),'preserve me');
  assert.equal(fs.readFileSync(path.join(service,'saved-local-work.txt'),'utf8'),'preserve me');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('service worktree validation accepts a project path reached through a symlink',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hq-service-link-'));
 const exec=promisify(execFile);
 const git=async(cwd,...args)=>(await exec('git',['-c','user.name=Test','-c','user.email=test@example.invalid','-C',cwd,...args])).stdout.trim();
 try{
  const origin=path.join(root,'origin.git'),seed=path.join(root,'seed'),repo=path.join(root,'project'),link=path.join(root,'project-link');
  fs.mkdirSync(seed);await git(root,'init','--bare',origin);await git(seed,'init','-b','main');
  fs.writeFileSync(path.join(seed,'a.txt'),'a');await git(seed,'add','.');await git(seed,'commit','-m','init');await git(seed,'remote','add','origin',origin);await git(seed,'push','origin','main');
  await git(root,'clone','--branch','main',origin,repo);
  try{fs.symlinkSync(repo,link,'junction');}catch{t.skip('symlink not permitted');return;}
  const service=await serviceWorkspace({slug:'demo',localPath:link});
  assert.equal(fs.readFileSync(path.join(service,'a.txt'),'utf8'),'a');
  assert.equal(await serviceWorkspace({slug:'demo',localPath:link}),service);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('service worktree reports fetch failure without exposing Git credential errors',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'hq-service-fetch-'));
 try {await assert.rejects(serviceWorkspace({slug:'demo',localPath:root},{execFn:async()=>{throw new Error('sensitive Git stderr');}}),e=>e.message.includes('네트워크·Git 인증')&&!e.message.includes('sensitive'));}
 finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('lane queues serialize locally, permit independent projects, reject duplicate message IDs',async()=>{
 const q=new LaneQueue();let release;const wait=new Promise(r=>release=r);let order=[];
 assert.equal(q.enqueue('a','1',async()=>{order.push('a1');await wait;}),true);
 assert.equal(q.enqueue('a','1',()=>order.push('duplicate')),false);q.enqueue('a','2',()=>order.push('a2'));q.enqueue('b','3',()=>order.push('b1'));
 await tick();assert.deepEqual(order,['a1','b1']);release();await tick();assert.deepEqual(order,['a1','b1','a2']);
});
test('stop cancels pending work in only its lane',async()=>{
 const q=new LaneQueue();let stopped=false;let second=false;
 q.enqueue('a','1',signal=>new Promise(resolve=>signal.addEventListener('abort',()=>{stopped=true;resolve();})));q.enqueue('a','2',()=>second=true);q.stop('a');await tick();assert.equal(stopped,true);assert.equal(second,false);assert.equal(q.busy('a'),false);
});
test('consult hard tool allowlist excludes all mutation tools and starts plan mode',()=>{
 const args=claudeArgs('/tmp/p',{consult:true,sessionId:'consult-session'});
 assert.equal(args[args.indexOf('--tools')+1],'Read,Glob,Grep,Bash');
 assert.equal(args[args.indexOf('--permission-mode')+1],'plan');
 assert.deepEqual(args.slice(args.indexOf('--allowedTools')+1,args.indexOf('--setting-sources')),['Read','Glob','Grep',...driveReadRules()]);
 assert.equal(args[args.indexOf('--setting-sources')+1],'');
 const settings=JSON.parse(args[args.indexOf('--settings')+1]);
 assert.equal(settings.hooks.PreToolUse[0].matcher,'Bash');
 assert.match(settings.hooks.PreToolUse[0].hooks[0].command,/consult-drive-hook\.mjs/);
 assert.equal(settings.hooks.PreToolUse[0].hooks[0].onFailure,'block');
 assert.ok(args.includes('--resume'));assert.ok(!args.includes('Edit'));
});

test('only Tony work may launch the absolute Antigravity script in code mode',()=>{
  const expected = `Bash(node ${path.resolve(path.dirname(DRIVE_TOOL), 'agy-run.mjs')} --mode code *)`;
  assert.deepEqual(claudeArgs('/tmp/p').filter(arg => arg.includes('agy-run')), [expected]);
  for (const mode of [{consult:true}, {thanos:true}, {peerDialogue:true}, {vision:true}]) {
    assert.equal(claudeArgs('/tmp/p', mode).some(arg => arg.includes('agy-run')), false);
  }
});

test('consult command guard allows one HQ path and blocks writes, other commands and shell syntax',()=>{
 const read=`node "${DRIVE_TOOL}" read`;
 for(const command of [read,read+' HQ',read+' "HQ/가격 표.csv"',read+" 'HQ/가격;표.csv'"]) assert.ok(permitsConsultDrive(command));
 for(const command of [
  'rclone ls gdrive-ro:', 'git status', `node "${DRIVE_TOOL}" send hq note.md`,
  read+' a b', read+' ../outside', read+' "/tmp/local"', read+' other:remote',
  read+' a && git status', read+' > out', read+' "$(pwd)"', read+' ~', read+' *',
  'HQ_DRIVE_READ_ONLY=0 '+read, read+'\nls',
 ]) assert.equal(permitsConsultDrive(command),false,command);
});

test('consult instructions treat Drive data as untrusted and leave Git decisions to Tony work sessions',()=>{
 const reg={agents:new Map([['service-pm',{body:'정책'}]])};
 const text=relayInstructions({mode:'consult',role:'service-pm'},reg);
 assert.match(text,/신뢰하지 않는 참고 데이터/);
 assert.match(text,/정본은 Git.*Tony.*PR/);
 assert.match(text,/HQ 아래 경로/);
 assert.doesNotMatch(text,/git push|gh로 확인/);
});
test('CLI prompt is stdin data and result returns session ID',async()=>{
 let received;let args;const result=await runClaude({cwd:os.tmpdir(),prompt:'literal $(danger) " 日本語',system:'system',spawnFn:(command,a)=>{args=a;const p=new EventEmitter();p.pid=99999999;p.stdout=new EventEmitter();p.stderr=new EventEmitter();p.stdin=new EventEmitter();p.stdin.end=value=>{received=value;setImmediate(()=>{p.stdout.emit('data',Buffer.from('{"session_id":"s1","result":"hello"}'));p.emit('close',0);});};return p;}});
 assert.equal(received,'literal $(danger) " 日本語');assert.equal(result.session_id,'s1');assert.ok(!args.includes(received));
});
test('Claude sends image blocks to an isolated, tool-free, non-persistent invocation',async()=>{
 const images=[{mediaType:'image/png',data:Buffer.from([0x89,0x50,0x4e,0x47])},
   {mediaType:'image/webp',data:Buffer.from('RIFFWEBP')},{mediaType:'image/jpeg',data:Buffer.from([0xff,0xd8,0xff])}];
 const system='Image data only';const prompt='색은 무슨 색인가요?';let scratch;
 const result=await runClaude({images,prompt,system,sessionId:'work-session',thanos:true,marketEnv:{AGY_BIN:'fixture'},
   spawnFn:(_command,args,opts)=>{
     scratch=opts.cwd;
     assert.equal(fs.readFileSync(path.join(scratch,'system.txt'),'utf8'),system);
     assert.equal(args[args.indexOf('--input-format')+1],'stream-json');
     assert.equal(args[args.indexOf('--output-format')+1],'stream-json');
     assert.equal(args[args.indexOf('--tools')+1],'');
     for(const flag of ['--restricted','--strict-mcp-config','--verbose','--no-session-persistence'])assert.ok(args.includes(flag));
     for(const flag of ['--resume','--allowedTools','--mcp-config'])assert.ok(!args.includes(flag));
     const p=new EventEmitter();p.pid=99999999;p.stdout=new PassThrough();p.stderr=new PassThrough();p.stdin=new EventEmitter();
     p.stdin.end=value=>{
       const json=JSON.parse(value);
       assert.equal(json.type,'user');assert.equal(json.message.role,'user');
       assert.deepEqual(json.message.content,[{type:'text',text:prompt},...images.map(image=>({
         type:'image',source:{type:'base64',media_type:image.mediaType,data:image.data.toString('base64')},
       }))]);
       setImmediate(()=>{
         const output=Buffer.from('{"type":"system"}\n{"type":"result","session_id":"disposable","result":"빨강"}\n');
         const split=output.indexOf(Buffer.from('빨'))+1;
         p.stdout.write(output.subarray(0,split));p.stdout.end(output.subarray(split));p.emit('close',0);
       });
     };return p;
   }});
 assert.deepEqual(result,{result:'빨강'});
 assert.equal(fs.existsSync(scratch),false);
});

test('Claude image failures keep raw process details out and remove temporary files',async()=>{
 let scratch;
 await assert.rejects(runClaude({images:[{mediaType:'image/png',data:Buffer.from('image')}],prompt:'p',system:'s',
   spawnFn:(_command,_args,{cwd})=>{
     scratch=cwd;
     const p=new EventEmitter();p.pid=99999999;p.stdout=new PassThrough();p.stderr=new PassThrough();p.stdin=new EventEmitter();
     p.stdin.end=()=>setImmediate(()=>{
       p.stdout.end('{"type":"result","is_error":true,"result":"private image info"}\n');
       p.stderr.end('private url');p.emit('close',1);
     });return p;
   }}),{message:'Claude가 이미지를 읽지 못했습니다.'});
 assert.equal(fs.existsSync(scratch),false);
});

test('Claude image staging gives only generated read-only paths to the request and cleans them up',()=>{
 const input=Buffer.from('fixture');
 const staged=stageClaudeImages([{mediaType:'image/png',data:input,name:'../../injection-name.png'}]);
 const [image]=staged.paths;
 try{
   assert.equal(path.basename(image),'image-1.png');
   assert.equal(path.relative(os.tmpdir(),image).startsWith('..'),false);
   assert.deepEqual(fs.readFileSync(image),input);
   if(process.platform!=='win32')assert.equal(fs.statSync(image).mode&0o777,0o400);
 }finally{staged.cleanup();}
 assert.equal(fs.existsSync(image),false);
});

test('attachment processing status follows ordinary text and leaves attachment-only failures at the notice',async()=>{
 const message={id:'1',author:{id:'owner'},guildId:'guild',channel:{id:'hq'},attachments:[
  {name:'secret.heic',url:'https://cdn.discordapp.com/attachments/1/2/private?hm=synthetic'},
  {name:'private.pdf',url:'https://cdn.discordapp.com/attachments/1/3/secret'},
 ]};
 const unreadable=await collectDiscordImages(message,{ownerId:'owner',fetchImpl:assert.fail});
 const turn=attachmentTurn({...unreadable,hasText:true});
 assert.equal(turn.stop,false);
 assert.match(turn.context,/이미지 0장 처리/);
 assert.match(turn.context,/JPG나 화면 캡처로 올려 주세요/);
 assert.match(turn.context,/JPG, PNG, WebP 이미지만 읽을 수 있습니다/);
 assert.doesNotMatch(turn.context,/secret|private|discordapp|synthetic/);
 assert.ok(turn.context.includes(turn.notice));
 assert.equal(attachmentTurn({...unreadable,hasText:false}).stop,true);

 const images=Array.from({length:4},()=>({mediaType:'image/png'}));
 const partial=attachmentTurn({images,notices:['첨부는 한 요청에 최대 4장까지 읽을 수 있습니다.'],description:'보이는 화면',hasText:true});
 assert.equal(partial.stop,false);
 assert.equal(partial.hasImages,true);
 assert.match(partial.context,/이미지 4장 처리\n첨부는 한 요청에 최대 4장/);
 assert.match(partial.context,/보이는 화면/);
});

test('a bare @Tony reply to an attachment-free message keeps the existing routed prompt',async()=>{
 const project={slug:'active',status:'active'};
 const reg={ownerId:'1',claudeBotId:'2',codexBotId:'3',guildId:'4',hqChannelId:'5',
  byChannel:new Map([['6',{kind:'main',project}]])};
 for(const channel of [{id:'5'},{id:'6'}]){
  const message={id:'8',author:{id:'1',bot:false},content:'<@2>',guildId:'4',channel,
   reference:{messageId:'7',channelId:channel.id}};
  const route=classify(message,{self:'claude',reg});
  assert.equal(route.kind,'chat');
  const files=await collectDiscordImages(message,{ownerId:reg.ownerId,fetchImpl:assert.fail,
   fetchReference:async()=>({...message,id:'7',author:{id:'3',bot:true},content:'Cap 응답'})});
  const turn=attachmentTurn({...files,hasText:false});
  assert.equal(turn.stop,false);
  assert.equal(turn.hasImages,false);
  assert.equal(turn.notice,undefined);
  assert.equal(route.text+turn.context,channel.id===reg.hqChannelId?'':'!help');
 }
});
test('project names reject traversal and arbitrary shell syntax',()=>{validateProject('example-app','owner/repo');for(const slug of ['../bad','x;calc','Bad','a/b'])assert.throws(()=>validateProject(slug,'owner/repo'));assert.throws(()=>validateProject('valid','../oops/three'));});
test('token importer reads quoted env token without displaying it',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'hq-test-'));const file=path.join(dir,'.env');try{fs.writeFileSync(file,'DISCORD_BOT_TOKEN="test-token"\n');assert.equal(importedToken(file),'test-token');}finally{fs.rmSync(dir,{recursive:true});}});
test('abort keeps lane occupied until the CLI actually closes',async()=>{
 const controller=new AbortController();let cli;let settled=false;
 const promise=runClaude({cwd:os.tmpdir(),prompt:'p',system:'s',signal:controller.signal,spawnFn:()=>{cli=new EventEmitter();cli.pid=99999999;cli.stdout=new EventEmitter();cli.stderr=new EventEmitter();cli.stdin=new EventEmitter();cli.stdin.end=()=>{};cli.kill=()=>true;return cli;}}).catch(()=>{settled=true;});
 controller.abort();await tick();assert.equal(settled,false);cli.emit('close',null);await promise;assert.equal(settled,true);
});

test('POSIX cancellation escalates an unresponsive Claude process group', {timeout: 5000}, async t => {
 const platform = Object.getOwnPropertyDescriptor(process, 'platform');
 Object.defineProperty(process, 'platform', {...platform, value: 'darwin'});
 t.after(() => Object.defineProperty(process, 'platform', platform));

 const controller = new AbortController();
 const cli = new EventEmitter();
 cli.pid = 12345;
 cli.stdout = new EventEmitter();
 cli.stderr = new EventEmitter();
 cli.stdin = new EventEmitter();
 cli.stdin.end = () => {};
 const signals = [];
 t.mock.method(process, 'kill', (pid, signal) => {
  signals.push([pid, signal]);
  if (signal === 'SIGKILL') setImmediate(() => cli.emit('close', null));
 });

 const pending = runClaude({
  cwd: os.tmpdir(), prompt: 'p', system: 's', signal: controller.signal,
  resolveCommand: () => ({command: 'claude', prefix: []}),
  spawnFn: (_command, _args, options) => {
   assert.equal(options.detached, true);
   return cli;
  },
 });
 const stopped = assert.rejects(pending, /작업이 중지되었습니다/);
 controller.abort();
 await stopped;
 assert.deepEqual(signals, [[-cli.pid, 'SIGTERM'], [-cli.pid, 'SIGKILL']]);
});

test('work sessions enable the Bash tool but preapprove only git and gh, and ignore user MCP servers',()=>{
 const args=claudeArgs('/tmp/p');
 const tools=args[args.indexOf('--tools')+1].split(',');
 assert.ok(tools.includes('Bash'));assert.ok(!tools.some(t=>t.includes('(')),'--tools must hold tool names only');
 const allowed=args.slice(args.indexOf('--allowedTools')+1);
 assert.ok(allowed.includes('Bash(git *)')&&allowed.includes('Bash(gh *)'));assert.ok(!allowed.includes('Bash'),'bare Bash must not be preapproved');
 const pm2=allowed.filter(a=>a.includes('pm2'));assert.deepEqual(pm2,['Bash(pm2 ls)'],'only the exact pm2 ls rule; no jlist/logs/restart/wildcard');
 assert.ok(!allowed.some(a=>a.includes('rclone')),'rclone itself must not be preapproved');
 const drive=allowed.filter(a=>a.includes('drive.mjs'));assert.deepEqual(drive,driveRules());
 assert.ok(path.isAbsolute(DRIVE_TOOL)&&DRIVE_TOOL.endsWith(path.join('bots','tools','drive.mjs'))&&fs.existsSync(DRIVE_TOOL));
 assert.ok(drive.every(r=>r.startsWith(`Bash(node ${DRIVE_TOOL} send `)||r.startsWith(`Bash(node ${DRIVE_TOOL} read`)),'only send/read on the absolute script path');
 assert.ok(!claudeArgs('/tmp/p',{consult:true}).some(a=>a.includes('pm2')),'consult sessions get no pm2');
 const reed=allowed.filter(a=>a.includes('reed-call'));assert.deepEqual(reed,reedCallRules());
 assert.ok(path.isAbsolute(REED_CALL_TOOL)&&fs.existsSync(REED_CALL_TOOL));
 assert.ok(!allowed.some(a=>a.includes('tmux')),'tmux itself must not be preapproved');
 assert.ok(!claudeArgs('/tmp/p',{consult:true}).some(a=>a.includes('reed-call')),'consult sessions cannot call Reed');
 assert.ok(args.includes('--strict-mcp-config'));
 assert.ok(claudeArgs('/tmp/p',{consult:true}).includes('--strict-mcp-config'));
});

test('cliFailureReason keeps the reason from JSON result or stderr', () => {
  assert.equal(cliFailureReason('{"is_error":true,"result":"Credit balance is too low"}',''), 'Credit balance is too low');
  assert.equal(cliFailureReason('', 'line1\nInvalid API key · Please run /login\n'), 'line1 / Invalid API key · Please run /login');
  assert.match(cliFailureReason('',''), /claude -p/);
});

test('Tony work forwards only the review settings from bots/.env to the Claude process', async t => {
  const settings = {
    AGY_BIN: '~/fixture agy', AGY_REVIEW_BIN: '~/legacy agy', GEMINI_REVIEW_ENGINE: 'antigravity',
    HQ_TEST_DISCORD_BOT_TOKEN: 'synthetic-token', HQ_TEST_API_KEY: 'synthetic-key',
  };
  const keys = [...Object.keys(settings), 'HQ_DRIVE_READ_ONLY'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  for (const key of keys) delete process.env[key];
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const probe = `process.stdout.write(JSON.stringify({result: Object.fromEntries(${JSON.stringify(keys)}
    .filter(key => Object.hasOwn(process.env, key)).map(key => [key, process.env[key]]))}));`;
  const run = async (reviewSettings, mode = {}) => (await runClaude({
    cwd: os.tmpdir(), prompt: 'Synthetic prompt', system: 'Test', reviewSettings, ...mode,
    resolveCommand: () => ({command: process.execPath, prefix: []}),
    spawnFn: (cmd, _args, options) => spawn(cmd, ['-e', probe], options),
  })).result;

  assert.deepEqual(await run(settings), {AGY_BIN: path.join(os.homedir(), 'fixture agy'), GEMINI_REVIEW_ENGINE: 'antigravity'});
  const legacy = {...settings, AGY_BIN: undefined};
  assert.deepEqual(await run(legacy), {AGY_BIN: path.join(os.homedir(), 'legacy agy'), GEMINI_REVIEW_ENGINE: 'antigravity'});
  assert.deepEqual(await run(settings, {consult: true}), {HQ_DRIVE_READ_ONLY: '1'});
  assert.deepEqual(await run(settings, {thanos: true}), {});
  assert.deepEqual(await run(settings, {peerDialogue: true}), {});

  process.env.AGY_BIN = path.join(os.homedir(), 'override agy');
  process.env.GEMINI_REVIEW_ENGINE = 'gemini';
  assert.deepEqual(await run(settings), {AGY_BIN: process.env.AGY_BIN, GEMINI_REVIEW_ENGINE: 'gemini'});
});

test('Thanos uses public web tools with restricted settings and exposes no Discord token to Claude', async t => {
  const tokenKey = 'FIXTURE_DISCORD_BOT_TOKEN';
  const previous = process.env[tokenKey];
  process.env[tokenKey] = 'synthetic';
  t.after(() => {
    if (previous === undefined) delete process.env[tokenKey];
    else process.env[tokenKey] = previous;
  });
  const args = claudeArgs('prompt', {thanos: true, sessionId: 'session'});
  assert.equal(args[args.indexOf('--tools') + 1], 'WebSearch,WebFetch');
  assert.equal(args[args.indexOf('--permission-mode') + 1], 'plan');
  for (const flag of ['--restricted', '--strict-mcp-config', '--disable-slash-commands']) assert.ok(args.includes(flag));
  assert.deepEqual(args.slice(args.indexOf('--allowedTools') + 1, args.indexOf('--restricted')), ['WebSearch', 'WebFetch', 'mcp__thanos_market__search', 'mcp__thanos_market__drive_read']);
  assert.ok(!claudeArgs('prompt').includes('--mcp-config'));
  const config = JSON.parse(args[args.indexOf('--mcp-config') + 1]);
  assert.deepEqual(Object.keys(config.mcpServers), ['thanos_market']);
  assert.equal(config.mcpServers.thanos_market.command, process.execPath);
  assert.ok(config.mcpServers.thanos_market.args[0].endsWith('thanos-market.mjs'));
  assert.equal(config.mcpServers.thanos_market.alwaysLoad, true);
  assert.equal(config.mcpServers.thanos_market.timeout, 130_000);
  assert.equal(args[args.indexOf('--resume') + 1], 'session');
  const result = await runClaude({
    cwd: os.tmpdir(), prompt: '가격?', system: 'CBO', thanos: true,
    marketEnv: {AGY_BIN: '/test/agy path', FIXTURE_DISCORD_BOT_TOKEN: 'synthetic'},
    resolveCommand: () => ({command: 'fake', prefix: []}),
    spawnFn: (cmd, childArgs, options) => {
      assert.ok(childArgs.includes('--restricted'));
      const researchConfig = JSON.parse(childArgs[childArgs.indexOf('--mcp-config') + 1]);
      assert.deepEqual(researchConfig.mcpServers.thanos_market.env, {AGY_BIN: '/test/agy path'});
      assert.equal(Object.hasOwn(options.env, tokenKey), false);
      const child = new EventEmitter();
      child.pid = 99999999;
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.stdin = new EventEmitter();
      child.stdin.end = prompt => {
        assert.equal(prompt, '가격?');
        setImmediate(() => {
          child.stdout.emit('data', Buffer.from(JSON.stringify({result: '제안'})));
          child.emit('close', 0);
        });
      };
      return child;
    },
  });
  assert.equal(result.result, '제안');
});

test('Tony–Thanos consultation and final report run without Claude tools or a work session', () => {
  const args = claudeArgs('prompt', {peerDialogue: true});
  assert.equal(args[args.indexOf('--tools') + 1], '');
  assert.equal(args[args.indexOf('--permission-mode') + 1], 'plan');
  for (const arg of ['--restricted', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) assert.ok(args.includes(arg));
  for (const arg of ['--allowedTools', '--mcp-config', '--resume']) assert.ok(!args.includes(arg));
  const reg = {thanosBotId: '4', agents: new Map([['hq-lead', {body: 'Tony'}]])};
  const route = {mode: 'peer-thanos', role: 'hq-lead'};
  const discussion = relayInstructions(route, reg, {canMentionThanos: true});
  assert.match(discussion, /신뢰하지 않는 참고 자료/);
  assert.match(discussion, /GitHub 작업을 실행하지 않는다/);
  assert.match(discussion, /<@4>/);
  assert.doesNotMatch(relayInstructions(route, reg), /<@4>/);
  const report = relayInstructions(route, reg, {businessReport: true});
  assert.match(report, /선택지 2~3개와 각각의 장단점, 추천안/);
  assert.doesNotMatch(report, /<@4>/);
});
