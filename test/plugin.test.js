const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { ACTIONS, createPluginController } = require('../com.orifer.t3streamdeck.sdPlugin/plugin');

test('manifest.json defines the configurable Quota Gauge, legacy hidden quota keys, and session actions', () => {
  const manifestPath = path.join(__dirname, '..', 'com.orifer.t3streamdeck.sdPlugin', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const uuids = manifest.Actions.map((a) => a.UUID);

  assert.equal(manifest.Version, '2.0.0');
  assert.deepEqual(uuids, [
    ACTIONS.QUOTA_GAUGE,
    ACTIONS.QUOTA_SESSION,
    ACTIONS.QUOTA_WEEKLY,
    ACTIONS.ATTENTION,
    ACTIONS.WORKING,
    ACTIONS.IDLE,
    ACTIONS.SPOTLIGHT,
  ]);
  const hiddenUuids = manifest.Actions.filter((a) => a.VisibleInActionsList === false).map((a) => a.UUID);
  assert.deepEqual(hiddenUuids, [ACTIONS.QUOTA_SESSION, ACTIONS.QUOTA_WEEKLY]);
});

test('quota press triggers immediate refresh and temporary reset-countdown peek', async () => {
  const rendered = new Map();
  let now = Date.parse('2026-12-27T22:00:00.000Z');
  let quotaCalls = 0;
  let sessionCalls = 0;
  const timers = [];

  const ctrl = createPluginController({
    sendImage: (ctx, img) => rendered.set(ctx, decodeURIComponent(img)),
    fetchQuotaFn: async () => {
      quotaCalls += 1;
      return {
        online: true,
        session: { remainingPercent: 88, resetsAt: '2026-12-28T01:51:00.000Z' },
        weekly: { remainingPercent: 85, resetsAt: '2027-01-03T10:00:00.000Z' },
      };
    },
    fetchSessionsFn: async () => {
      sessionCalls += 1;
      return {
        online: true,
        attention: [],
        working: [],
        idle: [],
        priorityQueue: [],
        hasFailed: false,
        counts: { attention: 0, failed: 0, waiting: 0, working: 0, idle: 0, total: 0 },
      };
    },
    nowFn: () => now,
    setTimer: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimer: () => {},
  });

  ctrl.handleMessage({ event: 'willAppear', action: ACTIONS.QUOTA_SESSION, context: 'ctx-5h' });
  await ctrl.pollQuota();
  assert.ok(rendered.get('ctx-5h').includes('>88<'));

  ctrl.handleMessage({ event: 'keyDown', action: ACTIONS.QUOTA_SESSION, context: 'ctx-5h' });
  assert.ok(rendered.get('ctx-5h').includes('RESET'));
  assert.ok(rendered.get('ctx-5h').includes('3h51m'));
  assert.equal(quotaCalls, 2);
  assert.equal(sessionCalls, 1);

  now += 3500;
  timers[0]();
  assert.ok(rendered.get('ctx-5h').includes('>88<'));
});

test('attention tap cycles waiting threads and spotlight supports short tap (open) vs long press (cycle)', async () => {
  const rendered = new Map();
  const opened = [];
  const timers = [];

  const t1 = { threadId: 't1', title: 'UvA Thesis', bucket: 'attention', attentionReason: 'waiting', projectPath: 'C:\\P1' };
  const t2 = { threadId: 't2', title: 'Stream Deck', bucket: 'attention', attentionReason: 'waiting', projectPath: 'C:\\P2' };
  const t3 = { threadId: 't3', title: 'Build Job', bucket: 'working', projectPath: 'C:\\P3' };

  const ctrl = createPluginController({
    sendImage: (ctx, img) => rendered.set(ctx, decodeURIComponent(img)),
    fetchSessionsFn: async () => ({
      online: true,
      attention: [t1, t2],
      working: [t3],
      idle: [],
      priorityQueue: [t1, t2, t3],
      hasFailed: false,
      counts: { attention: 2, failed: 0, waiting: 2, working: 1, idle: 0, total: 3 },
    }),
    openThreadFn: (t) => opened.push(t.threadId),
    setTimer: (fn) => {
      timers.push(fn);
      return timers.length;
    },
    clearTimer: () => {},
  });

  ctrl.handleMessage({ event: 'willAppear', action: ACTIONS.ATTENTION, context: 'ctx-att' });
  ctrl.handleMessage({ event: 'willAppear', action: ACTIONS.SPOTLIGHT, context: 'ctx-spot' });
  await ctrl.pollSessions();

  assert.ok(rendered.get('ctx-att').includes('>2<'));
  assert.ok(rendered.get('ctx-spot').includes('UvA'));

  // Tap attention twice -> cycles t1 then t2
  ctrl.handleMessage({ event: 'keyDown', action: ACTIONS.ATTENTION, context: 'ctx-att' });
  ctrl.handleMessage({ event: 'keyDown', action: ACTIONS.ATTENTION, context: 'ctx-att' });
  assert.deepEqual(opened, ['t1', 't2']);
  assert.ok(rendered.get('ctx-spot').includes('Stream'));

  // Long press spotlight -> cycles to t3 without opening
  ctrl.handleMessage({ event: 'keyDown', action: ACTIONS.SPOTLIGHT, context: 'ctx-spot' });
  timers[timers.length - 1](); // fire long-press timer
  ctrl.handleMessage({ event: 'keyUp', action: ACTIONS.SPOTLIGHT, context: 'ctx-spot' });
  assert.deepEqual(opened, ['t1', 't2']);
  assert.ok(rendered.get('ctx-spot').includes('Build'));

  // Short tap spotlight -> opens t3
  ctrl.handleMessage({ event: 'keyDown', action: ACTIONS.SPOTLIGHT, context: 'ctx-spot' });
  ctrl.handleMessage({ event: 'keyUp', action: ACTIONS.SPOTLIGHT, context: 'ctx-spot' });
  assert.deepEqual(opened, ['t1', 't2', 't3']);
});
