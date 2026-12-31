const WebSocket = require('ws');
const {
  fetchQuota,
  fetchSessions,
  openThread,
  openT3App,
  formatResetCountdown,
  resolveQuotaSelection,
  buildQuotaTag,
} = require('./lib/t3Client');
const {
  renderQuotaKey,
  renderAttentionKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
} = require('./lib/svgRenderer');

const ACTIONS = {
  QUOTA_GAUGE: 'com.orifer.t3streamdeck.quota.gauge',
  QUOTA_SESSION: 'com.orifer.t3streamdeck.quota.session',
  QUOTA_WEEKLY: 'com.orifer.t3streamdeck.quota.weekly',
  ATTENTION: 'com.orifer.t3streamdeck.attention',
  WORKING: 'com.orifer.t3streamdeck.working',
  IDLE: 'com.orifer.t3streamdeck.idle',
  SPOTLIGHT: 'com.orifer.t3streamdeck.spotlight',
};

const QUOTA_DEFAULTS = {
  [ACTIONS.QUOTA_GAUGE]: { accountId: '', driver: 'antigravity', windowId: '', windowKind: 'session', tag: '' },
  [ACTIONS.QUOTA_SESSION]: { accountId: '', driver: 'antigravity', windowId: '', windowKind: 'session', tag: '' },
  [ACTIONS.QUOTA_WEEKLY]: { accountId: '', driver: 'antigravity', windowId: '', windowKind: 'weekly', tag: '' },
};

const QUOTA_ACTION_SET = new Set(Object.keys(QUOTA_DEFAULTS));

const SESSION_POLL_MS = 4000;
const QUOTA_POLL_MS = 60000;
const ANIMATION_TICK_MS = 1200;
const RESET_PEEK_MS = 3000;
const LONG_PRESS_MS = 450;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^-+/, '');
    const val = argv[i + 1];
    if (key && val !== undefined) args[key] = val;
  }
  return args;
}

function getEffectiveQuotaSettings(action, rawSettings = {}) {
  const defaults = QUOTA_DEFAULTS[action] || QUOTA_DEFAULTS[ACTIONS.QUOTA_GAUGE];
  const s = rawSettings && typeof rawSettings === 'object' ? rawSettings : {};
  const hasExplicitTarget = Boolean(
    (s.accountId && String(s.accountId).trim()) ||
      (s.driver && String(s.driver).trim()) ||
      (s.windowId && String(s.windowId).trim()) ||
      (s.windowKind && String(s.windowKind).trim())
  );

  if (!hasExplicitTarget) {
    return {
      ...defaults,
      tag: typeof s.tag === 'string' ? s.tag : defaults.tag,
    };
  }

  return {
    accountId: typeof s.accountId === 'string' ? s.accountId.trim() : '',
    driver: typeof s.driver === 'string' ? s.driver.trim() : '',
    windowId: typeof s.windowId === 'string' ? s.windowId.trim() : '',
    windowKind: typeof s.windowKind === 'string' ? s.windowKind.trim() : '',
    tag: typeof s.tag === 'string' ? s.tag : '',
  };
}

