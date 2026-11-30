import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {safeHQReadPath} from '../tools/drive.mjs';

export const DRIVE_TOOL = fileURLToPath(new URL('../tools/drive.mjs', import.meta.url));

// Accept plain words and single- or double-quoted arguments, without shell expansion.
export function permitsConsultDrive(command, tool = DRIVE_TOOL) {
  if (typeof command !== 'string' || /[\r\n\0]/.test(command)) return false;
  const word = /[\t ]*(?:'([^']*)'|"([^"$`\\]*)"|([^\s$&|;<>*?{}()[\]"'`\\!#~]+))/gy;
  const tokens = [];
  const source = command.trim();
  while (word.lastIndex < source.length) {
    const match = word.exec(source);
    if (!match) return false;
    tokens.push(match[1] ?? match[2] ?? match[3]);
    if (word.lastIndex < source.length && !/[\t ]/.test(source[word.lastIndex])) return false;
  }
  const [node, script, action, target] = tokens;
  if (node !== 'node' || script !== tool || action !== 'read' || tokens.length > 4) return false;
  try { safeHQReadPath(target ?? ''); return true; }
  catch { return false; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 32_768) break;
    }
    const event = JSON.parse(input);
    if (event.tool_name === 'Bash' && permitsConsultDrive(event.tool_input?.command)) process.exit(0);
  } catch {}
  process.stderr.write('협의 모드는 HQ 드라이브 읽기 명령만 허용합니다.\n');
  process.exitCode = 2;
}
