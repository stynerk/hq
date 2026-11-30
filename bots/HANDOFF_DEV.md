# Issue #53 안 B 개발 인계

- Tony와 Thanos의 직접 멘션 대화는 #hq와 등록된 활성 프로젝트 본문에서 동작한다. 방향마다 최대 3회이며 HJ의 글로 채널별 횟수를 초기화한다.
- 상한에 도달하면 Tony가 쟁점, 선택지와 트레이드오프, 추천과 근거를 정리하고 마지막 줄에서 HJ에게 선택을 요청한다. Thanos는 상한 뒤 Tony의 호출에 응답하지 않는다.
- Tony는 Thanos 발언을 신뢰하지 않는 참고 자료로 처리한다. 봇 간 협의에서는 GitHub 쓰기를 열지 않는다. Tony가 기록해야 하는 내용은 HJ 작업 요청에서 GitHub에 반영한다.
- `playbooks/discord.md`와 `agents/cbo.md` 수정안은 PR 본문에 적었다. 저장소 규칙에 따라 Tony에게 문서 반영을 인계한다.
- `npm test` 및 두 릴레이 진입점의 모의 Discord·Claude 연동 테스트로 라우팅, 상한, 초기화, HJ 보고 형식과 요약 실패 시 대체 보고를 확인했다. Windows DPAPI 테스트는 macOS에서 건너뛰었다.
- Tony 검토와 QA 뒤 Tony가 병합한다. HJ가 운영 체크아웃을 갱신하고 `pm2 restart tony thanos`를 실행한 뒤 #bemyagent와 #hq 왕복 및 상한 보고를 확인한다.
