const assert = require('node:assert/strict');
const { fetchQuota, fetchSessions } = require('../com.orifer.t3streamdeck.sdPlugin/lib/t3Client');
const { renderKey } = require('../com.orifer.t3streamdeck.sdPlugin/lib/svgRenderer');

async function main() {
  const svgUri = renderKey({ topLabel: 'QUOTA', mainText: '89%', subText: 'Weekly', progress: 89 });
  assert(svgUri.startsWith('data:image/svg+xml;charset=utf8,'), 'Expected SVG data URI');

  const quota = await fetchQuota();
  assert.equal(quota.online, true, 'Expected online quota response');
  assert(quota.session, 'Expected primary session quota window');
  assert(quota.weekly, 'Expected primary weekly quota window');

  const sessions = await fetchSessions();
  assert.equal(sessions.online, true, 'Expected online sessions response');
  assert(typeof sessions.counts.total === 'number', 'Expected numeric session count');

  console.log('Smoke test passed:', {
    sessionRemaining: `${quota.session.remainingPercent}%`,
    weeklyRemaining: `${quota.weekly.remainingPercent}%`,
    sessions: sessions.counts,
  });
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
