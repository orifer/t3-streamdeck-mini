const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  parseQuotaLimits,
  getQuotaPairs,
  resolveQuotaPair,
  classifyThreads,
  getThreadAppUrl,
  formatResetCountdown,
  loadConfiguredProjects,
  discoverT3Projects,
} = require('../com.orifer.t3streamdeck.sdPlugin/lib/t3Client');

test('parseQuotaLimits filters out 3P windows and extracts primary session & weekly', () => {
  const sample = {
    readAt: '2026-12-27T22:43:13.423Z',
    cached: true,
    accounts: [
      {
        id: 'acc:antigravity',
        limits: {
          checkedAt: '2026-12-27T22:38:46.567Z',
          windows: [
            {
              id: 'gemini-5h',
              kind: 'session',
              label: 'Session',
              usedPercent: 8.42,
              resetsAt: '2026-12-28T02:34:50.000Z',
              windowDurationMins: 300,
              remainingPercent: 92,
            },
            {
              id: 'gemini-weekly',
              kind: 'weekly',
              label: 'Weekly',
              usedPercent: 13.9,
              resetsAt: '2027-01-03T10:59:12.000Z',
              windowDurationMins: 10080,
              remainingPercent: 86,
            },
            {
              id: '3p-5h',
              kind: 'session',
              label: 'Claude and GPT session',
              usedPercent: 2,
              remainingPercent: 98,
            },
            {
              id: '3p-weekly',
              kind: 'weekly',
              label: 'Claude and GPT weekly',
              usedPercent: 1,
              remainingPercent: 99,
            },
          ],
        },
      },
    ],
  };

  const parsed = parseQuotaLimits(sample);
  assert.equal(parsed.online, true);
  assert.equal(parsed.cached, true);
  assert.equal(parsed.session.id, 'gemini-5h');
  assert.equal(parsed.session.remainingPercent, 92);
  assert.equal(parsed.weekly.id, 'gemini-weekly');
  assert.equal(parsed.weekly.remainingPercent, 86);
});

test('parseQuotaLimits handles empty accounts and derives remainingPercent from usedPercent', () => {
  const empty = parseQuotaLimits({ accounts: [] });
  assert.equal(empty.session, null);
  assert.equal(empty.weekly, null);

  const derived = parseQuotaLimits({
    accounts: [
      {
        limits: {
          windows: [{ id: 'primary-session', kind: 'session', label: 'Session', usedPercent: 34.6 }],
        },
      },
    ],
  });
  assert.equal(derived.session.remainingPercent, 65);
  assert.equal(derived.weekly, null);
});

test('double quota pairs stay within their group and require an unambiguous 5H and 7D window', () => {
  const { accounts } = parseQuotaLimits({ accounts: [
    { driver: 'antigravity', limits: { windows: [
      { id: 'gemini-5h', kind: 'session', remainingPercent: 70 },
      { id: '3p-weekly', kind: 'weekly', remainingPercent: 30 },
    ] } },
    { driver: 'codex', limits: { windows: [
      { id: 'shorter', kind: 'session', windowDurationMins: 240, remainingPercent: 20 },
      { id: 'session', kind: 'session', windowDurationMins: 300, remainingPercent: 40 },
      { id: 'week', kind: 'weekly', windowDurationMins: 10080, remainingPercent: 60 },
    ] } },
  ] });
  assert.equal(getQuotaPairs(accounts[0]).some(({ session, weekly }) => session && weekly), false);
  const [primary] = getQuotaPairs(accounts[1]);
  assert.equal(primary.session.id, 'session');
  assert.equal(primary.weekly.id, 'week');

  accounts[1].windows.push({ ...primary.session, id: 'another-5h' });
  assert.equal(getQuotaPairs(accounts[1])[0].session, null);
});

test('a direct Claude account keeps a Claude-labeled session in its own primary pair', () => {
  const { accounts: [account] } = parseQuotaLimits({ accounts: [
    { id: 'personal-claude', driver: 'claudeCode', limits: { windows: [
      { id: 'claude-session', kind: 'session', label: 'Claude Session', remainingPercent: 70 },
      { id: 'week', kind: 'weekly', label: 'Weekly', remainingPercent: 30 },
    ] } },
  ] });
  const pair = resolveQuotaPair(account, account.windows[0], {});
  assert.equal(pair.id, 'primary');
  assert.equal(pair.session.id, 'claude-session');
  assert.equal(pair.weekly.id, 'week');
  assert.equal(pair.tag, 'CLD');
});

test('formatResetCountdown formats minutes, hours, days, and expired states', () => {
  const now = Date.parse('2026-12-27T22:00:00.000Z');
  assert.equal(formatResetCountdown('2026-12-27T22:42:00.000Z', now), '42m');
  assert.equal(formatResetCountdown('2026-12-28T01:51:00.000Z', now), '3h51m');
  assert.equal(formatResetCountdown('2027-01-03T10:00:00.000Z', now), '6d12h');
  assert.equal(formatResetCountdown('2026-12-27T21:59:00.000Z', now), 'NOW');
  assert.equal(formatResetCountdown(null, now), '');
});

test('getThreadAppUrl targets the exact T3 desktop thread and drops unrelated URL parameters', () => {
  const threadId = 'thread:delegated-task:example';
  const link = `https://app.t3.codes/threads/local-env/${encodeURIComponent(threadId)}?prompt=ignore`;
  assert.equal(getThreadAppUrl({ threadId, link }), 't3code://threads/local-env/thread%3Adelegated-task%3Aexample');
  assert.equal(getThreadAppUrl({ threadId: 'other-thread', link }), null);
  assert.equal(getThreadAppUrl({ threadId, link: link.replace('app.t3.codes', 'example.com') }), null);
  assert.equal(getThreadAppUrl({ threadId, link: 'https://app.t3.codes/threads/local-env/%zz' }), null);
  assert.equal(getThreadAppUrl({ threadId }), null);
});

