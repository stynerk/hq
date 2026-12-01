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
