const fs = require('fs');
const path = require('path');
const r = require('../com.orifer.t3streamdeck.sdPlugin/lib/svgRenderer');

const repoRoot = path.resolve(__dirname, '..');
const docsDir = path.join(repoRoot, 'docs');
fs.mkdirSync(docsDir, { recursive: true });

function stripOuterSvg(dataUri) {
  const svg = decodeURIComponent(dataUri.slice('data:image/svg+xml;charset=utf8,'.length));
  return svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
}

// 1. 6-key Stream Deck Mini hardware bezel mockup
const deckKeys = [
  { x: 36, y: 56, svg: r.renderQuotaKey({ tag: '5H', percent: 88, resetsIn: '3h51m' }) },
  { x: 204, y: 56, svg: r.renderAttentionKey({ count: 1, hasFailed: false, pulse: true }) },
  { x: 372, y: 56, svg: r.renderWorkingKey({ count: 2, tick: 1 }) },
  { x: 36, y: 224, svg: r.renderQuotaKey({ tag: '7D', percent: 85, resetsIn: '6d12h' }) },
  {
    x: 204,
    y: 224,
    svg: r.renderSpotlightKey({
      thread: { title: 'UvA Thesis', bucket: 'attention', attentionReason: 'waiting' },
      index: 0,
      total: 3,
    }),
  },
  { x: 372, y: 224, svg: r.renderIdleKey({ count: 3 }) },
];

const deckSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="552" height="422" viewBox="0 0 552 422">
  <defs>
    <linearGradient id="bezel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0b1120"/>
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000000" flood-opacity="0.55"/>
    </filter>
  </defs>
  <rect x="6" y="6" width="540" height="410" rx="34" fill="url(#bezel)" stroke="#334155" stroke-width="2"/>
  <rect x="16" y="16" width="520" height="390" rx="26" fill="#050811" stroke="#1e293b" stroke-width="1.5"/>
  <text x="276" y="40" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="3" fill="#475569">T3 CODE DECK  •  6-KEY LAYOUT</text>
  ${deckKeys.map((k) => `<g transform="translate(${k.x}, ${k.y})" filter="url(#shadow)">${stripOuterSvg(k.svg)}</g>`).join('\n  ')}
  <line x1="192" y1="56" x2="192" y2="368" stroke="#1e293b" stroke-width="1.5" stroke-dasharray="4 6"/>
  <text x="108" y="394" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="1.5" fill="#64748b">FUEL GAUGES</text>
  <text x="360" y="394" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="1.5" fill="#64748b">LIVE SESSION RADAR</text>
</svg>`;

fs.writeFileSync(path.join(docsDir, 'deck-preview.svg'), deckSvg, 'utf8');

// 2. Key states gallery strip
const stripItems = [
  { label: 'RESET PEEK', svg: r.renderQuotaKey({ tag: '5H', percent: 42, resetsIn: '1h14m', showReset: true }) },
  { label: 'LOW QUOTA', svg: r.renderQuotaKey({ tag: '7D', percent: 16, resetsIn: '2d4h' }) },
  { label: 'ALL CLEAR', svg: r.renderAttentionKey({ count: 0 }) },
  { label: 'ERROR ALERT', svg: r.renderAttentionKey({ count: 1, hasFailed: true, pulse: true }) },
  { label: 'WORKING', svg: r.renderWorkingKey({ count: 3, tick: 2 }) },
  { label: 'OFFLINE', svg: r.renderQuotaKey({ tag: '5H', percent: null, online: false }) },
];

const stripSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="676" height="150" viewBox="0 0 676 150">
  <rect width="676" height="150" rx="18" fill="#0b1120" stroke="#1e293b" stroke-width="1.5"/>
  ${stripItems
    .map((item, idx) => {
      const x = 16 + idx * 108;
      return `<g transform="translate(${x}, 14) scale(0.68)">${stripOuterSvg(item.svg)}</g>
  <text x="${x + 49}" y="134" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10" font-weight="700" letter-spacing="1" fill="#94a3b8">${item.label}</text>`;
    })
    .join('\n  ')}
</svg>`;

fs.writeFileSync(path.join(docsDir, 'states-strip.svg'), stripSvg, 'utf8');
console.log('Generated docs/deck-preview.svg and docs/states-strip.svg');
