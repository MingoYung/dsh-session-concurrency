import test from 'node:test';
import assert from 'node:assert/strict';
import { ActivationMonitor } from '../runtime.js';
import { SessionConcurrencyScheduler } from '../scheduler.js';

test('a resumed descendant with a cold creator owns its branch until the native result arrives', async t => {
  const scheduler = new SessionConcurrencyScheduler([['root', 1]]);
  const result = Promise.withResolvers();
  const activation = {
    childId: 'descendant',
    runId: 'native-epoch',
    ancestors: ['root', 'cold-creator'],
    root: { id: 'root' },
    accepted: true,
    result,
  };
  const resident = new Map([[activation.childId, activation]]);
  const monitor = new ActivationMonitor({ get: () => ({ manager: { resident } }) }, scheduler, () => {});
  t.after(() => { monitor.dispose(); scheduler.dispose(); });

  monitor.reconcile();
  assert.equal(scheduler.rootOf('descendant'), 'root');
  assert.equal(scheduler.snapshot('root').trackedChildren, 1);
  assert.equal(scheduler.snapshot('root').serialAgentId, 'descendant');
  assert.equal(scheduler.blockReason('descendant'), null);
  assert.equal(scheduler.blockReason('root'), 'children');

  scheduler.runStarted({ runId: 'next-sibling', id: 'sibling', parentId: 'root' });
  assert.equal(scheduler.blockReason('sibling'), 'sibling');
  resident.delete(activation.childId);
  result.resolve({ output: [], stopReason: 'complete' });
  await result.promise;
  assert.equal(scheduler.blockReason('sibling'), null);

  scheduler.runEnded('next-sibling');
  assert.equal(scheduler.blockReason('root'), null);
});

test('maintenance activations do not consume an inference slot', t => {
  const scheduler = new SessionConcurrencyScheduler([['root', 1]]);
  const activation = { maintenance: true, childId: 'maintenance', runId: 'maintenance-epoch',
    ancestors: ['root'], root: { id: 'root' }, result: Promise.withResolvers() };
  const resident = new Map([[activation.childId, activation]]);
  const monitor = new ActivationMonitor({ get: () => ({ manager: { resident } }) }, scheduler, () => {});
  t.after(() => { monitor.dispose(); scheduler.dispose(); });
  monitor.reconcile();
  assert.equal(scheduler.snapshot('root').trackedChildren, 0);
  assert.equal(scheduler.blockReason('root'), null);
});
