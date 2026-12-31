const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const T3_CMD = process.env.T3_CMD_PATH || (process.platform === 'win32' ? 't3.cmd' : 't3');
const DEFAULT_PROJECTS_FILE = path.join(__dirname, '..', 'projects.json');
const DEFAULT_STATE_DB = path.join(
  process.env.T3CODE_HOME || path.join(os.homedir(), '.t3'),
  'userdata',
  'statev2.sqlite'
);
const PROJECT_DISCOVERY_TTL_MS = 15000;

const WORKING_STATUSES = new Set(['running', 'starting', 'preparing', 'queued']);
const THIRD_PARTY_RE = /\b3p\b|^3p_/i;
const ANTIGRAVITY_THIRD_PARTY_RE = /claude|gpt/i;

let discoveryCache = { dbPath: null, expiresAt: 0, projects: [] };

function spawnT3(args, opts, callback) {
  const isWinBatch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(T3_CMD);
  if (isWinBatch) {
    const comspec = process.env.ComSpec || 'cmd.exe';
    return execFile(comspec, ['/d', '/c', T3_CMD, ...args], { ...opts, windowsHide: true }, callback);
  }
  return execFile(T3_CMD, args, { ...opts, windowsHide: true }, callback);
}

function runT3(args, { timeoutMs = 8000, cwd } = {}) {
  return new Promise((resolve, reject) => {
    spawnT3(args, { timeout: timeoutMs, cwd }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr?.trim() || err.message));
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (parseErr) {
        reject(new Error(`Invalid JSON from t3 ${args.join(' ')}: ${parseErr.message}`));
      }
    });
  });
}

function isThirdPartyWindow(win, driver) {
  const id = String(win?.id || '');
  const label = String(win?.label || '');
  const name = `${id} ${label}`;
  return THIRD_PARTY_RE.test(name) ||
    ((!driver || driver === 'antigravity') && ANTIGRAVITY_THIRD_PARTY_RE.test(name));
}

function normalizeQuotaWindow(win, driver) {
  if (!win) return null;
  const rawRemaining =
    typeof win.remainingPercent === 'number'
      ? win.remainingPercent
      : typeof win.usedPercent === 'number'
      ? 100 - win.usedPercent
      : null;

  if (rawRemaining === null || Number.isNaN(rawRemaining)) return null;

  return {
    id: win.id || win.kind || 'unknown',
    kind: win.kind || null,
    label: win.label || (win.kind === 'weekly' ? 'Weekly' : win.kind === 'monthly' ? 'Monthly' : 'Session'),
    remainingPercent: Math.max(0, Math.min(100, Math.round(rawRemaining))),
    usedPercent: typeof win.usedPercent === 'number' ? win.usedPercent : null,
    resetsAt: win.resetsAt || null,
    windowDurationMins: typeof win.windowDurationMins === 'number' ? win.windowDurationMins : null,
    isThirdParty: isThirdPartyWindow(win, driver),
  };
}

function normalizeQuotaAccount(acc) {
  if (!acc || typeof acc !== 'object') return null;
  const rawWindows = Array.isArray(acc?.limits?.windows) ? acc.limits.windows : [];
  const windows = rawWindows.map((win) => normalizeQuotaWindow(win, acc.driver)).filter(Boolean);
  return {
    id: acc.id || acc.driver || acc.displayName || 'unknown',
    driver: acc.driver || null,
    displayName: acc.displayName || acc.driver || 'Account',
    email: acc.email || null,
    plan: acc.plan || null,
    checkedAt: acc?.limits?.checkedAt || null,
    windows,
  };
}

