const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const { ACTIONS, createPluginController } = require('../com.orifer.t3streamdeck.sdPlugin/plugin');
const { classifyThreads, getThreadAppUrl, parseQuotaLimits } = require('../com.orifer.t3streamdeck.sdPlugin/lib/t3Client');

test('manifest.json defines the configurable Quota Gauge, legacy hidden quota keys, and session actions', () => {
  const manifestPath = path.join(__dirname, '..', 'com.orifer.t3streamdeck.sdPlugin', 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const uuids = manifest.Actions.map((a) => a.UUID);

  assert.equal(manifest.Version, require('../package.json').version);
  assert.deepEqual(uuids, [
    ACTIONS.QUOTA_GAUGE,
    ACTIONS.QUOTA_PACE,
    ACTIONS.QUOTA_SESSION,
    ACTIONS.QUOTA_WEEKLY,
    ACTIONS.SESSION_STATUS,
    ACTIONS.ATTENTION,
    ACTIONS.WORKING,
    ACTIONS.IDLE,
    ACTIONS.SPOTLIGHT,
  ]);
  const hiddenUuids = manifest.Actions.filter((a) => a.VisibleInActionsList === false).map((a) => a.UUID);
  assert.deepEqual(hiddenUuids, [ACTIONS.QUOTA_SESSION, ACTIONS.QUOTA_WEEKLY, ACTIONS.ATTENTION]);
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
      return parseQuotaLimits({
        accounts: [{
          id: 'ag',
          driver: 'antigravity',
          limits: {
            windows: [{ id: 'gemini-5h', kind: 'session', remainingPercent: 88, resetsAt: '2026-12-28T01:51:00.000Z' }],
          },
        }],
      });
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

test('quota inspectors wait for an in-flight poll and a new gauge selects an available Codex limit', async () => {
  const quota = parseQuotaLimits({
    accounts: [{
      id: 'codex-personal',
      driver: 'codex',
      limits: { windows: [{ id: 'individual', kind: 'monthly', remainingPercent: 50 }] },
    }],
  });
  const rendered = new Map();
  const responses = [];
  let finishFetch;
  let quotaCalls = 0;
  const ctrl = createPluginController({
    sendImage: (context, img) => rendered.set(context, decodeURIComponent(img)),
    sendToPI: (_action, context, payload) => responses.push({ context, payload }),
    fetchQuotaFn: () => {
      quotaCalls += 1;
      return new Promise((resolve) => { finishFetch = resolve; });
    },
  });
  const action = ACTIONS.QUOTA_GAUGE;
  ctrl.handleMessage({ event: 'willAppear', action, context: 'key' });
  const pending = ctrl.pollQuota();
  ctrl.handleMessage({ event: 'sendToPlugin', action, context: 'open', payload: { type: 'getQuotaOptions' } });
  ctrl.handleMessage({
    event: 'sendToPlugin', action, context: 'refresh', payload: { type: 'getQuotaOptions', refresh: true },
  });
  await Promise.resolve();
  assert.equal(quotaCalls, 1);
  assert.deepEqual(responses, []);

  finishFetch(quota);
  await pending;
  assert.match(rendered.get('key'), />50</);
  assert.match(rendered.get('key'), />CDX MO</);
  assert.deepEqual(responses.map(({ context }) => context), ['open', 'refresh']);
  for (const { payload } of responses) {
    assert.equal(payload.online, true);
    assert.deepEqual(payload.accounts, [{ ...quota.accounts[0], quotaPairs: [] }]);
    assert.equal(payload.defaults.accountId, 'codex-personal');
    assert.equal(payload.defaults.windowId, 'individual');
  }
});

test('legacy weekly quota stays primary and an explicitly chosen third-party limit still works', async () => {
  const quota = parseQuotaLimits({
    accounts: [{
      id: 'ag',
      driver: 'antigravity',
      limits: { windows: [{ id: '3p-weekly', kind: 'weekly', remainingPercent: 99 }] },
    }],
  });
  const rendered = new Map();
  const ctrl = createPluginController({
    sendImage: (context, img) => rendered.set(context, decodeURIComponent(img)),
    fetchQuotaFn: async () => quota,
  });
  const action = ACTIONS.QUOTA_WEEKLY;
  ctrl.handleMessage({ event: 'willAppear', action, context: 'key' });
  await ctrl.pollQuota();
  assert.match(rendered.get('key'), />--</);
  assert.match(rendered.get('key'), />AG 7D</);

  ctrl.handleMessage({
    event: 'didReceiveSettings', action, context: 'key',
    payload: { settings: { accountId: 'ag', windowId: '3p-weekly' } },
  });
  assert.match(rendered.get('key'), />99</);
  assert.match(rendered.get('key'), />3P 7D</);
});

function createQuotaInspector(settings = {}) {
  const html = fs.readFileSync(path.join(__dirname, '../com.orifer.t3streamdeck.sdPlugin/pi/quota.html'), 'utf8');
  function element() {
    return {
      options: [],
      listeners: {},
      value: '',
      set innerHTML(_) { this.options = []; },
      get firstChild() { return this.options[0]; },
      insertBefore(option, sibling) { this.options.splice(this.options.indexOf(sibling), 0, option); },
      appendChild(option) { this.options.push(option); },
      addEventListener(event, listener) { this.listeners[event] = listener; },
    };
  }
  const elements = new Map();
  const document = {
    createElement: element,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element());
      return elements.get(id);
    },
  };
  const sent = [];
  class WebSocket {
    static OPEN = 1;
    readyState = WebSocket.OPEN;
    send(data) { sent.push(JSON.parse(data)); }
  }
  const inspector = vm.createContext({ document, WebSocket });
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], inspector);
  inspector.connectElgatoStreamDeckSocket(1234, 'pi', 'registerPropertyInspector', '', JSON.stringify({
    action: ACTIONS.QUOTA_GAUGE,
    payload: { settings },
  }));
  function receive(payload) {
    inspector.message = JSON.stringify({ event: 'sendToPropertyInspector', payload });
    vm.runInContext('websocket.onmessage({ data: message })', inspector);
  }
  return { elements, sent, receive };
}

