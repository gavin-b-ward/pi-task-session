# Safe tool configuration

This repository saves workflow interfaces and a reproducible, credential-free package inventory. It is not a backup of the user's agent directory.

## Local prerequisites

The implementation was exercised with Node.js 26.15.0, Pi 1.8.0, Treehouse 3.1.8, herdr-core (`hc`) 0.1.23, and Herdr desktop (`herdr-app`) 0.1.20. Obtain these through their upstream installation methods; verify `hc --skill`, `herdr-app --skill`, and `treehouse get --help` when upgrading. Do not install or invoke the older `herdr` TUI as the desktop CLI.

The executable `herdr-app` normally lives in `~/.local/bin`; include that directory on PATH for Pi and for Herdr's login environment. Pi provides `@earendil-works/pi-coding-agent` and `typebox` to extensions. No separate runtime npm installation is required for this package.

## Pi packages

`config/packages.json` is an allowlisted inventory of the existing npm package sources, not a replacement settings file. To reproduce on another machine, review each source and run `pi install <source>` for each entry, then install this local package using the README. Existing installations use rolling package references; this is a source inventory, not a byte-for-byte lockfile. `pi list` shows resolved installations.

Keep `@pandi-coding-agent/worktree` for non-Treehouse workflows. The new package registers `task_session` and `/task` without overriding `git_worktree` or `/worktree`. Leave the existing managed `herdr-agent-state.ts` and diff-extension configuration intact; they are not owned by this package.

Matt Pocock's skills are installed under `~/.agents/skills/mattpocock/`. The managed workflow points to the upstream skills rather than vendoring or rewriting them. On a new machine, install them from their upstream distribution and configure the issue tracker per repository. Global helpers also include `no-mistakes` (observed 1.106.1), `gh-axi`, `chrome-devtools-axi`, `lavish-axi`, MobileBuildMCP and Automic Vault blessed-script skills; restore these through their own supported setup. Their authentication and private configuration are deliberately excluded.

## Safety boundaries

Never copy `auth.json`, token-bearing settings, vault data, SSH material, session histories, core registries, or lease state into this repository. Restore authentication interactively through each tool. Review diffs before committing configuration. The source repository is public on GitHub; installation never creates or changes Git remotes.

A complete validation pipeline requires separate `no-mistakes` repository setup and a usable configured pipeline agent. Push, PR and CI evidence additionally require an approved remote/forge and CI configuration. Missing infrastructure is a blocker to report, not permission to publish or skip checks silently.
