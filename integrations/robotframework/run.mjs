// Record with Robot Framework Browser, stop the server, then replay natively.
// Only synthetic data is served. The temporary directory is removed on exit.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { audit } from '../../audit.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const run = promisify(execFile);
const dir = await mkdtemp(join(tmpdir(),'robot-har-'));
const suite = fileURLToPath(new URL('record.robot',import.meta.url));

// The same calls run during recording and replay. Both reads return HTTP 200.
async function readCart(phased) {
  const results = [];
  for (const phase of ['first','second']) {
    const headers = phased ? {'x-cart-phase':phase} : {};
    const res = await fetch('/api/cart',{headers});
    if (res.status !== 200) throw new Error('Unexpected status');
    results.push(await res.text());
  }
  return results;
}

async function record() {
  let count = 0;
  const server = createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store');
    if (req.url === '/api/cart') {
      res.setHeader('Content-Type','text/plain');
      res.end(count++ % 2 ? 'full' : 'empty');
    } else if (req.url === '/stale' || req.url === '/phased') {
      res.setHeader('Content-Type','text/html');
      res.end(`<!doctype html><link rel="icon" href="data:,"><p></p><script>
        (${readCart})(${req.url === '/phased'}).then(values=>{
          const p = document.querySelector('p');
          p.textContent = values.join(',');
          p.id = 'complete';
        });
      </script>`);
    } else { res.writeHead(404); res.end(); }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    const result = await run(process.env.PYTHON || 'python3', ['-m','robot','--outputdir',dir,
      '--log','NONE','--report','NONE','--output','NONE','--variable','ORIGIN:'+origin,suite],
      {timeout:120000});
    console.log(result.stdout);
    assert.equal(count,4);
    return origin;
  } catch (error) {
    console.error(error.stdout,error.stderr);
    throw error;
  } finally { await new Promise(resolve=>server.close(resolve)); }
}

async function replay(browser,origin,name,scope) {
  const context = await browser.newContext({offline:true,serviceWorkers:'block'});
  try {
    const path = join(dir, name+'.har');
    const har = JSON.parse(await readFile(path,'utf8'));
    const prediction = audit(har);
    const phased = name === 'phased';
    assert.equal(prediction.total,2);
    assert.equal(prediction.exit,phased ? 0 : 1);
    assert.deepEqual(prediction.results.map(r=>r.selected),phased ? [1,2] : [1,1]);
    const opts = {url:origin+'/api/cart',notFound:'abort'};
    if (scope === 'context') await context.routeFromHAR(path,opts);
    for (let i=0; i < (scope === 'context' ? 2 : 1); i++) {
      const page = await context.newPage();
      if (scope === 'page') await page.routeFromHAR(path,opts);
      await page.route(origin+'/',route=>route.fulfill({contentType:'text/html',body:'<p>replay</p>'}));
      await page.goto(origin);
      const values = await page.evaluate(readCart,phased);
      assert.deepEqual(values, phased ? ['empty','full'] : ['empty','empty']);
      assert.deepEqual(values, prediction.results.map(r=>har.log.entries[r.selected-1].response.content.text));
      console.log(name,scope,'page',i+1,values.join(' → '));
    }
  } finally { await context.close(); }
}

try {
  const origin = await record();
  const browser = await chromium.launch({channel:'chrome'});
  try {
    for (const name of ['stale','phased']) {
      for (const scope of ['context','page']) await replay(browser,origin,name,scope);
    }
  } finally { await browser.close(); }
} finally { await rm(dir,{recursive:true,force:true}); }
