#!/usr/bin/env node
import { open, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { audit, failures, unknowns, InputError, parseHar } from './audit.mjs';

const help = `Usage: har-replay-check [--json] [--last-header NAME] file.har [more.har ...]
       har-replay-check --demo
       har-replay-check --viewer
       har-replay-check --help

Test recorded requests against the same Playwright HAR fixture, in file order.
--demo               Compare two bundled synthetic carts. Exits 0 if both behave as expected.
--viewer             Write har-replay-check.html here without overwriting any file.
--last-header NAME   Keep the last value for one incoming header (case-insensitive).
                     The candidates in the fixture stay unchanged.
--json               Emit one JSON document. File and entry numbers start at 1.

0  No predicted failures among checked requests
1  Changed response, pending selection or broken redirect
2  Invalid input, external data, omitted body or unsupported format

Only plain .har JSON up to 64 MiB per file. URLs, paths and header values stay out
of the report. Response headers other than redirect Location are not compared.`;

function print(file, report) {
  const totals = Object.entries(report.counts).map(([key, n]) => n + ' ' + key).join(', ');
  console.log('HAR ' + file + ' | ' + report.total + ' requests | ' + totals);
  if (report.mode !== 'recorded') console.log('  Alternative header scenario: ' + report.modifiedProbes + ' probes changed.');
  for (const r of report.results) {
    if (![...failures, ...unknowns, 'incomplete'].includes(r.kind)) continue;
    const selected = r.first === null ? 'no winner' : 'first #' + r.first +
      (r.selected && r.selected !== r.first ? ' -> #' + r.selected : '');
    const why = r.differences.length ? ' | ' + r.differences.join(' + ') : '';
    console.log('  #' + r.id + ' ' + r.method + ' ' + r.kind + ' | ' + selected +
      ' | ' + r.recorded + ' -> ' + (r.status ?? '?') +
      (r.ties > 1 ? ' | ' + r.ties + '-way tie' : '') + why +
      (r.missingAt ? ' | missing bytes at ' + r.missingAt.map(n => '#' + n).join(', ') : '') +
      (r.absentText && r.kind !== 'omitted' ? ' | absent text counted as empty' : ''));
  }
  if (report.plan) {
    const plan = report.plan;
    console.log('  Try a fresh phase header after ' + plan.cuts.map(c => '#' + c.after).join(', ') + '.');
    console.log('  Simulated: ' + plan.remainingCompleted.length + ' completed requests unresolved, ' +
      plan.pendingAfter + ' pending selections. Check concurrent requests manually.');
  }
  if (report.counts.pending) console.log('  Review status -1 and close the recording after expected responses finish.');
  if (report.counts.omitted) console.log('  Missing body bytes. Embed content and wait for downloads to finish before closing the recording.');
  if (report.counts.external) console.log('  Export embedded content. Attached files are never opened.');
}

async function readHar(path) {
  const handle = await open(path, 'r');
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > 64 * 1024 * 1024) throw new InputError('Expected a file up to 64 MiB.');
    const data = await handle.readFile();
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); }
    catch { throw new InputError('Expected plain UTF-8 JSON. Unzip archives first.'); }
    return parseHar(text);
  } finally { await handle.close(); }
}

async function main() {
  let args;
  try {
    args = parseArgs({ options: { demo: { type: 'boolean' }, viewer: { type: 'boolean' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
      'last-header': { type: 'string' } }, allowPositionals: true });
  } catch { console.error(help); return 2; }
  if (args.values.help) { console.log(help); return 0; }
  if (args.values.demo || args.values.viewer) {
    if (args.positionals.length || Object.keys(args.values).length !== 1) {
      console.error('Use --demo or --viewer on its own.');
      return 2;
    }
    if (args.values.viewer) {
      try {
        const { build } = await import('./viewer/render.mjs');
        await writeFile('har-replay-check.html', build(), {flag:'wx'});
        console.log('Open har-replay-check.html in your browser. All processing stays local.');
        return 0;
      } catch (err) {
        console.error(err.code === 'EEXIST' ? 'har-replay-check.html already exists.' : 'Unable to write the viewer.');
        return 2;
      }
    }
    try {
      const demo = async name => audit(await readHar(new URL('./examples/' + name + '.har', import.meta.url)));
      const before = await demo('cart'), after = await demo('cart-phased');
      for (const [label, r] of [['Recorded',before],['With a phase header',after]]) {
        console.log(label + ' | selected rows ' + r.results.map(v=>v.selected).join(', ') +
          ' | changed responses ' + (r.counts.changed ?? 0));
      }
      console.log('The last three requests replay old data. A phase header after #3 separates the two states.');
      return before.exit === 1 && before.counts.changed === 3 && after.exit === 0 ? 0 : 2;
    } catch { console.error('Unable to check the bundled examples.'); return 2; }
  }
  if (!args.positionals.length) { console.error(help); return 2; }
  let exit = 0;
  const files = [];
  for (const [i, path] of args.positionals.entries()) {
    const file = i + 1;
    try {
      const report = audit(await readHar(path), { lastHeader: args.values['last-header'] });
      if (args.values.json) files.push({ file, ...report });
      else print(file, report);
      exit = Math.max(exit, report.exit);
    } catch (e) {
      const error = e instanceof InputError ? e.message : 'Unable to read or process this file.';
      if (args.values.json) files.push({ file, error, exit: 2 });
      else console.error('HAR ' + file + ' | ' + error);
      exit = 2;
    }
  }
  if (args.values.json) console.log(JSON.stringify({ schema: 1, exit, files }, null, 2));
  return exit;
}
process.exitCode = await main();