function formatWindowShortTag(win, fallbackKind = null) {
  const kind = win?.kind || fallbackKind;
  if (kind === 'session') return '5H';
  if (kind === 'weekly') return '7D';
  if (kind === 'monthly') return 'MO';

  const mins = win?.windowDurationMins;
  if (typeof mins === 'number' && mins > 0) {
    if (mins % 10080 === 0) return `${mins / 10080}W`;
    if (mins % 1440 === 0) return `${mins / 1440}D`;
    if (mins % 60 === 0) return `${mins / 60}H`;
    return `${mins}M`;
  }

  const id = String(win?.id || '').toLowerCase();
  if (id.includes('5h') || id.includes('session')) return '5H';
  if (id.includes('week') || id.includes('7d')) return '7D';
  if (id.includes('month')) return 'MO';
  return id ? id.slice(0, 3).toUpperCase() : 'QUO';
}

function formatProviderShortPrefix(account, win, fallbackDriver = null) {
  if (win?.isThirdParty ?? (win && isThirdPartyWindow(win, account?.driver || fallbackDriver))) return '3P';
  const driver = String(account?.driver || fallbackDriver || '').toLowerCase();
  if (driver === 'antigravity') return 'AG';
  if (driver === 'codex') return 'CDX';
  if (/^claude(?:-?code)?$/.test(driver)) return 'CLD';
  if (driver === 'gemini') return 'GEM';
  if (driver) return driver.replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase();
  const name = String(account?.displayName || '').replace(/[^a-z0-9]/gi, '');
  return name ? name.slice(0, 3).toUpperCase() : '';
}

function buildQuotaTag({ account = null, win = null, settings = {}, includeWindow = true } = {}) {
  const custom = typeof settings?.tag === 'string' ? settings.tag.trim() : '';
  if (custom) return custom.slice(0, 16).toUpperCase();

  const prefix = formatProviderShortPrefix(account, win, settings?.driver);
  if (!includeWindow) return prefix || 'QUO';
  const suffix = formatWindowShortTag(win, settings?.windowKind);
  if (prefix && suffix) return `${prefix} ${suffix}`.slice(0, 16);
  return (suffix || prefix || 'QUO').slice(0, 16);
}

function matchWindowInAccount(account, { windowId = '', windowKind = '' } = {}) {
  const windows = Array.isArray(account?.windows) ? account.windows : [];
  if (windows.length === 0) return null;

  if (windowId) {
    return windows.find((w) => w.id === windowId) || null;
  }

  if (windowKind) {
    if (account?.driver === 'antigravity' && (windowKind === 'session' || windowKind === 'weekly')) {
      const primaryId = windowKind === 'session' ? 'gemini-5h' : 'gemini-weekly';
      return windows.find((w) => !w.isThirdParty && w.id === primaryId) ||
        windows.find((w) => !w.isThirdParty && w.kind === windowKind) || null;
    }
    return windows.find((w) => w.kind === windowKind) || null;
  }

  if (account.driver === 'antigravity') {
    const session = matchWindowInAccount(account, { windowKind: 'session' });
    if (session) return session;
  }
  return windows.find((w) => !w.isThirdParty) || windows[0] || null;
}

function resolveQuotaSelection(quotaState, settings = {}) {
  const accounts = Array.isArray(quotaState?.accounts) ? quotaState.accounts : [];
  const accountId = typeof settings?.accountId === 'string' ? settings.accountId.trim() : '';
  const driver = typeof settings?.driver === 'string' ? settings.driver.trim() : '';
  const windowId = typeof settings?.windowId === 'string' ? settings.windowId.trim() : '';
  const windowKind = typeof settings?.windowKind === 'string' ? settings.windowKind.trim() : '';

  let account = null;
  if (accountId) {
    account = accounts.find((acc) => acc.id === accountId) || null;
  } else if (driver) {
    const candidates = accounts.filter((acc) => acc.driver === driver);
    account =
      candidates.find((acc) => Boolean(matchWindowInAccount(acc, { windowId, windowKind }))) ||
      candidates[0] ||
      null;
  } else {
    account =
      accounts.find((acc) => acc.driver === 'antigravity' && matchWindowInAccount(acc, { windowId, windowKind })) ||
      accounts.find((acc) => matchWindowInAccount(acc, { windowId, windowKind })) ||
      accounts[0] ||
      null;
  }

  const win = account ? matchWindowInAccount(account, { windowId, windowKind }) : null;
  const tag = buildQuotaTag({ account, win, settings });

  return { account, window: win, tag };
}

