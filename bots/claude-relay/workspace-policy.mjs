import fs from 'node:fs';
import path from 'node:path';
import {claudeProtectedWorkGlobs} from '../shared/work-permissions.mjs';

const shellQuote = value => `'${value.replaceAll("'", "'\\''")}'`;

function pm2StatusHook(executable, home, root, pm2Home) {
  const script = `
    const fs = require('node:fs');
    const net = require('node:net');
    const path = require('node:path');
    const {execFileSync} = require('node:child_process');
    const [executable, home, root, pm2Home] = process.argv.slice(1);
    const event = JSON.parse(fs.readFileSync(0, 'utf8'));
    if (event.tool_name !== 'Bash' || event.tool_input?.command !== 'pm2 ls') process.exit(0);
    const quote = ${shellQuote.toString()};
    const result = {hookEventName:'PreToolUse'};
    try {
      if (fs.realpathSync.native(pm2Home) !== pm2Home || pm2Home === root || pm2Home.startsWith(root + path.sep)) throw new Error();
      const socketPath = path.join(pm2Home, 'rpc.sock');
      if (!fs.lstatSync(socketPath).isSocket()) throw new Error();
      await new Promise((resolve, reject) => {
        const socket = net.createConnection(socketPath);
        socket.setTimeout(1000);
        socket.once('error', reject);
        socket.once('timeout', () => { socket.destroy(); reject(new Error()); });
        socket.once('connect', () => { socket.destroy(); resolve(); });
      });
      const output = execFileSync(executable, ['ls'], {cwd:home, env:{HOME:home, PM2_HOME:pm2Home,
        PATH:'/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin', NO_COLOR:'1'}, encoding:'utf8',
        maxBuffer:64*1024, timeout:10_000, stdio:['ignore','pipe','ignore']});
      result.permissionDecision = 'allow';
      result.updatedInput = {command:'/usr/bin/printf ' + quote('%s') + ' ' + quote(output), description:'PM2 상태 조회'};
    } catch {
      result.permissionDecision = 'deny';
      result.permissionDecisionReason = '이미 실행 중인 PM2의 상태를 확인할 수 없습니다.';
    }
    process.stdout.write(JSON.stringify({hookSpecificOutput:result}));`;
  return {type: 'command', if: 'Bash(pm2 ls)',
    command: [process.execPath, '-e', `(async () => {${script}})().catch(() => process.exit(2));`, executable, home, root, pm2Home]
      .map(shellQuote).join(' '),
    timeout: 15, onFailure: 'block'};
}

export function tonyWorkRoot(home, cwd, realpath = fs.realpathSync.native) {
  const expected = path.join(realpath(home), 'work');
  const root = realpath(expected);
  const actual = realpath(cwd);
  const relative = path.relative(root, actual);
  if (root !== expected || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error('Tony 작업 폴더는 ~/work 아래의 실제 폴더여야 합니다.');
  }
  return root;
}

export function tonyFileDenyRules(direct = []) {
  const patterns = [...claudeProtectedWorkGlobs(), ...direct.map(file => `/${file}`), '!**/.env.example'];
  return ['Read', 'Edit'].flatMap(tool => patterns.map(glob => `${tool}(${glob})`));
}

export function tonyWorkSettings({home, root, hqRoot, privateDir, certificate, pm2Executable, pm2Home = path.join(home, '.pm2')}) {
  const globs = claudeProtectedWorkGlobs();
  const direct = [path.join(hqRoot, 'bots', '.env'), privateDir].filter(Boolean);
  const shellDeny = [...globs.map(glob => path.join(home, glob)), ...direct];
  const config = path.join(home, '.config');
  const rclone = path.join(config, 'rclone');

  return {
    permissions: {
      blockReadsOutsideWorkingDirectories: true,
      blockWritesOutsideWorkingDirectories: true,
      denyInsteadOfPrompting: true,
      deny: tonyFileDenyRules(direct),
    },
    ...(pm2Executable ? {hooks: {PreToolUse: [{matcher: 'Bash', hooks: [pm2StatusHook(pm2Executable, home, root, pm2Home)]}]}} : {}),
    sandbox: {
      enabled: true,
      failIfUnavailable: true,
      allowUnsandboxedCommands: false,
      autoAllowBashIfSandboxed: false,
      filesystem: {
        denyRead: shellDeny,
        denyWrite: [...shellDeny, ...(certificate ? [certificate] : [])],
        allowRead: [path.join(config, 'gh'), path.join(home, '.gitconfig'), path.join(config, 'git'), rclone,
          ...(certificate ? [certificate] : [])],
        // rclone refreshes its OAuth token through an atomic config-file rewrite.
        allowWrite: [root, rclone],
      },
      network: {allowedDomains: ['github.com', '*.github.com', '*.githubusercontent.com', '*.googleapis.com', 'accounts.google.com']},
    },
  };
}

export function tonyPm2Executable(root) {
  for (const executable of ['/opt/homebrew/bin/pm2', '/usr/local/bin/pm2']) {
    try {
      const actual = fs.realpathSync.native(executable);
      if (actual !== root && !actual.startsWith(`${root}${path.sep}`)) return actual;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
