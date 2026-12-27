const assert = require('assert');
const { fetchLimits, fetchCost } = require('../com.orifer.t3streamdeck.sdPlugin/lib/t3Client');
const { renderKey } = require('../com.orifer.t3streamdeck.sdPlugin/lib/svgRenderer');

async function main() {
  const svgUri = renderKey({ topLabel: 'QUOTA', mainText: '89%', subText: 'Weekly', progress: 89 });
  assert(svgUri.startsWith('data:image/svg+xml;charset=utf8,'), 'Expected SVG data URI');

  const limits = await fetchLimits();
  assert(Array.isArray(limits.accounts), 'Expected accounts array from t3 usage limits');

  const cost = await fetchCost();
  assert(typeof cost.costUsd === 'number', 'Expected numeric costUsd from t3 usage cost');

  console.log('Smoke test passed:', {
    accounts: limits.accounts.length,
    costUsd: Number(cost.costUsd.toFixed(2)),
  });
}

main().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
