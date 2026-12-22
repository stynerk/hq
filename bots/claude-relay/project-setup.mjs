export async function provisionAndQueueProjectSetup({messageId,request,queue,provision,announce,runSetup,signal}){
  const result=await provision(request);
  await announce(result,request);
  if(signal?.aborted)return;

  const {slug,repo}=request;
  const text=[
    `프로젝트 ${slug}의 채널과 dev 스레드가 등록됐다. 등록 저장소는 ${repo}다.`,
    '등록 저장소를 확인한다. 없는 것이 확인되면 playbooks/decision-rights.md의 새 프로젝트 예외에 따라 해당 저장소를 비공개로 생성한다.',
    'playbooks/new-project.md의 2~5절에 따라 저장소 템플릿, 라벨, setup/agents와 첫 인사 등 남은 설정을 이어서 처리한다.',
    '채널 및 dev 스레드는 등록된 것을 사용한다. 저장소 공개 전환, 삭제, 협업자 추가와 권한 변경은 HJ에게 맡긴다.',
  ].join('\n');
  // Natural-language turns already occupy the original message ID in this queue.
  queue.enqueue('hq',`project-setup:${messageId}`,nextSignal=>runSetup({kind:'chat',lane:'hq',role:'hq-lead',mode:'owner',text},nextSignal));
}
