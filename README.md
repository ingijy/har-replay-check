# HAR Replay Check

[![Tests](https://github.com/ingijy/har-replay-check/actions/workflows/check.yml/badge.svg)](https://github.com/ingijy/har-replay-check/actions/workflows/check.yml) · [Releases](https://github.com/ingijy/har-replay-check/releases)

**Will Playwright replay the response you recorded?** Check `routeFromHAR` fixtures offline. The CLI uses Node.js 20.12+ and has no runtime dependencies.

[Download the offline viewer](https://github.com/ingijy/har-replay-check/releases/download/v0.2.0/har-replay-check.html) · [Check one recording](#check-one-recording) · [Check changed files in a PR](#github-actions) · [中文说明](README.zh-CN.md) · [Study](study/README.md) · [Contribute](CONTRIBUTING.md)

A cart is empty, then a user adds an item. Both reads return HTTP 200. If the requests look identical to the HAR matcher, both can replay the empty cart. This tool shows the winning row for every recorded request and tests where a phase change would help.

| Six-request example | Requests 1–3 select | Requests 4–6 select | Changed responses |
|---|---|---|---:|
| [Recorded without a phase](examples/cart.har) | 1, 2, 3 | **1, 2, 3** | 3 |
| [One phase change after #3](examples/cart-phased.har) | 1, 2, 3 | **4, 5, 6** | 0 |

These selections were [checked with Playwright's own HAR backend](study/conformance-results.json). In a [simulated HTTP cart](examples/benchmark.mjs) with a price limit, stale data produced a false pass in one order and a false failure in the reverse order.

Using Robot Framework Browser? [Check a recording after closing the context](integrations/robotframework/README.md) and try the local example with page and context routing.

For repeated polls that should cycle in order, playwright-advanced-har 1.5.0 provides [`roundRobin()`](https://github.com/NoamGaash/playwright-advanced-har/tree/v1.5.0#examples). The [standalone adapter and comparisons](integrations/advanced-har/README.md) retain the pinned 1.4.1 baseline for reproduction. Check for missing bodies before choosing a replay strategy.

## Check one recording

Open the downloaded HTML file in a browser and drop in one plain HAR with embedded bodies (up to 32 MiB). The viewer works offline. Start with a test that reads the same endpoint before and after a change. Compare the selected row with the state your test expects after the change.

Prefer the CLI? Replace the example path below with your own (up to 64 MiB). The first download needs a network connection. Processing stays local.

```sh
npx --yes https://github.com/ingijy/har-replay-check/archive/v0.2.0.tar.gz -- "tests/fixtures/cart.har"
```

- **Changed response** — check whether your test needs both states. Run the test with a state assertion after the change.
- **Missing bytes** — start with the row numbers in `missingAt`. In a [public recording](https://github.com/hasadna/open-bus-map-search/blob/0c0c2ed7603062dce812fc53a1bcd938eb35e65f/tests/HAR/patterns.har), three incomplete rows affected six lookups in our v0.2.0 check. Re-record after the responses finish. This check alone cannot tell you whether the application test fails.
- **No warning** — still run the browser test. Custom matchers, navigation and service workers can change what it receives.

[Share a trial result](https://github.com/ingijy/har-replay-check/issues/new?template=fixture-trial.yml) if a finding helped, misled you or was hard to act on. Keep your recording and logs local.

## Try it

Run the built-in comparison from the GitHub release with Node.js and npm. The first download needs a network connection. All fixture processing runs locally.

```sh
npx --yes https://github.com/ingijy/har-replay-check/archive/v0.2.0.tar.gz --demo
```

Replace `--demo` with a path to an embedded HAR, or use `--viewer` to create a standalone HTML file in your current directory. Existing files are preserved. The URL points to GitHub, so no npm registry publication is required.

Prefer a checkout? The CLI needs no install step or browser download.

```sh
git clone --depth 1 https://github.com/ingijy/har-replay-check.git
cd har-replay-check
node cli.mjs examples/cart.har
# Expected exit 1. Rows 4, 5 and 6 select rows 1, 2 and 3.
node cli.mjs examples/cart-phased.har
# Expected exit 0. Each request selects its own row.
```

For a **local viewer**, run `node cli.mjs --viewer`, then open `har-replay-check.html` in a browser. Try both built-in examples or drop a plain HAR onto the page. It works offline. The generated file contains both examples and the same matcher as the CLI.

## Use it on a test suite

Record with embedded content. Wait for the responses your test depends on before closing the context. This example assumes a Playwright page and a controlled test environment.

```js
await page.routeFromHAR('cart.har', {
  url: '**/api/cart',
  update: true,
  updateContent: 'embed',
  updateMode: 'minimal'
});
// Perform the test steps. Close the browser context to flush the HAR.
```

Run the check after recording and before accepting a fixture update. In CI, scan only the relevant recordings. Pass each file as a separate argument.

```sh
node cli.mjs cart.har
node cli.mjs --json cart.har orders.har > report.json
node cli.mjs --last-header X-Test-Phase cart.har
```

| Exit | Meaning |
|---|---|
| 0 | No predicted failures. Inspect `incomplete` warnings even when the exit is 0. |
| 1 | A selected response changed, a lookup selected status −1, or a redirect is broken. |
| 2 | A file or argument is invalid, unsupported, omitted or references external content. Takes precedence across files. |

The CLI numbers files and entries from 1. The JSON report includes `first` (first selected entry), `selected` (terminal entry), first-hop header score, tie count, differences and a simulated phase plan. Identifiers, URL strings, header fields, payloads and file paths are excluded. Totals and row order can still convey information. Review reports before sharing.

To install a local command, run `npm pack` here and install the resulting archive with `npm install --save-dev ./har-replay-check-0.2.0.tgz` in a consuming project. The distribution is available from this source directory. No registry account is required. The archive contains the CLI, matcher, two samples and viewer builder. The full study and test suite live in the checkout.

## GitHub Actions

### Check changed recordings

Copy [changed-har.yml](examples/changed-har.yml) to `.github/workflows/changed-har.yml`. On your next pull request, open the workflow summary even if the job is green. The example is advisory and pins a commit newer than v0.2.0. Remove the workflow file to stop the check.

Keep the default `pull_request` merge checkout with `fetch-depth: 2`. Set `scope: pull-request` and omit `files`. The Action compares the merge commit with its first parent and reads the committed version of each added or modified `.har` file, including uppercase extensions and rename destinations. It skips deletions and local edits. A missing parent or a file it cannot check, such as a symlink or Git LFS pointer, produces exit 2. Zero files means there were no matching changes.

The summary puts errors and warnings first. The step log lists every file by number in Git order. To identify `HAR 2`, run the following locally at the same merge commit and read the second line. Keep the paths private.

```sh
git diff --name-only --no-renames --diff-filter=AMT HEAD^1 HEAD -- ':(icase,glob)**/*.har'
```

Check the reported entries in the [offline viewer](#check-one-recording) or CLI. In [one historical update](study/README.md#checking-only-changed-recordings), this narrowed the review from 82 recordings to 22 while preserving the two nonzero results in the changed set. A finding can predate the edit. Keep a separate full audit if you need coverage of unchanged files.

### Check a fixed list of recordings

In a workflow with a push or pull request trigger, supply one literal workspace-relative path per line. Paths may include spaces. Shell expansion and globbing are disabled. The action runs the same CLI, requires no package installation and propagates its exit code.

```yaml
permissions:
  contents: read
jobs:
  fixtures:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: ingijy/har-replay-check@26abc0156b5f9c279e84a811e285b53d3c779097 # v0.2.0
        continue-on-error: true
        with:
          files: |
            tests/fixtures/cart.har
```

Adapt the fixture path to your repository. This first run is advisory. Check the step log even when the job passes. The deliberately stale cart returns 1. Remove `continue-on-error` to enforce the check once you have reviewed the findings. Remove the step to stop running it.

## Read a finding

- **changed** means first-hop status, direct body bytes or redirect Location differ. Responses with the same status can still differ. When inline text is missing, `absentText` records that fact. When a response can carry a body and its decoded size is positive, missing text means missing evidence. If the size is unknown, a positive bodySize or Content-Length on an unencoded response also signals missing bytes. This fallback does not apply to compressed or transfer-encoded data. Without that evidence, the model uses zero bytes for absent text.
- **same / equivalent** means the request selected itself, or selected a different row with the same measured outcome. Other response headers, cookies and timing are outside the comparison.
- **pending** means the selected response has status −1. Playwright 1.62.1 leaves the route pending. **incomplete** means an unfinished source row instead selects a completed response.
- **redirect** means the chain resolved. Compare the terminal entry in the report. **cycle**, **missing** and **bad-location** identify a broken chain.
- **external / omitted** means some bytes are unavailable. This includes incoming POSTs with form fields or a positive body size but no raw text. A list of form fields cannot reconstruct the exact request bytes. Missing evidence takes precedence over a body difference. `missingAt` lists the original row numbers to inspect. Three incomplete rows can affect six lookups if earlier matches hide later complete entries. Check for a complete copy with the same request and expected response before changing the order. When re-recording, wait for response bodies to finish downloading. Use plain embedded JSON. The tool never opens sidecars or decompresses archives. The CLI accepts up to 64 MiB per file and the viewer accepts 32 MiB.

Playwright [matches method and URL strictly](https://playwright.dev/docs/mock#replaying-from-har). Its [implementation](https://github.com/microsoft/playwright/blob/v1.62.1/packages/playwright-core/src/server/harBackend.ts) checks POST bytes when both sides provide a body, with a multipart boundary exception. PUT and PATCH payloads do not disambiguate entries. A candidate gets one point per matching recorded header occurrence. Equal scores preserve file order. Matches are reusable.

## Act on a finding

1. Compare the reported row numbers locally. Check whether the test actually needs both states. Repeated polling with equivalent results can be intentional.
2. For state changes, use separate fixtures or a test-only phase header. Apply the same phase convention when recording and replaying. Advance it at a deterministic action boundary, never on a timer. Scope it to a controlled test origin.
3. Check the simulated `remainingCompleted` and `pendingAfter` values. Use `--last-header NAME` to model a client that sends only the final occurrence of a repeated header. It keeps all headers on the recorded candidates. This is a sensitivity check.
4. Re-record and run the real browser test. Confirm the state **after** the mutation. A fresh 200 alone proves very little.

The [phase algorithm](study/README.md#when-is-the-phase-count-minimal) minimizes splits for indistinguishable completed inputs in file order. Header weighting, concurrent requests, redirects and unfinished recordings can still interfere. No source fixture is rewritten.

## Browser integration check

With Node 24 in the repository root, run `npm ci --ignore-scripts`, then `npx playwright install chromium`. Run `npm run check:browser`. To use an installed Google Chrome instead of downloading a browser, set `BROWSER_CHANNEL=chrome` before running the check.

[The optional browser suite](study/browser.mjs) opens the generated file, imports a fictional recording, checks the JSON download, and uses `page.routeFromHAR` on a synthetic shop. It checks actual response bodies and sends the resulting cart through a two-product price check in both orders. No sampled third-party site or recorded URL is needed. A passing browser check does not establish behavior in another application.

## Related upstream releases

- playwright-advanced-har [v1.5.0](https://github.com/NoamGaash/playwright-advanced-har/releases/tag/v1.5.0) includes [opt-in rotation for tied HAR matches (#143)](https://github.com/NoamGaash/playwright-advanced-har/pull/143) and [matching identical nonempty POST bodies before JSON parsing (#144)](https://github.com/NoamGaash/playwright-advanced-har/pull/144). The [reproduction scripts](integrations/advanced-har/README.md) preserve comparisons against the pinned 1.4.1 baseline.
- pywrkr [v3.0.0](https://github.com/kurok/pywrkr/releases/tag/v3.0.0) includes [diagnostics for skipped WebSocket and other unsupported HAR URLs (#401)](https://github.com/kurok/pywrkr/pull/401), making unsupported entries visible during HAR import.

## Evidence and limits

In a [pinned convenience sample](study/README.md) of 71 HAR files, two rows required external data and two lookups depended on missing body bytes. For the other 630 requests, selected entry, status and body agreed with Playwright 1.62.1 under each of two header assumptions. Ten responses changed in the original-header scenario. Six changed in the alternative. Several are intentional stress fixtures. The sample cannot establish a population error rate or a failing upstream test.

This is a model of non-navigation lookups under recorded headers. Real browsers can send different headers or bodies. Service workers, custom matching, navigation restarts and route fallback can change outcomes. Large groups of distinct requests at one endpoint can take quadratic time. Use a small test fixture. The CLI itself never contacts recorded sites.

See [verification scripts](study/README.md#reproduce), [the issue guide](CONTRIBUTING.md) and [release notes](CHANGELOG.md). The [MIT license](LICENSE) covers the tool. Upstream fixtures remain with their original projects. The [original prototype](https://github.com/ingijy/browser-agent-eval/tree/3b3afdae28f6c42e9516d0452a8fa10194d00717/tools/har-replay-check) was part of a browser-agent benchmark. Developed with AI assistance.
