# Windows PC 전환

이 설치기는 현재 Windows 사용자로 실행한다. 관리자 권한, 봇 토큰의 Git 저장, 기존 프로세스 강제 종료를 사용하지 않는다.

## 설치 전

1. onemorestep/OurAdventure의 미커밋 작업을 보존한다. 본 폴더나 브랜치를 자동 변경하지 않는다.
2. git, Node.js 22+, Codex CLI, Claude CLI를 설치하고 각 CLI 로그인을 확인한다.
3. 기존 Codex 브릿지, PM_Sora(start-sora.cmd), HJ Company Discord 플러그인을 닫는다. 같은 토큰을 두 프로그램이 쓰면 이중 응답이 발생한다.

```powershell
git clone https://github.com/stynerk/hq C:\Users\styne\orca\hq
Set-Location C:\Users\styne\orca\hq
# 아래 설치는 PR 검토·병합 후 main에서 실행한다.
git checkout main
git pull --ff-only
powershell -ExecutionPolicy Bypass -File bots\install.ps1
```

설치기는 의존성 설치와 테스트 후 로그온 작업 두 개를 등록한다. 기본적으로 즉시 시작하지 않는다. 포트 38471 사용 중이면 설치를 중단한다. 기존 Codex 자격 증명은 `C:\Users\styne\orca\discord-codex\private`에서 재사용한다. 다른 경로는 `-BridgePrivateDir`로 지정한다.

설치 전 `onemorestep/.claude/settings.local.json`의 JSON 오류와 옛 소라 경로를 백업 후 정리한다. OurAdventure 재개 전에는 `ensure-relay.ps1` 자동 실행 hook도 백업 후 제거한다. 설치기의 preflight가 활성 프로젝트의 잘못된 JSON과 옛 봇 시작 hook을 발견하면 작업 등록 전에 멈춘다. 설정 내용·토큰은 출력하지 않는다.

## 첫 실행과 확인

```powershell
# Claude 토큰 초기화는 보이는 콘솔에서 먼저 수행한다.
$env:HQ_ROOT = (Get-Location).Path
node bots\claude-relay\relay.mjs
# 확인 후 Ctrl+C로 닫고 자동 실행 작업을 시작한다.
Start-ScheduledTask -TaskName 'HQ Codex Bridge'
Start-ScheduledTask -TaskName 'HQ Claude Relay'
```

봇 권한(채널 관리·스레드 만들기·스레드 관리·메시지 읽기/보내기)과 Message Content Intent는 Discord에서 확인한다. HJ Company DM의 `!hq init`으로 등록 채널과 dev 스레드를 구성한다. 실제 서버와 CLI 통합 검증 전에는 이전 봇 폴더를 삭제하지 않는다.

```powershell
node bots\tools\export-agents.mjs C:/Users/styne/orca/onemorestep
# 생성 파일을 검토하고 해당 프로젝트 브랜치에서 커밋한다.
Get-ScheduledTask -TaskName 'HQ Codex Bridge','HQ Claude Relay'
Get-Content bots\private\codex.log -Tail 40
Get-Content bots\private\claude.log -Tail 40
```

에이전트 내보내기는 직접 만든 기존 동명 파일을 덮어쓰지 않는다. Codex에서 이름으로 에이전트를 호출할 수 없으면 생성 TOML의 `developer_instructions`를 읽고 worker에 전달한다. 에이전트 파일 자동 탐색 여부는 CLI 버전에서 별도 확인한다.

## 완료 조건

| 확인 | 기대 결과 |
|---|---|
| 프로젝트 본문에서 HJ 메시지 | Claude만 기본 응답, Codex는 멘션할 때 응답 |
| dev 스레드 TASK_READY + Issue | 해당 프로젝트만 작업 |
| 키워드 없는 봇 협의 | 읽기만 가능 |
| 동일 Discord 메시지 재수신 | 중복 실행 없음 |
| !stop | 해당 lane 실행과 대기 작업 중단 |
| 미등록 채널 | 작업 실행 없음 |
| Windows 재로그인 | 두 작업 자동 실행 |

