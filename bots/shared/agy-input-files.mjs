import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {isProtectedWorkPath} from './work-permissions.mjs';

const rejected = () => new Error('Antigravity에는 작업 폴더 안의 보호되지 않은 일반 파일만 전달할 수 있습니다.');

function inside(root, target) {
  const relative = path.relative(root, target);
  return !!relative && !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

export function isProtectedAgyPath(relative) {
  const portable = relative.replaceAll(path.sep, '/').normalize('NFC').toLowerCase();
  return isProtectedWorkPath(portable) || portable.split('/').some(part =>
    ['.git', 'private', '.ssh', '.aws', '.gnupg', '.codex', '.claude', '.gemini'].includes(part) ||
    /^(?:auth|credentials|secrets?|tokens?)\.(?:json|toml|ya?ml|txt)$/i.test(part));
}

export function readAgyInput(file, {
  root = path.join(os.homedir(), 'work'), cwd = process.cwd(), maxBytes,
} = {}) {
  if (typeof file !== 'string' || !Number.isSafeInteger(maxBytes) || maxBytes < 0) throw rejected();
  try {
    const workRoot = fs.realpathSync.native(root);
    const target = path.resolve(cwd, file);
    if (!inside(workRoot, target) || isProtectedAgyPath(path.relative(workRoot, target)) ||
        fs.realpathSync.native(target) !== target) throw rejected();
    const original = fs.lstatSync(target);
    if (!original.isFile() || original.nlink !== 1 || original.size > maxBytes) throw rejected();
    const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);
    const fd = fs.openSync(target, flags);
    try {
      const actual = fs.fstatSync(fd);
      if (!actual.isFile() || actual.nlink !== 1 || actual.dev !== original.dev || actual.ino !== original.ino ||
          actual.size > maxBytes || fs.realpathSync.native(target) !== target) throw rejected();
      const bytes = Buffer.alloc(actual.size + 1);
      const read = fs.readSync(fd, bytes);
      if (read !== actual.size || read > maxBytes) throw rejected();
      return {path: target, bytes: read, text: new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, read))};
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    throw rejected();
  }
}