test('classifyThreads buckets attention (including running+waitingForInput), working, idle and filters noise', () => {
  const now = Date.parse('2026-12-27T23:00:00.000Z');
  const threads = [
    {
      threadId: 't-wait',
      title: 'UvA Thesis',
      status: 'running',
      waitingForInput: true,
      settled: false,
      snoozed: false,
      updatedAt: '2026-12-27T22:50:00.000Z',
    },
    {
      threadId: 't-fail',
      title: 'Broken Build',
      status: 'failed',
      waitingForInput: false,
      settled: false,
      updatedAt: '2026-12-27T22:45:00.000Z',
    },
    {
      threadId: 't-work',
      title: 'Glanceable redesign',
      status: 'running',
      waitingForInput: false,
      settled: false,
      updatedAt: '2026-12-27T22:55:00.000Z',
    },
    {
      threadId: 't-idle',
      title: 'Finished task',
      status: 'completed',
      waitingForInput: false,
      settled: false,
      updatedAt: '2026-12-27T22:30:00.000Z',
    },
    {
      threadId: 't-settled',
      title: 'Old settled',
      status: 'completed',
      settled: true,
      updatedAt: '2026-12-27T22:59:00.000Z',
    },
    {
      threadId: 't-snoozed',
      title: 'Snoozed thread',
      status: 'waiting',
      snoozed: true,
      updatedAt: '2026-12-27T22:59:00.000Z',
    },
    {
      threadId: 't-subagent',
      title: 'Helper subagent',
      status: 'running',
      parentThreadId: 't-work',
      relationshipToParent: 'subagent',
      updatedAt: '2026-12-27T22:58:00.000Z',
    },
  ];

  const classified = classifyThreads(threads, now);
  assert.equal(classified.counts.attention, 2);
  assert.equal(classified.counts.failed, 1);
  assert.equal(classified.counts.waiting, 1);
  assert.equal(classified.counts.working, 1);
  assert.equal(classified.counts.idle, 1);
  assert.deepEqual(classified.review.map((thread) => thread.threadId), ['t-idle']);
  assert.equal(classified.counts.total, 4);
  assert.equal(classified.hasFailed, true);

  // Failed threads sort before waiting, followed by working, then idle
  assert.deepEqual(
    classified.priorityQueue.map((t) => t.threadId),
    ['t-fail', 't-wait', 't-work', 't-idle']
  );
});

test('loadConfiguredProjects merges config file, env var, and extra projects with deduplication', () => {
  const tmpFile = path.join(os.tmpdir(), `t3-sd-projects-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, JSON.stringify({ projects: ['C:\\ProjA', 'C:\\ProjB'] }), 'utf8');

  try {
    const projects = loadConfiguredProjects({
      configPath: tmpFile,
      envProjects: 'C:\\ProjB;C:\\ProjC',
      extraProjects: ['C:\\ProjA'],
      includeDefaultScratch: false,
    });
    assert.deepEqual(projects, ['C:\\ProjA', 'C:\\ProjB', 'C:\\ProjC']);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

test('loadConfiguredProjects parses UTF-8 BOM projects.json written by Windows PowerShell', () => {
  const tmpFile = path.join(os.tmpdir(), `t3-sd-projects-bom-${Date.now()}.json`);
  fs.writeFileSync(tmpFile, '\uFEFF' + JSON.stringify({ projects: ['C:\\ProjBOM'] }), 'utf8');

  try {
    const projects = loadConfiguredProjects({
      configPath: tmpFile,
      includeDefaultScratch: false,
    });
    assert.deepEqual(projects, ['C:\\ProjBOM']);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

test('discoverT3Projects returns empty array when state DB does not exist', async () => {
  const missingDb = path.join(os.tmpdir(), `t3-sd-missing-${Date.now()}.sqlite`);
  const projects = await discoverT3Projects({ stateDbPath: missingDb, ttlMs: 0 });
  assert.deepEqual(projects, []);
});

test('discoverT3Projects reads active projects from projection_projects and skips deleted/archived', async (t) => {
  let sqlite;
  try {
    sqlite = require('node:sqlite');
  } catch {
    t.skip('node:sqlite unavailable on this Node version');
    return;
  }

  const tmpDb = path.join(os.tmpdir(), `t3-sd-state-${Date.now()}.sqlite`);
  const db = new sqlite.DatabaseSync(tmpDb);
  try {
    db.exec(`
      CREATE TABLE projection_projects (
        project_id TEXT PRIMARY KEY,
        workspace_root TEXT,
        deleted_at TEXT,
        archived_at TEXT
      );
      INSERT INTO projection_projects VALUES ('p1', 'C:\\ActiveProj', NULL, NULL);
      INSERT INTO projection_projects VALUES ('p2', NULL, NULL, NULL);
      INSERT INTO projection_projects VALUES ('p3', 'C:\\DeletedProj', '2026-01-01T00:00:00Z', NULL);
      INSERT INTO projection_projects VALUES ('p4', 'C:\\ArchivedProj', NULL, '2026-01-01T00:00:00Z');
    `);
  } finally {
    db.close();
  }

  try {
    const projects = await discoverT3Projects({ stateDbPath: tmpDb, ttlMs: 0 });
    assert.deepEqual(projects, ['C:\\ActiveProj', 'p2']);
  } finally {
    fs.rmSync(tmpDb, { force: true });
  }
});
