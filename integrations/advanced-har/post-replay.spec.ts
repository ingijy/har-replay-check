// Install in the pinned upstream checkout with verify-post.sh.
// The server closes before any replays. No recording leaves this test.
import { expect, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { customMatcher, test } from "../lib";

const requests = [
  ["application/x-www-form-urlencoded", "item=1&sort=asc"],
  ["application/x-www-form-urlencoded", "item=2&sort=desc"],
  ["text/plain", "hello world"],
  ["text/plain", "a different body"],
  ["application/json", '{"item":1}'],
  ["application/json", '{"item":2}'],
];
const lookup = (page: Page, req: string[]) =>
  page.evaluate(async ([type, body]) => {
    try {
      const response = await fetch("/items", { method: "POST", body, headers: {"content-type":type} });
      return await response.text();
    } catch {
      return "miss";
    }
  }, req);

test("compare POST lookups on a fresh embedded HAR", async ({ browser, context, page, advancedRouteFromHAR }, info) => {
  const file = info.outputPath("requests.har");
  const server = createServer(async (req, res) => {
    if (req.url !== "/items") {
      res.writeHead(200, {"Content-Type":"text/html"});
      res.end('<link rel="icon" href="data:,"><p>Offline example</p>');
      return;
    }
    let body = "";
    for await (const data of req) body += data;
    res.writeHead(200, {"Content-Type":"text/plain"});
    res.end("reply " + requests.findIndex(pair=>pair[1]===body));
  });
  await new Promise<void>(resolve=>server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const url = origin + "/items";
  try {
    const rec = await browser.newContext({ recordHar: {path:file, urlFilter:url, content:"embed", mode:"minimal"} });
    try {
      const writer = await rec.newPage();
      await writer.goto(origin);
      for (const [i, req] of requests.entries()) expect(await lookup(writer,req)).toBe("reply "+i);
    } finally { await rec.close(); }
  } finally { await new Promise<void>(resolve=>server.close(()=>resolve())); }

  const entries = JSON.parse(await readFile(file, "utf8")).log.entries;
  expect(entries.map(e=>e.request.postData.text)).toEqual(requests.map(r=>r[1]));
  await context.setOffline(true);
  const reverse = [...requests].reverse();
  const probes = [...reverse, ["text/plain", "never recorded"]];
  const expected = ["reply 5","reply 4","reply 3","reply 2","reply 1","reply 0","miss"];
  const before = ["reply 5","reply 4","miss","miss","miss","miss","miss"];
  for (const kind of ["native", "default", "custom"]) {
    const target = kind === "native" ? await context.newPage() : page;
    if (kind === "native") await target.routeFromHAR(file, {url});
    else {
      await target.unrouteAll({behavior:"wait"});
      await advancedRouteFromHAR(file, {url, matcher: kind === "custom" ? customMatcher() : undefined});
    }
    await target.route(origin+"/", route=>route.fulfill({contentType:"text/html",body:"<p>offline</p>"}));
    await target.goto(origin);
    const results = [];
    for (const req of probes) results.push(await lookup(target,req));
    console.log(process.env.BUILD_UNDER_TEST,kind,JSON.stringify(results));
    expect(results).toEqual(kind !== "native" && process.env.BUILD_UNDER_TEST === "original" ? before : expected);
    if (kind==="native") await target.close();
  }
});
