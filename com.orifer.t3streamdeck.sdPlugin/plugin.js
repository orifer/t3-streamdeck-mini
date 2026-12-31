const WebSocket = require('ws');
const { recordQuotaSamples, readQuotaPace } = require('./lib/quotaPace');
const {
  fetchQuota,
  fetchSessions,
  openThread,
  openT3App,
  formatResetCountdown,
  resolveQuotaSelection,
  getQuotaPairs,
  resolveQuotaPair,
} = require('./lib/t3Client');
const {
  renderQuotaKey,
  renderDoubleQuotaKey,
  renderStyledQuotaKey,
  renderQuotaPaceKey,
  renderAttentionKey,
  renderSessionStatusKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
} = require('./lib/svgRenderer');

const ACTIONS = {
  QUOTA_GAUGE: 'com.orifer.t3streamdeck.quota.gauge',
  QUOTA_PACE: 'com.orifer.t3streamdeck.quota.pace',
  QUOTA_SESSION: 'com.orifer.t3streamdeck.quota.session',
  QUOTA_WEEKLY: 'com.orifer.t3streamdeck.quota.weekly',
  SESSION_STATUS: 'com.orifer.t3streamdeck.session-status',
  ATTENTION: 'com.orifer.t3streamdeck.attention',
  WORKING: 'com.orifer.t3streamdeck.working',
  IDLE: 'com.orifer.t3streamdeck.idle',
  SPOTLIGHT: 'com.orifer.t3streamdeck.spotlight',
};

const QUOTA_DEFAULTS = {
  [ACTIONS.QUOTA_GAUGE]: { accountId: '', driver: '', windowId: '', windowKind: '', tag: '' },
  [ACTIONS.QUOTA_PACE]: { accountId: '', driver: '', windowId: '', windowKind: '', tag: '' },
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

  const layout = ['bars', 'rings', 'large'].includes(s.layout) ? s.layout : 'single';
  const doubleGroup = typeof s.doubleGroup === 'string' ? s.doubleGroup : '';

  if (!hasExplicitTarget) {
    return {
      ...defaults,
      layout,
      doubleGroup,
      tag: typeof s.tag === 'string' ? s.tag : defaults.tag,
    };
  }

  return {
    accountId: typeof s.accountId === 'string' ? s.accountId.trim() : '',
    driver: typeof s.driver === 'string' ? s.driver.trim() : '',
    windowId: typeof s.windowId === 'string' ? s.windowId.trim() : '',
    windowKind: typeof s.windowKind === 'string' ? s.windowKind.trim() : '',
    layout,
    doubleGroup,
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
      syncing: false,
    },
    sessions: {
      online: false,
      attention: [],
      working: [],
      idle: [],
      review: [],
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

  const statusCursors = { attention: 0, review: 0, working: 0 };
  let quotaInFlight = null;
  let quotaSamples = new Map();
  let sessionsInFlight = false;

  function renderContext(context, entry) {
    const now = nowFn();
    const { action, settings } = entry;

    if (QUOTA_ACTION_SET.has(action)) {
      const effective = getEffectiveQuotaSettings(action, settings);
      const { account, window: win, tag } = resolveQuotaSelection(state.quota, effective);
      const showReset = now < (state.showResetUntil[context] || 0);
      const { online, syncing } = state.quota;
      if (action === ACTIONS.QUOTA_PACE) {
        const pace = readQuotaPace(quotaSamples, account, win, now);
        const estimate = !pace.resetAt || pace.emptyAt <= pace.resetAt ? pace.emptyAt : null;
        return sendImage(context, renderQuotaPaceKey({
          tag,
          ...pace,
          emptyIn: estimate > now + 30 * 24 * 60 * 60 * 1000 ? '>30d' : formatResetCountdown(estimate, now),
          resetsIn: formatResetCountdown(pace.resetAt, now),
          showReset,
          online,
        }));
      }
      const pair = effective.layout === 'single' ? null : resolveQuotaPair(account, win, effective);
      if (pair) {
        return sendImage(context, renderDoubleQuotaKey({
          tag: pair.tag,
          layout: effective.layout,
          session: {
            percent: pair.session?.remainingPercent,
            resetsIn: formatResetCountdown(pair.session?.resetsAt, now),
          },
          weekly: {
            percent: pair.weekly?.remainingPercent,
            resetsIn: formatResetCountdown(pair.weekly?.resetsAt, now),
          },
          showReset,
          online,
          syncing,
        }));
      }

      const options = {
        tag,
        percent: win?.remainingPercent,
        resetsIn: formatResetCountdown(win?.resetsAt, now),
        showReset,
        online,
        syncing,
      };
      return sendImage(context, effective.layout === 'single'
        ? renderQuotaKey(options)
        : renderStyledQuotaKey({ ...options, layout: effective.layout }));
    }

    if (action === ACTIONS.SESSION_STATUS) {
      const { attention, working, review, hasFailed, online } = state.sessions;
      return sendImage(context, renderSessionStatusKey({
        help: attention.length,
        run: working.length,
        review: review.length,
        hasFailed,
        online,
      }));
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
    const defaults = QUOTA_DEFAULTS[action];
    const selection = resolveQuotaSelection(state.quota, defaults);
    sendToPI(action, context, {
      type: 'quotaOptions',
      supportsDouble: action !== ACTIONS.QUOTA_PACE,
      online: state.quota.online,
      readAt: state.quota.readAt,
      accounts: state.quota.accounts.map((account) => ({
        ...account,
        quotaPairs: getQuotaPairs(account)
          .filter(({ session, weekly }) => session && weekly)
          .map(({ id, label, session, weekly }) => ({
            id,
            label,
            sessionId: session.id,
            weeklyId: weekly.id,
          })),
      })),
      defaults: {
        ...defaults,
        accountId: selection.account?.id || '',
        windowId: selection.window?.id || '',
      },
    });
  }

  function pollQuota() {
    if (!quotaInFlight) {
      quotaInFlight = refreshQuota().finally(() => {
        quotaInFlight = null;
      });
    }
    return quotaInFlight;
  }

  async function refreshQuota() {
    try {
      const res = await fetchQuotaFn();
      quotaSamples = recordQuotaSamples(quotaSamples, res);
      state.quota = {
        online: true,
        readAt: res.readAt || null,
        accounts: Array.isArray(res.accounts) ? res.accounts : [],
        syncing: false,
      };
    } catch {
      state.quota.online = false;
      state.quota.syncing = false;
    } finally {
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
        review: res.review || [],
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
      renderAll(new Set([ACTIONS.SESSION_STATUS, ACTIONS.ATTENTION, ACTIONS.WORKING, ACTIONS.IDLE, ACTIONS.SPOTLIGHT]));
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

  function openBucketThread(bucketKey, cursors = state.cursors) {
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
    const idx = cursors[bucketKey] % list.length;
    const thread = list[idx];
    cursors[bucketKey] = (idx + 1) % list.length;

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
        if (payload.refresh || quotaInFlight || state.quota.accounts.length === 0) {
          pollQuota().then(() => sendQuotaOptions(action, context));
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
      } else if (action === ACTIONS.SESSION_STATUS) {
        const bucket = ['attention', 'review', 'working'].find((name) => state.sessions[name].length > 0);
        if (state.sessions.online && bucket) {
          openBucketThread(bucket, statusCursors);
        } else {
          pollSessions();
        }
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
