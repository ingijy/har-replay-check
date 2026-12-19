# Can a Playwright recording reproduce its own responses?

**A first request and a later request can look identical to the matcher while their bodies describe different revision states.** This study asks what the stock HAR backend selects when given each recorded request. It does not exercise the sampled applications.

[Inputs and hashes](fixtures.json) · [Per-fixture output](results.json) · [Single-case result](case-results.json) · [Synthetic checks](conformance-results.json)

## Why look at this?

A [reported retry](https://github.com/microsoft/playwright/issues/40682) left a failed response before a successful one. [Requests for more flexible matching](https://github.com/microsoft/playwright/issues/21405) and a [follow-up](https://github.com/microsoft/playwright/issues/44006) describe recording and replay needs. [playwright-advanced-har](https://github.com/NoamGaash/playwright-advanced-har) offers custom selection. Here we keep stock selection and ask maintainers which states it can reproduce.

## Pinned observations

We selected four projects with public HAR tests or examples and used the .har files returned by GitHub code search at the listed snapshots. This convenience sample includes many related files and intentional edge cases. Search indexing and size limits can exclude files. The manifest fixes the actual selection by repository, commit, path and SHA-256. Raw recordings are not distributed.

| Project and revision | HARs | Requests | Compared | Changed, original | Changed, last checkpoint | Selected −1 per scenario¹ |
|---|---:|---:|---:|---:|---:|---:|
| [Playwright](https://github.com/microsoft/playwright/tree/dcbcc870499b8c4f05da35d9a52cc9c930cc5b7a/tests/assets) | 3 | 9 | 8 | 0 | 0 | 0 |
| [playwright-advanced-har](https://github.com/NoamGaash/playwright-advanced-har/tree/514fb93cb4ebc78d487a7edb68160ee3d1b5c6ac/tests/har) | 5 | 8 | 7 | 3 | 3 | 0 |
| [Geotrek-rando-widget](https://github.com/GeotrekCE/Geotrek-rando-widget/tree/378c25f2b1f0e2aea334a2cd5e0ac723ca9fb396/hars) | 6 | 148 | 148 | 0 | 0 | 0 |
| [NDLA editorial frontend](https://github.com/NDLANO/editorial-frontend/tree/f9fb5e039baf4883da058659e342dc8719c2b684/e2e/apiMocks) | 57 | 469 | 467 | 7 | 3 | 15 |
| **Total** | **71** | **634** | **630** | **10** | **6** | **15** |

¹ The same 15 probes selected a pending response in both scenarios. A further 14 unfinished source entries selected completed responses with available bytes in each scenario. A −1 result can be intentional, including shutdown during polling.

- **Recorded** uses each entry's exact request URL, method, recorded headers and available request body. The entire original file remains eligible for every request. No row is consumed.
- **Last checkpoint** retains only the last occurrence of the incoming `X-Playwright-Checkpoint` header, case-insensitively. It changes 430 of 634 probes. All candidate headers stay intact. This tests sensitivity to duplicate fields. Actual browser headers were not observed.
- **Changed** counts a different direct response status or bytes, or a different first-hop redirect target. Differences in timing and other headers are out of scope. In fixture 71, entry 20 has no inline text and is treated as empty. That comparison describes stored bytes only.
- **Compared** excludes two single-entry files with external bodies, IDs 1 and 8. The engine adapter skips the entire file when it sees an external content reference. It never tries to load an attached path.

As of 0.1.2, two more lookups are excluded from the comparison. In fixture 59, entry 22 declares a positive Content-Length on a 206 response but has no recorded text. Both requests 22 and 26 select it. Earlier versions compared empty bytes for these two lookups. They now report `omitted`. The 10 and 6 changed counts are unaffected.

For each scenario all **630** comparable terminal selections, status codes and response bodies matched the real Playwright 1.62.1 backend. These are repeated lookups on the same fixtures. They are not independent observations, a general accuracy estimate, adoption by those projects, or evidence that any upstream CI run failed. Three changed probes belong to a library demonstrating custom matchers intentionally.

## Checking only changed recordings

Would a reviewer get the same findings on the files they changed if they skipped the rest? A [fixture update](https://github.com/NDLANO/editorial-frontend/commit/efd80dd6ef81933570fcfcdb9438b8af54c3e3dd) in NDLA's editorial frontend modified 22 of the 82 HARs in `e2e/apiMocks` relative to [its parent](https://github.com/NDLANO/editorial-frontend/commit/9058bab12b7e3962bb82d12da3a02ed33051d925). We compared both directory trees, ran the Action locally in a simulated merge checkout and cross-checked each selected file with the CLI.

| Scope at the update | Files | Exit 0 | Exit 1 | Exit 2 | Requests checked by Playwright |
|---|---:|---:|---:|---:|---:|
| Whole directory | 82 | 56 | 24 | 2 | 974 of 977 |
| Changed files only | 22 | 20 | 1 | 1 | 129 of 131 |

All 22 per-file exit codes and category counts agreed. Two selected files had pending lookups. One of those also lacked body bytes, so the overall exit was 2. Another selected file had an `incomplete` warning at exit 0. Skipping 60 unchanged files left 24 nonzero results outside the review. Those findings remain relevant for a separate full audit. The check covers whole files and cannot attribute an individual finding to a particular edit.

The [later directory](https://github.com/NDLANO/editorial-frontend/tree/f9fb5e039baf4883da058659e342dc8719c2b684/e2e/apiMocks) contains 81 HARs. Only 57 appeared in the original code-search sample above. Keeping the same revision and the recorded headers, we checked the full directory to measure the effect of that selection.

| Scope at the later revision | Files | Exit 0 | Exit 1 | Exit 2 | Requests checked by Playwright |
|---|---:|---:|---:|---:|---:|
| Original search sample | 57 | 47 | 9 | 1 | 467 of 469 |
| Additional directory entries | 24 | 13 | 10 | 1 | 519 of 520 |
| Whole directory | 81 | 60 | 19 | 2 | 986 of 989 |

The original sample missed 11 of the 21 files with nonzero exits at that revision. For a coverage claim, enumerate the Git tree. Keep the 71-file study above as a fixed comparison set. Counts across the two revisions overlap. Pending responses can be intentional and omitted bytes limit what we can verify. This is an offline exercise. It tells us neither whether the project's tests failed nor whether its maintainers use the tool.

To reproduce the [aggregate results](pr-scope-results.json), follow the [Playwright 1.62.1 setup](#reproduce) and supply a local clone of `NDLANO/editorial-frontend` containing all three revisions.

```sh
node study/pr-scope.mjs /path/to/editorial-frontend > pr-scope-local.json
diff -u study/pr-scope-results.json pr-scope-local.json
```

The [script](pr-scope.mjs) reads the three pinned directory objects directly. To check a pin, use `git -C /path/to/editorial-frontend rev-parse 'efd80dd6ef81933570fcfcdb9438b8af54c3e3dd:e2e/apiMocks'`. It checks the Action's ordered blob selection against two independent file inventories, then compares available responses with the real backend using recorded headers. The recorded run used a local Git object store reconstructed from public blobs and verified against all three directory IDs. Raw HARs stay out of this repository.

## One reproducible case

In [fixture 40](https://github.com/NDLANO/editorial-frontend/blob/f9fb5e039baf4883da058659e342dc8719c2b684/e2e/apiMocks/status_change.spec.ts_can_change_status_correctly.har), requests **#4 and #19** are GETs with the same URL and matching request header multiset. Both responses are HTTP 200. Their JSON revision numbers and current status fields differ. The [test](https://github.com/NDLANO/editorial-frontend/blob/f9fb5e039baf4883da058659e342dc8719c2b684/e2e/specs/status_change.spec.ts) already advances a [checkpoint](https://github.com/NDLANO/editorial-frontend/blob/f9fb5e039baf4883da058659e342dc8719c2b684/e2e/apiMock.ts) during later edits. This is a useful case for studying whether headers distinguish every state.

| In-memory scenario | Entry selected for #19 | Changed rows | Pending rows |
|---|---:|---|---|
| Recorded headers | 4 | 19, 22, 25, 28 | None |
| Last incoming checkpoint | 4 | 19 | None |
| Last incoming checkpoint plus a fresh phase after #18 | **19** | None | None |
| Replace checkpoint on both sides before #16, #22 and #28 | 19 | None | **31, 32, 33** |

[case.mjs](case.mjs) verifies all 33 probes in each scenario and checks the semantic difference without exporting any actual revision or status values. The third row is a candidate to investigate. Request order may vary and three unfinished sources remain. An end-to-end test should assert the revised state after saving and confirm that no required request is left pending. The fourth row illustrates how a blanket change can expose a different problem. No upstream test or recording was modified.

### Version check for this case

The [upstream lockfile](https://github.com/NDLANO/editorial-frontend/blob/f9fb5e039baf4883da058659e342dc8719c2b684/yarn.lock) resolves Playwright Test 1.57.0. The [v1.57.0 HAR backend](https://github.com/microsoft/playwright/blob/80581972582c9565e141c5fedd3c5fa10cc0e38b/packages/playwright-core/src/server/harBackend.ts) has the same Git blob ID as v1.58.2 (`8e990e7f4a9129c7e04cc18abea33af5264f7a9c`). As a separate check, we ran the 1.57.0 source class on the 33 embedded rows under all four scenarios. With types removed, the unused ZIP import omitted and the ID helper replaced by Node's random UUID, the selections for #19 were 4, 4, 19 and 19. The changed and pending row sets agreed with the table. This checks the backend logic in isolation. The 71-file study below still uses the installed 1.62.1 package.

## When is the phase count minimal?

Work in file order. Consider only completed, direct responses with available bytes. Group probes by exact URL, method, effective incoming header set, multipart boundary and POST body bytes or absence. The model ignores request bodies for other methods. Every pair of consecutive occurrences in a group with different outcomes requires a boundary somewhere between them. Otherwise a deterministic lookup sees identical inputs with different desired answers.

For an earlier position *i* and later position *j*, the possible cuts are gaps *i* through *j − 1*. Process intervals by increasing right endpoint. When an interval has no cut, take its rightmost gap. Any solution must put a cut in that interval. Moving that cut to the right endpoint preserves coverage of all later intervals it covered, because none ends sooner. Repeating gives a minimum hitting set. Each listed witness interval is disjoint from the previously chosen witnesses.

This proves minimality for that constraint set. Unequal inputs can also compete, and incomplete entries or redirect paths can still interfere. We add a fresh header to both sides in memory, redo every lookup and report unresolved completed requests and pending selections. When a plan succeeds on the modeled completed rows, its size attains the lower bound under this phase convention. Without a witness there may still be a header-scoring issue. A missing plan is not a clean bill of health.

[An independent enumeration](../test/partition.test.mjs) checks all 5,460 sequences of lengths one to six with two endpoints and two possible bodies against every possible partition. [The differential test](conformance.mjs) also checks 1,974 requests in 102 generated fixtures and 1,512 additional lookups after suggested splits. These include repeated fields, byte payloads, multipart requests and redirect errors.

### Redirects with fragments

For a non-navigation lookup, [Playwright 1.62.1](https://github.com/microsoft/playwright/blob/v1.62.1/packages/playwright-core/src/server/harBackend.ts) follows a redirect by comparing the serialized target URL against recorded request URLs. A `Location` of `/done#` therefore misses a row recorded as `/done`. Removing the fragment made [one development revision](https://github.com/ingijy/har-replay-check/commit/3051fc591a0cf292a5aa08ef4485d9bd2201a86c) incorrectly predict success. The [eight-row regression fixture](../test/helpers.mjs) checks named, empty and fragment-only targets against the engine, alongside successful query-string and encoded `%23` controls. This tests the offline lookup only. The study of 71 public files above uses separate inputs.

## Reproduce

Run at the repository root. Only the optional engine checks need Playwright. To match the recorded run use Node 24.24.0 and Playwright 1.62.1. Install the test dependency locally, leaving the development lockfile unchanged.

```sh
npm test
npm install --no-save --package-lock=false --ignore-scripts playwright@1.62.1
node study/conformance.mjs
node examples/benchmark.mjs
node study/case.mjs --fetch
node study/verify.mjs --fetch
node study/verify.mjs --cache .study-cache
```

None of the checks requires a browser binary. The `--fetch` mode retrieves only pinned public GitHub files, checks hashes and caches them in `.study-cache`. Use `--cache DIRECTORY` alone for offline reruns with files named `1.har` through `71.har`. The recorded study used the GitHub connector to obtain the pinned bytes, verified their Git blob IDs and ran the cache path. The raw download route was not tested here.

[engine.mjs](engine.mjs) uses the internal `localUtils().harLookup` interface. It inserts an ordinal **response** header on a temporary copy to identify the terminal winner even when the response bodies agree. It compares the selected ordinal, status and returned bytes against predictions. A separate direct-response check compares returned bytes with the original row. Navigation is off. The adapter is version-specific and deliberately separate from the zero-dependency analyzer.

The matcher source from `_harFindResponse` through its helpers was identical in the inspected [v1.58.2](https://github.com/microsoft/playwright/blob/v1.58.2/packages/playwright-core/src/server/harBackend.ts), [v1.62.1](https://github.com/microsoft/playwright/blob/v1.62.1/packages/playwright-core/src/server/harBackend.ts) and [v1.66.0](https://github.com/microsoft/playwright/blob/v1.66.0/packages/playwright-core/src/server/harBackend.ts) files. The full corpus comparisons used the 1.62.1 package. The [client router](https://github.com/microsoft/playwright/blob/v1.62.1/packages/playwright-core/src/client/harRouter.ts) treats status −1 as pending. A real page may send different headers or apply its own routing, caching and service-worker behavior.

## What this changes in an evaluation

[The cart demo](../examples/benchmark.mjs) replays two synthetic carts. A [local price check](../examples/cart-score.mjs) accepts the keyboard priced at 399 and rejects the one at 529 under a 500 limit. Reversing the order flips the direction of error. One phase change restores both expected outcomes. See [the output](benchmark-results.json). This simulation involves no model call. The [original experiment](https://github.com/ingijy/browser-agent-eval/tree/3b3afdae28f6c42e9516d0452a8fa10194d00717/tools/har-replay-check) ran the full shopping benchmark verifier.
