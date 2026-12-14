# Pi task sessions

A local Pi package for interactive Treehouse worktrees in Herdr desktop. No coordinator is required. Opening a task supplies context but sends no first message or implementation request.

## Prerequisites

Node.js, Pi, Git, Treehouse, `hc`, and **desktop** `herdr-app` on PATH. The older `herdr` terminal UI is not interchangeable. Run Pi in a local desktop tab at the intended Git repository root. The caller is identified by `HC_TERMINAL_ID`, not by the currently focused space or its saved folder.

## Install or update globally

From this reviewed repository checkout:

```sh
mkdir -p "$HOME/.local/share/pi-task-session"
cp -R src config package.json "$HOME/.local/share/pi-task-session/"
pi install "$HOME/.local/share/pi-task-session"
```

Only this package's dedicated install directory is overwritten. Pi adds its local package entry while preserving other settings and extensions. The installed copy is independent of a temporary worktree. Repeat these commands to sync reviewed changes, then `/reload` existing Pi sessions (new sessions load it automatically). No npm dependencies or build step are needed.

In `~/.pi/agent/AGENTS.md`, replace only the old `## Worktrees` section with:

```markdown
## Worktrees

For new task sessions, assigned-worktree reuse, larger ticket workflows, or lease cleanup/recovery, read `~/.local/share/pi-task-session/config/worktrees.md` and follow it. Use the global workflow for the intended repository, not a hardcoded project.
```

Preserve every other section. Remove any obsolete project-specific workflow heading above that section. For future updates, the pointer stays fixed and the managed workflow file is synced by the copy command. Do not replace an existing AGENTS file wholesale.

## Use

`/task Fix login` asks for the intended base, new branch and optional context. Escape cancels before acquisition. For explicit fields:

```text
/task {"name":"Fix login","base":"main","branch":"fix/login","issue":"#42","spec":"https://example.invalid/spec","acceptance":"Preserve existing sessions"}
```

The agent-callable `task_session` tool accepts the same object. Required: `name`, `base`, `branch`. Optional: `issue`, `spec`, `acceptance`, `focus` (default false), `noFetch` (default false; true for intentionally offline/local repositories). Base selection is explicit, never inferred by the launcher. Relative context pointers refer to the emitted `sourceRepository`; absolute paths or URLs are preferable.

Successful output includes the worktree `path`, `lease_id`, terminal/tab IDs, and `space`. Readiness requires a live, idle Pi whose foreground directory matches the lease. If this checkout is already leased on the requested branch, output has `reused: true`; implement there without another tab or lease. A different branch request intentionally launches a separate task.

Failure output has `ok: false` and an error; after an attempted allocation it also includes recovery advice and any lease, allocation output and tab evidence obtained. A timeout or malformed reply can still mean an allocation exists. **Inspect before retrying.** The launcher has no return/reset/delete operation or shutdown cleanup hook. See [the workflow](config/worktrees.md) for retention and recovery, and [tool setup](docs/tools.md) for the safe configuration inventory.

## Development

```sh
npm test
npm run check
pi --offline --no-mcp -ne -e ./src/extension.ts --help
```

Tests exercise the exported launcher with simulated external CLI responses, not internal source strings. Pi supplies the extension imports and TypeScript loader. `check` is a JavaScript syntax check, not a TypeScript type check. No remote, publishing destination, or CI service is provisioned by this package.

Keep credentials, authentication files, private tool state, transcripts, generated runtime data and temporary plans out of this repository. This repository is public; review configuration for sensitive content before publishing changes. The npm package remains marked private to prevent accidental npm publication.