const QUOTA_PAIR_GROUPS = [
  { id: 'primary', label: 'Primary', thirdParty: false, sessionId: 'gemini-5h', weeklyId: 'gemini-weekly' },
  { id: 'third-party', label: 'Claude & GPT', thirdParty: true, sessionId: '3p-5h', weeklyId: '3p-weekly' },
];

function getQuotaPairs(account) {
  const windows = account?.windows || [];

  return QUOTA_PAIR_GROUPS.map(({ id, label, thirdParty, sessionId, weeklyId }) => {
    const group = windows.filter((win) => Boolean(win.isThirdParty) === thirdParty);
    function findWindow(kind, minutes, knownId) {
      const candidates = group.filter((win) =>
        win.windowDurationMins != null
          ? win.windowDurationMins === minutes
          : win.kind === kind || (account?.driver === 'antigravity' && win.id === knownId)
      );
      const known = account?.driver === 'antigravity' && candidates.find((win) => win.id === knownId);
      return known || (candidates.length === 1 ? candidates[0] : null);
    }

    return {
      id,
      label,
      session: findWindow('session', 300, sessionId),
      weekly: findWindow('weekly', 10080, weeklyId),
    };
  });
}

function resolveQuotaPair(account, selectedWindow, settings) {
  const pairs = getQuotaPairs(account);
  const complete = pairs.filter(({ session, weekly }) => session && weekly);
  const pair = pairs.find(({ id }) => id === settings.doubleGroup) ||
    complete.find(({ session, weekly }) => session === selectedWindow || weekly === selectedWindow) ||
    complete[0];
  if (!pair) return null;

  const tag = buildQuotaTag({
    account,
    win: { isThirdParty: pair.id === 'third-party' },
    settings,
    includeWindow: false,
  });
  return { ...pair, tag };
}

function parseQuotaLimits(raw) {
  const rawAccounts = Array.isArray(raw?.accounts) ? raw.accounts : [];
  const accounts = rawAccounts.map(normalizeQuotaAccount).filter(Boolean);

  const antigravityAccount =
    accounts.find((acc) => acc.driver === 'antigravity') ||
    accounts.find((acc) =>
      acc.windows.some((w) => w.id === 'gemini-5h' || w.id === 'gemini-weekly')
    ) ||
    accounts.find((acc) =>
      acc.windows.some((w) => !w.isThirdParty && (w.kind === 'session' || w.kind === 'weekly'))
    ) ||
    null;

  const agWindows = antigravityAccount?.windows || [];
  const agPrimary = agWindows.filter((w) => !w.isThirdParty);
  const agSession =
    agPrimary.find((w) => w.id === 'gemini-5h') ||
    agPrimary.find((w) => w.kind === 'session') ||
    null;
  const agWeekly =
    agPrimary.find((w) => w.id === 'gemini-weekly') ||
    agPrimary.find((w) => w.kind === 'weekly') ||
    null;

  const threePSession =
    agWindows.find((w) => w.id === '3p-5h') ||
    agWindows.find((w) => w.isThirdParty && w.kind === 'session') ||
    null;
  const threePWeekly =
    agWindows.find((w) => w.id === '3p-weekly') ||
    agWindows.find((w) => w.isThirdParty && w.kind === 'weekly') ||
    null;

  const codexAccount = accounts.find((acc) => acc.driver === 'codex') || null;
  const codexWindows = codexAccount?.windows || [];
  const codexSession = codexWindows.find((w) => w.kind === 'session') || null;
  const codexWeekly = codexWindows.find((w) => w.kind === 'weekly') || null;
  const codexMonthly = codexWindows.find((w) => w.kind === 'monthly') || null;

  const primaryAccount = antigravityAccount || codexAccount || accounts[0] || null;

  return {
    online: true,
    cached: Boolean(raw?.cached),
    readAt: raw?.readAt || null,
    checkedAt: primaryAccount?.checkedAt || raw?.readAt || null,
    accounts,
    session: agSession,
    weekly: agWeekly,
    providers: {
      antigravity: {
        session: agSession,
        weekly: agWeekly,
      },
      threeP: {
        session: threePSession,
        weekly: threePWeekly,
      },
      codex: {
        session: codexSession,
        weekly: codexWeekly,
        monthly: codexMonthly,
      },
    },
  };
}

