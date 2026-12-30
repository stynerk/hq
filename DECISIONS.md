# 확정된 결정 (프로젝트 공통)

HJ가 확정한 운영 결정을 날짜순으로 쌓는다. 프로젝트 고유 결정은 각 프로젝트의 `docs/team/DECISIONS.md`에 있다. 새 결정은 아래에 한 줄씩 추가하고, 뒤집힌 결정은 지우지 않고 "→ 대체: 날짜"를 붙인다.

| 날짜 | 결정 | 근거 |
|---|---|---|
| 2026-11-10 | 검수 요청은 산출물 전문이 아니라 선택지로 올린다. HJ는 읽지 않고 고른다 | Our Adventure 병목 경험 (드라이브 G_누적규칙) |
| 2026-11-10 | HJ의 기본 창구는 PM(서비스PM)이다. PM은 프로젝트 전반을 점검하고, 개발 쪽은 개발 세부를 책임진다 | HJ 지시, 팀 구성 (G_누적규칙) |
| 2026-11-11 | 개발 작업의 원장은 GitHub Issue다 | HJ 지시 (G_누적규칙) |
| 2026-11-11 | PM이 승인한 PR은 HJ 승인 없이 `main`에 병합한다. 배포, 결제, 저장소 공개는 HJ가 한다 | 팀 셋업 (G_누적규칙) |
| 2026-11-12 | ~~봇끼리 디스코드 메시지로 서로를 깨우지 않는다. 인계는 GitHub에서만~~ → 대체: 2026-11-16 | HJ 결정, 절충안 (G_누적규칙) |
| 2026-11-16 | 문서 기록의 정본은 Git이다. 에이전트 운영 문서는 모두 Markdown으로 hq와 각 프로젝트 저장소에 둔다. 드라이브와 팀 로그 시트는 보관용 | HJ 결정 |
| 2026-11-16 | 대표 에이전트(총괄, 서비스PM, 개발PM)가 서브에이전트를 지휘하는 구조로 바꾼다. 프로젝트마다 서비스PM(HJ와 기획·방향)과 개발PM(개발·QA·릴리즈)을 둔다 | HJ 결정 |
| 2026-11-16 | 디스코드 봇은 역할별 둘이다. Claude 릴레이(기존 HJ Company 봇, PC의 claude 로그인)가 총괄과 서비스PM, Codex 브릿지(Codex_bot)가 개발PM. 채널별 프로젝트·페르소나는 hq `projects/`로 정한다 | HJ 결정 |
| 2026-11-16 | 새 프로젝트는 #hq에서 `!project new`로 연다. 봇에 채널 관리 권한을 준다 | HJ 결정 (추천안) |
| 2026-11-16 | 봇끼리는 dev 스레드에서 대화한다. 작업 실행은 `TASK_READY` 등 키워드와 Issue 번호가 있을 때만. HJ 없이 6번 주고받으면 멈추고 owner-decision으로 | HJ 결정 (추천안), [playbooks/discord.md](playbooks/discord.md) |
| 2026-11-16 | 자율 범위: 저장소 안 편집·테스트·브랜치 커밋·PR은 자동, 병합은 서비스PM 승인 + 개발PM QA 통과. 배포·비용·공개·권한·외부 연락은 HJ | HJ 결정, [playbooks/decision-rights.md](playbooks/decision-rights.md) |
| 2026-11-16 | 병합 규칙은 모든 프로젝트 공통이다. Our Adventure의 "머지는 사용자 승인"(MVP_TICKETS, 10-26)을 대체한다 | HJ 결정 (대응표 C3) |
| 2026-11-16 | 인수인계는 역할별 파일을 세션마다 통째로 새로 쓴다(HANDOFF_SERVICE, HANDOFF_DEV) | HJ 결정 (대응표 C4) |
| 2026-11-16 | 에이전트끼리 같은 체크아웃을 쓰지 않는다. 본 폴더는 `main`, 서비스PM은 문서 작업 트리, 개발 서브에이전트는 Issue별 작업 트리 | HJ 결정 (대응표 C5) |
| 2026-11-16 | HJ 피드백·검수 지표는 Git의 [METRICS.md](METRICS.md)에 기록한다 | HJ 결정 (대응표 D1) |
| 2026-11-16 | ChatGPT 프로젝트 지침에는 Git 저장소 링크만 두고 내용을 복사하지 않는다 | HJ 결정 (대응표 D2) |
| 2026-11-16 | 드라이브 `해커톤 출전팀` 폴더는 그대로 두고 안내 문서 하나만 추가한다 | HJ 결정 (대응표 D3) |
| 2026-11-16 | ~~onemorestep은 해커톤 제출(11-25) 후에 새 구조로 전환한다. Our Adventure를 먼저 전환한다~~ → 대체: 2026-11-16 | HJ 결정 (추천안) |
| 2026-11-16 | onemorestep을 먼저, 지금 전면 전환한다(기획 단계에서 멈춰 있어 위험이 낮다). Our Adventure는 그다음 | HJ 결정 |
| 2026-11-16 | Our Adventure 로컬 폴더는 미커밋 변경을 `backup/` 브랜치에 커밋한 뒤 `main`으로 전환한다 | HJ 승인 |
| 2026-11-16 | 정리 대상 일회성 스크립트·임시 파일은 `_to_delete/`로 옮긴 뒤 바로 삭제해도 된다 | HJ 승인 |
| 2026-11-16 | 디스코드 봇은 Windows 로그인 시 자동 실행하고, 죽으면 자동 재시작한다 | HJ 승인 |
| 2026-11-17 | Claude 쪽 대표는 CPO Tony(#hq 총괄 + 모든 프로젝트 서비스PM), Codex 쪽 대표는 CTO Cap(모든 프로젝트 개발PM). 프로젝트별 PM 이름(소라 등)은 쓰지 않는다 | HJ 결정 |
| 2026-11-17 | Tony·Cap이 합의하면 병합한다. 되돌릴 수 없는 변경, 서비스 정지 위험, 권한·비밀값·결제·공개, hq `bots/` 코드, 결정 권한 문서 변경만 HJ가 병합한다 | HJ 결정 |
| 2026-11-17 | onemorestep 봇 전환 완료. 다음: 전환 기간 절 삭제(onemorestep Issue), 옛 봇 정리, Our Adventure 전환 | HJ 확정 (§5-3 전 항목 통과) |
| 2026-11-17 | Our Adventure 전환: Tony·Cap이 실행(`!project new`, Issue), 상태는 active로 바꾸되 제품 개발은 11-25 뒤 HJ가 재개 결정, 새 채널 #our-adventure(예전 #ouradventure는 ARCHIVE 보존) | HJ 결정 |
| 2026-11-17 | 봇끼리 6회 제한은 Issue 번호별로 센다(협의는 스레드 단위) | HJ 결정 (선택지 1). 코드는 hq PR #9 |
| 2026-11-17 | Our Adventure PC의 `test-tools` 작업 트리는 인증·운영 파일이 있어 그대로 두고 #33을 예외로 닫는다 | HJ 결정 (선택지 1) |
| 2026-11-18 | Cap(Codex)은 사용 한도에 걸리면 등록된 다른 business 계정으로 자동 전환해 한 번 다시 시도한다. 한도 외 오류로는 계정을 바꾸지 않는다 | HJ 결정 (B안). 코드 hq PR #10, 절차 docs/runbooks/codex-account-switch.md |
| 2026-11-18 | 리뷰어(심사위원) 채점은 Gemini CLI로 한다. 개발(Cap)은 Codex 그대로. Gemini 로그인은 HJ가 PC에서 한다 | HJ 결정. 코드 hq PR #11 |
| 2026-11-18 | 리뷰어 Gemini는 무료 등급 API 키와 Flash 모델로 쓴다. 한도·품질이 부족하면 결제 연결 후 Pro로 바꾼다(GEMINI_REVIEW_MODEL) | HJ 결정 |
| 2026-11-18 | hq `bots/` 버그 수정 PR은 총괄이 HJ 허가 없이 병합한다(테스트 통과, 새 기능·권한 확대·보안·결정권 변경 제외) | HJ 결정. playbooks/decision-rights.md |
| 2026-11-18 | Claude 릴레이에 프로젝트별 예약 점검을 넣는다. onemorestep은 매일 10:00·15:00·18:00(KST). **이 건만 예외로** 서비스PM(Tony)이 코드·병합까지 맡고 Cap은 관여하지 않는다(프로젝트 진행 우선). 테스트 실행은 릴레이 세션이 할 수 없어 HJ가 PC에서 명령 두 개로 확인한다 | HJ 지시. hq Issue #15 |
| 2026-11-19 | 예약 점검은 dev 스레드에서 돌려 막힌 작업을 바로 Cap에게 인계한다(A안). HJ 결정이 필요하면 HJ를 멘션한다. onemorestep 점검 시각에 21:00·00:00·03:00·06:00을 더한다(하루 7회) | HJ 결정. 같은 예외로 Tony가 작성 |
| 2026-11-19 | 릴레이: dev 스레드 서비스PM 답의 HJ 멘션 문단을 프로젝트 채널로 옮기고, 예약 점검 시작 때 프로젝트 채널에 한 줄 알린다. 같은 예외로 Tony가 작성, HJ가 PR을 미리 승인 | HJ 결정(a안). hq Issue #20 |
| 2026-11-19 | 릴레이는 서비스PM 실행 때마다 같은 프로젝트의 다른 채널(프로젝트 채널 ↔ dev 스레드)에서 지난번 이후 새로 오간 메시지를 함께 넘긴다. 채널마다 세션이 달라도 맥이 끊기지 않게 한다 | HJ 결정(1번). 같은 예외로 Tony 작성, PR #21에 함께 |
| 2026-11-19 | 모든 프로젝트에 검증 하네스를 쓴다: QA 체크리스트(기획을 검사 가능한 규칙으로), 구현과 다른 세션의 브라우저 E2E, PR 맨 위 검증 결과 | HJ 결정. playbooks/workflow.md 7절, templates/project |
| 2026-11-19 | 테스트의 외부 API 호출은 기록·재생: 처음이거나 정답셋·평가셋·요청이 바뀌면 실제 호출해 기록, 같으면 재생. 쓰기 요청은 항상 모의 응답 | HJ 결정. playbooks/workflow.md 7절 |
| 2026-11-19 | 릴레이 무응답 점검: dev 스레드에 HJ·개발PM 글이 30분 없으면 서비스PM이 점검하고, 할 일이 없으면 조용히 끝낸다(NOOP). 반응이 없으면 60·120분으로 늘리고, 글이 오면 30분으로 되돌린다. 예약 점검은 그대로 | HJ 결정. 같은 예외로 Tony 작성 |
| 2026-11-26 | #hq에서 HJ가 Cap을 멘션하거나 Cap 메시지에 답글을 달면 Cap도 hq 읽기 전용으로 답한다. 기본 응답은 총괄, Cap만 부르면 총괄은 빠진다. 봇끼리는 #hq에서 주고받지 않는다 | HJ 지시, hq PR #28. playbooks/discord.md 2절 |
| 2026-11-26 | Codex 브릿지 계정 홈(모든 business 계정)의 config.toml에 `[sandbox_workspace_write] network_access = true`를 켠다. Cap의 쓰기 레인(dev 스레드)에서 gh·GitHub 조회가 되게 한다. read-only 레인은 그대로 차단. #27 PR은 Tony·Cap 합의로 병합(이 Issue만 bots/ 예외), Mac mini 접속은 HJ | HJ 결정. 계정을 새로 추가하면 같은 설정을 넣는다 |
| 2026-11-26 | Codex 브릿지: 승인 검토는 auto_review 유지. 쓰기 레인의 권한 추가 요청(item/permissions/requestApproval)은 요청한 만큼 그 턴에만 자동 허용, 읽기 전용은 차단 | HJ 결정, hq PR #30 |
| 2026-11-26 | 작업 트리를 새로 만들면 `npm --prefix bots ci`까지 실행한다(`bots/package-lock.json`이 있는 저장소) | HJ 지시. playbooks/workflow.md 5절, hq PR #34 테스트 로드 실패 |
| 2026-11-27 | 구글 드라이브는 산출물 전달용이다. 정본과 에이전트 사이 작업은 Git의 md 그대로(2026-11-16 결정 유지). Git에 커밋된 기획안·테스트 문서·데이터를 드라이브 `HQ/<프로젝트>/`로 한 방향으로 보내고(md→Google 문서, csv→Google 시트), HJ가 올리거나 고친 파일은 Tony가 읽기 전용으로 받아 Git에 반영한다. 에이전트는 rclone을 직접 쓰지 않고 `bots/tools/drive.mjs`만 쓴다 | HJ 결정. MCP·정기 동기화는 쓰지 않음 |
| 2026-11-26 | 대표는 Tony·Cap 유지, 역할은 서비스PM 서브에이전트로 늘린다: Jarvis(researcher, 착수 때 API 지도·경쟁 3개), Thanos(business, 신규), Loki(challenger, 신규), Fury(reviewer, 심사위원 3인), Friday(editor, 신규). Loki·Fury는 Gemini·Antigravity로 실행한다. 개발PM 내부 서브에이전트는 이름 없이 두고 qa는 시연 대본을 테스트로 실행한다 | HJ 결정. LinkedIn 공모전 사례 검토 |
| 2026-11-27 | hq `bots/` PR은 Tony 검토·테스트 통과 뒤 총괄이 병합한다(새 기능 포함). 권한 확대·보안·인증·결정권 변경은 HJ 병합 유지. 운영 반영(pull, pm2 restart)은 HJ | HJ 지시("이제 머지는 네가 해라"), PR #39 |
| 2026-11-27 | Thanos를 서브에이전트에서 세 번째 대표 **CBO/CMO**(Claude 봇)로 올린다. 사업(누가 돈을 내나, 가격, 시장, 단위 경제성)과 마케팅(포지셔닝, 타깃, 고객 획득, 메시지 방향)을 맡고 HJ에게 바로 보고한다. #thanos 채널 하나에서 일하고 프로젝트 채널에서는 @Thanos로 부른다. 권한은 제안까지, 결정·집행은 HJ | HJ 결정(B안). agents/cbo.md, playbooks/decision-rights.md |
| 2026-11-27 | Thanos는 #thanos 채널을 두고, #hq와 프로젝트 채널에서도 @Thanos로 부를 때만 답한다. dev 스레드에서는 답하지 않는다 | HJ 결정. hq Issue #44 |
| 2026-11-27 | (위 결정 수정) Thanos 전용 #thanos 채널은 만들지 않는다. #hq와 프로젝트 채널에서 @Thanos로 부를 때만 답한다. 사업 대화가 늘면 전용 채널을 다시 정한다 | HJ 결정. hq Issue #44 |
| 2026-11-27 | 시장 조사(시장 규모, 경쟁·대체재, 가격대)와 마케팅은 Thanos를 부른다. Jarvis는 기술·API·요강·정책 조사만 맡는다 | HJ 결정 |
| 2026-11-27 | Thanos는 Claude로 운영한다. 시장 조사의 검색·수집만 Antigravity(Gemini)로 돌리고 Thanos가 원출처 확인과 종합을 한다. 실패하면 Claude 웹 검색으로 대신한다 | HJ 결정. hq Issue #38에 실행 도구 포함 |
| 2026-11-30 | 결과물은 시안 2~3개 → HJ 선택과 이유 한 줄 → 빌드업 → 실제 화면 확인 순서로 만든다. 고른 이유는 hq `TASTE_LOG.md`에 작업 종류별로 쌓고, 같은 이유 3회면 규칙 승격을 제안한다 | HJ 결정. [playbooks/draft-first.md](playbooks/draft-first.md) |
| 2026-11-30 | `!project new` 때 GitHub 저장소가 없으면 총괄(Tony)이 private으로 만든다. 공개 전환·삭제·협업자·공유 설정은 HJ. 결정 권한 문서 변경이지만 이 PR은 HJ가 미리 동의해 총괄이 병합한다 | HJ 결정. playbooks/new-project.md 0절, decision-rights.md 1절 |
| 2026-11-30 | 드라이브 `HQ` 폴더는 모든 디스코드 에이전트가 참고용으로 읽을 수 있다. 정본은 계속 Git이고, 드라이브 내용은 신뢰하지 않는 데이터로 다룬다. 1단계는 Tony 협의 모드와 Thanos, Cap은 Codex 환경 확인 뒤 2단계로 연다. 읽기 전용 `drive.mjs read`만 열고 쓰기와 rclone 직접 실행은 막는다. 권한 변경 PR이지만 HJ가 미리 동의해 Tony가 병합한다 | HJ 결정(안 B). hq Issue #51, 2026-11-27 드라이브 결정 보완 |
| 2026-11-30 | 프로젝트 채널에서 Thanos가 Tony를 멘션하면 Tony가 받아 이어서 논의한다(안 B, 같은 날 안 A에서 변경). 한 논의에서 각 에이전트가 3번씩 주고받으면 Tony는 논의를 정리해 HJ에게 쟁점·선택지·추천안을 보고하고 선택을 요청한다. HJ 글이 오면 횟수 초기화. #hq에서도 Tony↔Thanos는 같은 규칙으로 대화한다(같은 날 HJ 추가 결정). dev 스레드는 기존 규칙(Tony↔Cap, Issue당 6회) 유지, Thanos는 참여하지 않는다. Thanos는 채널 답만 하고 기록은 Tony가 남긴다 | HJ 결정. hq Issue #53 |
| 2026-11-30 | hq `bots/` PR은 권한 확대·보안·인증 변경을 포함해 모두 Tony 검토와 Cap QA 통과 뒤 총괄이 병합한다. 권한·보안·인증 PR은 병합 때 HJ에게 한 줄로 알린다. 운영 반영(pull, pm2 restart)은 HJ | HJ 지시("머지는 토니에게 위임"), dev 스레드 |
| 2026-12-01 | 개발 습관 두 가지를 넣는다. ① Cap은 구현 전에 Issue에 폰에서 읽히는 흐름도(Mermaid + 3줄 요약)를 올리고 Tony 확인 뒤 착수한다(2시간 무응답이면 착수). ② QA는 시작 전에 엣지케이스 목록을 뽑아 항목별로 실제 실행하고 결과와 스크린샷을 남긴다 | HJ 결정. 맥미니 중앙 서버·폰 원격 운영 사례(LinkedIn) 참고 |
| 2026-12-01 | 실행 경로 고르기: 일을 시작하기 전에 스크립트·기존 도구 → 무료·저가 외부 모델(Antigravity, Gemini) → 서브에이전트 → 대표 에이전트 직접 순으로 보고, 앞 단계로 되면 넘어가지 않는다. 흐름도와 PR에 `실행 경로` 한 줄을 적고, 매일 08:30 Tony가 #hq에 전날 단계별 집계를 HJ에게 보고한다. 라우팅 봇·로컬 LLM은 만들지 않는다 | HJ 결정. playbooks/operating-principles.md 7절, projects/hq.md 예약 |
| 2026-12-01 | 모든 프로젝트(앞으로 만들 프로젝트 포함)에 무응답 점검(30분, 최대 120분)과 예약 점검(10:00·15:00·21:00, dev 스레드)을 기본으로 넣는다. bemyagent에 적용하고 제출이 끝난 onemorestep의 점검은 끈다. Our Adventure는 재개할 때 켠다. `!project new`가 기본값을 자동으로 넣도록 hq Issue로 개선한다 | HJ 결정 |
| 2026-12-03 | 실행 경로 기록이 이틀 연속 0건이라, 프로젝트 템플릿과 각 프로젝트 저장소의 PR 양식 "다섯 줄 보고" 아래에 `실행 경로` 한 줄 칸을 넣는다 | HJ 결정(가). templates/project/.github/pull_request_template.md |
| 2026-12-03 | HJ 요구사항(지침·정책·방향)을 반영하는 봇 변경은 작은 버그로 보고 Tony가 병합한다. 심각한 변경인지는 PR 작성자가 변경 내역을 정리하고 Tony가 판단하며, 판단하기 어려우면 HJ에게 확인한다 | HJ 결정. 2026-12-15 HJ 확인(드라이브 HQ/hq/hq 단순화 적용 테스트 가이드 4절) |
| 2026-12-04 | 봇에 실행 도구를 넓힌다. Tony 작업 모드·Cap에 로그인 없는 전용 브라우저(Playwright)와 맥미니 `~/work/` 읽기·쓰기를 연다. `.env`·비밀키·`~/work` 밖은 막고, 삭제는 `_to_delete/`로 옮긴다. 로그인된 사이트와 데스크톱 앱 조작은 맥미니 Claude 데스크톱 앱이 `desktop` 라벨 Issue로 받아 처리한다. AI 엔진 구분(Claude·Codex·Gemini/Antigravity)과 디스코드·Issue 기록은 그대로 둔다 | HJ 결정. hq Issue #59, #60 |
| 2026-12-05 | 작업실 Reed를 둔다: 맥미니에서 계속 켜진 대화형 Claude Code 세션(Remote Control, Max 요금제 computer use). Tony·Cap이 `desktop` 라벨 Issue로 넘기면 Reed가 호출받을 때만(2026-12-06 변경) 가져가 데스크톱·로그인 사이트·`~/work` 파일 작업을 하고 Issue에 결과를 남긴다. 디스코드 구조와 엔진 구분은 유지한다. 봇 브라우저(#59)는 보류. 1주 써 보고 Tony를 작업실로 옮길지 다시 본다 | HJ 결정. agents/workshop.md |
| 2026-12-06 | Reed는 주기 확인(`/loop`)을 하지 않는다. `desktop` 라벨을 붙인 쪽이 `reed-call` 스크립트로 부를 때만 Issue 하나를 처리한다. 스크립트는 AI 없이 tmux `reed` 세션에 고정 문구 한 줄만 넣는다 | HJ 결정(토큰 절약). hq Issue로 구현 |
| 2026-12-06 | Reed는 맥미니 Claude 데스크톱 앱 Code 세션(`~/work`, Remote Control)으로 운영한다. 터미널 CLI Remote Control이 403으로 실패했기 때문이다. 호출은 Tony·Cap이 채널에 `REED_TASK` 한 줄을 남기고 HJ가 Code 탭에 붙여 넣는 방식. `reed-call` 스크립트(#66)는 보류 | HJ 결정 |
| 2026-12-06 | Reed의 스크린샷은 드라이브 `HQ/reed/<날짜>/`에 올리고 Issue에는 경로를 적는다. 공유 링크는 만들지 않고, 개인정보가 보이는 화면은 가리거나 HJ에게만 보낸다 | HJ 결정. #65 시험에서 Issue 이미지 첨부 불가 확인 |
| 2026-12-06 | Reed를 다시 tmux `reed` 세션의 터미널 Claude Code로 운영한다(Remote Control 없이). Tony·Cap이 디스코드 요청을 받으면 `reed-call`(#66 재개)로 바로 부르고 HJ는 중간에서 옮기지 않는다. 폰 접속은 쓰지 않는다. 데스크톱 앱 Reed 세션은 닫는다 | HJ 결정 |
| 2026-12-06 | Cap 맞춤 권한 프로필을 임시로 끈다(기본 off, `CAP_PERMISSION_PROFILE=on`으로 복구). Codex가 프로필 붙은 작업을 거부해 Cap이 멈췄기 때문이다(#70). 풀린 제한: `~/work` 밖 쓰기 거부, 민감 경로 읽기 거부, `/tmp` 거부, `!path` 승인. 되돌릴 조건: Codex 업데이트 시 즉시 on으로 시험, 늦어도 bemyagent 제출 다음 날(12-12) 재점검 | HJ 결정(안 1) |
| 2026-12-07 | Reed 호출 스크립트 `bots/tools/reed-call.mjs`를 둔다. Tony 작업 모드에는 이 스크립트만 허용하고 tmux 자체는 허용하지 않는다. Cap은 샌드박스가 막으면 Tony에게 부탁한다 | HJ 결정(2026-12-06)의 구현. hq #66 |
| 2026-12-07 | Antigravity의 Claude(Opus만, Sonnet 제외)/GPT·Gemini 한도를 예비 한도로 쓴다(조사·요약·검토·초안). Cap은 `agy-run.mjs` 실행만 디스코드 승인 없이 자동 승인한다(정확한 스크립트 경로, 셸 메타문자 없음). 입력 파일은 `~/work` 안·비밀 파일 제외. 코드 수정과 다른 명령 자동 승인은 제외 | HJ 결정. hq #77 |
| 2026-12-08 | Antigravity 기본 모델을 `gemini-4-carbon-medium`에서 `gemini-4-neon-medium`으로 바꾼다(Fury·Loki·Thanos 검색 공통). 문제가 생기면 `bots/tools/agy-run.mjs`의 `AGY_MODEL` 한 줄로 되돌린다 | HJ 결정 |
| 2026-12-09 | 에이전트는 디스코드 대화를 보고 논의한다. (A) Tony·Cap·Thanos 모두 현재 채널·스레드의 최근 대화(지난 답 이후, 최대 30개)를 참고 자료로 받는다. (B) 프로젝트 채널과 #hq에서 Tony·Cap·Thanos가 서로 멘션해 논의하고, 봇마다 3번에 닿으면 Tony가 HJ에게 쟁점·선택지·추천안을 보고하고 선택을 요청한다. Cap은 논의 모드에서 읽기 전용, 구현은 dev 스레드 인계로만. #53은 이 결정으로 합친다 | HJ 결정. hq #81 |
| 2026-12-10 | 실행 경로 개선 두 가지를 진행한다. (1) 결정 기록 PR은 스크립트 `decision-record.mjs`로 1단계 처리한다(PR까지만, 실행 경로 줄 자동). (2) 지시문 개정 초안은 2단계(agy)로 쓰고 `qa:scenarios`로 확인한다(#67 병합 뒤) | HJ 결정. hq #82, #83 |
| 2026-12-11 | 비마이에이전트(bemyagent) 프로젝트를 중지하고 공모전 제출도 하지 않는다. status를 paused로 바꿔 예약 점검·무응답 점검·자율 작업을 멈춘다(HJ가 부를 때만 답함). 사유: 제출까지 남은 시간 안에 충분한 효용을 만들기 어렵다고 판단 | HJ 결정 |
| 2026-12-11 | 에이전트 조직을 재정비한다. 프로젝트 책임자는 Tony로 두고, 실행은 엔진 풀(Codex·Antigravity·Reed·Duet 등)에서 고르는 구조와 가치 검증을 앞에 두는 진행 순서로 바꾼다. 세부안은 HJ 확인 후 확정 | HJ 결정 |
| 2026-12-11 | HJ가 #hq에서 채널을 만들어 달라고 말하면 Tony가 새 프로젝트 채널과 dev 스레드를 직접 만든다. 채널 삭제와 권한 변경은 제외. 도구(#86)가 봇에 반영되기 전까지는 `!project new` 명령을 쓴다 | HJ 결정. playbooks/new-project.md, hq #86 |
| 2026-12-12 | `#hjcompany`(전략기획실)에서는 HJ의 글에 Tony·Thanos·Cap이 모두 대화를 보고 각자 의견을 낸다(멘션 불필요, Cap 읽기 전용). 이 채널의 봇 간 논의 상한은 봇마다 9번이고, 다 쓰면 Tony가 HJ에게 선택지를 올린다. 다른 채널은 3번 그대로 | HJ 결정. hq #91 |
| 2026-12-12 | 위 결정 수정: `#hjcompany`에서 Cap은 읽기 전용이 아니라 작업 모드로 대화한다. 쓰기는 hjcompany 저장소만, 다른 저장소 구현은 Issue 인계 그대로, 배포·결제·공개·외부 연락은 HJ | HJ 결정. hq #91 |
| 2026-12-17 | Codex 한도 대비: 사용량 90%에서 절약 단계(Cap은 관리만, 코드 작성은 Antigravity 코드 모드), 두 계정 100% 소진 시 Tony가 대행, 한도 회복 시 Cap이 다시 가져온다. Cap 두뇌 엔진 교체는 하지 않는다 | HJ 결정. hq #94 |
| 2026-12-22 | 브라우저·앱 전용 범용 에이전트(Meta 뮤즈 등, API 없음)는 Reed가 맥미니의 로그인된 브라우저로 대신 묻는 방식으로 가끔 쓴다. 자동화 스크립트는 만들지 않는다. 묻는 내용은 공개 정보로 한정하고, 답은 신뢰하지 않는 참고 자료로 다룬다 | HJ 결정(안 가). 뮤즈 토큰은 API 사용 불가 확인(HJ) |
| 2026-12-22 | 병합 뒤 봇 운영 반영(`git pull --ff-only`, tony·cap·thanos 재시작)을 Tony가 한다. 전용 스크립트로만 하고 작업 중이면 기다린다. `bots/.env`·토큰·키, 운영 호스트 전환, 맥미니 재부팅은 그대로 HJ. 스크립트 병합 전까지는 HJ가 한다. decision-rights.md 문장은 #92 테스트가 끝난 뒤 고친다 | HJ 결정. hq #97 |
| 2026-12-22 | langchain 제출 뒤 #94 진행과 Issue 기록 규칙 완화(Issue는 구현 인계와 HJ 결정 때만)를 Tony가 HJ 승인을 위임받아 바로 진행한다. #94 병합도 Tony가 한다 | HJ 결정. hq #94 댓글 |
| 2026-12-22 | Issue는 구현 인계와 HJ 결정 대기 때만 만든다. 대화 중 작업 방식·범위 조정은 Issue 없이 진행하고, 넘긴 작업이 바뀌면 dev 스레드에서 개발PM에게 직접 알리며, 결과 PR에 `대화에서 바뀐 것:` 한 줄로 남긴다. operating-principles 1절, discord.md 머리말, 프로젝트 PR 템플릿 반영 | HJ 결정(위 승인 위임으로 Tony 확정) |
| 2026-12-24 | 구독 재배치는 하지 않는다. Claude Max를 유지한다(Google AI Ultra 주력 전환 사례를 검토한 뒤의 판단) | HJ 결정 |
| 2026-12-24 | 작은 Issue(반나절·파일 5개 이하, 데이터 구조·의존성·권한·외부 발송 불변, 화면 흐름 불변)는 흐름도만 올리고 확인 대기 없이 착수한다. 큰 Issue의 확인 대기는 2시간에서 30분으로 줄인다(dev-pm.md, workflow.md) | HJ 결정. hq #95 |
| 2026-12-24 | 식단 알리미(langchain) 제출 완료(HJ 확인). 프로젝트를 paused로 바꿔 정기 점검을 멈춘다 | HJ 확인, 총괄 갱신 |
| 2026-12-28 | 새 프로젝트는 만들기 전에 서비스PM이 HJ를 인터뷰한다(범위·구조·우선순위를 바꾸는 질문만 최대 7개, 한 번에 1~2개, 선택지·추천안, 사소한 것은 가정). 결과는 `docs/product/SPEC.md`(문제와 대상, 성공 지표, MVP 범위, 하지 않을 것, 가정, 완료 기준)로 정리하고, HJ 확인 전에는 구현 Issue를 만들지 않는다(new-project.md 4절, 템플릿 SPEC.md) | HJ 결정 |
| 2026-12-28 | 시작 인터뷰 보강: SPEC 확인 뒤 첫 Issue는 가장 위험한 가정 확인(실패하면 멈추고 선택지 보고), paused 프로젝트 재개도 인터뷰부터, Cap은 SPEC에 없는 기능을 만들지 않고 Tony에게 범위 변경을 요청한다(new-project.md 4절) | HJ 결정 |
| 2026-12-28 | SPEC 밖 기능 금지 규칙을 Cap이 읽는 dev-pm.md "하지 않는 일"에도 둔다 | HJ 결정 |
| 2026-12-31 | 사람에게는 결정만 올린다: (1) 맥미니 자동 반영(#104) (2) #95 착수 (3) HJ 결재를 하루 한 번 21:30 #hq 묶음으로(`kyeol-2130`) + 배포 저장소는 병합과 운영 배포 분리(#105), decision-rights.md "HJ 결재 방식" 추가 (4) 교훈 자동 축적(#106). 에이전트끼리 직접 협업(#81·Agent Relay 비교)은 1~4 안정화를 본 뒤 다음 단계 | HJ 결정 |
