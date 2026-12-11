---
slug: langchain
title: LangChain Personal Agent Hackathon
status: active
repo: stynerk/langchain
local_path: /Users/stynerk/work/langchain
discord:
  channel_id: null
  dev_thread_id: null
agents:
  service_pm:
    name: Tony
    persona: null
  dev_pm:
    name: Cap
    persona: null
gates:
  - name: 컨셉 확정
    due: null
    status: open
  - name: 최종 제출
    due: 2026-12-21T20:00+09:00
    status: open
# 무응답 점검·예약 점검 기본값(2026-12-01 HJ 결정: 모든 프로젝트 공통). 시각은 KST.
idle_check:
  after_minutes: 30
  max_minutes: 120
schedules:
  - id: check-1000
    at: "10:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-1500
    at: "15:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
  - id: check-2100
    at: "21:00"
    place: dev
    prompt: 정기 점검. 열린 PR·Issue를 확인하고 Tony 검토 대기를 먼저 처리한다. Cap이 Tony의 검토 결과나 다음 작업을 모른 채 멈춰 있으면 가장 급한 Issue 하나를 TASK_READY·REVIEW_CHANGES·QA_READY로 인계한다. 프로젝트 파일의 관문(gates) 기한과 대조해 늦은 작업을 짚는다. 변화가 없으면 한 줄로 끝낸다.
---

# LangChain Personal Agent Hackathon

2026 LangChain Personal Agent Hackathon 출품작. LangChain Deep Agents로, 매번 묻지 않아도 할 일을 알아차리고 다음 단계까지 준비하는 개인 에이전트를 만든다. 대상 사용자와 풀 문제는 미정.

## 목표와 성공 지표

- 미정. 컨셉 확정 때 HJ와 정한다. 심사 배점은 실제 유용성 30, 판단 정확성 25, 작업 완수 20, 개인화 15, 통제·추적 10.

## 이 프로젝트만의 규칙

- 저장소는 private. 공개 전환, 참가 신청, 제출은 HJ.
- 컨셉 확정 관문은 실제 사람이 가치 가설을 확인해야 통과한다(LEARNINGS 2026-12-11).

## 문서 지도

| 무엇 | 위치 |
|---|---|
| 요강 요약 | `docs/reference/CONTEST.md` |
| 기획 | `docs/product/` |
| QA | `docs/qa/CHECKLIST.md` |
| 결정, 인수인계, 시행착오 | `docs/team/` |