## 중지와 복귀

```powershell
Stop-ScheduledTask -TaskName 'HQ Codex Bridge'
Stop-ScheduledTask -TaskName 'HQ Claude Relay'
Disable-ScheduledTask -TaskName 'HQ Codex Bridge'
Disable-ScheduledTask -TaskName 'HQ Claude Relay'
```

새 프로세스가 종료된 것을 확인한 뒤 이전 실행 방식으로 복귀한다. 토큰을 공유하는 프로세스를 동시에 재시작하지 않는다. 새 경로의 로그·세션과 기존 `private`는 보존한다. 자동 실행을 없애려면 작업 스케줄러의 위 두 작업만 삭제한다.

# macOS Mac mini에서 PM2로 실행

Node.js 22 이상, Codex CLI와 Claude CLI를 봇을 실행할 macOS 사용자로 준비한다. 두 CLI에 로그인하고, 같은 토큰을 쓰는 다른 호스트의 봇은 테스트 전에 중지하거나 별도 테스트 토큰과 레지스트리를 사용한다. 레지스트리의 owner 및 각 봇 ID가 사용할 Discord 계정과 일치해야 한다.

프로젝트의 macOS 경로가 이미 등록되어 있으면 해당 경로를 쓴다. 기존 Windows 경로는 `HQ_ROOT`의 상위 폴더에서 같은 체크아웃 이름으로 찾는다. 예를 들어 `C:/Users/example/orca/OurAdventure`는 macOS에서 HQ 옆의 `OurAdventure`를 사용한다. hq 프로젝트는 `HQ_ROOT` 자체를 사용한다.

## 1. PM2와 의존성 설치

저장소 루트에서 실행한다.

```sh
npm install --global pm2
npm --prefix bots ci
```

## 2. 환경 파일 배치

```sh
if [ ! -e bots/.env ]; then
  install -m 600 bots/.env.example bots/.env
fi
chmod 600 bots/.env
```

`bots/.env`를 편집해 운영할 봇의 별도 토큰과 경로를 설정한다. PM2는 각 앱에 `bots/.env` 경로만 전달한다. 각 봇이 시작할 때 그 파일을 직접 읽는다. 파일은 봇 실행 사용자가 소유한 권한 `0600` 일반 파일이어야 한다. 토큰은 파일에서 각 봇으로만 읽으며 PM2의 앱 환경이나 CLI 자식 프로세스의 환경으로 내보내지 않는다. 파일 변경은 아래 재시작 명령으로 반영한다.

`CODEX_EXECUTABLE`과 `CLAUDE_BIN`을 비워 두면 PM2 프로세스가 상속한 `PATH`에서 각각 `codex`, `claude`를 찾는다. 부팅 환경에 CLI 디렉터리가 없다면 해당 실행 파일의 절대 경로를 `bots/.env`에 지정한다. 공백이 있는 경로는 예시처럼 따옴표로 감싼다. 경로 설정은 프로세스 환경 변수가 `bots/.env` 값보다 우선한다.

`.env.example`을 복사했다면 `~/path/to/hq` 같은 자리표시자가 남았는지 확인한다(`grep -c "path/to/hq" bots/.env`가 0이어야 한다). 경로를 고쳤는데도 봇이 이전 경로로 시작해 재시작을 반복하면, `pm2 restart` 대신 해당 앱을 지우고 다시 띄운다. PM2가 이전 환경 변수를 들고 있을 수 있다(2026-11-30 맥미니: `HQ_ROOT` 자리표시자로 Tony·Thanos가 반복 재시작).

```sh
pm2 delete tony thanos
pm2 start bots/ecosystem.config.cjs --only tony,thanos
pm2 save
```