test('quota inspector shows an unavailable saved limit and lets the user choose the only replacement', () => {
  const { elements, sent, receive } = createQuotaInspector({ accountId: 'codex-personal', windowId: 'retired' });
  receive({
    type: 'quotaOptions',
    online: true,
    accounts: [{ id: 'codex-personal', driver: 'codex', windows: [{ id: 'individual', kind: 'monthly' }] }],
  });
  const limit = elements.get('windowSelect');
  assert.equal(limit.value, '');
  assert.equal(limit.options[0].textContent, 'Saved limit unavailable');
  assert.equal(limit.options[0].disabled, true);

  const label = elements.get('tagInput');
  label.value = 'Personal';
  label.listeners.input();
  assert.equal(sent.at(-1).payload.windowId, 'retired');

  limit.value = 'individual';
  limit.listeners.change();
  assert.equal(sent.at(-1).payload.windowId, 'individual');
});

test('double gauge layout and pair settings render end to end and preserve the single limit', async () => {
  const windows = [
    { id: 'gemini-5h', kind: 'session', remainingPercent: 82, resetsAt: '2026-12-28T01:51:00Z' },
    { id: 'gemini-weekly', kind: 'weekly', remainingPercent: 24, resetsAt: '2026-12-30T02:00:00Z' },
    { id: '3p-5h', kind: 'session', remainingPercent: 100 },
    { id: '3p-weekly', kind: 'weekly', remainingPercent: 0 },
  ];
  const monthly = {
    id: 'codex',
    driver: 'codex',
    limits: { windows: [{ id: 'individual', kind: 'monthly', remainingPercent: 50 }] },
  };
  const rendered = new Map();
  const timers = [];
  let now = Date.parse('2026-12-27T22:00:00Z');
  const settings = { accountId: 'ag', windowId: 'gemini-weekly' };
  const { elements, sent, receive } = createQuotaInspector(settings);
  const action = ACTIONS.QUOTA_GAUGE;
  const ctrl = createPluginController({
    sendImage: (context, img) => rendered.set(context, decodeURIComponent(img)),
    sendToPI: (_action, _context, payload) => receive(payload),
    fetchQuotaFn: async () => parseQuotaLimits({
      accounts: [monthly, { id: 'ag', driver: 'antigravity', limits: { windows } }],
    }),
    nowFn: () => now,
    setTimer: (fn) => timers.push(fn),
  });
  ctrl.handleMessage({ event: 'willAppear', action, context: 'key', payload: { settings } });
  ctrl.handleMessage({ event: 'willAppear', action, context: 'other', payload: { settings } });
  await ctrl.pollQuota();
  ctrl.handleMessage({ event: 'sendToPlugin', action, context: 'pi', payload: { type: 'getQuotaOptions' } });
  function select(id, value) {
    const field = elements.get(id);
    field.value = value;
    field.listeners.change();
    ctrl.handleMessage({
      event: 'didReceiveSettings', action, context: 'key', payload: { settings: sent.at(-1).payload },
    });
  }

  assert.equal(elements.get('layoutSelect').value, 'single');
  select('layoutSelect', 'bars');
  assert.equal(elements.get('windowRow').hidden, true);
  assert.deepEqual(elements.get('pairSelect').options.map(({ value }) => value), ['primary', 'third-party']);
  assert.match(rendered.get('key'), />82%<.*>24%</s);
  assert.match(rendered.get('key'), /width="112" height="6"/);

  select('layoutSelect', 'large');
  assert.match(rendered.get('key'), /font-size="49"[^>]*>82<.*>%<.*>24<.*>%</s);
  assert.doesNotMatch(rendered.get('key'), /width="112"| A 66 66 |>AG</);
  ctrl.handleMessage({ event: 'keyDown', action, context: 'key' });
  assert.match(rendered.get('key'), />3h51m<.*>2d4h<.*>AG \| RESET</s);
  await ctrl.pollQuota();
  now += 3500;
  timers[0]();

  select('layoutSelect', 'rings');
  assert.match(rendered.get('key'), / A 66 66 .* A 56 56 /s);
  assert.match(rendered.get('key'), /fill="#22C55E">5H<.*fill="#F59E0B">7D</s);
  ctrl.handleMessage({ event: 'keyDown', action, context: 'key' });
  assert.match(rendered.get('key'), />3h51m<.*>2d4h<.*>AG \| RESET</s);
  assert.doesNotMatch(rendered.get('key'), / A 66 66 /);
  assert.doesNotMatch(rendered.get('other'), />RESET</);
  await ctrl.pollQuota();
  now += 3500;
  timers.at(-1)();
  assert.match(rendered.get('key'), />82<.*>24</s);
  assert.doesNotMatch(rendered.get('key'), />%</);

  select('pairSelect', 'third-party');
  assert.match(rendered.get('key'), /textLength="56"[^>]*>100<.*>0<.*>3P</s);
  assert.match(rendered.get('key'), /fill="#EF4444">7D</);
  windows.pop();
  await ctrl.pollQuota();
  assert.match(rendered.get('key'), />100<.*>--<.*>3P</s);

  select('layoutSelect', 'single');
  assert.equal(elements.get('windowSelect').value, 'gemini-weekly');
  assert.match(rendered.get('key'), />24<.*>AG 7D</s);
  select('accountSelect', 'codex');
  select('layoutSelect', 'rings');
  assert.equal(elements.get('windowRow').hidden, false);
  assert.match(elements.get('pairHelp').textContent, /no 5H and 7D pair/);
  assert.match(rendered.get('key'), / A 64 64 .*stroke-width="11".*CDX MO<.*>50</s);
  assert.doesNotMatch(rendered.get('key'), />%</);
  assert.doesNotMatch(rendered.get('key'), / A 56 56 /);
  select('layoutSelect', 'bars');
  assert.match(rendered.get('key'), /width="134" height="108".*x="19" y="96" width="106" height="12".*width="53\.00".*>50<tspan[^>]*>%</s);
  select('layoutSelect', 'large');
  assert.match(rendered.get('key'), /width="134" height="108".*>50<tspan[^>]*>%</s);
  select('layoutSelect', 'single');
  assert.match(rendered.get('key'), />50<.*>CDX MO</s);
});

