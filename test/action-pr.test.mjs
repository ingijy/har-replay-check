import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const action = fileURLToPath(new URL('../action.cjs', import.meta.url));
const cart = new URL('../examples/cart.har', import.meta.url);
const clean = new URL('../examples/cart-phased.har', import.meta.url);

// Build a two-parent checkout locally. Never use the runner's step summary or workspace.
function checkout(t, edit) {
  const dir = mkdtempSync(join(tmpdir(), 'har-pr-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cwd = join(dir, 'repo');
  const summary = join(dir, 'summary');
  mkdirSync(cwd);
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Test', '-c',
    'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', ...args],
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const file = name => join(cwd, name);
  git('init', '-b', 'base');
  copyFileSync(cart, file('unchanged.har'));
  copyFileSync(cart, file('existing.har'));
  writeFileSync(file('old.har'), 'invalid');
  git('add', '.');
  git('commit', '-m', 'base');
  git('switch', '-c', 'topic');
  edit(file);
  git('add', '-A');
  git('commit', '-m', 'topic');
  git('switch', 'base');
  git('merge', '--no-ff', 'topic', '-m', 'PR merge');
  const env = { ...process.env, GITHUB_EVENT_NAME: 'pull_request', GITHUB_REF: 'refs/pull/1/merge',
    GITHUB_SHA: git('rev-parse', 'HEAD'), INPUT_SCOPE: 'pull-request', INPUT_FILES: '',
    GITHUB_STEP_SUMMARY: summary };
  const run = (overrides = {}, location = cwd) => {
    writeFileSync(summary, '');
    const p = spawnSync(process.execPath, [action], { cwd: location, env: { ...env, ...overrides }, encoding: 'utf8' });
    assert.equal(p.stderr, '');
    return { status: p.status, log: p.stdout, summary: readFileSync(summary, 'utf8') };
  };
  return { run, file, cwd, dir, git };
}

test('PR checks committed changes only, including renames, with paths kept private', t => {
  const { run, file } = checkout(t, file => {
    copyFileSync(clean, file('existing.har'));
    rmSync(file('old.har'));
    mkdirSync(file('nested'));
    copyFileSync(clean, file('nested/private name.HAR'));
    renameSync(file('unchanged.har'), file('--private.har'));
    writeFileSync(file('ignored.har.json'), 'invalid');
  });
  // Simulate a later workflow step replacing the tracked file.
  copyFileSync(clean, file('--private.har'));
  writeFileSync(file('untracked.har'), 'invalid');
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.log, /3 changed/);
  assert.match(result.summary, /3 HAR files/);
  assert.match(result.summary, /#4/);
  assert.match(result.summary, /git diff --name-only/);
  assert.doesNotMatch(result.log + result.summary, /private|unchanged|nested|shop\.example|untracked|existing/);
});

test('a clean change can pass next to pre-existing stale and invalid recordings', t => {
  const { run } = checkout(t, file => copyFileSync(clean, file('existing.har')));
  const result = run();
  assert.equal(result.status, 0);
  assert.match(result.summary, /1 HAR file\b/);
  assert.match(result.summary, /6 same/);
});

test('deletions and unrelated files produce an explicit empty result', t => {
  const { run } = checkout(t, file => rmSync(file('old.har')));
  const result = run();
  assert.equal(result.status, 0);
  assert.match(result.summary, /0 HAR files/);
});

test('unreadable input wins over stale replay and never echoes the body or path', t => {
  const { run } = checkout(t, file => {
    copyFileSync(cart, file('one.har'));
    writeFileSync(file('private.har'), 'SECRET');
  });
  const result = run();
  assert.equal(result.status, 2);
  assert.match(result.summary, /3 changed/);
  assert.doesNotMatch(result.summary + result.log, /SECRET|private/);
});

test('the bounded summary prioritizes errors and warnings even when they appear last', t => {
  const { run } = checkout(t, file => {
    for (let i = 0; i < 31; i++) copyFileSync(clean, file('case-' + i + '.har'));
    copyFileSync(cart, file('last.har'));
    writeFileSync(file('z.har'), 'invalid');
  });
  const { status, summary, log } = run();
  assert.equal(status, 2);
  assert.equal(log.match(/^HAR /gm).length, 33);
  assert.equal(summary.match(/^- HAR /gm).length, 30);
  assert.match(summary, /- HAR 33 · exit 2 .*\n- HAR 32 · exit 1 /);
});

test('PR mode rejects missing history, wrong revisions, other events and mixed inputs', t => {
  const { run, git, dir, cwd } = checkout(t, file => copyFileSync(clean, file('new.har')));
  for (const input of [{ GITHUB_EVENT_NAME: 'push' }, { GITHUB_EVENT_NAME: 'pull_request_target' },
    { GITHUB_REF: 'refs/heads/base' }, { GITHUB_SHA: git('rev-parse', 'HEAD^2') },
    { INPUT_FILES: 'new.har' }, { INPUT_SCOPE: 'typo' }]) {
    assert.equal(run(input).status, 2);
  }
  const clone = join(dir, 'clone');
  git('clone', '--depth=1', pathToFileURL(cwd).href, clone);
  const shallow = run({}, clone);
  assert.equal(shallow.status, 2);
  assert.match(shallow.log, /fetch-depth/);
  assert.match(shallow.summary, /Exit 2 .*fetch-depth/);
  git('-C', clone, 'fetch', '--depth=2', 'origin');
  assert.equal(run({}, clone).status, 0);
});

test('unusual names stay literal and a tracked link cannot stand in for a recording',
  { skip: process.platform === 'win32' }, t => {
    const { run } = checkout(t, file => {
      copyFileSync(clean, file('private\nname.har'));
      symlinkSync('existing.har', file('link.har'));
    });
    const result = run();
    assert.equal(result.status, 2);
    assert.match(result.summary, /2 HAR files/);
    assert.match(result.summary, /6 same/);
    assert.doesNotMatch(result.summary + result.log, /private|link\.har|existing/);
  });
