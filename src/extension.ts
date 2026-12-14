import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { Type } from 'typebox';
import { launchTask } from './launcher.js';

export default function (pi: ExtensionAPI) {
  pi.registerFlag('task-integration-branch', {
    description: 'Integration branch inherited by interactive ticket sessions',
    type: 'string',
  });

  const parameters = Type.Object({
    task: Type.Optional(Type.String({ description: 'Task description; name and unique branch are derived automatically' })),
    name: Type.Optional(Type.String({ description: 'Optional tab/session name override' })),
    base: Type.Optional(Type.String({ description: 'Optional base override; otherwise use ticket context or Treehouse defaults' })),
    branch: Type.Optional(Type.String({ description: 'Optional branch override; otherwise generate a unique task branch' })),
    integrationBranch: Type.Optional(Type.String({ description: 'Integration branch from the ticket/spec workflow, when known; inherited by child sessions' })),

    issue: Type.Optional(Type.String()),
    spec: Type.Optional(Type.String({ description: 'Absolute path or URL; relative paths resolve against sourceRepository' })),
    acceptance: Type.Optional(Type.String({ description: 'Original intent, acceptance criteria and constraints' })),
    focus: Type.Optional(Type.Boolean({ default: false })),
    noFetch: Type.Optional(Type.Boolean({ default: false })),
  }, { additionalProperties: false });

  const launch = async (request: Record<string, unknown>, cwd: string) => launchTask(
    request, { cwd, terminal: process.env.HC_TERMINAL_ID, integrationBranch: pi.getFlag('task-integration-branch') },
    async (command: string, args: string[], directory: string) => {
      const result = await pi.exec(command, args, { cwd: directory, timeout: command === 'treehouse' ? 120000 : 45000, maxBuffer: 1024 * 1024 });
      if (result.code !== 0 || result.truncated || result.killed) throw new Error(`${command} failed (${result.code}): ${(result.stderr || result.stdout).slice(0, 4000)}`);
      return result.stdout;
    },
  );

  pi.registerTool({
    name: 'task_session',
    label: 'Open interactive task',
    description: 'Open a task from a description alone; name and unique branch are automatic, and Treehouse selects the base unless ticket context or an explicit override supplies one. Lease a Treehouse worktree and open an interactive Pi in a Herdr desktop tab. Carries context but starts no work. Preserves focus by default. Returns recoverable state on failure; never releases leases. Requires cwd at the intended repository root.',
    promptSnippet: 'Open an interactive Pi task in a Treehouse worktree and Herdr tab',
    promptGuidelines: ['Use task_session with the task description for user-requested Treehouse/Herdr task sessions; leave name, base and branch to the launcher unless an override is necessary. For tickets, supply integrationBranch from the spec/ticket context rather than asking the user to choose Git details. Already assigned sessions implement in their checkout; use task_session again only for an explicitly requested separate task.'],
    executionMode: 'sequential',
    parameters,
    async execute(_id, request, _signal, _update, ctx) {
      const result = await launch(request, ctx.cwd);
      return { content: [{ type: 'text', text: JSON.stringify(result) }], details: result, isError: !result.ok };
    },
  });

  pi.registerCommand('task', {
    description: 'Open an idle task tab without setup questions: /task [description]. JSON overrides are optional.',
    handler: async (args, ctx) => {
      try {
        const text = args.trim();
        const request = text.startsWith('{') ? JSON.parse(text) : text ? { task: text } : {};
        const result = await launch(request, ctx.cwd);
        pi.sendMessage({ customType: 'task-session', content: JSON.stringify(result, null, 2), display: true, details: result }, { triggerTurn: false });
        ctx.ui.notify(result.ok ? (result.reused ? `Reuse assigned worktree: ${result.path}` : `Idle task ready: ${result.terminal}`) : result.error, result.ok ? 'info' : 'error');
      } catch (error) {
        ctx.ui.notify(error instanceof Error ? error.message : String(error), 'error');
      }
    },
  });
}
