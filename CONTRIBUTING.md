# Contributing to ATLAS v3.0

Contributions of every size are welcome: bug reports, reviews, translations
and code. This document describes how a change gets from an idea
to `develop`.

## Where discussion happens

Proposals, discussions and decisions happen on GitHub: in issues, pull requests
and [Discussions](https://github.com/OHDSI/Atlas3/discussions). Contributors
work across many time zones, and written discussion lets everyone take part and
leaves a record of why a decision was made. Topics raised elsewhere, such as on
working group calls, are written up on the issue or pull request with the
outcome and the reasons.

## Kinds of change

| Change | Before the pull request | Decided by |
|---|---|---|
| Bug fix | Nothing; link an issue or describe what is broken | A maintainer, in the pull request |
| Small feature | An issue or Discussion with maintainer support | The maintainers, in the issue |
| Larger change | An accepted [enhancement proposal](./proposals/README.md) | The maintainers, in the proposal |

Every pull request needs the support of at least one maintainer, in addition to
green CI.

### Bug fixes

A bug fix needs no discussion before the pull request. Link the issue it fixes
(`Fixes #123`) or describe what is broken, how to reproduce it and what the fix
changes.

A regression on `develop` is reverted first and discussed second, so that a
broken build does not block everyone while the right fix is worked out. The
change can come back once the problem is understood.

### Small features

Start with an issue or Discussion before writing code. It describes the intent
of the feature, not its implementation, and can be short:

- the problem it solves and who has it,
- what users will be able to do,
- how it fits the goals of ATLAS: the OMOP Common Data Model, building
  phenotypes and the research workflow around them.

How it is implemented is settled in the pull request. Build it once the
maintainers support the idea. This avoids spending time on
work that does not fit, and gives a clear basis for saying so early.

### Larger changes

Larger changes start as an enhancement proposal: a short Markdown file in
[`proposals/`](./proposals/README.md), discussed and decided as a pull request.
Implementation pull requests link to the accepted proposal.

When in doubt whether a change is small or large, ask in an issue.

## Making a change

1. Keep the pull request focused on one thing. Several small pull requests are
   easier to review than one large one.
2. Add or update tests for the behaviour you change. See the
   [testing guide](./docs/testing-guide.md).
3. User-facing text goes through the locale files. See
   [internationalization](./docs/i18n.md).
4. Run the checks locally before opening the pull request:

   ```bash
   npm run check-all      # type check, lint, i18n check, unit tests, build
   npm run routes:check   # route manifest is up to date
   npm run tokens:check   # design tokens CSS is up to date
   npm run test:e2e       # end-to-end tests, when the change affects the UI
   ```

   If `routes:check` or `tokens:check` fails, commit the regenerated
   `src/router/routes.manifest.json` or `src/ui/tokens.css`.

5. Open a pull request against `develop`. Describe what changes, why, and how
   you checked it.

### What `develop` requires

- Pull requests only; no direct pushes.
- Required checks: `unit-tests`, `e2e-tests`, `Lint and Type Check` and
  `build-and-publish`, plus CodeQL code scanning and the coverage threshold.
- Signed commits.
- Squash or rebase merges.

## Using AI tools

AI coding tools are welcome. With them, reviewing and verifying a change takes
more effort than writing it, so:

- You are responsible for the change, whatever tools you use.
- Make sure the change works as intended before asking for review, and say in
  the description how you checked it.
- Keep it focused; remove unrelated edits, refactors and comments.
- Features are agreed before they are built, however they are written.

## Outcomes

Every issue, proposal and pull request ends in a visible state: merged or
accepted, needs changes, postponed, or not planned, with a short reason. That
way contributors know when to keep going and when to stop. A closed item can be
reopened if circumstances change.

## Reporting bugs and asking questions

- Bugs go to [issues](https://github.com/OHDSI/Atlas3/issues): the steps to
  reproduce, what you expected, what happened, and the ATLAS and WebAPI
  versions.
- Questions and ideas go to
  [Discussions](https://github.com/OHDSI/Atlas3/discussions).
- Check for an existing issue first.

## Licence

ATLAS is licensed under the [Apache License 2.0](./LICENSE). By contributing,
you agree that your contribution is licensed under the same terms.