test('Quota Pace uses fresh samples for the selected Claude quota and peeks at its forecast', async () => {
  let now = Date.parse('2026-12-27T22:00:00Z');
  let checkedAt = now;
  let usedPercent = 40;
  let resetsAt = '2026-12-28T02:00:00Z';
  let key;
  let options;
  const ctrl = createPluginController({
    sendImage: (_context, img) => { key = decodeURIComponent(img); },
    sendToPI: (_action, _context, payload) => { options = payload; },
    fetchQuotaFn: async () => parseQuotaLimits({
      cached: true,
      accounts: [{
        id: 'personal-claude',
        driver: 'claudeCode',
        limits: {
          checkedAt: new Date(checkedAt).toISOString(),
          windows: [
            { id: 'short', kind: 'session', label: 'Claude Session', usedPercent, resetsAt },
            { id: 'week', kind: 'weekly', label: 'Weekly', usedPercent: 70 },
          ],
        },
      }],
    }),
    fetchSessionsFn: async () => ({}),
    nowFn: () => now,
    setTimer: () => {},
  });
  const action = ACTIONS.QUOTA_PACE;
  ctrl.handleMessage({
    event: 'willAppear', action, context: 'key',
    payload: { settings: { accountId: 'personal-claude', windowId: 'short' } },
  });
  await ctrl.pollQuota();
  assert.match(key, />CLD 5H<.*>COLLECTING</s);
  ctrl.handleMessage({ event: 'sendToPlugin', action, context: 'pi', payload: { type: 'getQuotaOptions' } });
  assert.equal(options.supportsDouble, false);

  now += 10 * 60_000;
  await ctrl.pollQuota();
  assert.match(key, />COLLECTING</);

  checkedAt = now;
  usedPercent = 45;
  await ctrl.pollQuota();
  assert.match(key, />30<.*>FAST</s);
  ctrl.handleMessage({ event: 'keyDown', action, context: 'key' });
  assert.match(key, />EMPTY IN<.*>1h50m<.*>RESET IN<.*>3h50m</s);
  await ctrl.pollQuota();

  checkedAt = now += 10 * 60_000;
  usedPercent = 10;
  resetsAt = '2026-12-28T03:00:00Z';
  await ctrl.pollQuota();
  assert.match(key, />COLLECTING</);

  checkedAt = now += 10 * 60_000;
  usedPercent = 11;
  await ctrl.pollQuota();
  assert.match(key, />6\.0<.*>ON TRACK</s);

  resetsAt = null;
  checkedAt = now += 10 * 60_000;
  await ctrl.pollQuota();
  assert.match(key, />COLLECTING</);
  checkedAt = now += 10 * 60_000;
  usedPercent = 12;
  await ctrl.pollQuota();
  assert.match(key, />6\.0<.*>NO RESET TIME</s);

  now += 15 * 60_000;
  await ctrl.pollQuota();
  assert.match(key, />STALE DATA</);
});

