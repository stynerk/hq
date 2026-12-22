# Issue #86 Tony 프로젝트 채널 생성 개발 인계

- 등록 서버의 #hq 본문에 HJ가 직접 보낸 문장에 프로젝트·채널 관련 단어나 생성·설정 요청 표현이 있으면 일회성 Claude 호출로 판별한다. 릴레이는 구조화 응답의 slug와 `stynerk/` 저장소를 검증한 뒤 채널과 dev 스레드 한 쌍을 구성한다.
- 자연어 요청과 `!project new`는 채널·스레드 재사용, 레지스트리 반영, Tony 후속 설정을 공유한다. 등록에 성공하면 Tony가 `new-project.md` 2~5절을 이어서 처리한다. 대상 저장소가 없다고 확인하면 기존 예외에 따라 비공개로 만든다.
- 등록에 실패하면 이미 생성한 Discord 링크와 실패 단계를 안내한다. 같은 slug로 재시도하면 남은 단계부터 진행한다.
- 로컬 운영 main이 원격보다 뒤처져 있으면 레지스트리 반영 과정에서 fast-forward할 수 있다. 원격에 자동 푸시하는 변경은 검증한 레지스트리 변경으로 제한한다.
- Tony 검토와 Cap QA를 거쳐 병합한다. HJ가 봇을 재시작하면 다음 새 프로젝트 자연어 요청으로 채널, dev 스레드, 원격 레지스트리와 후속 설정을 확인한다. `today-meal-family`는 HJ가 기존 명령으로 생성했다.

# Issue #88 Tony·Thanos Discord 이미지 개발 인계

- Tony는 HJ의 `#hq`, 활성 프로젝트 채널, 등록 dev 스레드에서, Thanos는 기존 직접 멘션 채널에서 JPG·PNG·WebP를 처리한다. 요청당 4장, 한 장당 5MiB까지 읽는다.
- 현재 이미지와 같은 채널에서 HJ가 답장으로 가리킨 HJ 원본을 처리한다. 첨부에 적힌 문구는 참고 자료로 전달한다. Tony가 확인·위임에 쓴 임시 파일은 요청이 끝나면 정리한다.
- Thanos는 도구 없이 실행하는 이미지 해석 프로세스로 원본을 읽는다. 일반 Thanos 세션은 관찰 요약을 받고 원본 파일 경로를 받지 않는다.
- Discord가 Message Content Intent 없는 Thanos에 원본 첨부를 숨기면 현재 Thanos 멘션 메시지에 다시 첨부한다. Thanos를 멘션한 원본으로 답장하는 경우와 일반 원본으로 답장하는 경우를 운영에서 각각 확인한다.
- HJ가 병합 뒤 운영 checkout을 갱신하고 Tony·Thanos를 재시작한다. 사진 단독, 요청과 사진, 사진에 답장, HEIC·초과·실패 혼합, 이미지 속 지시와 평소 텍스트 답변을 실제 Discord에서 확인한다.

# Issue #74 Tony Fury·Loki 개발 인계

- Tony 작업 세션이 `bots/.env`에서 `AGY_BIN`과 `GEMINI_REVIEW_ENGINE`을 전달받는다. 기존 `AGY_REVIEW_BIN`은 `AGY_BIN`으로 읽는다.
- Antigravity 모델은 `gemini-4-neon-medium`이다. 실패하면 stderr에 정해진 사유를 한 줄 쓰고 Gemini CLI를 시도한다.
- 운영에서 `AGY_BIN`이 설치된 실행 파일의 절대 경로를 가리키고 `GEMINI_REVIEW_ENGINE=antigravity`가 설정돼 있는지 확인한다. HJ가 병합 뒤 `pm2 restart tony`로 반영한다.
- Tony가 Fury를 한 번 실행해 stdout의 `[리뷰어: Gemini]` 머리표와 stderr의 `Antigravity CLI 사용 (gemini-4-neon-medium)`을 확인한다. 운영 재시작·채점과 재부팅은 로컬 검증에서 실행하지 않았다.
- Tony 실행 환경을 함께 수정하는 #64는 #74 병합 뒤 반영한다.

# Issue #60 Cap 파일 권한 개발 인계

- macOS Cap 작업 모드는 `~/work` 안 일반 파일을 읽고 쓴다. `.env` 계열 중 `.env.example`만 예외다. 키 파일과 봇 비공개 경로, 인증 저장소는 차단한다. 읽기 전용 레인은 그대로 읽기 전용이다.
- 외부 경로는 브리지가 먼저 검증한다. 같은 채널의 HJ 버튼 승인 후 지정한 경로를 한 번의 별도 실행에만 넣는다. Codex 자동 검토는 유지하며, 앱 서버 자체가 외부 파일 권한을 더하는 기능은 끈다.
- 실제 macOS 샌드박스의 합성 파일로 승인 전후 읽기·쓰기와 비밀 경로 차단을 검증했다. 모의 Discord에서 버튼과 승인 후 요청, 재사용 방지를 확인했다.
- 쓰기 레인의 `~/.config/gh`는 읽기 전용으로 허용하고 셸 네트워크를 복구했다. GitHub HTTPS는 `gh` 자격 증명 헬퍼와 macOS 공개 CA 번들을 사용한다. 운영 확인 절차는 `bots/INSTALL.md`에 있다.
- Tony가 검토와 Cap QA를 거친 뒤 개인정보·비밀값 점검 결과를 HJ에게 알리고 병합한다. Tony 릴레이 권한은 Issue #61에서 별도로 처리한다.
