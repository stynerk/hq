# 새 프로젝트 열기

HJ가 #hq에서 말로 "채널 만들어줘", "새 프로젝트 시작하자"라고 하면 총괄(Tony)이 채널과 dev 스레드를 만들고 아래를 순서대로 끝까지 한다. HJ에게 명령을 다시 치게 하지 않는다(2026-12-11 HJ 결정). slug와 저장소 이름은 총괄이 정하고 결과에 적는다. `!project new <slug> <owner/repo>` 명령도 그대로 쓸 수 있다.

- 채널 생성은 릴레이가 한다(hq #86, 2026-12-22 반영). 봇 토큰을 직접 쓰거나 HJ 계정으로 대신 입력하지 않는다.
- 4절 시작 인터뷰와 `SPEC.md`가 끝나기 전에는 구현 Issue를 만들지 않는다(2026-12-28 HJ 결정).
- 답하기 전에 `config/discord.md`와 `projects/`에서 채널이 이미 있는지, 등록 커밋이 `origin/main`에 올라갔는지 확인한다(2026-12-11 langchain에서 둘 다 놓쳤다).

## 0. 먼저 확인

- `slug`는 영문 소문자와 하이픈만. [projects/](../projects/)에 같은 이름이 없어야 한다.
- GitHub 저장소가 있는지 확인한다. 없으면 총괄이 **private**으로 만든다(`gh repo create <owner/repo> --private`). 공개 전환, 삭제, 협업자·공유 설정은 HJ가 한다(2026-11-30 HJ 결정).
- HJ가 준 한 줄 아이디어를 받아 둔다. 한 줄 정의, 대상, 관문은 여기서 따로 묻지 않고 4절 인터뷰에서 정한다.

## 1. 레지스트리

`projects/<slug>.md`를 [projects/README.md](../projects/README.md)의 형식으로 만든다. 페르소나 이름을 HJ가 정하지 않았으면 "서비스PM", "개발PM"으로 둔다. 무응답 점검(30분)과 예약 점검(10:00·15:00·21:00, dev 스레드) 기본값을 README 형식 그대로 넣는다(2026-12-01 HJ 결정: 모든 프로젝트 공통). hq `main`에 커밋한다.

## 2. 저장소

1. PC의 `C:/Users/styne/orca/projects/<slug>`에 클론한다.
2. [templates/project/](../templates/project/)의 파일을 복사한다. 이미 같은 파일이 있으면 덮어쓰지 않고 HJ에게 보고한다.
3. `{{...}}` 자리를 레지스트리 값으로 채운다.
4. `.claude/agents/`와 `.codex/agents/`에 서브에이전트를 내보낸다([agents/README.md](../agents/README.md)의 런타임 매핑).
5. 라벨을 만든다: `ready`, `in-progress`, `review`, `changes-requested`, `qa`, `release-ready`, `owner-decision`.
6. 브랜치 `setup/agents`로 커밋하고 PR을 연다. 문서만 있으므로 총괄이 바로 병합해도 된다.

## 3. 디스코드

1. PROJECTS 카테고리에 `#<slug>` 채널을 만든다.
2. 그 채널에 `dev` 스레드를 만든다.
3. 채널 ID와 스레드 ID를 레지스트리에 적고 커밋한다. 릴레이와 브릿지는 레지스트리를 다시 읽는다.
4. GitHub 웹훅은 #hq-alerts로 보낸다. 웹훅 생성은 권한 작업이므로 HJ에게 설정할 값만 알려 준다.

## 4. 시작 인터뷰 (2026-12-28 HJ 결정)

만들기 전에 `#<slug>`에서 서비스PM이 HJ를 인터뷰한다.

- 질문은 답에 따라 범위·구조·우선순위가 바뀌는 것만, 최대 7개.
- 한 번에 1~2개씩. 질문마다 선택지와 추천안을 붙인다.
- 사소한 것은 묻지 않고 "가정"으로 적는다.
- 첫 메시지는 이 프로젝트에 대해 아는 것 한 줄과 첫 질문 1~2개.

끝나면 `docs/product/SPEC.md`([템플릿](../templates/project/docs/product/SPEC.md))로 정리한다: 문제와 대상 / 성공 지표 / MVP 범위 / 하지 않을 것 / 가정 / 완료 기준. 새 세션이 이 파일만 보고 실행할 수 있어야 한다. 커밋하고 HJ에게 링크와 함께 "유지 / 다시"로 확인받는다. 확인된 뒤 레지스트리의 한 줄 정의·관문을 채우고 첫 구현 Issue를 만든다.

## 5. 완료 확인

- `!status`가 새 채널에서 올바른 프로젝트와 작업 폴더를 보여 준다.
- dev 스레드에서 서비스PM이 `TASK_READY`로 테스트 Issue를 넘기면 개발PM이 받는다. 확인한 뒤 테스트 Issue는 닫는다.
- 총괄이 #hq에 "열었다"와 링크(채널, 저장소, 레지스트리)를 보낸다.

## 프로젝트 닫기

HJ가 `!project archive <slug>`라고 하면: 레지스트리 `status`를 `archived`로 바꾸고, 채널을 ARCHIVE 카테고리로 옮기고, 서비스PM이 마지막 인수인계를 쓴다. 저장소와 채널은 지우지 않는다.
