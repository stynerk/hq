import test from 'node:test';
import assert from 'node:assert/strict';
import {executionContext, trustedAttachmentSource, canRequestApproval, permissionsResponse, outsidePathCommand, canApproveOutsidePath} from './policy.mjs';

function fixture() {
  const project = {slug:'one',localPath:'/workspace/one',body:'Project policy',devPm:{name:'Cap'}};
  const reg = {hqRoot:'/workspace/hq',errors:[],agents:new Map([['dev-pm',{body:'Developer policy'}]]),ownerId:'owner',claudeBotId:'claude',codexBotId:'codex',byChannel:new Map([['dev',{project,kind:'dev'}],['main',{project,kind:'main'}]])};
  const route = {lane:'one',project,role:'dev-pm',mode:'owner',text:'Implement approved task'};
  return {reg,route,project};
}
test('execution context isolates write/read sessions and applies project role',()=>{
  const {reg,route} = fixture();
  const write = executionContext(route,reg), read = executionContext({...route,mode:'consult'},reg);
  assert.equal(write.cwd,'/workspace/one'); assert.equal(write.sandbox,'workspace-write');
  assert.equal(read.sandbox,'read-only'); assert.notEqual(write.sessionScope,read.sessionScope);
  assert.match(write.developerInstructions,/Developer policy/); assert.match(write.developerInstructions,/Project policy/); assert.match(write.developerInstructions,/Cap/);
  const dm = executionContext({role:'hq-reader',lane:'hq',mode:'owner',text:'Status'},reg);
  assert.equal(dm.cwd,'/workspace/hq'); assert.equal(dm.sandbox,'read-only');
});
test('execute includes exact Issue and rejects registry errors',()=>{
  const {reg,route} = fixture();
  assert.match(executionContext({...route,mode:'execute',keyword:{issue:17}},reg).text,/Issue #17/);
  assert.throws(()=>executionContext(route,{...reg,errors:['duplicate channel']}),/레지스트리/);
});

test('developer instructions direct review handoffs to the current relay identity',()=>{
  const {reg,route}=fixture();
  const instructions=executionContext(route,{...reg,claudeBotId:'current-relay',codexBotId:'current-cap'}).developerInstructions;
  assert.ok(instructions.includes('<@current-relay> REVIEW_REQUEST #번호'));
  assert.ok(instructions.includes('너의 멘션은 <@current-cap>'));
  assert.throws(()=>executionContext(route,{...reg,claudeBotId:null}),/봇 ID/);
});
test('read-only and unknown turns cannot request elevated approval',()=>{
  for (const active of [null,{}, {readOnly:true,sandbox:'read-only'},{readOnly:true,sandbox:'workspace-write'},{readOnly:false,sandbox:'read-only'},{readOnly:false,sandbox:'danger-full-access'}]) assert.equal(canRequestApproval(active),false);
  assert.equal(canRequestApproval({readOnly:false,sandbox:'workspace-write'}),true);
});

test('permission requests are granted for the turn only in writable lanes',()=>{
  const req={permissions:{network:{enabled:true}}};
  assert.deepEqual(permissionsResponse({readOnly:false,sandbox:'workspace-write'},req),{permissions:req.permissions,scope:'turn'});
  for (const active of [null,{readOnly:true,sandbox:'read-only'},{readOnly:false,sandbox:'danger-full-access'}]) assert.deepEqual(permissionsResponse(active,req),{permissions:{},scope:'turn'});
  assert.deepEqual(permissionsResponse({readOnly:false,sandbox:'workspace-write'},{}),{permissions:{},scope:'turn'});
  assert.deepEqual(permissionsResponse({readOnly:false,sandbox:'workspace-write',bridgePathPolicy:true},req),{permissions:{},scope:'turn'});
});
test('outside path approval requires the current owner in the original channel and live lane', () => {
  const active = {};
  const lane = {epoch: 2, active};
  const approval = {pathRequest: true, lane, epoch: 2, active, channelId: 'channel', ownerId: 'owner'};
  const click = {userId: 'owner', ownerId: 'owner', channelId: 'channel'};
  assert.equal(canApproveOutsidePath(approval, click), true);
  assert.equal(canApproveOutsidePath(approval, {...click, userId: 'peer'}), false);
  assert.equal(canApproveOutsidePath(approval, {...click, channelId: 'other'}), false);
  lane.epoch++;
  assert.equal(canApproveOutsidePath(approval, click), false);
});
test('explicit outside path command separates one absolute path from the original task', () => {
  assert.deepEqual(outsidePathCommand('!path write /Users/fixture/Other Files\nUpdate the report'), {
    grant: {path: '/Users/fixture/Other Files', access: 'write'}, task: 'Update the report',
  });
  for (const input of ['!path write ~/Desktop\nTask', '!path admin /Desktop\nTask', '!path read /Desktop']) {
    assert.equal(outsidePathCommand(input), null);
  }
  const {reg, route} = fixture();
  const context = executionContext(route, reg, {bridgePathPolicy: true});
  assert.match(context.developerInstructions, /request_outside_work_path.*_to_delete\/.*main/);
});
test('attachment trust is owner-only or executing peer in registered dev thread',()=>{
  const {reg,route}=fixture();
  const owner={author:{id:'owner',bot:false},channel:{id:'main'}};
  const peer={author:{id:'claude',bot:true},channel:{id:'dev'}};
  assert.equal(trustedAttachmentSource(owner,reg,route),true);
  assert.equal(trustedAttachmentSource(peer,reg,{...route,mode:'execute'}),true);
  assert.equal(trustedAttachmentSource(peer,reg,{...route,mode:'consult'}),false);
  assert.equal(trustedAttachmentSource({...peer,channel:{id:'main'}},reg,{...route,mode:'execute'}),false);
  assert.equal(trustedAttachmentSource({...peer,author:{id:'stranger',bot:true}},reg,{...route,mode:'execute'}),false);
});
