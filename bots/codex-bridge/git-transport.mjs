import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function gitIdentity(key) {
  try {
    return execFileSync('git', ['config', '--get', key], {
      cwd: '/', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
    }).trim();
  } catch { return ''; }
}

export function prepareGitTransport(home, {caSource = '/etc/ssl/cert.pem', getIdentity = gitIdentity} = {}) {
  const directory = path.join(fs.realpathSync.native(home), '.hq-cap-git');
  try { fs.mkdirSync(directory, {mode: 0o700}); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) {
    throw new Error('Cap Git 설정 디렉터리를 안전하게 열 수 없습니다.');
  }

  // Git's public trust bundle has a .pem extension. Keep the deny rule and
  // supply a read-only copy of the public OS certificate bundle instead.
  const bundle = path.join(directory, 'public-roots.crt');
  const staging = fs.mkdtempSync(path.join(directory, 'ca-'));
  try {
    const temporaryBundle = path.join(staging, 'public-roots.crt');
    fs.copyFileSync(caSource, temporaryBundle, fs.constants.COPYFILE_EXCL);
    fs.chmodSync(temporaryBundle, 0o400);
    fs.renameSync(temporaryBundle, bundle);
  } finally { fs.rmSync(staging, {recursive: true, force: true}); }

  // Preserve the standard gh helper for GitHub HTTPS without including the
  // user's Git configuration, other host credential helpers or credential files.
  const authHelper = fs.existsSync('/opt/homebrew/bin/gh') ? '/opt/homebrew/bin/gh' : 'gh';
  const settings = [
    ['credential.https://github.com.helper', ''],
    ['credential.https://github.com.helper', `!${authHelper} auth git-credential`],
    ...['user.name', 'user.email'].map(key => [key, getIdentity(key)]).filter(([, value]) => value),
  ];
  const environment = {
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_SSL_CAINFO: bundle,
    GIT_CONFIG_COUNT: String(settings.length),
  };
  for (const [index, [key, value]] of settings.entries()) {
    environment[`GIT_CONFIG_KEY_${index}`] = key;
    environment[`GIT_CONFIG_VALUE_${index}`] = value;
  }
  return {environment, readableFiles: [bundle]};
}
