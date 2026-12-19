// Read pinned Git trees from a local NDLANO/editorial-frontend clone.
// No checkout, network fetch or execution of code from the fixture repository.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { verify, engineVersion } from './engine.mjs';
import { changedBlobs } from '../action-pr.mjs';

const repo = process.argv[2];
if (!repo) throw new Error('Supply a local clone of NDLANO/editorial-frontend.');
function git(...args) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    cwd: repo, maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' }
  });
}
function inventory(tree) {
  const rows = git('ls-tree', '-z', tree).toString().split('\0').filter(Boolean);
  return new Map(rows.map(line => {
    const match = /^100644 blob ([a-f0-9]{40})\t(.+\.har)$/.exec(line);
    assert.ok(match, 'Expected a directory of regular HAR files');
    return [match[2], match[1]];
  }));
}

// e2e/apiMocks at 9058bab (parent), efd80dd (update) and f9fb5e0 (later sample).
const parentTree = '42cce721e9d853aff292e8476c44939daf5124ad';
const updateTree = '11b26f67b4f31b15e5040662a5ed6f4f7784c3f6';
const before = inventory(parentTree);
const after = inventory(updateTree);
const changed = [...after].filter(([name, oid]) => before.get(name) !== oid);
assert.deepEqual(changedBlobs(parentTree, updateTree, repo), changed.map(([, oid]) => oid));
const later = inventory('48e2518bc78f8afcc1689159032629edbc2b9aea');
const sample = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url)));
const paths = new Set(sample.filter(f => f.repo === 'NDLANO/editorial-frontend').map(f => f.path));
const inSample = ([name]) => paths.has('e2e/apiMocks/' + name);
assert.equal([...later].filter(inSample).length, paths.size);
const cache = new Map();
async function summarize(items) {
  const result = { files: items.length, exit0: 0, exit1: 0, exit2: 0, warningsAtExit0: 0,
    entries: 0, checked: 0, omitted: 0, counts: {} };
  for (const [, oid] of items) {
    if (!cache.has(oid)) {
      const har = JSON.parse(git('cat-file', 'blob', oid));
      const { report, checked, skipped, omitted } = await verify(har);
      assert.equal(skipped, 0);
      cache.set(oid, { exit: report.exit, counts: report.counts, total: report.total, checked, omitted });
    }
    const entry = cache.get(oid);
    result['exit' + entry.exit]++;
    if (!entry.exit && entry.counts.incomplete) result.warningsAtExit0++;
    result.entries += entry.total;
    result.checked += entry.checked;
    result.omitted += entry.omitted;
    for (const [key, n] of Object.entries(entry.counts))
      result.counts[key] = (result.counts[key] ?? 0) + n;
  }
  assert.equal(result.entries, result.checked + result.omitted);
  return result;
}
console.log(JSON.stringify({
  node: process.version, playwright: engineVersion,
  fullUpdate: await summarize([...after]),
  changedOnly: await summarize(changed),
  laterDirectory: await summarize([...later]),
  originalSample: await summarize([...later].filter(inSample)),
  extraFiles: await summarize([...later].filter(item => !inSample(item)))
}, null, 2));
