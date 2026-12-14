import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchTask } from '../src/launcher.js';

const request = { name: 'Fix login', base: 'main', branch: 'fix/login' };
const context = { cwd: '/code/app', terminal: 't1' };

function desktop({ fail, live = true, spaces, lease, terminalCwd = '/pool/2/app', existing = [] } = {}) {
  const calls = [];
  let tab;
  const run = async (command, args, cwd) => {
    calls.push({ command, args, cwd });
    const key = `${command} ${args.slice(0, 2).join(' ')}`;
    if (fail && key.startsWith(fail)) throw new Error('simulated failure');
    if (command === 'herdr-app' && args[0] === 'ls') return JSON.stringify({ spaces: spaces ?? [
      { id: 'caller-space', machine: null, active: false, tabs: [{ terminals: [{ terminal: 't1' }] }] },
      { id: 'focused-space', active: true, tabs: [] },
    ] });
    if (command === 'git') return '/code/app\n';
    if (command === 'treehouse' && args[0] === 'status') return JSON.stringify(existing);
    if (command === 'treehouse') return JSON.stringify(lease ?? { path: '/pool/2/app', lease_id: 'lease2', base_branch: 'main' });
    if (command === 'herdr-app') {
      tab = JSON.parse(args[2]);
      return JSON.stringify({ terminal: 't2', tab: 'tab2' });
    }
    if (command === 'hc' && args[0] === 'wait') return '{}';
    if (command === 'hc') return JSON.stringify({ state: live ? 'live' : 'finished', status: { app: 'pi', state: 'idle' }, foreground: { cwd: terminalCwd } });
    throw new Error(`Unexpected command: ${key}`);
  };
  return { run, calls, get tab() { return tab; } };
}

test('a task description alone derives a unique branch and lets Treehouse choose its configured base', async () => {
  const cli = desktop({ lease: { path: '/pool/2/app', lease_id: 'lease2', base_branch: 'develop' } });
  const result = await launchTask({ task: 'fix login' }, context, cli.run);
  assert.equal(result.ok, true);
  assert.equal(cli.tab.name, 'fix login');
  const acquire = cli.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.equal(acquire.args.includes('--base'), false);
  const branch = acquire.args[acquire.args.indexOf('-b') + 1];
  assert.match(branch, /^task\/fix-login-[a-f0-9-]+$/);
  const handoff = JSON.parse(cli.tab.argv[4].split('\n\n').at(-1));
  assert.equal(handoff.task, 'fix login');
  assert.equal(handoff.base, 'develop');
  assert.equal(handoff.branch, branch);
  const another = desktop();
  await launchTask({ task: 'fix login' }, context, another.run);
  const otherAcquire = another.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.notEqual(otherAcquire.args[otherAcquire.args.indexOf('-b') + 1], branch);
});

test('ticket context selects and propagates the integration branch without a base choice', async () => {
  const cli = desktop({ lease: { path: '/pool/2/app', lease_id: 'lease2', base_branch: 'integration/login' } });
  const result = await launchTask({ task: 'Handle ticket #42', issue: '#42' }, { ...context, integrationBranch: 'integration/login' }, cli.run);
  assert.equal(result.ok, true);
  const acquire = cli.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.equal(acquire.args[acquire.args.indexOf('--base') + 1], 'integration/login');
  assert.deepEqual(cli.tab.argv.slice(-2), ['--task-integration-branch', 'integration/login']);
  const handoff = JSON.parse(cli.tab.argv[4].split('\n\n').at(-1));
  assert.equal(handoff.integrationBranch, 'integration/login');
});

test('an explicit base overrides inherited ticket context', async () => {
  const cli = desktop();
  const result = await launchTask(request, { ...context, integrationBranch: 'integration/login' }, cli.run);
  assert.equal(result.ok, true);
  const acquire = cli.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.equal(acquire.args[acquire.args.indexOf('--base') + 1], 'main');
});

test('ticket context can be supplied by the orchestrator without asking the user', async () => {
  const cli = desktop({ lease: { path: '/pool/2/app', lease_id: 'lease2', base_branch: 'integration/login' } });
  const result = await launchTask({ task: 'Handle ticket #42', integrationBranch: 'integration/login' }, context, cli.run);
  assert.equal(result.ok, true);
  const acquire = cli.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.equal(acquire.args[acquire.args.indexOf('--base') + 1], 'integration/login');
});

test('multiline task context produces a useful name without losing the description', async () => {
  const cli = desktop();
  const task = '\n  fix login\nKeep existing sessions';
  const result = await launchTask({ task }, context, cli.run);
  assert.equal(result.ok, true);
  assert.equal(cli.tab.name, 'fix login');
  assert.equal(JSON.parse(cli.tab.argv[4].split('\n\n').at(-1)).task, task);
});

