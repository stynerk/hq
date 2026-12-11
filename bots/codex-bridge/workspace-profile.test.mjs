import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {macWorkspaceThreadOptions, validateOutsidePath} from './workspace-profile.mjs';

const fixture = {
  home: '/Users/fixture',
  cwd: '/Users/fixture/work/project',
  hqRoot: '/Users/fixture/work/hq',
  privateDir: '/Users/fixture/bridge-state',
  realpath: value => value,
};

test('macOS workspace profile denies protected paths and restricts native privilege grants', () => {
  const options = macWorkspaceThreadOptions(fixture);
  const profile = options.config.permissions[options.permissions];
  assert.equal(Object.hasOwn(options, 'sandbox'), false);
  assert.equal(options.config.default_permissions, options.permissions);
  assert.deepEqual(profile.workspace_roots, {'/Users/fixture/work': true});
  assert.equal(profile.filesystem[':workspace_roots']['.'], 'write');
  assert.equal(profile.filesystem['/']['**/.env'], 'deny');
  assert.equal(profile.filesystem[':slash_tmp'], 'deny');
  assert.equal(profile.filesystem[':tmpdir'], 'deny');
  assert.equal(profile.filesystem['/Users/fixture/work/hq/bots/.env'], 'deny');
  assert.equal(profile.filesystem['/Users/fixture/bridge-state'], 'deny');
  assert.equal(profile.filesystem['/Users/fixture/.config/gh'], 'read');
  assert.equal(profile.filesystem['/Users/fixture/.config/rclone'], 'deny');
  assert.equal(profile.network.enabled, true);
  assert.equal(options.approvalPolicy.granular.request_permissions, false);
  assert.equal(options.approvalsReviewer, 'auto_review');

  const read = macWorkspaceThreadOptions({...fixture, readOnly: true});
  const readProfile = read.config.permissions[read.permissions];
  assert.equal(read.config.default_permissions, read.permissions);
  assert.equal(readProfile.filesystem[':workspace_roots']['.'], 'read');
  assert.equal(readProfile.workspace_roots, undefined);
  assert.equal(readProfile.filesystem['/Users/fixture/.config/gh'], 'deny');
  assert.equal(readProfile.network?.enabled ?? false, false);
  assert.equal(read.approvalPolicy, 'never');
  assert.throws(() => macWorkspaceThreadOptions({...fixture, cwd: '/Users/fixture/work-alias'}), /실제 폴더/);
  assert.throws(() => macWorkspaceThreadOptions({...fixture,
    realpath: value => value === '/Users/fixture/work' ? '/Users/fixture' : value,
  }), /실제 폴더/);
});

test('outside path approvals bind the canonical path and requested access', t => {
  const home = mkdtempSync(path.join(realpathSync.native(os.tmpdir()), 'cap60-profile-'));
  t.after(() => rmSync(home, {recursive: true, force: true}));
  const work = path.join(home, 'work');
  const hqRoot = path.join(work, 'hq');
  const outside = path.join(home, 'outside');
  const privateDir = path.join(home, 'bridge-state');
  const attachmentRoot = path.join(home, '.hq-cap-attachments');
  const staging = path.join(attachmentRoot, '0'.repeat(64));
  const githubConfig = path.join(home, '.config', 'gh');
  for (const dir of [hqRoot, outside, privateDir, staging, path.dirname(githubConfig)]) mkdirSync(dir, {recursive: true});
  const file = path.join(outside, 'notes.txt');
  const attachment = path.join(staging, 'notes.pdf');
  for (const fixtureFile of [file, attachment]) writeFileSync(fixtureFile, 'fixture');
  const link = path.join(home, 'alias');
  symlinkSync(outside, link);
  const options = {home, hqRoot, privateDir, cwd: hqRoot};
  const validate = (target, access = 'write') => validateOutsidePath({...options, path: target, access});
  const approved = validate(file);
  assert.deepEqual(approved, {path: file, access: 'write'});
  const newFile = path.join(outside, 'new.txt');
  assert.deepEqual(validate(newFile), {path: newFile, access: 'write'});
  assert.throws(() => validate(newFile, 'read'), /실제 경로/);
  for (const target of [
    '/', '/Users', home, hqRoot, privateDir, path.dirname(githubConfig), githubConfig, path.join(githubConfig, 'config.yml'),
    path.join(outside, '.ENV.LIVE'), path.join(outside, 'certificate.PEM'),
    path.join(outside, 'bots', 'relay', 'private'), path.join(staging, 'previous.pdf'),
    `${outside}/a/../notes.txt`, 'outside/notes.txt', `${outside}/*`,
  ]) assert.throws(() => validate(target), undefined, target);
  for (const target of [link, path.join(link, 'notes.txt'), path.join(link, 'new.txt')]) {
    assert.throws(() => validate(target), /실제 경로/, target);
  }

  const scoped = macWorkspaceThreadOptions({...options, grant: approved, attachmentDirectory: staging});
  assert.equal(scoped.permissions, 'hq-work-approved');
  assert.equal(scoped.config.default_permissions, scoped.permissions);
  const fs = scoped.config.permissions[scoped.permissions].filesystem;
  assert.equal(fs[file], 'write');
  assert.equal(fs[outside], undefined);
  assert.equal(fs[staging], 'read');
  assert.equal(fs[attachmentRoot], undefined);
  assert.equal(fs[githubConfig], 'read');
  assert.equal(scoped.config.permissions[scoped.permissions].network.enabled, true);
  assert.throws(() => macWorkspaceThreadOptions({...options, grant: approved, readOnly: true}), /읽기 전용/);
  assert.throws(() => macWorkspaceThreadOptions({...options, attachmentDirectory: outside}), /첨부 세션/);

  const base = macWorkspaceThreadOptions(options);
  assert.equal(base.config.permissions[base.permissions].filesystem[file], undefined);
  assert.equal(base.config.permissions[base.permissions].filesystem[staging], undefined);

  symlinkSync(outside, githubConfig);
  const linked = macWorkspaceThreadOptions(options);
  const linkedFs = linked.config.permissions[linked.permissions].filesystem;
  assert.equal(linkedFs[githubConfig], 'deny');
  assert.equal(linkedFs[outside], 'deny');
  assert.throws(() => validate(file), /승인할 수 없습니다/);
});

test('#70: Cap permission profile is off on macOS unless CAP_PERMISSION_PROFILE=on', async () => {
  const {capPermissionProfileEnabled} = await import('./workspace-profile.mjs');
  assert.equal(capPermissionProfileEnabled({isMac: false, settings: {CAP_PERMISSION_PROFILE: 'on'}}), false);
  assert.equal(capPermissionProfileEnabled({isMac: true}), false);
  assert.equal(capPermissionProfileEnabled({isMac: true, settings: {CAP_PERMISSION_PROFILE: 'off'}}), false);
  assert.equal(capPermissionProfileEnabled({isMac: true, settings: {CAP_PERMISSION_PROFILE: ' ON '}}), true);
  assert.equal(capPermissionProfileEnabled({isMac: true, env: {CAP_PERMISSION_PROFILE: 'on'}}), true);
  assert.equal(capPermissionProfileEnabled({isMac: true, settings: {CAP_PERMISSION_PROFILE: 'off'}, env: {CAP_PERMISSION_PROFILE: 'on'}}), false);
});
