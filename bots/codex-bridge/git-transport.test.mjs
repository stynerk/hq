import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {prepareGitTransport} from './git-transport.mjs';

test('Git transport uses a read-only public bundle and GitHub-only credential helper', {skip: process.platform === 'win32'}, t => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-git-transport-'));
  t.after(() => fs.rmSync(home, {recursive: true, force: true}));
  const caSource = path.join(home, 'fixture.pem');
  fs.writeFileSync(caSource, 'synthetic public bundle');
  const {environment, readableFiles} = prepareGitTransport(home, {caSource, getIdentity: () => ''});
  const [bundle] = readableFiles;
  assert.equal(environment.GIT_SSL_CAINFO, bundle);
  assert.equal(environment.GIT_CONFIG_GLOBAL, '/dev/null');
  assert.equal(environment.GIT_CONFIG_NOSYSTEM, '1');
  assert.equal(environment.GIT_CONFIG_COUNT, '2');
  assert.equal(environment.GIT_CONFIG_KEY_0, 'credential.https://github.com.helper');
  assert.equal(environment.GIT_CONFIG_VALUE_0, '');
  assert.equal(environment.GIT_CONFIG_KEY_1, 'credential.https://github.com.helper');
  assert.match(environment.GIT_CONFIG_VALUE_1, /^!.*gh auth git-credential$/);
  assert.equal(path.extname(bundle), '.crt');
  assert.equal(fs.readFileSync(bundle, 'utf8'), 'synthetic public bundle');
  assert.equal(fs.statSync(bundle).mode & 0o777, 0o400);
});
