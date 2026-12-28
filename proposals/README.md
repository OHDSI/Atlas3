# Enhancement proposals

An enhancement proposal is a short written proposal for a larger change to
ATLAS. It describes the intent of the change: the problem, what users will be
able to do, and how it fits ATLAS. How it is implemented is settled in the
implementation pull requests. A proposal is discussed and decided as a pull
request to this folder, so the reasons for a decision stay next to the code.

When a change needs a proposal, and when an issue is enough, is described in
[CONTRIBUTING.md](../CONTRIBUTING.md#kinds-of-change). When in doubt, ask in an
issue first.

## Lifecycle

1. **Draft.** Copy [`0000-template.md`](./0000-template.md) to
   `proposals/0000-short-title.md` and open a draft pull request. Once the pull
   request number is known, rename the file to it, for example
   `proposals/0642-short-title.md`.
2. **Discussion.** Mark the pull request ready for review. Discussion happens in
   comments on the pull request; changes to the proposal are commits to it, so
   the history shows how it evolved. The discussion stays open for at least 7
   days, so that every time zone and a weekend are covered.
3. **Decision.** A proposal is accepted when the maintainers support it and no
   objections are left unresolved.
4. **Merge or close.** The pull request records the outcome:
   - *Accepted*: the status is set to *Accepted* and the pull request is merged.
     Implementation pull requests link to the proposal.
   - *Postponed*: the same, with status *Postponed*, so it can be picked up
     later.
   - *Rejected*: the pull request is closed with the reason in a comment.
   - *Withdrawn*: the author closes the pull request.

Once the change is implemented, the status moves to *Implemented*. A later
proposal that replaces an earlier one sets the earlier one to
*Superseded by NNNN*.

An accepted proposal is changed only by a new proposal, apart from corrections
that do not change the decision.

## Statuses

*Draft*, *Accepted*, *Rejected*, *Postponed*, *Withdrawn*, *Implemented*,
*Superseded by NNNN*.
