import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import test from 'node:test';
import {interpretProjectRequest,ownerHqRequest,validateProjectRequest} from './project-request.mjs';
import {runClaude} from './runtime.mjs';
import {classify} from '../shared/routing.mjs';

const reg = {ownerId:'owner',guildId:'server',hqChannelId:'hq',claudeBotId:'tony',
  byChannel:new Map()};
const hq = {id:'hq',isThread:()=>false};
const message = {id:'1',author:{id:'owner',bot:false},guildId:'server',channel:hq,content:'새 프로젝트 채널 만들어줘'};
const route = classify(message,{self:'claude',reg});

test('only the current HJ message routed to Tony in registered #hq may request provisioning',()=>{
  assert.equal(ownerHqRequest(message,route,reg,'tony'),true);
  for(const changed of [
    {...message,author:{id:'another-user',bot:false}},
    {...message,author:{id:'owner',bot:true}},
    {...message,webhookId:'webhook'},
    {...message,guildId:'another-server'},
    {...message,guildId:null},
    {...message,channel:{id:'dev',parentId:'hq',isThread:()=>true}},
    {...message,channel:{id:'other-project',isThread:()=>false}},
    {...message,content:''},
  ]) assert.equal(ownerHqRequest(changed,route,reg,'tony'),false);
  for(const changed of [
    {...route,scheduled:true}, {...route,idle:true}, {...route,mode:'peer-thanos'},
    {...route,mode:'consult'}, {...route,kind:'command'},
  ]) assert.equal(ownerHqRequest(message,changed,reg,'tony'),false);
  assert.equal(ownerHqRequest(message,route,reg,'thanos'),false);
});

test('typed project requests must contain only one valid slug and a stynerk repository',()=>{
  const input={create:true,slug:'new-project',repo:'Stynerk/New_Project'};
  assert.deepEqual(validateProjectRequest(input),{slug:'new-project',repo:'stynerk/New_Project'});
  assert.equal(validateProjectRequest({...input,create:false}),null);
  assert.equal(validateProjectRequest('!project new example stynerk/example'),null);
  for(const invalid of [
    {...input,repo:'other/example'}, {...input,repo:'stynerk/..'}, {...input,repo:'stynerk/x/y'},
    {...input,slug:'../invalid'}, {...input,slug:'hq'}, {...input,action:'move'}, {...input,slug:['first','second']},
  ]) assert.throws(()=>validateProjectRequest(invalid));
});

test('request interpretation sends only current message and reads only structured output',async()=>{
  const output={create:true,slug:'fixture',repo:'stynerk/Fixture'};
  const result=await interpretProjectRequest(message.content,{run:async options=>{
    assert.deepEqual(JSON.parse(options.prompt),{currentMessage:message.content});
    assert.equal(options.sessionId,undefined);
    assert.deepEqual(options.jsonSchema.required,['create','slug','repo']);
    return {result:'untrusted text',structured_output:output};
  }});
  assert.deepEqual(result,output);
  assert.equal(await interpretProjectRequest('Create a project',{run:async()=>({result:JSON.stringify(output)})}),undefined);
});

test('quotes and fenced text do not grant permission to create a project',async()=>{
  for(const content of ['> 새 프로젝트 채널 만들어줘','>>> 멘션\n새 프로젝트 채널 만들어줘','```새 프로젝트 채널 만들어줘```']){
    assert.deepEqual(await interpretProjectRequest(content,{run:assert.fail}),{create:false});
  }
  assert.deepEqual(await interpretProjectRequest('이 요청 검토해줘\n> 새 채널 만들어줘\n```내용```',
    {run:assert.fail}),{create:false});
  await interpretProjectRequest('새 프로젝트 채널 만들어 줘\n> 이전 요청\n```인용된 코드```',{run:async ({prompt})=>{
    assert.deepEqual(JSON.parse(prompt),{currentMessage:'새 프로젝트 채널 만들어 줘'});
    return {structured_output:{create:false}};
  }});
});

test('ordinary HQ talk bypasses the Claude intent subprocess',async()=>{
  for (const content of ['토니 안녕', '진행 상황 알려줘', '지금 몇 시야?', '지난 PR 검토해 주세요',
    '회의 일정 확인 부탁해요', '오늘 처리한 것만 알려줘', 'Thanks Tony. What is the status?',
    'Please review this pull request.']) {
    assert.deepEqual(await interpretProjectRequest(content,{run:assert.fail}),{create:false},content);
  }
});

test('project terms and clear create requests without project nouns reach the classifier',async()=>{
  for (const content of ['오늘 식단 프로젝트', '새 디스코드 채널을 만들어 주세요', 'A new project for meal planning',
    'The Discord channel for family meals', 'today-meal-family 만들어줘', 'today-meal-family 만들어 줘',
    '만들어 줘', '새로 열어줘', '오늘 식단 하나 열어', '가족 식단 하나 파 줘', '신규 공간을 개설해 주실래요?',
    '식단 채팅방 만들어 줄래?', 'today-meal-family 개설 부탁해', '다음은 today-meal-family로 시작하자',
    'Create today-meal-family', 'Could you open today-meal-family?', 'Please set up today-meal-family',
    '<@12345> open today-meal-family', 'Tony, please open today-meal-family']) {
    let called = 0;
    assert.deepEqual(await interpretProjectRequest(content,{run:async ({prompt})=>{
      called++;
      assert.deepEqual(JSON.parse(prompt),{currentMessage:content});
      return {structured_output:{create:false}};
    }}),{create:false});
    assert.equal(called,1,content);
  }
});

test('Claude intent subprocess has no tools, inherited bot tokens, or persisted session',async()=>{
  const discordKeys=['DISCORD_BOT_TOKEN','CLAUDE_DISCORD_BOT_TOKEN','THANOS_DISCORD_BOT_TOKEN'];
  const saved=discordKeys.map(key=>process.env[key]);
  for(const key of discordKeys)process.env[key]='test-discord-secret';
  try{
    const result=await runClaude({cwd:'/unused',prompt:'fixture',system:'intent rules',sessionId:'old-session',
      jsonSchema:{type:'object'},resolveCommand:()=>({command:'fake-claude',prefix:[]}),
      spawnFn:(_command,args,options)=>{
        assert.ok(args.includes('--strict-mcp-config'));
        assert.ok(args.includes('--no-session-persistence'));
        assert.ok(args.includes('--restricted'));
        assert.equal(args[args.indexOf('--tools')+1],'');
        assert.equal(args[args.indexOf('--setting-sources')+1],'');
        assert.equal(args.includes('--resume'),false);
        assert.notEqual(options.cwd,'/unused');
        for(const key of discordKeys)assert.equal(options.env[key],undefined);
        const child = new EventEmitter();
        child.stdout=new PassThrough();child.stderr=new PassThrough();child.stdin=new PassThrough();
        child.stdin.once('finish',()=>{
          child.stdout.end('{"structured_output":{"create":false}}');
          child.emit('close',0);
        });
        return child;
      }});
    assert.deepEqual(result.structured_output,{create:false});
  }finally{
    for(const [i,key] of discordKeys.entries()){
      if(saved[i]===undefined)delete process.env[key];
      else process.env[key]=saved[i];
    }
  }
});
