export async function launchTask(request, context, run) {
  const validText = value => typeof value === 'string' && value.trim().length > 0 && !value.includes('\0');
  if (!request || !['name', 'base', 'branch'].every(key => validText(request[key])) || ['base', 'branch'].some(key => request[key].startsWith('-')) || ['focus', 'noFetch'].some(key => request[key] !== undefined && typeof request[key] !== 'boolean')) {
    return { ok: false, error: 'Supply name, base and branch as nonempty strings, and focus/noFetch as booleans.' };
  }
  if (!context.terminal) return { ok: false, error: 'A caller terminal in the Herdr desktop is required.' };
  let lease;
  let tab;
  let allocationAttempted = false;
  let allocationOutput;
  try {
    const layout = JSON.parse(await run('herdr-app', ['ls'], context.cwd));
    const space = layout.spaces.find(space => space.tabs.some(tab => tab.terminals.some(t => t.terminal === context.terminal)));
    if (!space || space.machine) throw new Error('Caller must belong to a local Herdr desktop space.');
    const root = (await run('git', ['rev-parse', '--show-toplevel'], context.cwd)).trim();
    if (root !== context.cwd) throw new Error(`Run /task from the intended repository root: ${root}`);
    const slots = JSON.parse(await run('treehouse', ['status', '--json'], context.cwd));
    const assigned = slots.find(slot => slot.path === root && slot.branch === request.branch && slot.status === 'leased');
    if (assigned) return { ok: true, reused: true, ...assigned };
    const args = ['get', '--lease', '--json', '--base', request.base, '-b', request.branch, '--lease-holder', 'interactive-pi'];
    if (request.noFetch) args.push('--no-fetch');
    allocationAttempted = true;
    allocationOutput = await run('treehouse', args, context.cwd);
    lease = JSON.parse(allocationOutput);
    if (typeof lease?.path !== 'string' || !lease.path.startsWith('/') || typeof lease.lease_id !== 'string' || !lease.lease_id || lease.base_branch !== request.base) throw new Error('Invalid Treehouse lease reply.');
    const prompt = [
      'Interactive task context. Wait for the user to provide a prompt before doing any work.',
      'You are already assigned to this worktree. Implement here; reuse this checkout rather than creating another worktree.',
      'Closing this tab leaves the Treehouse lease reserved. Return it only with explicit user approval after acceptance/merge.',
      JSON.stringify({ ...request, sourceRepository: root, path: lease.path, lease_id: lease.lease_id }),
    ].join('\n\n');
    tab = JSON.parse(await run('herdr-app', ['do', 'tab.new', JSON.stringify({
      name: request.name, space: space.id, folder: lease.path,
      argv: ['pi', '--name', request.name, '--append-system-prompt', prompt],
      focus: request.focus ?? false,
    })], context.cwd));
    await run('hc', ['wait', tab.terminal, '--timeout', '30', '--json'], context.cwd);
    const terminal = JSON.parse(await run('hc', ['get', tab.terminal], context.cwd));
    if (terminal.state !== 'live' || terminal.status?.app !== 'pi' || terminal.status?.state !== 'idle' || terminal.foreground?.cwd !== lease.path) throw new Error('Pi is not confirmed idle; inspect the terminal before continuing.');
    return { ok: true, ...lease, ...tab, space: space.id };
  } catch (error) {
    return { ok: false, error: error.message, lease, tab, allocationOutput,
      recovery: allocationAttempted ? 'Allocation may exist. Inspect treehouse status --json in the source repository and herdr-app ls / hc get before retrying. No lease was returned or deleted.' : undefined,
    };
  }
}
