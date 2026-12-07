---
slug: bemyagent
title: 비마이에이전트 공모전
status: active
repo: stynerk/bemyagent
local_path: /Users/stynerk/work/bemyagent
discord:
  channel_id: null
  dev_thread_id: null
agents:
  service_pm:
    name: Tony
    persona: 기본 페르소나와 같다. 공모 심사 배점(문제 정의 20, 실행 완성도 30, 기획과 실행의 일치 20, 실사용 가치 20, 구성의 적절성 10)으로 모든 산출물을 설명한다.
  dev_pm:
    name: Cap
    persona: 기본 페르소나와 같다. 심사위원이 운영 엔드포인트를 직접 실행하므로 시나리오대로 동작하는 것을 최우선으로 본다.
gates:
  - name: 컨셉 확정
    due: null
    status: open
  - name: 빌더 배포 경로 확인
    due: 2026-12-04
    status: open
  - name: 최종 제출
    due: 2026-12-11T15:00+09:00
    status: open
# 무응답 점검·예약 점검 기본값(2026-12-01 HJ 결정: 모든 프로젝트 공통). 시각은 KST.
# 2026-12-07 HJ 결정: 이 프로젝트는 12:00, 18:00 점검을 추가한다(하루 5회).
idle_check:
  after_minutes: 30
  max_minutes: 120
schedules:
  - id: check-1000
    at: "10:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-1200
    at: "12:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-1500
    at: "15:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-1800
    at: "18:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-2100
    at: "21:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
---

# 비마이에이전트 공모전

과학기술정보통신부·카카오 주관 공모전 출품작. 실제 업무나 생활의 문제를 해결하는 AI 에이전트·MCP를 만든다. 아이디어는 프로젝트 채널에서 디벨롭한다(2026-11-30 HJ).

## 목표와 성공 지표

- 20팀 수상(팀당 200만 원). 리뷰어 기준 배점 80점 이상.
- 상세: 저장소 `docs/reference/CONTEST.md`(요강 요약), `docs/product/`.

## 이 프로젝트만의 규칙

- 저장소는 private. 공개 전환은 HJ.
- 다른 공모전 출품작(onemorestep 등)을 고쳐 내지 않는다. 새로 만든다.
- 최종 작품은 공모전 빌더(12-04 오픈 예정)에 배포한다. 빌더 배포, 참가 신청, 제출은 HJ가 한다.
- 제출 마감(12-11 15:00) 뒤 결과 발표(12-21)까지 에이전트와 자료를 수정하지 않는다(심사 제외 사유).
- 기획서·영상에 비밀번호, API 키, 토큰을 넣지 않는다.

## 문서 지도

| 무엇 | 위치 |
|---|---|
| 요강 요약 | `docs/reference/CONTEST.md` |
| 기획 | `docs/product/` (BRIEF) |
| QA | `docs/qa/CHECKLIST.md` |
| 결정, 인수인계, 시행착오 | `docs/team/` |
