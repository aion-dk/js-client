# Plan: recurring-bug guards for js-client

This plan is temporary and will be deleted once done: no lasting file should link to it.

Repo-level work only. The company-wide pieces (the `lumi-preflight` plugin, the weekly bug report, the PR review step) live elsewhere. The same guards are planned for ui-library, types and av-crypto, and step 1 reuses ui-library's implementation (`.github/workflows/version-check.yml` and `scripts/check-version.mjs` on its `version-guards` branch).

## Why

From the Phase 0 baseline (every fix since January 2025) and this repo's history:

- 11 product bugs, all in ballot validation: write-in characters and whitespace, quadratic maths, max votes. Each was fixed in a patch release that consumers then had to pick up.
- 4 PRs that did nothing but bump the version. 3 of them came right after a PR that changed `lib/` without one.
- Beta versions reached main twice (`6.4.1-beta.1`, `6.4.1-beta.2`) and needed a follow-up PR.
- `CHANGELOG.md` was updated in 1 of the 38 version bumps, so it no longer describes the releases.

## Current state (checked 2026-12-14, `origin/main`)

- CircleCI runs `lint` (eslint on `lib/` and `test/`), then `coverage` (nyc and mocha), then `build`, then `yarn pack` on every branch. A `v*` tag runs `publish`, which sends pre-releases to the dist-tag named by their suffix.
- No pre-commit hook and no Prettier. The repo has both `.eslintrc.json` and `eslint.config.mjs`.
- nyc reports coverage but has no thresholds, so coverage can drop without anyone noticing.
- Node is pinned in `.nvmrc` (`26`), `.tool-versions` (`26.13.1`) and the CircleCI image (`cimg/node:26.13`).
- Depends on `@assemblyvoting/av-crypto` and `@assemblyvoting/types`. Nothing stops main from depending on a pre-release of either.
- No `AGENTS.md` or `CLAUDE.md`.

## Steps

Each step is one PR. Where a check would fail on existing code, start with an allowlist or a warning.

### 1. Version checks on PRs into main, and in publish

Same rules as ui-library: releases (`X.Y.Z`) come only from main, and pre-releases from any other branch.

- Copy ui-library's `version-check` workflow and `scripts/check-version.mjs`. Change the package name, and set "what ships" to `lib/` plus runtime `dependencies`. On PRs into main it fails when:
  - `package.json` has a pre-release version;
  - the PR changes what ships and the version isn't above main's, or is already on npm;
  - a runtime `@assemblyvoting/*` dependency points at a pre-release, such as `^1.4.0-beta.1`. This rule is new: add it to ui-library's script too, so all four libraries share one script.
- Same exemptions: Dependabot, the `skip-version` label, or `[skip version]` in the title.
- `publish` checks that the tag matches `package.json` and refuses a release whose commit isn't on main.
- Make `version-check` a required status check on main.

Done when a PR into main that changes `lib/` without a bump, or depends on a beta of av-crypto, fails.

### 2. Decide what happens to `CHANGELOG.md`

It's stale: updated in 1 of 38 bumps. Pick one:

- **Delete it** and let the publish job create a GitHub release with generated notes from the merged PRs. Nothing to remember, but the notes are only as good as the PR titles.
- **Require it**: `check-version.mjs` fails a bump that doesn't touch `CHANGELOG.md`. Better notes, but one more manual step on every PR.

### 3. Pre-commit hook

- Add husky and lint-staged running eslint on staged `lib/` and `test/` files.
- Delete the unused legacy config, `.eslintrc.json` or `eslint.config.mjs`, whichever eslint doesn't load.
- Optional: add Prettier with `format:check` in CI, the way types does. Formatting all files at once is one large diff, so it needs its own PR.

Done when a commit that fails `yarn lint` is stopped locally.

### 4. Validation is where the bugs are

All 11 product bugs were ballot validation. Two changes make those bugs show up in the PR:

- **Edge-case tests:** for `lib/validators/` and `lib/av_client/validate_selections.ts`, add table-driven tests for every voting type (plain, ranked, quadratic, write-ins, children options, multiple votes per option, prefilled). Each table covers empty input, whitespace only, leading and trailing whitespace, apostrophes and other non-ASCII characters, max length, and the max-votes and min-votes boundaries. New bugs add a row instead of a new test file.
- **Coverage thresholds:** set nyc `check-coverage` at today's numbers so they can only go up. Use a higher bar for `lib/validators/**`, for example 100% of branches.

Done when a validator change that skips a voting type or an edge case fails `yarn coverage`.

### 5. One Node version

- Keep `.tool-versions` as the source and make `.nvmrc` match it exactly, or delete `.nvmrc` if nobody uses nvm.
- Add a CI step that fails when the CircleCI image's Node version and `.tool-versions` disagree. Node upgrade PRs ("Node 26") currently touch several files by hand.

### 6. `AGENTS.md`

Add a short `AGENTS.md`, plus a `CLAUDE.md` symlink to it (see ui-library's plan for the Windows caveat). It covers:

- the commands: install, lint, test, coverage, build;
- the release flow: version rules from step 1, tags and dist-tags;
- the validation rule from step 4: every validator change adds rows to the edge-case tables.

## Suggested order

1 → 2 → 3 → 4 → 5 → 6.

## Out of scope here

- A Copilot reviewer agent like ui-library's. Consider it once the ui-library one has proven useful.
- Consumers (ui-library, election-client, election-verification-site) picking up new versions.
