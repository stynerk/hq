import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readAgyInput} from './agy-input-files.mjs';

test('only ordinary text from a single work tree can be selected for Antigravity', t => {
  const fixture = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hq-agy-input-')));
  t.after(() => fs.rmSync(fixture, {recursive:true, force:true}));
  const root = path.join(fixture, 'work');
  fs.mkdirSync(path.join(root, 'private'), {recursive:true});
  for (const file of ['code.js', '.env', 'token.key', 'private/note.txt']) fs.writeFileSync(path.join(root, file), 'fixture');
  fs.writeFileSync(path.join(fixture, 'outside.js'), 'fixture');
  const read = (file, maxBytes = 100) => readAgyInput(file, {root, cwd:root, maxBytes});
  assert.equal(read('code.js').text, 'fixture');
  assert.throws(() => read('code.js', 2), /일반 파일/);
  for (const file of ['.env', '.ENV', 'token.key', 'private/note.txt', 'private', '../outside.js']) {
    assert.throws(() => read(file), /일반 파일/);
  }
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(root, 'code.js'), path.join(root, 'link.js'));
    fs.linkSync(path.join(fixture, 'outside.js'), path.join(root, 'hard.js'));
    assert.throws(() => read('link.js'), /일반 파일/);
    assert.throws(() => read('hard.js'), /일반 파일/);
  }
  fs.writeFileSync(path.join(root, 'binary.js'), Buffer.from([255, 254]));
  assert.throws(() => read('binary.js'), /일반 파일/);
});
