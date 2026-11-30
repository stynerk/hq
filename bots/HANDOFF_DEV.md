# Issue #53 개발 인계

- HJ가 프로젝트 본문에서 Tony를 부르면, Tony는 같은 채널의 Thanos 등 다른 봇 발언을 참고 기록으로 읽는다. 글을 쓴 봇이 Tony를 자동으로 깨우지는 않는다.
- 첫 조회는 최근 50개 메시지 범위에서 확인한다. HJ와 Tony의 글은 제외하고 Thanos를 이름으로 표시한다. 협의·작업 세션별로 새 기록을 추적하며, 실패하거나 중지한 요청에서는 읽음 시점을 저장하지 않는다.
- 모의 Discord·Claude로 실제 Tony 작업·협의 진입점을 검증했다. 전체 테스트는 170개 통과, 실패 0개, Windows DPAPI 1개 건너뜀이다.
- Tony 검토와 QA 뒤 HJ가 병합과 운영 반영을 진행한다. 운영 체크아웃에서 `git pull --ff-only`와 `pm2 restart tony`를 실행한 뒤 #bemyagent에서 Thanos 답변을 읽어 달라고 Tony를 멘션해 확인한다.