function formatResetCountdown(resetsAt, nowMs = Date.now()) {
  if (!resetsAt) return '';
  const targetMs = typeof resetsAt === 'number' ? resetsAt : Date.parse(resetsAt);
  if (!Number.isFinite(targetMs)) return '';

  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'NOW';

  const totalMins = Math.ceil(diffMs / 60000);
  if (totalMins < 60) return `${totalMins}m`;

  const totalHours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (totalHours < 24) {
    return mins > 0 ? `${totalHours}h${mins}m` : `${totalHours}h`;
  }

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0 ? `${days}d${hours}h` : `${days}d`;
}

function isSnoozed(thread, nowMs) {
  if (thread?.snoozed === true) return true;
  if (thread?.snoozedUntil) {
    const until = Date.parse(thread.snoozedUntil);
    if (!Number.isNaN(until) && until > nowMs) return true;
  }
  return false;
}

function normalizeThread(t, projectRef = null) {
  const status = String(t?.status || 'idle').toLowerCase();
  const updatedMs = Date.parse(t?.updatedAt || t?.createdAt || 0) || 0;
  return {
    threadId: t.threadId || t.id,
    projectId: t.projectId || null,
    projectPath: t.projectPath || projectRef || null,
    title: String(t.title || t.name || 'Untitled').trim(),
    link: t.link || null,
    status,
    waitingForInput: Boolean(t.waitingForInput),
    blockedOnThreadWait: Boolean(t.blockedOnThreadWait),
    pinned: Boolean(t.pinned),
    updatedAt: t.updatedAt || t.createdAt || null,
    updatedMs,
  };
}

function classifyThreads(rawThreads, nowMs = Date.now()) {
  const list = Array.isArray(rawThreads) ? rawThreads : [];
  const attention = [];
  const working = [];
  const idle = [];

  for (const raw of list) {
    if (!raw || !raw.threadId) continue;
    if (raw.settled === true || raw.settledAt) continue;
    if (raw.archived === true) continue;
    if (isSnoozed(raw, nowMs)) continue;
    if (raw.parentThreadId || raw.relationshipToParent === 'subagent') continue;

    const thread = normalizeThread(raw, raw.projectPath || null);

    if (thread.status === 'failed' || thread.status === 'waiting' || thread.waitingForInput) {
      thread.bucket = 'attention';
      thread.attentionReason = thread.status === 'failed' ? 'failed' : 'waiting';
      attention.push(thread);
    } else if (WORKING_STATUSES.has(thread.status)) {
      thread.bucket = 'working';
      thread.attentionReason = null;
      working.push(thread);
    } else {
      thread.bucket = 'idle';
      thread.attentionReason = null;
      idle.push(thread);
    }
  }

  const byNewest = (a, b) => b.updatedMs - a.updatedMs;
  attention.sort((a, b) => {
    if (a.attentionReason !== b.attentionReason) {
      return a.attentionReason === 'failed' ? -1 : 1;
    }
    return byNewest(a, b);
  });
  working.sort(byNewest);
  idle.sort(byNewest);

  const review = idle.filter((thread) => thread.status === 'completed');
  const priorityQueue = [...attention, ...working, ...idle];
  const failedCount = attention.filter((t) => t.attentionReason === 'failed').length;
  const waitingCount = attention.length - failedCount;

  return {
    attention,
    working,
    idle,
    review,
    priorityQueue,
    hasFailed: failedCount > 0,
    counts: {
      attention: attention.length,
      failed: failedCount,
      waiting: waitingCount,
      working: working.length,
      idle: idle.length,
      total: priorityQueue.length,
    },
  };
}