Codex는 기본적으로 `~/Library/Application Support/orca/codex-accounts`에서 Business 계정을 탐색한다. `CODEX_ACCOUNTS_ROOT`를 설정하면 저장된 `routing.json`의 `managedAccountsRoot`보다 우선한다. 계정 경로가 다른 Windows의 `routing.json`은 복사하지 않는다. 새 파일 첫 시작에는 Business 계정을 자동으로 고르고, 한도 오류가 나면 같은 루트에서 탐색한 다음 Business 계정을 사용해 `profiles.business.home`을 갱신한다. 계정 순서를 직접 관리하려면 `profiles.business.homes`에 macOS 계정 홈의 절대 경로를 순서대로 적는다. 명시적으로 설정한 프로필의 계정 홈과 목록이 자동 탐색보다 우선한다.

## 3. 봇 시작

```sh
cd bots
pm2 start ecosystem.config.cjs --only tony,cap
```

PM2의 앱 이름은 Claude 릴레이가 `tony`, Codex 브리지가 `cap`이다. Thanos는 같은 Claude 릴레이 진입점을 사용하는 별도 `thanos` 앱이다.

### Cap 작업 경로와 승인 (macOS)

- Cap 작업 모드는 `~/work`의 일반 파일을 읽고 쓴다. 비밀 파일과 봇 비공개 경로는 승인된 외부 경로 안에서도 차단한다. 등록 프로젝트의 실제 작업 디렉터리는 `~/work` 아래에 있어야 한다.
- 외부 경로가 필요하면 Cap이 같은 채널에 승인 버튼을 올린다. HJ가 직접 요청할 때는 `@Cap !path read /절대/경로` 또는 `@Cap !path write /절대/경로`를 첫 줄에 쓰고, 다음 줄에 작업을 적는다. 승인 버튼은 5분 동안 유효하다. 승인한 경로는 별도 실행 한 번에 적용된다.
- 운영 반영 전에 `node bots/codex-bridge/bridge.mjs --check`로 Codex 권한 프로필을 확인한다. 로컬 검증은 Codex CLI 0.171.0에서 진행했다. 쓰기 레인은 `~/.config/gh`를 읽을 수 있고 셸 네트워크를 사용한다. GitHub HTTPS는 기존 `gh` 인증과 macOS 공개 CA 번들을 사용한다. 운영 계정에서 `gh issue view`와 `git push --dry-run`을 확인한다.
- 병합 뒤 HJ가 `git pull --ff-only`와 `pm2 restart cap`을 실행한다. 등록 프로젝트 채널에서 다른 `~/work` 폴더의 합성 파일 읽기·쓰기, `bots/.env` 읽기 거부, 합성 외부 경로 승인 버튼을 확인한다. 비밀 파일 내용은 답과 로그에 남기지 않는다.

### Thanos 운영 반영

