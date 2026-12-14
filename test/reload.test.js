import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, readFile, writeFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const pi = process.env.PI_BIN ?? 'pi';
const available = spawnSync(pi, ['--version']).status === 0;

test('the task command observes an installed helper update after reload in the same Pi process', {
  skip: available ? false : 'Pi CLI is required for the extension reload regression test',
  timeout: 30000,
}, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'pi-task-reload-')));
  const source = new URL('../src/', import.meta.url);
  const helperName = 'launcher.ts';
  await mkdir(join(root, 'src'));
  await writeFile(join(root, 'package.json'), '{"type":"module"}');
  await copyFile(new URL('extension.ts', source), join(root, 'src/extension.ts'));
  const helper = await readFile(new URL(helperName, source), 'utf8');
  const deployedHelper = join(root, 'src', helperName);
  await writeFile(deployedHelper, helper);
  await writeFile(join(root, 'reload.ts'), `export default function(pi) {
    pi.registerCommand('reload-task', { handler: async (_args, ctx) => { await ctx.reload(); } });
  }`);
  const env = { ...process.env };
  delete env.HC_TERMINAL_ID;
  const child = spawn(pi, ['--agent-dir', join(root, 'agent'), '--mode', 'rpc', '--offline', '--no-mcp', '--no-session',
    '-ne', '-ns', '-np', '-nc', '-e', join(root, 'src/extension.ts'), '-e', join(root, 'reload.ts')], {
    cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const exited = new Promise(resolve => child.once('exit', resolve));
  const lines = createInterface({ input: child.stdout });
  const events = [];
  const waiters = new Set();
  child.stderr.resume();
  lines.on('line', line => {
    let event;
    try { event = JSON.parse(line); } catch { return; }
    events.push(event);
    for (const waiter of waiters) if (waiter.matches(event)) {
      waiters.delete(waiter);
      clearTimeout(waiter.timer);
      waiter.resolve(event);
    }
  });
  const wait = matches => new Promise((resolve, reject) => {
    const found = events.find(matches);
    if (found) return resolve(found);
    const waiter = { matches, resolve, timer: setTimeout(() => reject(new Error('Pi command timed out')), 10000) };
    waiters.add(waiter);
  });
  const send = (id, message) => child.stdin.write(JSON.stringify({ id, type: 'prompt', message }) + '\n');
  const task = async id => {
    events.length = 0;
    const response = wait(event => event.type === 'message_end' && event.message?.customType === 'task-session');
    send(id, '/task fix login');
    const result = (await response).message.details;
    await wait(event => event.type === 'response' && event.id === id);
    return result;
  };
  try {
    assert.equal((await task('before')).error, 'A caller terminal in the Herdr desktop is required.');
    await writeFile(deployedHelper, helper.replace('A caller terminal in the Herdr desktop is required.', 'Updated launcher requires a desktop terminal.'));
    events.length = 0;
    const reloaded = wait(event => event.type === 'response' && event.id === 'reload');
    send('reload', '/reload-task');
    await reloaded;
    assert.equal((await task('after')).error, 'Updated launcher requires a desktop terminal.');
  } finally {
    for (const waiter of waiters) clearTimeout(waiter.timer);
    child.kill();
    await exited;
    lines.close();
    await rm(root, { recursive: true, force: true });
  }
});
