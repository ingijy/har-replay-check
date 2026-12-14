// Keep paths as arguments even when a file name contains spaces or starts with "-".
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const files = (process.env.INPUT_FILES || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
if (!files.length) {
  console.error('Specify at least one HAR file in the files input.');
  process.exitCode = 2;
} else {
  const result = spawnSync(process.execPath, [path.join(__dirname,'cli.mjs'), '--', ...files], { stdio:'inherit' });
  if (result.error || result.signal) console.error('HAR Replay Check could not finish.');
  process.exitCode = result.status ?? 2;
}
