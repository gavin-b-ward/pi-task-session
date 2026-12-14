import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import { launchTask } from './launcher.js';

export default function (pi: ExtensionAPI) {
  const parameters = Type.Object({
    name: Type.String({ description: 'Useful tab and session name' }),
    base: Type.String({ description: 'Intended base branch; integration branch for a ticket' }),
    branch: Type.String({ description: 'New feature/ticket branch' }),
    issue: Type.Optional(Type.String()),
    spec: Type.Optional(Type.String({ description: 'Absolute path or URL; relative paths resolve against sourceRepository' })),
    acceptance: Type.Optional(Type.String({ description: 'Original intent, acceptance criteria and constraints' })),
    focus: Type.Optional(Type.Boolean({ default: false })),
    noFetch: Type.Optional(Type.Boolean({ default: false })),
  }, { additionalProperties: false });

  const launch = async (request: Record<string, unknown>, cwd: string) => launchTask(
    request, { cwd, terminal: process.env.HC_TERMINAL_ID },
    async (command: string, args: string[], directory: string) => {
      const result = await pi.exec(command, args, { cwd: directory, timeout: command === 'treehouse' ? 120000 : 45000, maxBuffer: 1024 * 1024 });
      if (result.code !== 0 || result.truncated || result.killed) throw new Error(`${command} failed (${result.code}): ${(result.stderr || result.stdout).slice(0, 4000)}`);
      return result.stdout;
    },
  );

  pi.registerTool({
    name: 'task_session',
    label: 'Open interactive task',
    description: 'Lease a Treehouse worktree and open an interactive Pi in a Herdr desktop tab. Carries context but starts no work. Preserves focus by default. Returns recoverable state on failure; never releases leases. Requires cwd at the intended repository root.',
    promptSnippet: 'Open an interactive Pi task in a Treehouse worktree and Herdr tab',
    promptGuidelines: ['Use task_session for user-requested Treehouse/Herdr task sessions. Already assigned sessions implement in their checkout; use task_session again only for an explicitly requested separate task.'],
    executionMode: 'sequential',
    parameters,
    async execute(_id, request, _signal, _update, ctx) {
      const result = await launch(request, ctx.cwd);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], details: result, isError: !result.ok };
    },
  });

  pi.registerCommand('task', {
    description: 'Open an idle task tab: /task [name] or /task {"name":"…","base":"main","branch":"feat/…"}',
    handler: async (args, ctx) => {
      try {
        let request: Record<string, unknown>;
        if (args.trim().startsWith('{')) {
          request = JSON.parse(args);
        } else {
          if (!ctx.hasUI) throw new Error('Use JSON arguments when interactive input is unavailable.');
          const name = args.trim() || await ctx.ui.input('Task name');
          if (!name) return;
          const base = await ctx.ui.input('Intended base branch', 'main or an integration branch');
          if (!base) return;
          const branch = await ctx.ui.input('New feature branch', 'feat/task-name');
          if (!branch) return;
          const acceptance = await ctx.ui.editor('Task context: intent, acceptance criteria, issue/spec pointers (optional)', '');
          if (acceptance === undefined) return;
          request = { name, base, branch, acceptance };
        }
        const result = await launch(request, ctx.cwd);
        pi.sendMessage({ customType: 'task-session', content: JSON.stringify(result, null, 2), display: true, details: result }, { triggerTurn: false });
        ctx.ui.notify(result.ok ? (result.reused ? `Reuse assigned worktree: ${result.path}` : `Idle task ready: ${result.terminal}`) : result.error, result.ok ? 'info' : 'error');
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : String(error), 'error');
      }
    },
  });
}
