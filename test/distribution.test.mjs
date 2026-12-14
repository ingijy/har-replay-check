import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, copyFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../viewer/render.mjs';

const root = fileURLToPath(new URL('..',import.meta.url));
function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(),'har demo '));
  t.after(() => rmSync(cwd, {force:true,recursive:true}));
  const run = (entry,args,files) => spawnSync(process.execPath,[join(root,entry),...args],
    { cwd, encoding:'utf8', env:{...process.env,INPUT_FILES:files} });
  return { cwd, cli:(...args)=>run('cli.mjs',args,''), action:files=>run('action.cjs',[],files) };
}

test('demo finds examples from any working directory and never ignores user inputs',t=>{
  const {cli} = workspace(t);
  const result = cli('--demo');
  assert.equal(result.status,0);
  assert.match(result.stdout,/1, 2, 3, 1, 2, 3 .*changed responses 3/);
  assert.match(result.stdout,/1, 2, 3, 4, 5, 6 .*changed responses 0/);
  for (const args of [['--demo','x.har'],['--viewer','--demo'],['--viewer','--json']]) {
    assert.equal(cli(...args).status,2);
  }
});

test('viewer is standalone and never overwrites an existing file',t=>{
  const {cli,cwd} = workspace(t);
  const output = join(cwd,'har-replay-check.html');
  assert.equal(cli('--viewer').status,0);
  assert.equal(readFileSync(output,'utf8'),build());
  const version = JSON.parse(readFileSync(join(root,'package.json'))).version;
  assert.ok(build().includes('v'+version));
  writeFileSync(output,'existing');
  assert.equal(cli('--viewer').status,2);
  assert.equal(readFileSync(output,'utf8'),'existing');
});

test('action handles literal filenames, CRLF lists, and propagates all three outcomes',t=>{
  const {action,cwd}=workspace(t);
  copyFileSync(join(root,'examples/cart-phased.har'),join(cwd,'--demo'));
  copyFileSync(join(root,'examples/cart.har'),join(cwd,'private file.har'));
  assert.equal(action('  \n').status,2);
  assert.equal(action('--demo').status,0);
  const r=action('--demo\r\nprivate file.har\r\n');
  assert.equal(r.status,1);
  assert.match(r.stdout,/HAR 2/);
  assert.equal(action('private file.har\nmissing.har').status,2);
  assert.doesNotMatch(r.stdout+r.stderr,/private file/);
});
