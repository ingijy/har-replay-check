# Opt-in HAR rotation

playwright-advanced-har [v1.5.0](https://github.com/NoamGaash/playwright-advanced-har/releases/tag/v1.5.0) includes the built-in `roundRobin` helper from [upstream PR #143](https://github.com/NoamGaash/playwright-advanced-har/pull/143). Follow the [v1.5.0 documentation](https://github.com/NoamGaash/playwright-advanced-har/tree/v1.5.0#examples) to use it. The standalone adapter, patches and verification commands below preserve the pinned 1.4.1 baseline for historical reproduction.

## Standalone adapter for 1.4.1

For a project using playwright-advanced-har 1.4.1, copy `round-robin.ts` and `polling.spec.ts` into the same test folder. Keep the license notice. With Playwright Test and Chromium installed, run `npx playwright test polling.spec.ts --no-deps`. The example uses two fictional polling endpoints and offline browser routing.

```ts
import { roundRobin } from "./round-robin";

await advancedRouteFromHAR("poll.har", { matcher: roundRobin() });
```

Use `roundRobin(yourScoreFunction)` to supply your own scorer. Negative scores and API entries are skipped. The highest scoring entries rotate in recording order, wrapping to the first after the last. Separate loaded HARs and different sets of winners maintain independent positions. Async scoring advances the cursor on completion. Keep order-sensitive requests sequential.

Check the fixture for missing bytes first. A loop is a poor fit when additional polls must preserve the last result, or a write must happen before the next result is visible. The adapter does not change the HAR and cannot restore missing responses.

The alternative `round-robin.patch` is for [the library itself](https://github.com/NoamGaash/playwright-advanced-har/issues/2) at `514fb93cb4ebc78d487a7edb68160ee3d1b5c6ac`. Apply it in a separate clean checkout. The patch exports the helper directly from the package. Use either the patch or the standalone adapter.

## Reproduce the 1.4.1 comparison

From this directory, run `bash verify.sh` on Linux with Git, Node 24, npm and Google Chrome installed. It fetches a pinned Git checkout into a temporary directory, installs the locked dependencies with lifecycle scripts off, then builds and lints the original and patched source. The browser tests run offline. The separate score check covers 4,096 combinations of scores and API flags, each with four draws.

The verifier also compares all ten existing matcher tests before and after applying the patch. In offline Chrome, two TodoMVC tests can fail on a redirect and the empty HTTP 500 navigation can raise a browser error. The comparison requires the same outcomes on both builds, reports each failure and rejects any unexpected errors. All new tests must pass.

Use `bash verify.sh --full` to install the locked Playwright Chromium headless shell into the temporary folder and run the full upstream suite with its original configuration. Its setup needs live demo services. Run this mode on a clean CI host. Neither mode publishes a package or touches your working tree.

To decide when to use rotation, run [HAR Replay Check](../../README.md) first. Review the recorded requests and tied scores manually. The checker models Playwright's built-in lookup. A custom scorer may produce different matches.

## Diagnosing POST misses

The identical nonempty POST-body fix from [upstream PR #144](https://github.com/NoamGaash/playwright-advanced-har/pull/144) is also included in [v1.5.0](https://github.com/NoamGaash/playwright-advanced-har/releases/tag/v1.5.0). The experiment below retains the original 1.4.1 comparison.

A missing response can also come from the POST comparator. The independent experiment in [post-replay.spec.ts](post-replay.spec.ts) records two form bodies, two text bodies and two JSON bodies at one endpoint. It closes the loopback server, turns the replay context offline and requests the six bodies in reverse order. The last probe was never recorded and must fail. Native Playwright, the default matcher and the built-in custom matcher see the same HAR.

Run `bash verify-post.sh` on a Linux development host with Git, Node 24 and npm. It fetches the pinned source, installs its locked dependencies and Chromium headless shell in a temporary directory, then tests both the original and [the retained baseline patch](post-text.patch). With `--full` it also runs the original suite, including its external demo services. The POST experiment is independent of the rotation patch.

The comparison concerns identical nonempty text bodies. It neither handles attached binary requests nor establishes the cause of the timing symptoms in [upstream issue 97](https://github.com/NoamGaash/playwright-advanced-har/issues/97). The checker itself models Playwright's native routing.
