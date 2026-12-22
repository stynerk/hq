import assert from 'node:assert/strict';
import test from 'node:test';
import {provisionAndQueueProjectSetup} from './project-setup.mjs';
import {LaneQueue} from './runtime.mjs';

const request={slug:'sample-notes',repo:'stynerk/Sample_Notes'};
const links={channelId:'111',devThreadId:'222'};

test('successful natural-language and command registration queue identical setup after the receipt', {timeout:2000}, async()=>{
  async function setupDuringRequest(naturalLanguage){
    const queue=new LaneQueue();
    const events=[];
    const started=Promise.withResolvers();
    const messageId='123';
    const run=signal=>provisionAndQueueProjectSetup({messageId,request,queue,signal,
      provision:async()=>{events.push('registered');return links;},
      announce:async result=>{events.push(result);},
      runSetup:route=>{events.push('setup');started.resolve({route,events});},
    }).catch(started.reject);

    if(naturalLanguage)queue.enqueue('hq',messageId,run);
    else await run();
    return started.promise;
  }

  const natural=await setupDuringRequest(true);
  const command=await setupDuringRequest(false);
  assert.deepEqual(natural,command);
  assert.deepEqual(natural.events,['registered',links,'setup']);
  assert.equal(natural.route.role,'hq-lead');
  assert.match(natural.route.text,/sample-notes.*stynerk\/Sample_Notes/);
  assert.match(natural.route.text,/비공개로 생성/);
  assert.match(natural.route.text,/new-project\.md의 2~5절/);
});

test('a failed registration or an interrupted turn cannot start project setup',async()=>{
  const queue={enqueue:assert.fail};
  const base={messageId:'123',request,queue,runSetup:assert.fail};
  await assert.rejects(provisionAndQueueProjectSetup({...base,
    provision:async()=>{throw new Error('push failed');},announce:assert.fail,
  }),/push failed/);

  const controller=new AbortController();
  await provisionAndQueueProjectSetup({...base,
    provision:async()=>links,announce:async()=>controller.abort(),signal:controller.signal,
  });
});
