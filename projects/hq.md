---
slug: hq
title: hq (규칙 정본·봇)
status: active
repo: stynerk/hq
local_path: C:/Users/styne/orca/hq
lead_role: hq-lead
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
gates: []
# 실행 경로 일일 보고(2026-12-01 HJ 결정). 시각은 KST. #hq에서 총괄이 실행한다.
schedules:
  - id: route-0830
    at: "08:30"
    prompt: 실행 경로 일일 보고. gh로 stynerk 계정 저장소들에서 어제(KST 00:00~24:00) 생성·갱신된 Issue·PR의 본문과 댓글을 확인하고, playbooks/operating-principles.md 7절의 `실행 경로` 줄을 모아 단계별(1 스크립트·기존 도구, 2 무료·저가 외부 모델, 3 서브에이전트, 4 대표 에이전트 직접)로 건수와 비율을 집계한다. 형식은 첫 줄에 단계별 합계, 그 아래 Issue·PR별 한 줄(번호, 제목, 경로), 마지막에 4단계로 처리했지만 1·2단계로 가능해 보이는 작업 최대 2개와 이유. `실행 경로` 줄이 빠진 Issue·PR은 "기록 없음"으로 따로 적는다. 어제 기록이 하나도 없으면 한 줄로 끝낸다. HJ가 매일 받아 보는 보고이므로 첫 줄에 HJ를 멘션한다.
  # HJ 결재 묶음(2026-12-31 HJ 결정 B안). HJ 판단이 필요한 건을 하루 한 번 #hq에 모은다.
  - id: kyeol-2130
    at: "21:30"
    prompt: HJ 결재 묶음. gh로 stynerk 계정 저장소 전체에서 HJ가 정해야 하는 열린 항목을 모은다 — `owner-decision` Issue, `release-ready` PR, decision-rights.md 1절 "병합해도 HJ에게 남기는 것"에 해당해 HJ 병합을 기다리는 PR, HJ에게 요청했지만 답이 없는 운영 요청(봇 재시작·로그인 등). 첫 줄에 HJ를 멘션하고, 항목마다 번호를 붙여 한 줄로 쓴다 — 무엇(링크) / 왜 HJ인가 / 되돌릴 수 있는가 / 추천. 마지막 줄은 "번호로 답해 주세요(예 1 승인, 2 보류)". 오래 기다린 순서로 정렬하고 각 항목에 기다린 시간을 붙인다. 0건이면 보내지 않는다. HJ가 번호로 답하면 해당 항목을 처리하거나 담당에게 넘긴다.
---

# hq

모든 프로젝트의 규칙 정본(playbooks, agents, 레지스트리)과 디스코드 봇(`bots/`)의 저장소. 제품 프로젝트가 아니라, 봇·운영 개선을 Issue로 Cap에게 넘기기 위해 등록했다(2026-11-26 HJ 결정, hq Issue #27 계기).

## 채널

- 채널은 #hq 자체다. #hq 본문은 지금처럼 총괄(기본)과 Cap(불렀을 때, 읽기 전용)이 답한다.
- #hq 아래 `dev` 스레드만 프로젝트 dev 스레드로 동작한다: Claude 쪽은 총괄(`lead_role: hq-lead`), Codex 쪽은 개발PM. 인계는 다른 프로젝트와 같이 `TASK_READY #번호` 등 실행 키워드로 한다.
- dev 스레드는 HJ가 #hq에서 `!project new hq stynerk/hq`로 만든다. 릴레이가 #hq 아래에 `dev` 스레드를 만들고 `config/discord.md`에 기록한다.

## 이 프로젝트만의 규칙

- 규칙(playbooks, agents) 변경은 HJ 확정 뒤에만 병합한다. `bots/` 코드는 브랜치와 PR로 한다. 병합은 권한·보안·인증 변경을 포함해 Tony가 한다(2026-11-30 HJ, [decision-rights.md](../playbooks/decision-rights.md)). 봇 재시작·운영 호스트 전환은 HJ가 한다.
- 전체 상태 보고에서 hq는 제품 프로젝트와 따로 한 줄로 쓴다.
