// Read committed blobs in the PR merge checkout. Paths never become shell
// arguments, log messages, or locations to open in the working directory.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { audit, failures, parseHar, unknowns } from './audit.mjs';

const env = process.env;
function git(args, { cwd, maxBuffer = 8 * 1024 * 1024 } = {}) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'], cwd, maxBuffer,
    env: { ...env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' }
  });
}

function changes() {
  if (env.GITHUB_EVENT_NAME !== 'pull_request' || !/^refs\/pull\/\d+\/merge$/.test(env.GITHUB_REF))
    throw new Error('Expected a pull request.');
  const parents = git(['rev-list', '--parents', '-n', '1', 'HEAD']).toString().trim().split(' ');
  if (parents.length !== 3 || parents[0] !== env.GITHUB_SHA)
    throw new Error('Expected the merge checkout and its parents.');
  const [merge, base] = parents;
  return changedBlobs(base, merge);
}

export function changedBlobs(base, merge, cwd) {
  // A rename is a deletion and addition. Only the destination will be checked.
  const fields = git(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--no-abbrev',
    '--raw', '-z', '--diff-filter=AMT', base, merge, '--', ':(icase,glob)**/*.har'], { cwd })
    .toString('latin1').split('\0');
  if (fields.pop() !== '' || fields.length % 2) throw new Error('Incomplete Git diff.');
  const blobs = [];
  for (let i = 0; i < fields.length; i += 2) {
    const match = /^:[0-7]{6} ([0-7]{6}) [a-f0-9]{40} ([a-f0-9]{40}) [AMT]$/.exec(fields[i]);
    if (!match) throw new Error('Unexpected Git entry.');
    blobs.push(['100644', '100755'].includes(match[1]) ? match[2] : null);
  }
  return blobs;
}

function inspect(blob) {
  try {
    if (!blob) throw new Error('Expected a regular file.');
    const bytes = git(['cat-file', 'blob', blob], { maxBuffer: 64 * 1024 * 1024 });
    const report = audit(parseHar(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    const counts = Object.entries(report.counts).map(([k, n]) => n + ' ' + k).join(', ');
    const rows = report.results.filter(r => r.kind === 'incomplete' ||
      failures.includes(r.kind) || unknowns.includes(r.kind));
    const first = rows.slice(0, 8).map(r => '#' + r.id).join(', ');
    return { exit: report.exit, warning: !!report.counts.incomplete,
      detail: counts + (first ? ' · inspect ' + first : '') +
      (rows.length > 8 ? ' and ' + (rows.length - 8) + ' more' : '') };
  } catch {
    return { exit: 2, detail: 'Cannot check this input. Use an embedded JSON HAR up to 64 MiB.' };
  }
}

function summarize(lines) {
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(env.GITHUB_STEP_SUMMARY, ['### HAR Replay Check', '', ...lines].join('\n') + '\n');
}

export function run() {
  let blobs;
  try { blobs = changes(); }
  catch {
    const message = 'Cannot determine changed HAR files. Use the default pull_request merge checkout with fetch-depth: 2.';
    console.log(message);
    summarize(['Exit 2 · ' + message]);
    return 2;
  }
  const title = blobs.length + ' HAR file' + (blobs.length === 1 ? '' : 's') + ' added or modified';
  console.log(title);
  let exit = 0;
  const groups = [[], [], [], []];
  for (const [i, blob] of blobs.entries()) {
    const result = inspect(blob);
    exit = Math.max(exit, result.exit);
    const line = 'HAR ' + (i + 1) + ' · exit ' + result.exit + ' · ' + result.detail;
    console.log(line);
    const group = groups[result.exit ? 2 - result.exit : result.warning ? 2 : 3];
    if (group.length < 30) group.push(line);
  }
  if (env.GITHUB_STEP_SUMMARY) {
    const summary = [title + ' · exit ' + exit, '',
      ...groups.flat().slice(0, 30).map(line => '- ' + line)];
    if (blobs.length > 30) summary.push('', 'See the step log for the full list.');
    if (blobs.length) summary.push('', 'In a local copy of this merge checkout, list paths in HAR order starting at 1.',
      '', "`git diff --name-only --no-renames --diff-filter=AMT HEAD^1 HEAD -- ':(icase,glob)**/*.har'`");
    summarize(summary);
  }
  return exit;
}
