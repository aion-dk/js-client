# AGENTS.md — @assemblyvoting/js-client

Project rules for every coding agent and reviewer (Claude Code reads it through the
`CLAUDE.md` symlink).

TypeScript client library for voter-facing election apps: authorisation, ballot
validation, encryption, submission to the bulletin board, and receipt verification.
Published to npm and consumed by election-client, conference, election-verification-site
and ui-library (`@assemblyvoting/electa-ui`).

Where CI enforces a rule, the rule names the check that fails. A rule without one relies
on review.

## Commands (Yarn 1 only, never npm or pnpm; `packageManager: yarn@1.22.22`)

```sh
yarn install --immutable   # install; also installs the husky pre-commit hook
yarn lint                  # eslint on lib/ and test/
yarn test                  # mocha on test/**/*.test.ts
yarn coverage              # tsc, tests under nyc, then the coverage thresholds (CI gate)
yarn type-check            # tsc on lib/ and test/
yarn build                 # tsc → dist/ (CommonJS), vite → public/bundle.js
yarn docs                  # typedoc
```

CI (CircleCI) runs on every branch: `yarn lint` → `yarn coverage` → `yarn build` →
`yarn pack`. Before finishing non-trivial work run: `yarn lint && yarn coverage && yarn build`.

The pre-commit hook runs eslint on staged `lib/` and `test/` files (lint-staged, config in
`package.json`).

The walkthrough and Benaloh flow tests (`test/walkthrough.test.ts`,
`test/benaloh_flow.test.ts`) are `describe.skip`: they need devbox's services running and
seeded. Remove the `.skip` locally to run them; never commit them unskipped.

## Public API

- The package entry is `dist/lib/av_client.js`, but consumers also deep-import files under
  `dist/lib/` (election-client and ui-library import `dist/lib/validators/*` directly).
  Moving or renaming a file in `lib/`, or changing a default export, is a breaking change.
- Domain types come from `@assemblyvoting/types` (re-exported by `lib/av_client/types.ts`).
  Change a type there, not here.

## Ballot validation

Every product bug since January 2025 was in ballot validation (write-in characters and
whitespace, quadratic maths, max votes). There are two validators and they must agree:

- `lib/validators/` (`SelectionPileValidator`, `ContestSelectionValidator`,
  `BelgiumBallotValidator`) runs on the voter's device while they choose. It returns error
  objects whose `message` is a translation key (`too_many`, `write_in_empty`, ...). The
  host apps translate them (ui-library's `AVSubmissionHelper`, conference's
  `ContestStatus.vue` and locale files), so a new or renamed key needs a translation there.
- `lib/av_client/validate_selections.ts` runs before encryption and throws
  `CorruptSelectionError`.

Rules:

- **Every validator change adds rows** to the tables in
  `test/validators/voting_type_edge_cases.test.ts`. Each row runs one selection pile through
  both validators, so the two stay in sync. A new bug gets a new row, not a new test file.
  A known gap goes in as a row with `pending: "<reason>"`.
- **Coverage gate** (`yarn coverage`): `lib/validators/**`,
  `lib/av_client/validate_selections.ts` and `lib/av_client/validation_helpers.ts` must stay
  at 100% statements, branches, functions and lines (`coverage:validators` script). The rest
  of `lib/` has global thresholds in `.nycrc`. Raise them when coverage goes up; never lower
  them to make a PR pass.
- **Write-in rules** (`lib/av_client/validation_helpers.ts`):
  - `maxSize` counts **bytes** of the UTF-8 string, not characters. This is intentional:
    `Å` counts as 2, `日` as 3.
  - Allowed: letters and numbers in any script, Unicode space separators, `\n`, hyphen,
    and `,.'‘’()?!@€£¥`. Everything else is rejected, including `\r`, tabs and emoji.
  - Leading and trailing whitespace is allowed; whitespace-only text is `write_in_empty`.

## Release & branches

- **Two kinds of version**: releases `X.Y.Z` are published **only from main** and go to
  npm `latest`. Pre-releases `X.Y.Z-<name>.N` (`-beta.0`, `-sprintname.0`, `-hotfix.1`, ...)
  are published from any other branch and go to the dist-tag `<name>` (the first
  pre-release identifier: `7.2.0-beta.1` → `--tag beta`).
- **PRs into main are checked** by the `version-check` GitHub Action
  (`scripts/check-version.mjs`):
  - a pre-release version never merges into main, no exceptions;
  - runtime `@assemblyvoting/*` dependencies can't point at a pre-release (`^1.4.0-beta.1`),
    no exceptions: release that package first;
  - a PR that changes `lib/` or runtime dependencies must bump the version above main's, to
    one not yet on npm.
  - Exempt from the bump (not from the other two rules): dependabot PRs, and PRs with the
    `skip-version` label or `[skip version]` in the title. Give the reason in the PR.
- **Publishing is tag-driven**: after merge, push a `vX.Y.Z` git tag that exactly matches
  `package.json`. The tag triggers the CircleCI `publish` job, which fails if the tag doesn't
  match `package.json`, or if a release version's commit isn't on main.
- `scripts/check-version.mjs` is shared with ui-library, types and av-crypto: only
  `shipsCode` differs. Make other changes in all four repos.

## Pitfalls

- `eslint.config.mjs` only gives `lib/` and `test/` browser globals; `scripts/` gets Node
  globals.
- nyc measures coverage through source maps (`sourceMap: true` in `.nycrc`), so line numbers
  in its report match the `.ts` files.