시장 조사 검색·수집은 공통 Antigravity 도구를 사용한다. 공통 도구(#38)를 먼저 반영한다. Claude는 출처를 열어 검증하고 종합하며, 조사 도구가 실패하면 Claude 검색을 사용했다고 답에 적는다. 봇 운영 사용자의 `PATH`에서 `agy`를 찾지 못하면 `bots/.env`에 `AGY_BIN`의 절대 경로를 지정한다.

1. HJ가 `bots/.env`에 Thanos 토큰을 `THANOS_DISCORD_BOT_TOKEN`으로 넣는다. 봇과 채널 ID는 `config/discord.md`에서 읽는다. 제한 모드를 지원하는 Claude Code 2.1.248 이상을 사용한다.
2. HJ가 병합 후 운영 체크아웃을 갱신하고, 등록된 채널에서 Thanos가 채널을 보고 메시지를 보낼 수 있는지 확인한다. Thanos는 Message Content Intent 없이 직접 멘션된 메시지를 받는다.
3. 저장소 루트에서 아래 명령으로 Tony 라우팅을 반영하고 Thanos 앱을 시작한다.

```sh
git pull --ff-only
pm2 restart tony
pm2 start bots/ecosystem.config.cjs --only thanos
pm2 save
```

4. HJ가 등록된 `#hq`와 활성 프로젝트 본문에서 각각 한 번 Thanos를 멘션하고, 해당 채널의 Thanos 응답을 확인한다. `#thanos`에서도 직접 멘션으로 부른다. 멘션 없는 메시지, dev 스레드의 멘션에는 Thanos 응답이 없어야 한다. Thanos만 호출하면 Tony는 기본 응답을 보내지 않는다.
5. 아래 부팅 시작 안내에 따라 등록한 뒤, HJ가 재부팅 후 `pm2 status`에서 `thanos`가 `online`인지 확인한다. Issue 또는 PR에 응답과 재부팅 후 상태의 증거를 남긴다.

## 4. 부팅 시 시작 등록

운영 전환 시 HJ가 앱을 실행한 사용자로 현재 목록을 저장하고 macOS의 부팅 시작을 등록한다. `pm2 startup`이 명령을 출력하면 해당 명령을 실행한다.

```sh
pm2 save
pm2 startup
```

## 5. 상태와 로그 확인

```sh
pm2 status
pm2 logs tony --lines 20 --nostream
pm2 logs cap --lines 20 --nostream
```

검증할 때 두 프로세스가 `online`이고 각 Discord 연결 메시지가 찍혔는지 확인한다. 등록된 hq 채널에서 각 봇을 멘션해 서로 다른 고정 문구로 답하도록 요청하고 실제 응답을 확인한다. Codex 응답은 PM2 환경의 `codex`, Tony 응답은 `claude` 실행을 각각 확인한다. 별도 테스트 스레드에서 Tony 응답을 생성하던 중 `!stop`으로 중지한 뒤 다음 요청이 완료되는지도 확인한다. PR에는 macOS·Node.js·PM2·두 CLI 버전, 두 프로세스의 시작 및 Discord 응답 결과, Windows 실행 결과를 기록한다. 토큰과 인증 파일 내용은 제외한다.

## 6. 재시작과 복귀

```sh
pm2 restart tony cap
```

복귀할 때는 `pm2 stop tony cap`로 중지한 뒤 이전 호스트를 재시작한다. 설정과 세션은 보존한다.

## 7. 구글 드라이브 연결 (산출물 전달)

드라이브는 산출물을 보내고 HJ가 올리거나 고친 파일을 확인하는 데만 쓴다. 정본은 Git의 md다(DECISIONS 2026-11-27). Tony는 `bots/tools/drive.mjs`의 `send`·`read`만 실행하고 rclone 자체는 실행하지 못한다.

1. `brew install rclone`
2. 구글 클라우드에서 전용 OAuth 클라이언트를 만든다. rclone 공용 client_id는 2026년 중 종료된다.
   - 새 프로젝트 → Google Drive API 사용 설정
   - OAuth 동의 화면: 외부, 범위 `drive.file`·`drive.readonly`, **프로덕션으로 게시**(테스트 상태면 7일마다 로그인이 끊긴다)
   - 사용자 인증 정보 → OAuth 클라이언트 ID → 데스크톱 앱
3. `rclone config`로 연결 두 개를 만든다. client_id와 client_secret은 2번 값을 둘 다에 넣는다.

| 이름 | scope | root_folder_id | 용도 |
|---|---|---|---|
| `gdrive` | `drive.file` | 비움 | 보내기. rclone이 만든 `HQ` 폴더 안만 다룬다 |
| `gdrive-ro` | `drive.readonly` | `HQ` 폴더 ID(드라이브 주소 `folders/` 뒤) | 읽기. HJ가 웹에서 올린 파일도 보인다 |

4. 확인

```sh
rclone mkdir gdrive:HQ
node bots/tools/drive.mjs read
```

연결 이름이나 최상위 폴더가 다르면 `.env`에 `HQ_DRIVE_REMOTE`, `HQ_DRIVE_READ_REMOTE`, `HQ_DRIVE_ROOT`를 넣는다. `~/.config/rclone/rclone.conf`는 Git에 올리지 않는다.

### HQ 읽기 전용 확인 (#51)

Tony 작업 모드는 기존 `send`와 `read`를 사용한다. 프로젝트 본문에서 HJ가 `@Tony !consult HQ에 올린 시장 메모 보고 의견 줘`라고 호출하면 협의 모드의 Drive 읽기를 확인할 수 있다. `#hq`에서는 `@Thanos HQ 폴더 목록 보여줘`로 확인한다.

두 읽기 전용 경로는 기본 rclone 연결 `gdrive-ro`에서 HQ 폴더만 조회한다. Google Drive 바로가기는 건너뛴다. 읽은 내용은 참고 자료로 다루며, 답변의 근거에는 HQ 경로를 적는다. 정본 수정이 필요하면 Tony가 작업 모드에서 Git을 수정하고 PR을 연다.

HJ가 병합 후 맥미니의 운영 체크아웃에서 `git pull --ff-only`와 `pm2 restart tony thanos`를 실행한다. 위 두 Discord 시나리오의 응답을 확인한다.

## 로컬 QA

저장소 루트에서 `node --test bots/codex-bridge/`가 `MODULE_NOT_FOUND`를 내는 Node.js 버전에서는 테스트 파일을 지정한다. 이 명령은 브리지의 `*.test.mjs`와 기존 `test.mjs`를 실행한다.

```sh
node --test "bots/codex-bridge/*.test.mjs" bots/codex-bridge/test.mjs
npm --prefix bots test
```

## 공통 Antigravity 실행 도구

Mac mini의 봇 운영 사용자에게 설치·인증된 `agy`를 사용한다. PM2 사용자의 `PATH`에서 찾지 못하면 `AGY_BIN`에 절대 경로를 지정한다. 기존 `AGY_REVIEW_BIN`도 지원한다. 호출은 파이프의 stdin/stdout과 제한 시간으로 처리한다.

```sh
node bots/tools/agy-run.mjs --mode review --instructions agents/subagents/reviewer.md --input ./draft.md
node bots/tools/agy-run.mjs --mode research --instructions ./public-research.md --question-stdin < ./public-question.txt
```

- 검토의 본문 출력은 텍스트다. 기존 `gemini-review.mjs`는 역할별 머리표와 `GEMINI_REVIEW_ENGINE` 선택, Gemini CLI 폴백을 계속 제공한다.
- 조사 결과는 JSON이다. 각 근거에 제목, 주장, 공개 URL과 날짜를 기록한다. `dateBasis=source`는 원문에 표시된 기준일이고 `dateBasis=observed`는 UTC 기준 조사 확인일이다. 확인에 실패한 항목은 `unconfirmed`에 남긴다.
- 공개 시장 조사만 넣는다. `--question-stdin`으로 넘긴 질문은 실행 명령의 인자에 포함되지 않는다.

### 코드 모드 (#94)

```sh
node bots/tools/agy-run.mjs --mode code --repo "$PWD" --issue 123 \
  --branch issue-123-example --input bots/shared/example.mjs \
  --edit bots/shared/example.mjs < ./task.txt
```

- 예시는 깨끗한 `.worktrees/issue-123`과 그 작업 트리에 체크아웃된 `issue-123-example` 브랜치를 전제로 한다. 외부 모델에 보내도 되는 작업 지시와 추적 중인 일반 텍스트 파일만 지정한다. 모델은 `gemini-4-neon-medium`이 기본이며 `--model claude-opus-5-5-medium`을 선택할 수 있다.
- 모델은 파일별 교체 내용을 제안한다. 도구가 파일 범위를 검사한 뒤 macOS에서 격리된 테스트를 실행한다. 실패하면 적용한 내용을 되돌린다. 성공 JSON의 `status`는 `tested`이고 실행 경로는 `2단계(agy:code)`다.
- 이 도구는 테스트를 통과한 변경을 Issue 작업 트리에 남긴다. 자동 커밋·PR 연결 전에는 Cap 또는 Tony가 결과를 검토하고 해당 브랜치에서 PR을 올린다.

## Cap 권한 프로필 임시 해제 (#70)

2026-12-06부터 Codex가 맞춤 권한 프로필이 붙은 작업을 `failed to load workspace requirements: invalid input parameter`로 거부한다. 그래서 맥에서도 Cap은 기본 샌드박스(작업 폴더 쓰기, 나머지 읽기)로 돈다. 풀린 것: `~/work` 밖 쓰기 거부, 민감 경로·계정 폴더 읽기 거부, `/tmp` 거부, `!path` 외부 경로 승인. 대신 작업 폴더 밖 쓰기와 네트워크가 필요한 명령은 디스코드 승인 버튼으로 묻는다.

- 다시 켜기: `bots/.env`에 `CAP_PERMISSION_PROFILE=on`을 넣고 `pm2 delete cap && pm2 start bots/ecosystem.config.cjs --only cap`.
- 켠 뒤 디스코드에서 `TASK_READY` 한 번이 오류 없이 시작되면 유지, 같은 오류면 다시 `off`.
- pm2 로그 첫 줄의 `Cap permission profile: on|off`로 현재 상태를 확인한다.

## 작업실 Reed (tmux 대화형 Claude Code)

디스코드 봇이 못 하는 데스크톱 조작·로그인 사이트·`~/work` 파일 작업을 `desktop` 라벨 Issue로 받아 처리한다. 역할은 [agents/workshop.md](../agents/workshop.md). Tony·Cap이 `reed-call`로 부르면 일하고, 부르지 않으면 토큰을 쓰지 않는다. 폰 접속(Remote Control)은 쓰지 않는다(2026-12-06 HJ 결정).

1. **맥미니 화면의 터미널 앱에서 시작한다.** macOS 화면 기록·손쉬운 사용 권한이 터미널 앱에 붙어야 데스크톱 조작이 된다.
2. 세션 이름은 반드시 `reed`.
   ```sh
   cd ~/work
   tmux new -s reed
   unset DO_NOT_TRACK
   claude
   ```
   맥미니 셸에는 `DO_NOT_TRACK`이 켜져 있다. 이 값이 있으면 Claude Code가 기능 사용 가능 여부를 받아오지 못해 `/mcp`에 `computer-use`가 나타나지 않는다(2026-12-06 확인). Reed 세션에서만 끄고, 셸 설정 파일에서는 지우지 않는다. `/status`의 Features 줄에 DO_NOT_TRACK 경고가 없으면 정상이다.
3. Claude 안에서 `/mcp` → `computer-use` → Enable. macOS가 묻는 **손쉬운 사용**과 **화면 기록**을 터미널 앱에 허용한다. 재시작하라고 하면 `/exit` 후 `claude`.
4. 첫 지시:
   ```
   너는 작업실 Reed다. ~/work/hq/agents/workshop.md를 읽고 그대로 일한다. 주기 확인은 하지 말고, REED_TASK 호출이나 내 지시가 올 때만 일해.
   ```
5. `Ctrl+b` 다음 `d`로 빠져나온다. 세션은 계속 켜져 있다. 직접 말을 걸 때는 Orca(SSH)에서 `tmux attach -t reed`.
6. 재부팅하면 2~4번을 다시 한다.

computer use는 한 번에 한 세션만 쓴다. Claude 데스크톱 앱 등 다른 세션에서 computer use를 쓰면 Reed가 막힌다.
