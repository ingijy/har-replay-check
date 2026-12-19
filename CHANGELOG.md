# Changelog

## Unreleased

- Add an opt-in `scope: pull-request` for the GitHub Action. It checks added or modified HARs from the merge commit and summarizes findings by number. The default still accepts literal paths. [Review a historical example and the directory coverage check](study/README.md#checking-only-changed-recordings).
- Restore Playwright's exact redirect lookup for targets ending in `#` or containing a fragment. A development change after v0.2.0 could incorrectly accept a recording without the matching target. [Reproduce the regression](study/README.md#redirects-with-fragments).

## 0.2.0 · 2026-12-14

- Run the checker from its own repository or a GitHub release archive. Use `--demo` for a two-state cart and `--viewer` to save a self-contained offline page.
- Check one or more literal paths with the GitHub Action. It runs locally on the runner and reports the same exit codes as the CLI.
- Check a closed Robot Framework Browser recording with a reusable keyword. Compare a local cart with native page and context replay.
- Remove the dependency on the parent shopping benchmark and verify the packed distribution in an empty directory. The matching rules are unchanged.

## 0.1.2 · 2026-12-14

- Detect missing unencoded bodies when the decoded size is unknown and a positive Content-Length or wire size is recorded. Skip bodyless responses and avoid inferring decoded size from compressed bytes.
- Point to the missing rows in JSON, the CLI and the bilingual viewer. Differentiate the number of affected lookups from the number of incomplete recordings.
- Reclassify two lookups in the published study as unverified. Keep 630 comparisons per scenario and publish the updated observations.

## 0.1.1 · 2026-12-14

- Fix order-dependent classification for unavailable response bytes. A missing positive-size body now yields exit 2 in either row order, without a fabricated body difference.
- Report omitted incoming POST bytes when the HAR provides only form fields or a positive request body size. Do not plan phases for these unknown inputs.
- Add seven regression tests and an optional Chrome integration suite covering the offline viewer, real page fetches and both directions of a cart verdict error.

## 0.1.0 · 2026-12-14

- Audit embedded Playwright HAR fixtures with an offline CLI and a buildable bilingual viewer.
- Explain which entry wins, including POST matching, repeated headers, redirects and pending responses.
- Find a minimum set of phase boundaries for identical lookup inputs, then check the suggested split in memory.
- Add a reproducible fixture study, a counterexample to blanket header rewrites and a shopping evaluation demo.

The version refers to the source in this directory. Distribution is through GitHub.
