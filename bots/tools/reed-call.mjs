#!/usr/bin/env node
// 작업실 Reed(맥미니 tmux `reed` 세션의 대화형 Claude Code)를 필요할 때만 깨운다(2026-12-06 HJ 결정, hq #66).
// AI를 쓰지 않는다. Issue를 확인하고 고정 문구 한 줄만 세션에 넣는다. Issue 제목·본문은 넣지 않는다.
//
// 사용: node <hq>/bots/tools/reed-call.mjs stynerk/<저장소>#<번호>
// 종료 코드: 0 호출함, 1 인자·Issue 문제(열림·desktop 라벨), 2 Reed 세션 꺼짐, 3 그 밖의 실패
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const execP = promisify(execFile);
export const SESSION = 'reed';
export const SHELLS = new Set(['zsh', 'bash', 'sh', 'fish', '-zsh', '-bash', 'login']);
export const USAGE = '사용: reed-call.mjs stynerk/<저장소>#<번호>';
const TARGET = /^stynerk\/([A-Za-z0-9][A-Za-z0-9._-]{0,99})#([1-9][0-9]{0,6})$/;

export function parseTarget(arg) {
  const m = typeof arg === 'string' ? TARGET.exec(arg) : null;
  if (!m || m[1].includes('..')) return null;
  return {owner: 'stynerk', repo: m[1], number: Number(m[2]), text: `stynerk/${m[1]}#${m[2]}`};
}

export async function reedCall(arg, {run = (cmd, args) => execP(cmd, args), log = console.log} = {}) {
  const target = parseTarget(arg);
  if (!target) return {code: 1, message: `${USAGE}\nstynerk 계정 저장소와 숫자 Issue 번호만 받는다.`};
  let issue;
  try {
    const {stdout} = await run('gh', ['api', `repos/${target.owner}/${target.repo}/issues/${target.number}`]);
    issue = JSON.parse(stdout);
  } catch {
    return {code: 1, message: `${target.text}: Issue를 찾지 못했다.`};
  }
  if (issue.pull_request) return {code: 1, message: `${target.text}: PR이 아니라 Issue여야 한다.`};
  if (issue.state !== 'open') return {code: 1, message: `${target.text}: 열린 Issue가 아니다.`};
  if (!(issue.labels || []).some(l => l?.name === 'desktop')) return {code: 1, message: `${target.text}: desktop 라벨이 없다. 라벨을 먼저 붙인다.`};
  try { await run('tmux', ['has-session', '-t', SESSION]); }
  catch { return {code: 2, message: 'Reed 세션이 꺼져 있다. HJ에게 Reed를 다시 띄워 달라고 알린다(bots/INSTALL.md 작업실 Reed).'}; }
  // A pane left at the shell would run the line as a command (2026-12-07: "command not found: REED_TASK").
  let current = '';
  try { current = (await run('tmux', ['display-message', '-p', '-t', SESSION, '#{pane_current_command}'])).stdout.trim(); } catch {}
  if (SHELLS.has(current)) return {code: 2, message: `Reed 세션에서 Claude가 꺼져 있다(현재 ${current}). HJ에게 Reed 세션에서 claude를 다시 켜 달라고 알린다.`};
  try {
    await run('tmux', ['send-keys', '-t', SESSION, '-l', `REED_TASK ${target.text}`]);
    await run('tmux', ['send-keys', '-t', SESSION, 'Enter']);
  } catch {
    return {code: 3, message: 'Reed 세션에 입력하지 못했다.'};
  }
  log(`Reed 호출: REED_TASK ${target.text}`);
  return {code: 0, message: `Reed를 호출했다: ${target.text}. 결과는 Issue 댓글로 확인한다.`};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await reedCall(process.argv[2]);
  (result.code === 0 ? console.log : console.error)(result.message);
  process.exitCode = result.code;
}
