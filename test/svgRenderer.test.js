const test = require('node:test');
const assert = require('node:assert/strict');

const {
  COLORS,
  quotaColor,
  wrapTitle,
  renderQuotaKey,
  renderDoubleQuotaKey,
  renderStyledQuotaKey,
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

test('renderQuotaKey renders an enlarged classic ring, bold number, reset peek, and offline dot', () => {
  const normal = decodeSvg(renderQuotaKey({ tag: '5H', percent: 88, resetsIn: '3h51m' }));
  assert.ok(normal.includes('>88<'));
  assert.ok(normal.includes('5H'));
  assert.match(normal, / A 62 62 [^"]*" fill="none" stroke="[^"]*" stroke-width="11"/);
  assert.match(normal, /font-size="54"[^>]*>88</);
  assert.ok(normal.includes(COLORS.emerald));

  const peek = decodeSvg(renderQuotaKey({ tag: '7D', percent: 35, resetsIn: '6d12h', showReset: true }));
  assert.ok(peek.includes('RESET'));
  assert.ok(peek.includes('6d12h'));
  assert.ok(peek.includes(COLORS.cyan));

  const offline = decodeSvg(renderQuotaKey({ tag: '5H', percent: 88, online: false }));
  assert.ok(offline.includes('--'));
  assert.ok(offline.includes('cx="127" cy="16"'));
});

test('quota captions keep their height and fit long account labels inside the key', () => {
  const longTag = 'WWWWWWWWWWWWWWWW';
  const shortLabel = decodeSvg(renderQuotaKey({ tag: 'AG 5H', percent: 100 }));
  assert.match(shortLabel, /font-size="14"[^>]*>AG 5H</);
  const gauges = [
    renderQuotaKey({ tag: longTag, percent: 100 }),
    renderStyledQuotaKey({ tag: longTag, layout: 'bars', percent: 100 }),
    renderDoubleQuotaKey({ tag: longTag, layout: 'rings', session: { percent: 100 } }),
  ];
  for (const gauge of gauges) {
    assert.match(decodeSvg(gauge), /font-size="14"[^>]*textLength="\d+"[^>]*>WWWWWWWWWWWWWWWW</);
  }
});

test('renderAttentionKey shows calm clear check, solid amber wait card, and solid crimson error card', () => {
  const clear = decodeSvg(renderAttentionKey({ count: 0, online: true }));
  assert.ok(clear.includes('CLEAR'));
  assert.ok(clear.includes(COLORS.emerald));

  const waiting = decodeSvg(renderAttentionKey({ count: 2, hasFailed: false, pulse: false, online: true }));
  assert.ok(waiting.includes('>2<'));
  assert.ok(waiting.includes('WAIT'));
  assert.ok(waiting.includes(`fill="${COLORS.amber}"`));

  const failed = decodeSvg(renderAttentionKey({ count: 1, hasFailed: true, pulse: true, online: true }));
  assert.ok(failed.includes('ERROR'));
  assert.ok(failed.includes(`fill="${COLORS.redPulse}"`));
});

test('renderWorkingKey and renderIdleKey render monochrome counts with cyan signal dot', () => {
  const working = decodeSvg(renderWorkingKey({ count: 3, tick: 0, online: true }));
  assert.ok(working.includes('WORK'));
  assert.ok(working.includes('>3<'));
  assert.ok(working.includes(`fill="${COLORS.cyan}"`));

  const idle = decodeSvg(renderIdleKey({ count: 4, online: true }));
  assert.ok(idle.includes('IDLE'));
  assert.ok(idle.includes('>4<'));
});

test('renderSpotlightKey wraps titles, colors the signal dot, and draws minimal pagination dots', () => {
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
  assert.ok(svg.includes('NEXT'));
  assert.ok(svg.includes('UvA'));
  assert.ok(svg.includes('Thesis'));
  assert.ok(svg.includes(`fill="${COLORS.amber}"`));
  assert.ok(svg.includes('r="3.5"'));
});
