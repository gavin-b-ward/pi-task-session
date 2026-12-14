# Interactive worktree workflow

## Small tasks

For a new feature or fix, verify the intended repository root and base branch. In Herdr desktop, use `task_session` (or `/task`) to reserve a Treehouse worktree on a feature branch and open a Pi tab. Leave the base checkout untouched. Preserve focus unless the user requests otherwise.

An already assigned worktree is the implementation location: work there, rather than recursively creating worktrees. Launch a separate task only when explicitly requested. Newly opened task sessions carry context and wait for the user's prompt; opening a tab is not permission to start implementation.

Before calling the launcher, carry the original intent, acceptance criteria, constraints, and issue/spec pointers. Prefer absolute paths or URLs for pointers shared across checkouts. The launcher uses Pi's actual working directory, requires it to be the repository root, and targets the caller's space explicitly. If Git resolves to an unintended parent repository, stop and ask before initializing or acquiring anything.

Outside Herdr desktop, stop before acquiring a Treehouse lease. The existing `git_worktree` extension remains available for explicitly requested non-Treehouse work; it is not the desktop task launcher.

## Larger work

Use Matt Pocock's upstream `grill-with-docs` → `to-tickets` → `implement-spec` workflow (including `to-spec` when needed). Some prompts call ticket creation “to-issues”; the installed skill is `to-tickets`. Read those skills before using them; keep per-repository tracker and triage configuration in that repository.

Preserve `implement-spec`'s integration branch, blocking ticket graph, ready frontier, implementer branches/worktrees and merger/review behavior. For an interactive ticket session, pass the integration branch as `base`, a distinct ticket branch as `branch`, and the spec/ticket pointers and acceptance context to `task_session`. This launcher supplies an interactive session, not unattended subagent orchestration. Use upstream background orchestration when requested; do not silently substitute a different process. Never reset an already leased checkout to repair a wrong base: stop and recover explicitly.

If a manually invoked skill is absent from Pi's advertised skill list, read its installed `SKILL.md` under `~/.agents/skills/mattpocock/engineering/<name>/` directly. Keep upstream files unchanged.

## Retention and recovery

Closing a tab ends its terminal but leaves the Treehouse lease reserved. Return a lease only after acceptance/merge and explicit user approval, checking its work and processes first. `treehouse return` can terminate processes; it is not routine tab cleanup.

A launch failure may still have reserved a worktree or opened a terminal. Report the returned path, lease identity, terminal/tab IDs and recovery advice. Inspect `treehouse status --json`, `herdr-app ls` and `hc get <terminal>` before retrying. Re-enter an existing slot with `treehouse enter --print-path <slot>`; this does not acquire, reset or return it. Preserve recoverable state; avoid automatic cleanup or duplicate acquisition.