function dedupeProjects(entries) {
  const seen = new Set();
  const result = [];
  for (const entry of entries) {
    const trimmed = String(entry || '').trim();
    if (!trimmed) continue;
    const key = process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

function loadConfiguredProjects({
  configPath = DEFAULT_PROJECTS_FILE,
  envProjects = process.env.T3_PROJECTS,
  extraProjects = [],
  includeDefaultScratch = true,
} = {}) {
  const candidates = [];

  if (Array.isArray(extraProjects)) {
    candidates.push(...extraProjects);
  }

  if (typeof envProjects === 'string' && envProjects.trim()) {
    candidates.push(...envProjects.split(/[;,]/));
  }

  if (configPath && fs.existsSync(configPath)) {
    try {
      const raw = fs.readFileSync(configPath, 'utf8').replace(/^\uFEFF/, '');
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed?.projects;
      if (Array.isArray(list)) {
        candidates.push(...list);
      }
    } catch {
      // Ignore malformed config file; fall back to other sources.
    }
  }

  if (includeDefaultScratch) {
    const scratchDir = path.join(os.homedir(), '.t3', 'scratch');
    if (fs.existsSync(scratchDir)) {
      candidates.push(scratchDir);
    }
  }

  return dedupeProjects(candidates);
}

const SQLITE_DISCOVERY_QUERY =
  'SELECT project_id, workspace_root FROM projection_projects WHERE deleted_at IS NULL AND archived_at IS NULL';

function extractProjectRefs(rows) {
  if (!Array.isArray(rows)) return [];
  const refs = [];
  for (const row of rows) {
    const root = typeof row?.workspace_root === 'string' ? row.workspace_root.trim() : '';
    const id = typeof row?.project_id === 'string' ? row.project_id.trim() : '';
    if (root) {
      refs.push(root);
    } else if (id) {
      refs.push(id);
    }
  }
  return dedupeProjects(refs);
}

function queryProjectsInProcess(dbPath) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return extractProjectRefs(db.prepare(SQLITE_DISCOVERY_QUERY).all());
  } finally {
    db.close();
  }
}

function queryProjectsViaNodeCli(dbPath, timeoutMs = 5000) {
  const script =
    'const { DatabaseSync } = require("node:sqlite");' +
    'const db = new DatabaseSync(process.argv[1], { readOnly: true });' +
    'try {' +
    `  const rows = db.prepare(${JSON.stringify(SQLITE_DISCOVERY_QUERY)}).all();` +
    '  process.stdout.write(JSON.stringify(rows));' +
    '} finally { db.close(); }';

  return new Promise((resolve) => {
    execFile(
      'node',
      ['--no-warnings', '-e', script, dbPath],
      { timeout: timeoutMs, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) return resolve([]);
        try {
          resolve(extractProjectRefs(JSON.parse(stdout)));
        } catch {
          resolve([]);
        }
      }
    );
  });
}

async function discoverT3Projects({
  stateDbPath = DEFAULT_STATE_DB,
  ttlMs = PROJECT_DISCOVERY_TTL_MS,
  nowMs = Date.now(),
} = {}) {
  if (!stateDbPath || !fs.existsSync(stateDbPath)) return [];

  if (discoveryCache.dbPath === stateDbPath && nowMs < discoveryCache.expiresAt) {
    return discoveryCache.projects;
  }

  let discovered = [];
  try {
    discovered = queryProjectsInProcess(stateDbPath);
  } catch {
    discovered = await queryProjectsViaNodeCli(stateDbPath);
  }

  discoveryCache = {
    dbPath: stateDbPath,
    expiresAt: nowMs + Math.max(0, ttlMs),
    projects: discovered,
  };
  return discovered;
}

