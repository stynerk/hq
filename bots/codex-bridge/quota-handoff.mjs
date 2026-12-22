import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

const exec = promisify(execFile);
const REPO = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\/[a-z0-9_.-]+$/i;
const GITHUB_LOGIN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const KEYWORDS = new Set(['TASK_READY', 'REVIEW_CHANGES', 'QA_READY']);
const STATUSES = new Map([
  ['running', '시작 후 결과 미확인'], ['completed', '응답 완료'], ['failed', '응답 실패'], ['interrupted', '중지'],
]);
const PHASES = new Map([['normal', '일반'], ['save', '절약'], ['tony', 'Tony 대행']]);
const validIssue = number => Number.isSafeInteger(number) && number > 0;

export class QuotaIdleGate {
  constructor({busy, sample}) {
    this.busy = busy;
    this.sample = sample;
    this.pending = null;
  }

  run() {
    if (this.pending) return this.pending;
    if (this.busy()) return null;
    this.pending = Promise.resolve().then(this.sample).finally(() => {this.pending = null;});
    return this.pending;
  }
}

export function quotaIssue(route, message, reg) {
  const issue = route.keyword?.issue;
  const project = route.project;
  if (route.mode !== 'execute' || route.place !== 'dev' || !KEYWORDS.has(route.keyword?.keyword) || !validIssue(issue) ||
      !reg.guildId || message.guildId !== reg.guildId || !reg.claudeBotId || message.author?.id !== reg.claudeBotId ||
      message.author.bot !== true || message.webhookId || !project || project.status !== 'active' ||
      !project.devThreadId || message.channel?.id !== project.devThreadId || !REPO.test(project.repo || '')) return null;
  return {project: project.slug, repo: project.repo, issue, devThreadId: project.devThreadId,
    guildId: reg.guildId, ownerId: reg.ownerId, tonyId: reg.claudeBotId};
}

function trustedRecord(reg, project, record) {
  return project.status === 'active' && record && record.repo === project.repo && REPO.test(record.repo) &&
    record.devThreadId === project.devThreadId && record.guildId === reg.guildId && record.ownerId === reg.ownerId &&
    record.tonyId === reg.claudeBotId && validIssue(record.issue) && STATUSES.has(record.status);
}

export async function recordQuotaHandoff(transition, records, registry, run = exec) {
  const from = PHASES.get(transition.previous);
  const to = PHASES.get(transition.phase);
  const revision = transition.revision;
  if (!from || !to || !validIssue(revision)) return false;
  const reg = registry();
  if (!reg) return false;
  const targets = new Map(reg.projects.flatMap(project => {
    const record = Object.hasOwn(records, project.slug) && records[project.slug];
    return trustedRecord(reg, project, record) ? [[`${record.repo.toLowerCase()}#${record.issue}`, record]] : [];
  }));
  if (!targets.size) return true;
  const gh = async (...args) => (await run('gh', ['api', '--hostname', 'github.com', ...args], {
    encoding: 'utf8', timeout: 5_000, maxBuffer: 512 * 1024, windowsHide: true,
    env: {...process.env, GH_PROMPT_DISABLED: '1'},
  })).stdout.trim();
  try {
    const login = await gh('user', '--jq', '.login');
    if (!GITHUB_LOGIN.test(login)) return false;
    const recorded = await Promise.allSettled([...targets.values()].map(async record => {
      const {repo, issue, status} = record;
      const endpoint = `repos/${repo}/issues/${issue}`;
      const kind = await gh(endpoint, '--jq', 'if .pull_request then "pull" else .state end');
      if (kind === 'closed' || kind === 'pull') return true;
      if (kind !== 'open') return false;
      const marker = `<!-- hq-quota-handoff:${revision}:${transition.previous}:${transition.phase} -->`;
      const found = await gh(`${endpoint}/comments`, '--paginate', '--jq',
        `.[] | select(.user.login == "${login}" and (.body | endswith("${marker}"))) | .id`);
      if (found) return /^\d+(\n\d+)*$/.test(found);
      const current = registry();
      if (!current?.projects.some(project => project.slug === record.project && trustedRecord(current, project, record))) return false;
      const body = [
        `Codex 한도 단계 전환 예정 (${from} → ${to})`,
        `브릿지에서 확인한 마지막 Cap 요청은 ${STATUSES.get(status)} 상태입니다.`,
        '남은 작업은 이 Issue와 연결된 PR 기록을 확인해 이어가 주세요.',
        marker,
      ].join('\n\n');
      const created = await gh(`${endpoint}/comments`, '--method', 'POST', '--raw-field', `body=${body}`, '--jq', '.id');
      return /^\d+$/.test(created);
    }));
    return recorded.every(result => result.status === 'fulfilled' && result.value === true);
  } catch { return false; }
}
