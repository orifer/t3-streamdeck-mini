const fs = require('fs');
const path = require('path');
const {
  renderQuotaKey,
  renderDoubleQuotaKey,
  renderStyledQuotaKey,
  renderAttentionKey,
  renderSessionStatusKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
} = require('../com.orifer.t3streamdeck.sdPlugin/lib/svgRenderer');

const doubleQuota = {
  tag: 'AG',
  session: { percent: 82, resetsIn: '3h51m' },
  weekly: { percent: 24, resetsIn: '2d4h' },
};

const monthlyQuota = { tag: 'CDX MO', percent: 49, resetsIn: '2d4h' };

const scenarios = [
  {
    name: 'Session Status priority card',
    keys: [
      renderSessionStatusKey({ help: 1, run: 3, review: 2 }),
      renderSessionStatusKey({ run: 1, review: 1 }),
      renderSessionStatusKey({ run: 3 }),
      renderSessionStatusKey(),
      renderSessionStatusKey({ help: 2, review: 1, hasFailed: true }),
      renderSessionStatusKey({ online: false }),
    ],
  },
  {
    name: 'Monthly quota layouts',
    keys: [
      renderQuotaKey(monthlyQuota),
      renderStyledQuotaKey({ ...monthlyQuota, layout: 'bars' }),
      renderStyledQuotaKey({ ...monthlyQuota, layout: 'rings' }),
      renderStyledQuotaKey({ ...monthlyQuota, layout: 'large' }),
      renderStyledQuotaKey({ ...monthlyQuota, layout: 'rings', showReset: true }),
      renderStyledQuotaKey({ ...monthlyQuota, layout: 'large', showReset: true }),
    ],
  },
  {
    name: 'Quota gauge layouts',
    keys: [
      renderDoubleQuotaKey({ ...doubleQuota, layout: 'large' }),
      renderDoubleQuotaKey(doubleQuota),
      renderDoubleQuotaKey({ ...doubleQuota, layout: 'rings' }),
      renderDoubleQuotaKey({ ...doubleQuota, layout: 'large', showReset: true }),
      renderDoubleQuotaKey({ ...doubleQuota, showReset: true }),
      renderDoubleQuotaKey({ ...doubleQuota, layout: 'rings', showReset: true }),
    ],
  },
  {
    name: 'Scenario 1 — Needs Attention (Active Alert)',
    keys: [
      renderQuotaKey({ tag: '5H', percent: 88, resetsIn: '3h51m' }),
      renderAttentionKey({ count: 1, hasFailed: false, pulse: true }),
      renderWorkingKey({ count: 2, tick: 1 }),
      renderQuotaKey({ tag: '7D', percent: 85, resetsIn: '6d12h' }),
      renderSpotlightKey({
        thread: { title: 'UvA Thesis', bucket: 'attention', attentionReason: 'waiting' },
        index: 0,
        total: 3,
      }),
      renderIdleKey({ count: 3 }),
    ],
  },
  {
    name: 'Scenario 2 — Reset Peek & All Clear',
    keys: [
      renderQuotaKey({ tag: '5H', percent: 42, resetsIn: '1h14m', showReset: true }),
      renderAttentionKey({ count: 0 }),
      renderWorkingKey({ count: 1, tick: 2 }),
      renderQuotaKey({ tag: '7D', percent: 18, resetsIn: '2d4h' }),
      renderSpotlightKey({
        thread: { title: 'Stream Deck UI', bucket: 'working' },
        index: 0,
        total: 2,
      }),
      renderIdleKey({ count: 4 }),
    ],
  },
  {
    name: 'Scenario 3 — Failed Thread & Offline',
    keys: [
      renderQuotaKey({ tag: '5H', percent: null, online: false }),
      renderAttentionKey({ count: 2, hasFailed: true, pulse: true }),
      renderWorkingKey({ count: 0, online: true }),
      renderQuotaKey({ tag: '7D', percent: 12, resetsIn: '9h' }),
      renderSpotlightKey({
        thread: { title: 'Build Failed', bucket: 'attention', attentionReason: 'failed' },
        index: 1,
        total: 4,
      }),
      renderIdleKey({ count: 0, online: false }),
    ],
  },
];

function buildHtml() {
  const decks = scenarios
    .map(
      (s) => `
    <section class="deck">
      <h2>${s.name}</h2>
      <div class="grid">
        ${s.keys.map((uri) => `<div class="key"><img src="${uri}" width="144" height="144" alt="Stream Deck key"/></div>`).join('')}
      </div>
    </section>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>T3 Code Stream Deck 6-Key Preview</title>
  <style>
    body { background: #05070d; color: #e2e8f0; font-family: Segoe UI, sans-serif; padding: 32px; margin: 0; }
    h1 { margin: 0 0 24px; font-size: 22px; }
    h2 { margin: 0 0 12px; font-size: 15px; color: #94a3b8; font-weight: 600; }
    .deck { margin-bottom: 32px; }
    .grid {
      display: inline-grid;
      grid-template-columns: repeat(3, 144px);
      gap: 14px;
      padding: 18px;
      background: #111827;
      border-radius: 22px;
      border: 1px solid #1f2937;
    }
    .key {
      width: 144px;
      height: 144px;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.55);
    }
    .key img { display: block; width: 144px; height: 144px; }
  </style>
</head>
<body>
  <h1>T3 Code Stream Deck Mini — 6-Key Visual Preview</h1>
  ${decks}
</body>
</html>`;
}

const outDir = path.join(__dirname, '..', 'dist');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'preview.html');
fs.writeFileSync(outFile, buildHtml(), 'utf8');
console.log(`Generated visual preview: ${outFile}`);