async function fetchQuota() {
  const raw = await runT3(['usage', 'limits']);
  return parseQuotaLimits(raw);
}

async function fetchProjectThreads(projectRef) {
  const args = projectRef ? ['thread', 'list', '--project', projectRef, '--json'] : ['thread', 'list', '--json'];
  const raw = await runT3(args);
  const threads = Array.isArray(raw) ? raw : raw?.threads || [];
  return threads.map((t) => ({
    ...t,
    projectPath: projectRef && fs.existsSync(projectRef) ? projectRef : t.projectPath || null,
  }));
}

async function fetchSessions({
  projects,
  configPath,
  includeDefaultScratch = true,
  discoverProjects = true,
  stateDbPath = DEFAULT_STATE_DB,
} = {}) {
  let targets;
  if (Array.isArray(projects) && projects.length > 0) {
    targets = dedupeProjects(projects);
  } else {
    const configured = loadConfiguredProjects({ configPath, includeDefaultScratch });
    const discovered = discoverProjects ? await discoverT3Projects({ stateDbPath }) : [];
    targets = dedupeProjects([...discovered, ...configured]);
  }

  const queryTargets = targets.length > 0 ? targets : [null];
  const results = await Promise.allSettled(queryTargets.map((p) => fetchProjectThreads(p)));

  const byId = new Map();
  let anySucceeded = false;
  let lastError = null;

  for (const res of results) {
    if (res.status === 'fulfilled') {
      anySucceeded = true;
      for (const thread of res.value) {
        if (!thread?.threadId) continue;
        const existing = byId.get(thread.threadId);
        if (!existing || Date.parse(thread.updatedAt || 0) > Date.parse(existing.updatedAt || 0)) {
          byId.set(thread.threadId, thread);
        }
      }
    } else {
      lastError = res.reason?.message || String(res.reason);
    }
  }

  if (!anySucceeded) {
    throw new Error(lastError || 'Unable to fetch T3 Code sessions');
  }

  return {
    online: true,
    projectsQueried: queryTargets.filter(Boolean).length,
    ...classifyThreads(Array.from(byId.values())),
  };
}

function openT3App(projectPath) {
  const args = projectPath ? ['app', projectPath] : ['app'];
  spawnT3(args, {}, () => {});
}

function getThreadAppUrl(thread) {
  try {
    const link = new URL(thread?.link);
    if (link.origin !== 'https://app.t3.codes') return null;
    const match = /^\/threads\/([^/]+)\/([^/]+)\/?$/.exec(link.pathname);
    if (!match) return null;
    const environmentId = decodeURIComponent(match[1]);
    const threadId = decodeURIComponent(match[2]);
    if (threadId !== thread?.threadId || !/^[a-z0-9-]+$/i.test(environmentId)) return null;
    return `t3code://threads/${environmentId}/${encodeURIComponent(threadId)}`;
  } catch {
    return null;
  }
}

function openThread(thread) {
  const threadUrl = getThreadAppUrl(thread);
  if (process.platform === 'win32' && threadUrl) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', threadUrl], { windowsHide: true }, (error) => {
      if (error) openT3App(thread.projectPath);
    });
    return;
  }
  if (thread?.projectPath && fs.existsSync(thread.projectPath)) {
    openT3App(thread.projectPath);
    return;
  }
  openT3App();
}

module.exports = {
  // Primary redesigned API
  fetchQuota,
  fetchSessions,
  openThread,
  getThreadAppUrl,
  openT3App,
  loadConfiguredProjects,
  discoverT3Projects,
  // Pure helpers exported for unit testing & renderers
  parseQuotaLimits,
  resolveQuotaSelection,
  getQuotaPairs,
  resolveQuotaPair,
  buildQuotaTag,
  classifyThreads,
  formatResetCountdown,
  isThirdPartyWindow,
};
