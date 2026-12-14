// A controlled two-cart reproduction of the keyboard task.
import assert from 'node:assert/strict';
import { verdict } from './cart-score.mjs';
import { verify, phaseFixture, engineVersion } from '../study/engine.mjs';

const task = { task_id: 'keyboard_001' };
const pass = { status: 'PASS', final_cart: [{ product_id:'product_01', quantity:1 }] };
const fail = { status: 'FAIL', final_cart: [{ product_id:'product_02', quantity:1 }] };
for (const run of [pass, fail]) assert.equal(verdict(run.final_cart), run.status);
function entry(cart) {
  return {
    request: { url: 'https://shop.example/api/cart', method: 'GET', headers: [] },
    response: { status: 200, headers: [], content: { mimeType: 'application/json', text: JSON.stringify(cart) } }
  };
}

const runs = [];
for (const [first, last] of [[pass, fail], [fail, pass]]) {
  const har = { log: { version: '1.2', entries: [first, last].map(r => entry(r.final_cart)) } };
  const replay = async input => {
    const judgments = [];
    const { report } = await verify(input, {}, task.task_id, (id, bytes) => {
      judgments[id - 1] = verdict(JSON.parse(bytes.toString('utf8')));
    });
    return { last: judgments.at(-1), report };
  };
  const before = await replay(har);
  assert.equal(before.last, first.status);
  assert.notEqual(before.last, last.status);
  assert.equal(before.report.results[1].kind, 'changed');
  const after = await replay(phaseFixture(har, before.report.plan));
  assert.equal(after.report.exit, 0);
  assert.equal(after.last, last.status);
  runs.push({ expected: last.status, replayed: before.last, phased: after.last });
}
console.log(JSON.stringify({ task:task.task_id, playwright:engineVersion,
  scenario:'simulated HTTP cart with a price limit of 500', runs }, null, 2));
