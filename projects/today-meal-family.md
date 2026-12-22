---
slug: today-meal-family
title: Today Meal Family
status: active
repo: stynerk/Today_meal_family
local_path: /Users/stynerk/work/today-meal-family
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

# Today Meal Family

langchain 해커톤에서 만든 식단 비서(today-meal)의 다음 단계. 한 줄 정의, 대상 사용자, 성공 지표는 미정이며 서비스PM의 첫 작업으로 HJ와 정한다.

## 목표와 성공 지표

- 미정. 컨셉 확정 관문에서 HJ와 정한다.

## 이 프로젝트만의 규칙

- 저장소는 private. 공개 전환, 협업자 추가, 배포는 HJ.
- 가족 실제 데이터와 운영 비밀값은 저장소에 커밋하지 않는다.
- 출발점은 stynerk/langchain. 코드·결정을 옮길 때 출처를 적는다.

## 문서 지도

| 무엇 | 위치 |
|---|---|
| 기획 | `docs/product/` |
| QA | `docs/qa/CHECKLIST.md` |
| 결정, 인수인계, 시행착오 | `docs/team/` |
| 이전 단계(해커톤) | stynerk/langchain |
