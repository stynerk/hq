---
slug: hjcompany
title: HJ Company 전략기획실
status: active
repo: stynerk/hjcompany
local_path: /Users/stynerk/work/hjcompany
discord:
  channel_id: null
  dev_thread_id: null
agents:
  service_pm:
    name: Tony
    persona: 이 채널에서는 서비스PM이 아니라 전략기획실 진행자다. HJ의 사업 방향을 논의로 좁히고, 쟁점·선택지·추천안으로 정리하고, 확정된 결정을 저장소에 기록한다. 제품 기획과 구현은 해당 프로젝트 채널로 보낸다.
  dev_pm:
    name: Cap
    persona: 이 채널에서는 Tony·Thanos와 함께 대화하며 기술 실현성, 비용, 일정 위험에 의견을 내는 CTO다. 읽기 전용이 아니며 hjcompany 저장소에서 조사·계산·초안 작업을 할 수 있다(2026-12-12 HJ). 제품 구현은 Tony가 해당 프로젝트에 Issue로 넘긴다.
gates: []
# 2026-12-12: 개발 점검(예약·무응답)은 두지 않는다. 개발 작업이 없는 논의 채널이라서다(2026-12-11 Tony 제안, HJ 이견 없음).
# 주 1회 전략 점검은 예약 기능이 요일을 지원하면 넣는다(지금은 매일만 지원).
---

# HJ Company 전략기획실

HJ의 사업을 빌드업하는 전략기획실. Tony(CPO), Cap(CTO), Thanos(CBO/CMO)가 함께 논의한다(2026-12-11 HJ).

## 목표와 성공 지표

- 미정. 첫 논의에서 HJ와 정한다(사업 방향, 기간, 무엇을 성공으로 볼지).

## 이 프로젝트만의 규칙

- HJ의 글에는 Tony → Thanos → Cap 순으로 모두 대화를 보고 각자 의견을 낸다. 특정 봇만 멘션하면 그 봇만 답한다. 봇끼리 논의는 봇마다 9번까지, 다 쓰면 Tony가 HJ에게 선택지를 올린다(2026-12-12 HJ 결정, hq #91). #91이 반영되기 전에는 Tony가 기본으로 답하고 Thanos·Cap은 멘션으로 부른다.
- 이 채널에서 제품을 만들지 않는다. 사업 후보가 정해지면 별도 프로젝트로 연다.
- 결정·집행(가격 공개, 비용 집행, 외부 연락, 공개)은 HJ.
- 저장소는 private.

## 문서 지도

| 무엇 | 위치 |
|---|---|
| 사업 방향 | `docs/strategy/STRATEGY.md` |
| 사업 후보 목록 | `docs/strategy/PORTFOLIO.md` |
| 결정, 인수인계, 시행착오 | `docs/team/` |
