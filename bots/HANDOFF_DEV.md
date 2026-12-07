# Issue #74 Tony Fury·Loki 개발 인계

- Tony 작업 세션이 `bots/.env`에서 `AGY_BIN`과 `GEMINI_REVIEW_ENGINE`을 전달받는다. 기존 `AGY_REVIEW_BIN`은 `AGY_BIN`으로 읽는다.
- Antigravity 모델은 `gemini-4-carbon-medium`이다. 실패하면 stderr에 정해진 사유를 한 줄 쓰고 Gemini CLI를 시도한다.
- 운영에서 `AGY_BIN`이 설치된 실행 파일의 절대 경로를 가리키고 `GEMINI_REVIEW_ENGINE=antigravity`가 설정돼 있는지 확인한다. HJ가 병합 뒤 `pm2 restart tony`로 반영한다.
- Tony가 Fury를 한 번 실행해 stdout의 `[리뷰어: Gemini]` 머리표와 stderr의 `Antigravity CLI 사용 (gemini-4-carbon-medium)`을 확인한다. 운영 재시작·채점과 재부팅은 로컬 검증에서 실행하지 않았다.
- Tony 실행 환경을 함께 수정하는 #64는 #74 병합 뒤 반영한다.

# Issue #60 Cap 파일 권한 개발 인계

- macOS Cap 작업 모드는 `~/work` 안 일반 파일을 읽고 쓴다. `.env` 계열 중 `.env.example`만 예외다. 키 파일과 봇 비공개 경로, 인증 저장소는 차단한다. 읽기 전용 레인은 그대로 읽기 전용이다.
- 외부 경로는 브리지가 먼저 검증한다. 같은 채널의 HJ 버튼 승인 후 지정한 경로를 한 번의 별도 실행에만 넣는다. Codex 자동 검토는 유지하며, 앱 서버 자체가 외부 파일 권한을 더하는 기능은 끈다.
- 실제 macOS 샌드박스의 합성 파일로 승인 전후 읽기·쓰기와 비밀 경로 차단을 검증했다. 모의 Discord에서 버튼과 승인 후 요청, 재사용 방지를 확인했다.
- 쓰기 레인의 `~/.config/gh`는 읽기 전용으로 허용하고 셸 네트워크를 복구했다. GitHub HTTPS는 `gh` 자격 증명 헬퍼와 macOS 공개 CA 번들을 사용한다. 운영 확인 절차는 `bots/INSTALL.md`에 있다.
- Tony가 검토와 Cap QA를 거친 뒤 개인정보·비밀값 점검 결과를 HJ에게 알리고 병합한다. Tony 릴레이 권한은 Issue #61에서 별도로 처리한다.
