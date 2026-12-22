# 프로젝트 레지스트리

프로젝트 하나에 파일 하나. 디스코드 릴레이와 Codex 브릿지는 이 폴더를 읽어 채널마다 어떤 프로젝트, 어떤 작업 폴더, 어떤 페르소나로 답할지 정한다. 그래서 프론트매터는 정확해야 한다. 값을 모르면 `null`로 두고 추정하지 않는다.

## 목록

| slug | 이름 | 상태 | 저장소 |
|---|---|---|---|
| [onemorestep](onemorestep.md) | onemorestep (미리내) | active | stynerk/onemorestep |
| [our-adventure](our-adventure.md) | Our Adventure | active | stynerk/OurAdventure |
| [bemyagent](bemyagent.md) | 비마이에이전트 공모전 | paused | stynerk/bemyagent (private) |
| [langchain](langchain.md) | LangChain Personal Agent Hackathon | active | stynerk/langchain (private) |
| [hjcompany](hjcompany.md) | HJ Company 전략기획실 | active | stynerk/hjcompany (private) |
| [today-meal-family](today-meal-family.md) | Today Meal Family | active | stynerk/Today_meal_family (private) |

`status`: `active`(에이전트가 스스로 일한다), `paused`(HJ가 부를 때만 답한다), `archived`(답하지 않는다).

## 형식

```markdown
---
slug: example                       # 파일 이름과 같게
title: 사람이 부르는 이름
status: active                      # active | paused | archived
repo: owner/repo
local_path: C:/Users/styne/orca/projects/example
discord:
  channel_id: "123"                 # 따옴표로. 숫자로 쓰면 큰 수가 깨진다
  dev_thread_id: null
agents:
  service_pm:
    name: 서비스PM                   # 페르소나 이름. 미정이면 역할 이름
    persona: null                   # 기본 페르소나와 다른 점만 한두 줄
  dev_pm:
    name: 개발PM
    persona: null
gates:                              # HJ 사전 승인이 필요한 관문
  - name: 컨셉 확정
    due: null
    status: open                    # open | passed
# 무응답·예약 점검 기본값. 모든 프로젝트에 넣는다(2026-12-01 HJ 결정). 끄려면 지우지 말고 !schedule pause.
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

# 이름

한 줄 정의. 누구의 어떤 문제를 푸는가.

## 목표와 성공 지표
## 이 프로젝트만의 규칙
## 문서 지도
## 구조 전환 상태
```