function createPluginController({
  sendImage,
  sendToPI = () => {},
  fetchQuotaFn = fetchQuota,
  fetchSessionsFn = fetchSessions,
  openThreadFn = openThread,
  openT3AppFn = openT3App,
  nowFn = () => Date.now(),
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  const contexts = new Map(); // context -> { action, settings }
  const pressTimers = new Map(); // context -> { timer, handledLongPress }

  const state = {
    quota: {
      online: false,
      readAt: null,
      accounts: [],
      session: null,
      weekly: null,
      syncing: false,
    },
    sessions: {
      online: false,
      attention: [],
      working: [],
      idle: [],
      priorityQueue: [],
      hasFailed: false,
      counts: { attention: 0, failed: 0, waiting: 0, working: 0, idle: 0, total: 0 },
    },
    showResetUntil: {}, // context -> timestamp
    cursors: {
      attention: 0,
      working: 0,
      idle: 0,
      spotlight: 0,
    },
    pulse: false,
    workTick: 0,
  };

  let quotaInFlight = false;
  let sessionsInFlight = false;

  function renderContext(context, entry) {
    const now = nowFn();
    const { action, settings } = entry;

    if (QUOTA_ACTION_SET.has(action)) {
      const effective = getEffectiveQuotaSettings(action, settings);
      let resolved;
      if (Array.isArray(state.quota.accounts) && state.quota.accounts.length > 0) {
        resolved = resolveQuotaSelection(state.quota, effective);
      } else {
        // Fallback for minimal mock data containing only { session, weekly }
        const isWeekly = effective.windowKind === 'weekly' || effective.windowId === 'gemini-weekly';
        const win = isWeekly ? state.quota.weekly : state.quota.session;
        resolved = {
          account: null,
          window: win || null,
          tag: buildQuotaTag({ win: win || null, settings: effective }),
        };
      }
      const win = resolved.window;
      const showReset = now < (state.showResetUntil[context] || 0);
      const resetsIn = win?.resetsAt ? formatResetCountdown(win.resetsAt, now) : '';
      return sendImage(
        context,
        renderQuotaKey({
          tag: resolved.tag,
          percent: win ? win.remainingPercent : null,
          resetsIn,
          showReset,
          online: state.quota.online,
          syncing: state.quota.syncing,
        })
      );
    }

    if (action === ACTIONS.ATTENTION) {
      return sendImage(
        context,
        renderAttentionKey({
          count: state.sessions.counts.attention,
          hasFailed: state.sessions.hasFailed,
          pulse: state.pulse,
          online: state.sessions.online,
        })
      );
    }

    if (action === ACTIONS.WORKING) {
      return sendImage(
        context,
        renderWorkingKey({
          count: state.sessions.counts.working,
          tick: state.workTick,
          online: state.sessions.online,
        })
      );
    }

    if (action === ACTIONS.IDLE) {
      return sendImage(
        context,
        renderIdleKey({
          count: state.sessions.counts.idle,
          online: state.sessions.online,
        })
      );
    }

    if (action === ACTIONS.SPOTLIGHT) {
      const queue = state.sessions.priorityQueue;
      const total = queue.length;
      const idx = total > 0 ? state.cursors.spotlight % total : 0;
      const thread = total > 0 ? queue[idx] : null;
      return sendImage(
        context,
        renderSpotlightKey({
          thread,
          index: idx,
          total,
          online: state.sessions.online,
        })
      );
    }
  }

  function renderAll(filterActions = null) {
    for (const [context, entry] of contexts.entries()) {
      if (!filterActions || filterActions.has(entry.action)) {
        renderContext(context, entry);
      }
    }
  }

  function sendQuotaOptions(action, context) {
    sendToPI(action, context, {
      type: 'quotaOptions',
      online: state.quota.online,
      readAt: state.quota.readAt,
      accounts: state.quota.accounts,
      defaults: QUOTA_DEFAULTS[action] || QUOTA_DEFAULTS[ACTIONS.QUOTA_GAUGE],
    });
  }

  async function pollQuota() {
    if (quotaInFlight) return;
    quotaInFlight = true;
    try {
      const res = await fetchQuotaFn();
      state.quota = {
        online: true,
        readAt: res.readAt || null,
        accounts: Array.isArray(res.accounts) ? res.accounts : [],
        session: res.session || null,
        weekly: res.weekly || null,
        syncing: false,
      };
    } catch {
      state.quota.online = false;
      state.quota.syncing = false;
    } finally {
      quotaInFlight = false;
      renderAll(QUOTA_ACTION_SET);
    }
  }

  async function pollSessions() {
    if (sessionsInFlight) return;
    sessionsInFlight = true;
    try {
      const res = await fetchSessionsFn();
      state.sessions = {
        online: true,
        attention: res.attention || [],
        working: res.working || [],
        idle: res.idle || [],
        priorityQueue: res.priorityQueue || [],
        hasFailed: Boolean(res.hasFailed),
        counts: res.counts || { attention: 0, failed: 0, waiting: 0, working: 0, idle: 0, total: 0 },
      };
      if (state.sessions.priorityQueue.length === 0) {
        state.cursors.spotlight = 0;
      } else {
        state.cursors.spotlight = state.cursors.spotlight % state.sessions.priorityQueue.length;
      }
    } catch {
      state.sessions.online = false;
    } finally {
      sessionsInFlight = false;
      renderAll(new Set([ACTIONS.ATTENTION, ACTIONS.WORKING, ACTIONS.IDLE, ACTIONS.SPOTLIGHT]));
    }
  }

  function tickAnimation() {
    const needsPulse = state.sessions.online && state.sessions.counts.attention > 0;
    const needsWorkDots = state.sessions.online && state.sessions.counts.working > 0;
    if (!needsPulse && !needsWorkDots) return;

    const changed = new Set();
    if (needsPulse) {
      state.pulse = !state.pulse;
      changed.add(ACTIONS.ATTENTION);
    }
    if (needsWorkDots) {
      state.workTick = (state.workTick + 1) % 3;
      changed.add(ACTIONS.WORKING);
    }
    renderAll(changed);
  }

  function handleQuotaPress(context) {
    const now = nowFn();
    state.quota.syncing = true;
    state.showResetUntil[context] = now + RESET_PEEK_MS;
    renderAll(QUOTA_ACTION_SET);

    setTimer(() => {
      const entry = contexts.get(context);
      if (entry) renderContext(context, entry);
    }, RESET_PEEK_MS + 50);

    pollQuota();
    pollSessions();
  }

  function openBucketThread(bucketKey) {
    const list = state.sessions[bucketKey] || [];
    if (list.length === 0) {
      if (bucketKey === 'attention') {
        pollSessions();
        pollQuota();
      } else {
        openT3AppFn();
      }
      return;
    }
    const idx = state.cursors[bucketKey] % list.length;
    const thread = list[idx];
    state.cursors[bucketKey] = (idx + 1) % list.length;

    const spotlightIdx = state.sessions.priorityQueue.findIndex((t) => t.threadId === thread.threadId);
    if (spotlightIdx >= 0) {
      state.cursors.spotlight = spotlightIdx;
      renderAll(new Set([ACTIONS.SPOTLIGHT]));
    }
    openThreadFn(thread);
  }

  function handleMessage(msg) {
    const { event, action, context, payload } = msg || {};

    if (event === 'willAppear') {
      const entry = { action, settings: payload?.settings || {} };
      contexts.set(context, entry);
      renderContext(context, entry);
      return;
    }

    if (event === 'willDisappear') {
      contexts.delete(context);
      delete state.showResetUntil[context];
      const pending = pressTimers.get(context);
      if (pending) {
        clearTimer(pending.timer);
        pressTimers.delete(context);
      }
      return;
    }

    if (event === 'didReceiveSettings') {
      const existing = contexts.get(context);
      const entry = { action: action || existing?.action, settings: payload?.settings || {} };
      if (entry.action) {
        contexts.set(context, entry);
        renderContext(context, entry);
      }
      return;
    }

    if (event === 'sendToPlugin' && QUOTA_ACTION_SET.has(action)) {
      if (payload?.type === 'getQuotaOptions') {
        const shouldRefresh = Boolean(payload.refresh) || state.quota.accounts.length === 0;
        if (shouldRefresh) {
          Promise.resolve(pollQuota()).finally(() => sendQuotaOptions(action, context));
        } else {
          sendQuotaOptions(action, context);
        }
      }
      return;
    }

    if (event === 'keyDown') {
      const entry = contexts.get(context);
      if (!entry) return;

      if (QUOTA_ACTION_SET.has(action)) {
        handleQuotaPress(context);
      } else if (action === ACTIONS.ATTENTION) {
        openBucketThread('attention');
      } else if (action === ACTIONS.WORKING) {
        openBucketThread('working');
      } else if (action === ACTIONS.IDLE) {
        openBucketThread('idle');
      } else if (action === ACTIONS.SPOTLIGHT) {
        const pending = pressTimers.get(context);
        if (pending) clearTimer(pending.timer);

        const pressState = { handledLongPress: false, timer: null };
        pressState.timer = setTimer(() => {
          pressState.handledLongPress = true;
          const total = state.sessions.priorityQueue.length;
          if (total > 1) {
            state.cursors.spotlight = (state.cursors.spotlight + 1) % total;
            renderAll(new Set([ACTIONS.SPOTLIGHT]));
          }
        }, LONG_PRESS_MS);
        pressTimers.set(context, pressState);
      }
      return;
    }

    if (event === 'keyUp' && action === ACTIONS.SPOTLIGHT) {
      const pending = pressTimers.get(context);
      if (!pending) return;
      clearTimer(pending.timer);
      pressTimers.delete(context);

      if (!pending.handledLongPress) {
        const queue = state.sessions.priorityQueue;
        if (queue.length > 0) {
          const thread = queue[state.cursors.spotlight % queue.length];
          openThreadFn(thread);
        } else {
          openT3AppFn();
        }
      }
    }
  }

  return {
    state,
    contexts,
    handleMessage,
    pollQuota,
    pollSessions,
    tickAnimation,
    renderAll,
  };
}

function startPlugin() {
  const { port, pluginUUID, registerEvent } = parseArgs(process.argv);
  if (!port || !pluginUUID || !registerEvent) {
    console.error('Missing Stream Deck launch arguments (-port, -pluginUUID, -registerEvent).');
    process.exit(1);
  }

  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  const controller = createPluginController({
    sendImage(context, image) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            event: 'setImage',
            context,
            payload: { image, target: 0 },
          })
        );
      }
    },
    sendToPI(action, context, payload) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            event: 'sendToPropertyInspector',
            action,
            context,
            payload,
          })
        );
      }
    },
  });

  ws.on('open', () => {
    ws.send(JSON.stringify({ event: registerEvent, uuid: pluginUUID }));
    controller.pollQuota();
    controller.pollSessions();
    setInterval(() => controller.pollSessions(), SESSION_POLL_MS);
    setInterval(() => controller.pollQuota(), QUOTA_POLL_MS);
    setInterval(() => controller.tickAnimation(), ANIMATION_TICK_MS);
  });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    controller.handleMessage(msg);
  });
}

if (require.main === module) {
  startPlugin();
}

module.exports = {
  ACTIONS,
  QUOTA_DEFAULTS,
  getEffectiveQuotaSettings,
  createPluginController,
  parseArgs,
};
