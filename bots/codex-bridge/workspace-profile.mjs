import {lstatSync, realpathSync} from 'node:fs';
import path from 'node:path';
import {codexProtectedWorkGlobs, isProtectedWorkPath} from '../shared/work-permissions.mjs';

function within(root, target) {
  const relative = path.relative(root, target);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`);
}

// The default macOS filesystem may treat case and Unicode spellings as aliases.
const comparable = value => value.normalize('NFC').toLowerCase();
const overlaps = (root, target) => within(comparable(root), comparable(target)) || within(comparable(target), comparable(root));

const containers = [
  '/', '/Users', '/Volumes', '/private', '/private/tmp', '/private/var', '/tmp', '/var', '/private/var/folders',
  '/System', '/bin', '/sbin', '/usr', '/Library', '/Applications', '/dev', '/etc', '/private/etc',
];
const gitToolchainPaths = [
  '/opt/homebrew/bin', '/opt/homebrew/Cellar', '/opt/homebrew/opt', '/opt/homebrew/lib', '/opt/homebrew/share',
  '/Library/Developer/CommandLineTools',
];

function exactPath(value) {
  return typeof value === 'string' && value.length > 1 && path.isAbsolute(value) &&
    path.normalize(value) === value && !/[\\*?\[\]{}\u0000-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(value) && !value.endsWith('/');
}

function pathVariants(target, realpath) {
  if (!exactPath(target)) throw new Error('Cap 비밀 경로 설정에 절대 경로가 필요합니다.');
  try {
    const actual = realpath(target);
    return actual === target ? [target] : [target, actual];
  } catch (error) {
    if (error.code === 'ENOENT') return [target];
    throw error;
  }
}

function policyPaths({home, hqRoot = path.join(home, 'work', 'hq'), privateDir, sensitiveRoots = [], realpath}) {
  const sensitive = [
    path.join(home, '.config', 'rclone'),
    path.join(home, '.ssh'),
    path.join(home, '.pm2'),
    path.join(home, '.codex'),
    path.join(home, '.claude'),
    path.join(home, '.claude.json'),
    path.join(home, '.aws'),
    path.join(home, '.gnupg'),
    path.join(home, '.git-credentials'),
    path.join(home, 'Library', 'Keychains'),
    path.join(home, 'Library', 'Application Support', 'orca', 'codex-accounts'),
    path.join(hqRoot, 'bots', '.env'),
    privateDir,
    ...sensitiveRoots,
  ].filter(Boolean);
  return {
    denies: [...new Set(sensitive.flatMap(target => pathVariants(target, realpath)))],
    githubPaths: pathVariants(path.join(home, '.config', 'gh'), realpath),
    attachmentRoot: path.join(home, '.hq-cap-attachments'),
  };
}

function canonicalTarget(target, access, realpath, lstat) {
  let stat;
  try {
    stat = lstat(target);
  } catch (error) {
    if (error.code !== 'ENOENT' || access !== 'write') throw error;
    // A new file can be granted exactly by path. Its existing parent must itself be canonical.
    const parent = path.dirname(target);
    if (!lstat(parent).isDirectory() || realpath(parent) !== parent) throw error;
    return target;
  }
  if ((!stat.isFile() && !stat.isDirectory()) || realpath(target) !== target) {
    throw new Error('경로 별칭');
  }
  return target;
}

export function validateOutsidePath({path: target, access, home, hqRoot, privateDir, sensitiveRoots,
  realpath = realpathSync.native, lstat = lstatSync}) {
  if (!exactPath(target) || !['read', 'write'].includes(access)) {
    throw new Error('경로 밖 승인은 절대 경로 하나와 read 또는 write가 필요합니다.');
  }
  home = realpath(home);
  const work = path.join(home, 'work');
  const {denies, githubPaths, attachmentRoot} = policyPaths({home, hqRoot, privateDir, sensitiveRoots, realpath});
  if (isProtectedWorkPath(target) || overlaps(work, target) ||
      containers.some(boundary => comparable(boundary) === comparable(target)) ||
      [attachmentRoot, path.join(home, '.hq-cap-git'), ...gitToolchainPaths, ...denies, ...githubPaths]
        .some(boundary => overlaps(boundary, target))) {
    throw new Error('이 경로는 범위 밖 권한으로 승인할 수 없습니다.');
  }
  try {
    return {path: canonicalTarget(target, access, realpath, lstat), access};
  } catch {
    throw new Error('실제 경로를 지정하세요. 링크는 허용되지 않으며 새 파일의 상위 폴더는 있어야 합니다.');
  }
}

export function macWorkspaceThreadOptions({home, cwd, hqRoot, privateDir, sensitiveRoots, readOnly, grant,
  attachmentDirectory, gitTransport, realpath = realpathSync.native, lstat = lstatSync}) {
  home = realpath(home);
  const requestedWork = path.join(home, 'work');
  const work = realpath(requestedWork);
  const actualCwd = realpath(cwd);
  const actualHqRoot = realpath(hqRoot);
  if (work !== requestedWork || !within(work, actualCwd) || !within(work, actualHqRoot)) {
    throw new Error('등록된 Cap 작업 폴더는 ~/work 안의 실제 폴더여야 합니다.');
  }
  if (readOnly && grant) throw new Error('읽기 전용 Cap 세션에서 경로 승인을 사용할 수 없습니다.');
  const options = {home, hqRoot: actualHqRoot, privateDir, sensitiveRoots, realpath};
  const {denies, githubPaths, attachmentRoot} = policyPaths(options);
  const permissions = readOnly ? 'hq-work-read' : grant ? 'hq-work-approved' : 'hq-work-write';
  const filesystem = {
    ':minimal': 'read',
    // Codex's macOS platform defaults otherwise make /tmp writable.
    ':tmpdir': 'deny',
    ':slash_tmp': 'deny',
    ':workspace_roots': {'.': readOnly ? 'read' : 'write'},
    '/': Object.fromEntries(codexProtectedWorkGlobs().map(glob => [glob, 'deny'])),
  };
  if (readOnly) filesystem[actualHqRoot] = 'read';
  if (attachmentDirectory) {
    // A loaded Codex thread keeps its original filesystem policy on resume.
    // Keep the per-session read scope fixed and stage files only for the active turn.
    if (path.dirname(attachmentDirectory) !== attachmentRoot || !/^[a-f0-9]{64}$/.test(path.basename(attachmentDirectory)) ||
        !lstat(attachmentDirectory).isDirectory() || realpath(attachmentDirectory) !== attachmentDirectory) {
      throw new Error('Cap 첨부 세션의 읽기 경로가 올바르지 않습니다.');
    }
    filesystem[attachmentDirectory] = 'read';
  }
  if (grant) {
    const approved = validateOutsidePath({...options, lstat, path: grant.path, access: grant.access});
    filesystem[approved.path] = approved.access;
  }
  const [githubConfig] = githubPaths;
  // Keep the existing gh workflow in write lanes without allowing config writes or widening a symlinked path.
  if (!readOnly && githubPaths.length === 1 && !denies.some(target => overlaps(target, githubConfig))) {
    filesystem[githubConfig] = 'read';
  } else {
    for (const target of githubPaths) filesystem[target] = 'deny';
  }
  if (!readOnly) {
    // macOS's minimal profile cannot run the installed Homebrew Git/GitHub tools by default.
    for (const target of [...gitToolchainPaths, ...(gitTransport?.readableFiles ?? [])]) filesystem[target] = 'read';
  }
  for (const target of denies) filesystem[target] = 'deny';
  const profile = {filesystem};
  if (!readOnly) {
    profile.workspace_roots = {[work]: true};
    profile.network = {enabled: true};
  }
  return {
    cwd: actualCwd,
    permissions,
    config: {
      // Workspace routing reloads this config without the top-level RPC selection.
      default_permissions: permissions,
      permissions: {[permissions]: profile},
      ...(!readOnly && gitTransport ? {shell_environment_policy: {set: gitTransport.environment}} : {}),
    },
    // Native escalations under auto_review may be granted before a Discord request arrives.
    approvalPolicy: readOnly ? 'never' : {granular: {
      sandbox_approval: false,
      rules: false,
      request_permissions: false,
      mcp_elicitations: false,
      skill_approval: false,
    }},
    approvalsReviewer: 'auto_review',
  };
}

// 2026-12-06 #70: Codex turn/start fails with "failed to load workspace requirements" whenever a custom
// permission profile is attached. Until Codex fixes it, macOS Cap runs on the default sandbox unless
// CAP_PERMISSION_PROFILE=on is set in bots/.env (or the process environment).
export function capPermissionProfileEnabled({isMac, settings = {}, env = {}}) {
  if (!isMac) return false;
  const value = String(settings.CAP_PERMISSION_PROFILE ?? env.CAP_PERMISSION_PROFILE ?? 'off').trim().toLowerCase();
  return value === 'on';
}