test('Session Status opens and cycles review threads before running threads, while help takes priority', async () => {
  const running = { threadId: 'running', status: 'running' };
  const draft = { threadId: 'draft', status: 'idle' };
  const earlier = { threadId: 'earlier', status: 'completed', link: 'https://app.t3.codes/threads/local-env/earlier', updatedAt: '2026-12-27T22:00:00Z' };
  const recent = { threadId: 'recent', status: 'completed', link: 'https://app.t3.codes/threads/local-env/recent', updatedAt: '2026-12-27T23:00:00Z' };
  const settled = { threadId: 'settled', status: 'completed', settled: true };
  let threads = [running, draft, earlier, recent, settled];
  let image;
  let offline = false;
  const opened = [];
  const ctrl = createPluginController({
    sendImage: (_context, uri) => { image = decodeURIComponent(uri); },
    fetchSessionsFn: async () => {
      if (offline) throw new Error('Offline');
      return classifyThreads(threads);
    },
    openThreadFn: (thread) => opened.push(getThreadAppUrl(thread) || thread.threadId),
  });
  const button = { action: ACTIONS.SESSION_STATUS, context: 'status' };
  const tap = () => ctrl.handleMessage({ event: 'keyDown', ...button });
  ctrl.handleMessage({ event: 'willAppear', ...button });
  await ctrl.pollSessions();

  assert.match(image, />2<.*>READY TO REVIEW<.*>RUN<.*>1</s);
  tap();
  tap();
  assert.deepEqual(opened, ['t3code://threads/local-env/recent', 't3code://threads/local-env/earlier']);
  await ctrl.pollSessions();
  assert.match(image, />2<.*>READY TO REVIEW</s);

  threads.push({ threadId: 'waiting', status: 'waiting' }, { threadId: 'failed', status: 'failed' });
  await ctrl.pollSessions();
  assert.match(image, />2<.*fill="#F87171">NEEDS HELP</s);
  tap();
  assert.equal(opened.at(-1), 'failed');

  threads = [running, draft, settled];
  await ctrl.pollSessions();
  assert.match(image, />1<.*>RUNNING</s);
  tap();
  assert.equal(opened.at(-1), 'running');

  threads = [draft, settled];
  await ctrl.pollSessions();
  assert.match(image, />ALL CLEAR</);
  tap();
  assert.equal(opened.length, 4);
  await Promise.resolve();

  offline = true;
  await ctrl.pollSessions();
  assert.match(image, />OFFLINE</);
  tap();
  assert.equal(opened.length, 4);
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
