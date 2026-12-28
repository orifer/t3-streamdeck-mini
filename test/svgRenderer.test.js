const test = require('node:test');
const assert = require('node:assert/strict');

const {
  COLORS,
  quotaColor,
  wrapTitle,
  renderQuotaKey,
  renderAttentionKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
} = require('../com.orifer.t3streamdeck.sdPlugin/lib/svgRenderer');

function decodeSvg(dataUri) {
  assert.ok(dataUri.startsWith('data:image/svg+xml;charset=utf8,'), 'Expected SVG data URI');
  return decodeURIComponent(dataUri.slice('data:image/svg+xml;charset=utf8,'.length));
}

test('quotaColor maps thresholds to emerald, amber, red, and dim', () => {
  assert.equal(quotaColor(92), COLORS.emerald);
  assert.equal(quotaColor(50), COLORS.amber);
  assert.equal(quotaColor(21), COLORS.amber);
  assert.equal(quotaColor(20), COLORS.red);
  assert.equal(quotaColor(0), COLORS.red);
  assert.equal(quotaColor(null), COLORS.textDim);
});

test('renderQuotaKey renders luminous arc gauge, percentage, reset peek, and offline indicator', () => {
  const normal = decodeSvg(renderQuotaKey({ tag: '5H', percent: 88, resetsIn: '3h51m' }));
  assert.ok(normal.includes('>88<tspan'));
  assert.ok(normal.includes('5H'));
  assert.ok(normal.includes(COLORS.emerald));
  assert.ok(normal.includes('stroke-width="21"'));

  const peek = decodeSvg(renderQuotaKey({ tag: '7D', percent: 35, resetsIn: '6d12h', showReset: true }));
  assert.ok(peek.includes('RESETS IN'));
  assert.ok(peek.includes('6d12h'));
  assert.ok(peek.includes(COLORS.cyan));

  const offline = decodeSvg(renderQuotaKey({ tag: '5H', percent: 88, online: false }));
  assert.ok(offline.includes('--'));
  assert.ok(offline.includes('cx="122" cy="22"'));
});

test('renderAttentionKey shows clear state, amber waiting alert, red failure alert, and pulse opacity', () => {
  const clear = decodeSvg(renderAttentionKey({ count: 0, online: true }));
  assert.ok(clear.includes('CLEAR'));

  const waiting = decodeSvg(renderAttentionKey({ count: 2, hasFailed: false, pulse: true, online: true }));
  assert.ok(waiting.includes('>2<'));
  assert.ok(waiting.includes('WAIT'));
  assert.ok(waiting.includes(COLORS.amber));
  assert.ok(waiting.includes('stroke-opacity="1"'));

  const failed = decodeSvg(renderAttentionKey({ count: 1, hasFailed: true, pulse: false, online: true }));
  assert.ok(failed.includes('ERROR'));
  assert.ok(failed.includes(COLORS.red));
  assert.ok(failed.includes('stroke-opacity="0.55"'));
});

test('renderWorkingKey and renderIdleKey render counts and kinetic progress pills', () => {
  const working = decodeSvg(renderWorkingKey({ count: 3, tick: 1, online: true }));
  assert.ok(working.includes('WORK'));
  assert.ok(working.includes('>3<'));
  assert.ok(working.includes('width="28"'));

  const idle = decodeSvg(renderIdleKey({ count: 4, online: true }));
  assert.ok(idle.includes('IDLE'));
  assert.ok(idle.includes('>4<'));
});

test('renderSpotlightKey wraps titles, highlights bucket color, and draws pill pagination', () => {
  assert.deepEqual(wrapTitle('UvA Thesis', 9, 2), ['UvA', 'Thesis']);
  assert.deepEqual(wrapTitle('SuperLongSingleWordTitle', 9, 2), ['SuperLon…']);

  const svg = decodeSvg(
    renderSpotlightKey({
      thread: { title: 'UvA Thesis', bucket: 'attention', attentionReason: 'waiting' },
      index: 0,
      total: 3,
      online: true,
    })
  );
  assert.ok(svg.includes('WAIT'));
  assert.ok(svg.includes('UvA'));
  assert.ok(svg.includes('Thesis'));
  assert.ok(svg.includes(COLORS.amber));
  assert.ok(svg.includes('width="18"'));
});
