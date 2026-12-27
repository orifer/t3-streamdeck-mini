const WebSocket = require('ws');
const { fetchLimits, fetchCost, fetchThreads, openT3App } = require('./lib/t3Client');
const { renderKey } = require('./lib/svgRenderer');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^-+/, '');
    const val = argv[i + 1];
    if (key && val !== undefined) args[key] = val;
  }
  return args;
}

const { port, pluginUUID, registerEvent } = parseArgs(process.argv);
if (!port || !pluginUUID || !registerEvent) {
  console.error('Missing Stream Deck launch arguments (-port, -pluginUUID, -registerEvent).');
  process.exit(1);
}

const ws = new WebSocket(`ws://127.0.0.1:${port}`);
const contexts = new Map(); // context -> { action, settings, windowIndex, threadIndex }
let cache = {
  limits: null,
  cost: null,
  threads: [],
  online: false,
  lastError: null,
};

function setImage(context, image) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(
      JSON.stringify({
        event: 'setImage',
        context,
        payload: { image, target: 0 },
      })
    );
  }
}

function renderContext(context, entry) {
  const { action } = entry;

  if (action === 'com.orifer.t3streamdeck.limits') {
    const windows = cache.limits?.accounts?.[0]?.limits?.windows || [];
    if (!windows.length) {
      return setImage(
        context,
        renderKey({ topLabel: 'QUOTA', mainText: cache.online ? '--' : 'OFF', subText: 'No data', accent: '#64748b' })
      );
    }
    const idx = (entry.windowIndex || 0) % windows.length;
    const w = windows[idx];
    const rem = Math.round(w.remainingPercent ?? 100 - (w.usedPercent || 0));
    const accent = rem > 50 ? '#22c55e' : rem > 20 ? '#f59e0b' : '#ef4444';
    const shortLabel = w.label.replace('Claude and GPT ', '3P ').slice(0, 14);
    return setImage(
      context,
      renderKey({
        topLabel: shortLabel.toUpperCase(),
        mainText: `${rem}%`,
        subText: `${idx + 1}/${windows.length} left`,
        accent,
        progress: rem,
      })
    );
  }

  if (action === 'com.orifer.t3streamdeck.cost') {
    const cost = cache.cost?.costUsd;
    const savings = cache.cost?.cacheSavingsUsd;
    if (typeof cost !== 'number') {
      return setImage(
        context,
        renderKey({ topLabel: 'TODAY', mainText: '--', subText: 'No cost', accent: '#64748b' })
      );
    }
    return setImage(
      context,
      renderKey({
        topLabel: 'TODAY COST',
        mainText: `$${cost.toFixed(2)}`,
        subText: typeof savings === 'number' ? `Saved $${savings.toFixed(0)}` : 'API equiv',
        accent: '#38bdf8',
      })
    );
  }

  if (action === 'com.orifer.t3streamdeck.thread') {
    const threads = Array.isArray(cache.threads) ? cache.threads : [];
    const idx = entry.threadIndex || 0;
    const t = threads[idx];
    if (!t) {
      return setImage(
        context,
        renderKey({ topLabel: `THREAD ${idx + 1}`, mainText: 'IDLE', subText: 'No thread', accent: '#64748b' })
      );
    }
    const status = (t.status || t.state || 'ready').toLowerCase();
    const accent = status.includes('work') || status.includes('run')
      ? '#f59e0b'
      : status.includes('err') || status.includes('fail')
      ? '#ef4444'
      : '#22c55e';
    const title = (t.title || t.name || 'Thread').slice(0, 11);
    return setImage(
      context,
      renderKey({
        topLabel: title.toUpperCase(),
        mainText: status.slice(0, 6).toUpperCase(),
        subText: 'Press: Open',
        accent,
      })
    );
  }

  if (action === 'com.orifer.t3streamdeck.refresh') {
    const count = Array.isArray(cache.threads) ? cache.threads.length : 0;
    return setImage(
      context,
      renderKey({
        topLabel: 'T3 CODE',
        mainText: cache.online ? 'ON' : 'OFF',
        subText: cache.online ? `${count} threads` : 'Offline',
        accent: cache.online ? '#22c55e' : '#ef4444',
      })
    );
  }
}

function renderAll() {
  for (const [context, entry] of contexts.entries()) {
    renderContext(context, entry);
  }
}

async function pollT3() {
  try {
    const [limitsRes, costRes, threadsRes] = await Promise.allSettled([
      fetchLimits(),
      fetchCost(),
      fetchThreads(),
    ]);

    let anyOk = false;
    if (limitsRes.status === 'fulfilled') {
      cache.limits = limitsRes.value;
      anyOk = true;
    }
    if (costRes.status === 'fulfilled') {
      cache.cost = costRes.value;
      anyOk = true;
    }
    if (threadsRes.status === 'fulfilled') {
      const val = threadsRes.value;
      cache.threads = Array.isArray(val) ? val : val?.threads || [];
      anyOk = true;
    }
    cache.online = anyOk;
  } catch (err) {
    cache.online = false;
    cache.lastError = err.message;
  }
  renderAll();
}

ws.on('open', () => {
  ws.send(JSON.stringify({ event: registerEvent, uuid: pluginUUID }));
  pollT3();
  setInterval(pollT3, 30000);
});

ws.on('message', (raw) => {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return;
  }

  const { event, action, context, payload } = msg;

  if (event === 'willAppear') {
    const entry = {
      action,
      settings: payload?.settings || {},
      windowIndex: payload?.settings?.windowIndex || 0,
      threadIndex: payload?.settings?.threadIndex || 0,
    };
    contexts.set(context, entry);
    renderContext(context, entry);
  } else if (event === 'willDisappear') {
    contexts.delete(context);
  } else if (event === 'keyDown') {
    const entry = contexts.get(context);
    if (!entry) return;

    if (action === 'com.orifer.t3streamdeck.limits') {
      entry.windowIndex = (entry.windowIndex || 0) + 1;
      renderContext(context, entry);
    } else if (action === 'com.orifer.t3streamdeck.thread') {
      openT3App();
    } else {
      pollT3();
    }
  }
});
