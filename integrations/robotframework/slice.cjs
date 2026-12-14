// Browser injects the active Playwright context into JavaScript extensions.
const { isAbsolute } = require('node:path');

async function startHarSlice(harPath, urlGlob, context) {
  if (!isAbsolute(harPath) || !harPath.endsWith('.har'))
    throw new Error('Use a distinct absolute .har path for each recording');
  await context.tracing.startHar(harPath, {
    mode: 'minimal', content: 'embed', urlFilter: urlGlob
  });
}
startHarSlice.rfdoc = 'Record matching requests in the active context. Use a new absolute .har path and a URL glob.';

async function stopHarSlice(context) {
  await context.tracing.stopHar();
}
stopHarSlice.rfdoc = 'Write the current slice to disk without stopping the context trace.';

module.exports = { startHarSlice, stopHarSlice };