test('a bare task launch needs no naming input', async () => {
  const cli = desktop();
  const result = await launchTask({}, context, cli.run);
  assert.equal(result.ok, true);
  assert.equal(cli.tab.name, 'New task');
});

for (const invalid of [{ ...request, branch: '' }, { ...request, base: '-f' }, { ...request, focus: 'false' }, { ...request, name: ' ' }]) {
  test(`invalid request ${JSON.stringify(invalid)} has no external side effects`, async () => {
    const cli = desktop();
    const result = await launchTask(invalid, context, cli.run);
    assert.equal(result.ok, false);
    assert.deepEqual(cli.calls, []);
  });
}

test('an assigned worktree is reused for its existing task without leasing or opening another tab', async () => {
  const cli = desktop({ existing: [{ path: '/code/app', branch: 'fix/login', status: 'leased', lease_id: 'lease1' }] });
  const result = await launchTask(request, context, cli.run);
  assert.equal(result.ok, true);
  assert.equal(result.reused, true);
  assert.equal(result.path, '/code/app');
  assert.equal(cli.tab, undefined);
  assert.equal(cli.calls.some(c => c.command === 'treehouse' && c.args[0] === 'get'), false);
});

test('a live Pi in the wrong checkout is not reported ready', async () => {
  const cli = desktop({ terminalCwd: '/wrong/app' });
  const result = await launchTask(request, context, cli.run);
  assert.equal(result.ok, false);
  assert.equal(result.lease.lease_id, 'lease2');
  assert.equal(result.tab.terminal, 't2');
});

for (const fail of ['herdr-app do tab.new', 'hc wait', 'hc get']) {
  test(`partial failure at ${fail} preserves the lease and never attempts cleanup`, async () => {
    const cli = desktop({ fail });
    const result = await launchTask(request, context, cli.run);
    assert.equal(result.ok, false);
    assert.equal(result.lease.lease_id, 'lease2');
    assert.match(result.recovery, /before retrying/);
    assert.equal(cli.calls.some(c => c.args.some(a => ['return', 'reset', 'remove', 'kill'].includes(a))), false);
  });
}

test('an exited terminal is not ready', async () => {
  const cli = desktop({ live: false });
  assert.equal((await launchTask(request, context, cli.run)).ok, false);
});

test('malformed lease replies stop launch and retain allocation evidence for recovery', async () => {
  const cli = desktop({ lease: { path: '/pool/2/app' } });
  const result = await launchTask(request, context, cli.run);
  assert.equal(result.ok, false);
  assert.deepEqual(result.lease, { path: '/pool/2/app' });
  assert.match(result.recovery, /treehouse status/);
  assert.equal(cli.tab, undefined);
});

test('a terminal outside the desktop layout cannot acquire a lease', async () => {
  const cli = desktop({ spaces: [{ id: 'other', tabs: [] }] });
  const result = await launchTask(request, context, cli.run);
  assert.equal(result.ok, false);
  assert.equal(cli.calls.some(c => c.command === 'treehouse'), false);
});

test('an unintended parent repository is rejected before acquiring', async () => {
  const cli = desktop();
  const result = await launchTask(request, { ...context, cwd: '/code/app/subdir' }, cli.run);
  assert.equal(result.ok, false);
  assert.match(result.error, /repository root/i);
  assert.equal(cli.calls.some(c => c.command === 'treehouse'), false);
});

test('outside the desktop, no worktree is acquired', async () => {
  const calls = [];
  const result = await launchTask(request, { ...context, terminal: undefined }, async (...args) => {
    calls.push(args);
    throw new Error('No desktop');
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /desktop/i);
  assert.deepEqual(calls, []);
});

test('opens an idle task in the caller space, carrying context without moving focus', async () => {
  const cli = desktop();
  const result = await launchTask({ ...request, issue: '#42', spec: 'docs/login.md', acceptance: 'Existing sessions still work', noFetch: true }, context, cli.run);
  assert.equal(result.ok, true);
  assert.equal(result.path, '/pool/2/app');
  assert.equal(result.lease_id, 'lease2');
  assert.equal(cli.tab.space, 'caller-space');
  assert.equal(cli.tab.focus, false);
  assert.equal(cli.tab.folder, '/pool/2/app');
  assert.equal(cli.tab.task, undefined);
  assert.deepEqual(cli.tab.argv.slice(0, 3), ['pi', '--name', 'Fix login']);
  const prompt = cli.tab.argv[4];
  for (const expected of ['main', 'fix/login', '#42', 'docs/login.md', 'Existing sessions still work', 'Wait for the user', 'lease2']) assert.ok(prompt.includes(expected), expected);
  const acquire = cli.calls.find(c => c.command === 'treehouse' && c.args[0] === 'get');
  assert.deepEqual(acquire.args, ['get', '--lease', '--json', '--base', 'main', '-b', 'fix/login', '--lease-holder', 'interactive-pi', '--no-fetch']);
  assert.equal(acquire.cwd, '/code/app');
});
