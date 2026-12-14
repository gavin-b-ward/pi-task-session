# Pi task sessions

A local Pi package for interactive Treehouse worktrees in Herdr desktop. No coordinator is required. Opening a task supplies context but sends no first message or implementation request.

## Prerequisites

Node.js 24+, Pi, Git, Treehouse, `hc`, and **desktop** `herdr-app` on PATH. The older `herdr` terminal UI is not interchangeable. Run Pi in a local desktop tab at the intended Git repository root. The caller is identified by `HC_TERMINAL_ID`, not by the currently focused space or its saved folder.

## Install or update globally

From this reviewed repository checkout:

```sh
mkdir -p "$HOME/.local/share/pi-task-session"
cp -R src config package.json "$HOME/.local/share/pi-task-session/"
pi install "$HOME/.local/share/pi-task-session"
```

Only this package's dedicated install directory is overwritten. Pi adds its local package entry while preserving other settings and extensions. The installed copy is independent of a temporary worktree. Repeat these commands to sync reviewed changes, then `/reload` existing Pi sessions (new sessions load it automatically). No npm dependencies or build step are needed.

When upgrading from 0.1.1 or earlier, remove the obsolete installed `src/launcher.js` after copying. The helper now uses TypeScript so Pi refreshes it on `/reload`; the old JavaScript import stayed cached even after the command reloaded.

In `~/.pi/agent/AGENTS.md`, replace only the old `## Worktrees` section with:

```markdown
## Worktrees

For new task sessions, assigned-worktree reuse, larger ticket workflows, or lease cleanup/recovery, read `~/.local/share/pi-task-session/config/worktrees.md` and follow it. Use the global workflow for the intended repository, not a hardcoded project.
```

Preserve every other section. Remove any obsolete project-specific workflow heading above that section. For future updates, the pointer stays fixed and the managed workflow file is synced by the copy command. Do not replace an existing AGENTS file wholesale.

## Use

```text
/task fix login
```

No setup questions: the description becomes the tab/session name and is carried into the idle session. A unique `task/<slug>-<uuid>` branch is generated automatically. Bare `/task` also works, with the name “New task”. Opening the session still does not start implementation.

The agent-callable equivalent is `task_session({"task":"fix login"})`. All fields are optional. Override details only when needed:

```text
/task {"task":"fix login","base":"develop","name":"Login fix","branch":"fix/login","issue":"#42","acceptance":"Preserve existing sessions"}
```

Base selection, in order: explicit `base`, known `integrationBranch` from ticket context, then Treehouse's own configured/inferred default (the launcher omits `--base`). For ticket work, the orchestrator supplies `integrationBranch` from the spec/ticket context; child sessions inherit it through Pi's `--task-integration-branch` flag. A standalone issue number is only a pointer, not a branch mapping: the launcher does not fetch tickets or guess an integration branch from branch names.

Other optional fields: `spec`, `focus` (default false), `noFetch` (default false; true for intentionally offline/local repositories). Relative context pointers refer to the emitted `sourceRepository`; absolute paths or URLs are preferable. Invalid explicit overrides fail visibly rather than silently choosing another base.

Successful output includes the worktree `path`, `lease_id`, terminal/tab IDs, and `space`. Readiness requires a live, idle Pi whose foreground directory matches the lease. If this checkout is already leased on an explicitly requested branch, output has `reused: true`; implement there without another tab or lease. A different branch request intentionally launches a separate task.

Failure output has `ok: false` and an error; after an attempted allocation it also includes recovery advice and any lease, allocation output and tab evidence obtained. A timeout or malformed reply can still mean an allocation exists. **Inspect before retrying.** The launcher has no return/reset/delete operation or shutdown cleanup hook. See [the workflow](config/worktrees.md) for retention and recovery, and [tool setup](docs/tools.md) for the safe configuration inventory.

## Development

```sh
npm test
npm run check
pi --offline --no-mcp -ne -e ./src/extension.ts --help
```

Tests exercise the exported launcher with simulated external CLI responses, plus a same-process Pi command reload after a helper upgrade. The reload test runs without a desktop identity, so it cannot acquire a lease; it is skipped explicitly if Pi is unavailable. Pi supplies the extension imports and TypeScript loader. `check` is a syntax check, not a static type check. No remote, publishing destination, or CI service is provisioned by this package.

Keep credentials, authentication files, private tool state, transcripts, generated runtime data and temporary plans out of this repository. This repository is public; review configuration for sensitive content before publishing changes. The npm package remains marked private to prevent accidental npm publication.
