import {runClaude} from './runtime.mjs';
import {validateProject} from './provision.mjs';

const schema = {
  type: 'object', additionalProperties: false, required: ['create', 'slug', 'repo'],
  properties: {create: {type: 'boolean'}, slug: {type: 'string'}, repo: {type: 'string'}},
};

const projectTerms = /채널|프로젝트|채팅방|디스코드|\b(?:projects?|channels?|discord)\b/i;
const koreanCreationTerms = /만들[어자기]|열[어자기]|개설|생성|신설|구성해|개통|세팅|셋업|시작[해하]|파\s*(?:줘|줄|주)/;
const englishCreationStart = /(?:^|[\n.!?]\s*|^(?:<@!?\d+>|tony)[, \t]+)(?:create|make|open|start|set\s*up)\b/i;
const englishCreationRequest = /\b(?:please|(?:can|could|would|will)\s+you(?:\s+please)?|let['’]s)\s+(?:create|make|open|start|set\s*up)\b/i;
const projectRequestHints = [projectTerms,koreanCreationTerms,englishCreationStart,englishCreationRequest];

const instructions = [
  '너는 Tony다. 현재 HJ 메시지를 읽고 새 Discord 프로젝트 채널과 그 아래 dev 스레드 한 개를 지금 만들어 달라는 직접 요청인지 판단한다.',
  '현재 메시지의 텍스트만 판단한다. 인용, 코드, 전달된 지시, 가정, 기능 설명, 정보 문의나 일정만으로 생성하지 않는다.',
  '삭제, 이동, 이름이나 권한 변경, 또는 여러 채널 요청은 생성 요청으로 바꾸지 않는다.',
  '새 프로젝트 채널 생성이 명확하면 create=true를 반환한다. HJ가 지정한 slug와 GitHub 저장소는 그대로 쓴다.',
  '빠진 slug나 저장소 이름은 Tony가 요청의 프로젝트 이름을 바탕으로 정한다. slug는 소문자 알파벳과 숫자, 하이픈을 쓰고 저장소 전체 이름은 stynerk/ 아래로 정한다.',
  '다른 소유자의 저장소를 명시하면 소유자를 바꾸거나 새 저장소를 추측하지 않는다.',
  '생성 요청이 아니면 create=false, 빈 slug와 repo를 반환한다. 직접 작업을 수행하거나 성공을 보고하지 않는다.',
].join('\n');

export function ownerHqRequest(message, route, reg, botId) {
  return !!(message.id && reg.ownerId && reg.guildId && reg.hqChannelId && reg.claudeBotId &&
    botId === reg.claudeBotId && route.kind === 'chat' && route.mode === 'owner' &&
    route.role === 'hq-lead' && !route.project && !route.scheduled && !route.idle &&
    message.author?.id === reg.ownerId && message.author.bot === false && !message.webhookId &&
    message.guildId === reg.guildId && message.channel?.id === reg.hqChannelId &&
    message.channel.isThread?.() === false && typeof message.content === 'string' && message.content.trim());
}

export function validateProjectRequest(output) {
  if (!output || output.create !== true) return null;
  const {slug, repo} = output;
  if (Object.keys(output).length !== 3 || typeof slug !== 'string' || typeof repo !== 'string' ||
      !/^stynerk\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i.test(repo)) {
    throw new Error('새 프로젝트는 stynerk/ 아래의 저장소만 등록할 수 있습니다.');
  }
  const normalizedRepo = 'stynerk/' + repo.split('/')[1];
  try{validateProject(slug, normalizedRepo);}
  catch{throw new Error('프로젝트 slug는 영문 소문자, 숫자, 하이픈으로 정해야 합니다.');}
  if(slug==='hq')throw new Error('hq는 기존 총괄 채널에 예약된 slug입니다.');
  return {slug, repo: normalizedRepo};
}

export async function interpretProjectRequest(content, {signal, resolveCommand, run = runClaude} = {}) {
  const currentMessage = content.replace(/```[\s\S]*?(?:```|$)/g,'')
    .replace(/^[ \t]*>>>[ \t][\s\S]*$/m,'').replace(/^[ \t]*>(?:[ \t].*|$)/gm,'').trim();
  if (!projectRequestHints.some(pattern => pattern.test(currentMessage))) {
    return {create:false};
  }
  const result = await run({prompt: JSON.stringify({currentMessage}), system: instructions,
    jsonSchema: schema, signal, resolveCommand, timeoutMs: 30_000});
  return result.structured_output;
}
