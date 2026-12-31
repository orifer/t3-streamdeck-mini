const FONT_FAMILY = 'Segoe UI, Arial, sans-serif';

const COLORS = {
  bg: '#080A0F',
  track: '#1E2430',
  textPrimary: '#FFFFFF',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textDim: '#475569',
  emerald: '#22C55E',
  amber: '#F59E0B',
  amberPulse: '#FBBF24',
  red: '#EF4444',
  redPulse: '#F87171',
  cyan: '#38BDF8',
  cyanDim: '#0284C7',
  teal: '#2DD4BF',
};

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toDataUri(svg) {
  return `data:image/svg+xml;charset=utf8,${encodeURIComponent(svg)}`;
}

function quotaColor(percent) {
  if (typeof percent !== 'number' || Number.isNaN(percent)) return COLORS.textDim;
  if (percent > 50) return COLORS.emerald;
  if (percent > 20) return COLORS.amber;
  return COLORS.red;
}

function offlineDot(online, x = 118, y = 26) {
  if (online) return '';
  return `<circle cx="${x}" cy="${y}" r="5" fill="${COLORS.red}"/>`;
}

// 270-degree circular arc centered at (72, 72), radius 54, starting at 135deg (bottom-left) clockwise to 45deg (bottom-right)
const ARC_RADIUS = 54;
const ARC_LENGTH = 2 * Math.PI * ARC_RADIUS * 0.75; // ~254.47
const ARC_PATH = 'M 33.82 110.18 A 54 54 0 1 1 110.18 110.18';

function renderQuotaKey({
  tag = '5H',
  percent = null,
  resetsIn = '',
  showReset = false,
  online = true,
  syncing = false,
} = {}) {
  const hasValue = online && typeof percent === 'number' && !Number.isNaN(percent);
  const clamped = hasValue ? Math.max(0, Math.min(100, Math.round(percent))) : 0;
  const isResetMode = hasValue && showReset && Boolean(resetsIn);
  const accent = syncing || isResetMode ? COLORS.cyan : hasValue ? quotaColor(clamped) : COLORS.textDim;
  const dashLen = hasValue ? (clamped / 100) * ARC_LENGTH : 0;

  let centerMarkup;
  if (!hasValue) {
    centerMarkup = `<text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="44" font-weight="700" fill="${COLORS.textDim}">--</text>`;
  } else if (isResetMode) {
    const resetSize = resetsIn.length <= 5 ? 28 : 23;
    centerMarkup = `
      <text x="72" y="57" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="11" font-weight="700" letter-spacing="1.8" fill="${COLORS.textMuted}">RESET</text>
      <text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${resetSize}" font-weight="700" fill="${COLORS.textPrimary}">${escapeXml(resetsIn)}</text>
    `;
  } else {
    const numSize = clamped >= 100 ? 40 : 48;
    centerMarkup = `<text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${numSize}" font-weight="700" fill="${COLORS.textPrimary}">${clamped}</text>`;
  }

  const tagText = String(tag || '');
  const tagSize =
    tagText.length > 12 ? 9 : tagText.length > 9 ? 10 : tagText.length > 6 ? 11 : tagText.length > 3 ? 12 : 14;
  const tagSpacing =
    tagText.length > 12 ? 0.4 : tagText.length > 9 ? 0.6 : tagText.length > 6 ? 0.8 : tagText.length > 3 ? 1.2 : 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <path d="${ARC_PATH}" fill="none" stroke="${COLORS.track}" stroke-width="7" stroke-linecap="round"/>
  ${
    hasValue
      ? `<path d="${ARC_PATH}" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(1)} 400"/>`
      : ''
  }
  ${centerMarkup}
  <text x="72" y="128" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${tagSize}" font-weight="700" letter-spacing="${tagSpacing}" fill="${syncing || isResetMode ? COLORS.cyan : COLORS.textMuted}">${escapeXml(tagText)}</text>
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderDoubleQuotaKey({
  tag = 'QUO',
  layout = 'bars',
  session = {},
  weekly = {},
  showReset = false,
  online = true,
  syncing = false,
} = {}) {
  const rings = layout === 'rings';
  const reset = online && showReset && Boolean(session.resetsIn || weekly.resetsIn);
  const title = reset ? 'RESET' : tag;
  const titleSize = title.length > 12 ? 9 : title.length > 8 ? 11 : 14;
  const windows = [
    { ...session, period: '5H', radius: 60 },
    { ...weekly, period: '7D', radius: 49 },
  ];
  const gauges = windows.map(({ period, percent, resetsIn, radius }, index) => {
    const value = online && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, Math.round(percent)))
      : null;
    const available = reset ? Boolean(resetsIn) : value !== null;
    const text = available ? reset ? resetsIn : `${value}%` : '--';
    const color = quotaColor(value);
    const y = rings ? 63 + 24 * index : 57 + 50 * index;
    const valueSize = rings ? (reset ? 17 : 19) : (reset ? 24 : 30);
    let track;

    if (rings) {
      const offset = radius * Math.SQRT1_2;
      const arc = `M ${(72 - offset).toFixed(2)} ${(70 + offset).toFixed(2)} A ${radius} ${radius} 0 1 1 ${(72 + offset).toFixed(2)} ${(70 + offset).toFixed(2)}`;
      const thickness = index === 0 ? 7 : 6;
      track = `<path d="${arc}" fill="none" stroke="${COLORS.track}" stroke-width="${thickness}" stroke-linecap="round"/>`;
      if (value > 0) {
        const length = 2 * Math.PI * radius * 0.75;
        track += `<path d="${arc}" fill="none" stroke="${color}" stroke-width="${thickness}" stroke-linecap="round" stroke-dasharray="${(value * length / 100).toFixed(1)} 400"/>`;
      }
    } else {
      track = `<rect x="16" y="${y + 6}" width="112" height="6" rx="3" fill="${COLORS.track}"/>`;
      if (value > 0) {
        track += `<rect x="16" y="${y + 6}" width="${(value * 1.12).toFixed(2)}" height="6" rx="3" fill="${color}"/>`;
      }
    }

    return `
  ${track}
  <text x="${rings ? 34 : 16}" y="${y}" font-family="${FONT_FAMILY}" font-size="${rings ? 14 : 18}" font-weight="700" fill="${value === null ? COLORS.textSecondary : color}">${period}</text>
  <text x="${rings ? 110 : 128}" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${valueSize}" font-weight="700" fill="${available ? reset ? COLORS.cyan : COLORS.textPrimary : COLORS.textMuted}">${escapeXml(text)}</text>`;
  }).join('');

  return toDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  ${gauges}
  <text x="${rings ? 72 : 16}" y="${rings ? 128 : 24}" text-anchor="${rings ? 'middle' : 'start'}" font-family="${FONT_FAMILY}" font-size="${titleSize}" font-weight="700" fill="${reset || syncing ? COLORS.cyan : COLORS.textSecondary}">${escapeXml(title)}</text>
  ${offlineDot(online, 127, 16)}
</svg>`);
}

const PACE_STATUS = {
  'on-track': ['ON TRACK', COLORS.emerald],
  fast: ['FAST', COLORS.amber],
  exhausted: ['EXHAUSTED', COLORS.red],
  learning: ['COLLECTING', COLORS.textSecondary],
  stale: ['STALE DATA', COLORS.textSecondary],
  'no-reset': ['NO RESET TIME', COLORS.textSecondary],
  unavailable: ['NO QUOTA DATA', COLORS.textSecondary],
};

function renderQuotaPaceKey({
  tag = 'QUO',
  rate = null,
  status = 'unavailable',
  emptyIn = '',
  resetsIn = '',
  showReset = false,
  online = true,
} = {}) {
  const [label, color] = online ? PACE_STATUS[status] : ['OFFLINE', COLORS.red];
  const value = !online || rate === null ? '--' : rate > 0 && rate < 0.1
    ? '&lt;0.1'
    : rate.toFixed(rate < 10 ? 1 : 0);
  const titleSize = tag.length > 12 ? 9 : tag.length > 8 ? 11 : 14;
  const details = showReset && online && (emptyIn || resetsIn);
  const content = details
    ? [['EMPTY IN', emptyIn], ['RESET IN', resetsIn]].map(([label, time], i) => {
        const y = 63 + i * 36;
        return `<text x="16" y="${y}" font-family="${FONT_FAMILY}" font-size="12" font-weight="700" fill="${COLORS.textSecondary}">${label}</text>
  <text x="128" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${(time || '').length > 5 ? 13 : 20}" font-weight="700" fill="${COLORS.cyan}">${escapeXml(time || '--')}</text>`;
      }).join('')
    : `<text x="72" y="77" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${value.length > 4 ? 29 : 38}" font-weight="700" fill="${COLORS.textPrimary}">${value}</text>
  <text x="72" y="99" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="${COLORS.textSecondary}">QUOTA %/H</text>`;

  return toDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="16" y="25" font-family="${FONT_FAMILY}" font-size="${titleSize}" font-weight="700" fill="${COLORS.textSecondary}">${escapeXml(tag)}</text>
  ${content}
  <text x="72" y="126" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="700" fill="${color}">${label}</text>
  ${offlineDot(online)}
</svg>`);
}

function renderAttentionKey({ count = 0, hasFailed = false, pulse = false, online = true } = {}) {
  if (!online) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="20" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${COLORS.textDim}">WAIT</text>
  <text x="72" y="100" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="52" font-weight="700" fill="${COLORS.textDim}">--</text>
  ${offlineDot(false)}
</svg>`;
    return toDataUri(svg);
  }

  if (count <= 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="20" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${COLORS.textMuted}">CLEAR</text>
  <path d="M 52 80 L 66 94 L 94 64" fill="none" stroke="${COLORS.emerald}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
    return toDataUri(svg);
  }

  const fill = hasFailed
    ? pulse
      ? COLORS.redPulse
      : COLORS.red
    : pulse
    ? COLORS.amberPulse
    : COLORS.amber;
  const label = hasFailed ? 'ERROR' : 'WAIT';
  const countText = count > 99 ? '99+' : String(count);
  const countSize = countText.length > 2 ? 48 : 68;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${fill}"/>
  <text x="72" y="34" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="900" letter-spacing="2" fill="${COLORS.bg}">${label}</text>
  <text x="72" y="104" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${countSize}" font-weight="900" fill="${COLORS.bg}">${escapeXml(countText)}</text>
</svg>`;

  return toDataUri(svg);
}

function renderWorkingKey({ count = 0, tick = 0, online = true } = {}) {
  const active = online && count > 0;
  const dotOpacity = active ? (tick % 3 === 0 ? '1' : tick % 3 === 1 ? '0.65' : '0.35') : '0';
  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? COLORS.textPrimary : COLORS.textDim;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="20" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${COLORS.textMuted}">WORK</text>
  ${active ? `<circle cx="118" cy="26" r="5" fill="${COLORS.cyan}" fill-opacity="${dotOpacity}"/>` : ''}
  <text x="72" y="100" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 46 : 64}" font-weight="700" fill="${mainColor}">${escapeXml(mainText)}</text>
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderIdleKey({ count = 0, online = true } = {}) {
  const active = online && count > 0;
  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? COLORS.textMuted : COLORS.textDim;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="20" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${COLORS.textMuted}">IDLE</text>
  <text x="72" y="100" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 46 : 64}" font-weight="700" fill="${mainColor}">${escapeXml(mainText)}</text>
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function wrapTitle(title, maxChars = 9, maxLines = 2) {
  const words = String(title || 'Thread').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Thread'];

  const lines = [];
  let current = '';

  for (const word of words) {
    if (lines.length === maxLines) break;
    if (!current) {
      if (word.length <= maxChars) {
        current = word;
      } else {
        current = `${word.slice(0, maxChars - 1)}…`;
        lines.push(current);
        current = '';
      }
    } else if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (lines.length === maxLines) {
        current = '';
        break;
      }
      current = word.length <= maxChars ? word : `${word.slice(0, maxChars - 1)}…`;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  return lines.slice(0, maxLines);
}

function spotlightDotColor(thread) {
  if (thread?.bucket === 'attention') {
    return thread.attentionReason === 'failed' ? COLORS.red : COLORS.amber;
  }
  if (thread?.bucket === 'working') return COLORS.cyan;
  return COLORS.teal;
}

function renderSpotlightKey({ thread = null, index = 0, total = 0, online = true } = {}) {
  if (!online || !thread) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <text x="20" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="700" letter-spacing="1.8" fill="${COLORS.textDim}">NEXT</text>
  <text x="72" y="96" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="40" font-weight="700" fill="${COLORS.textDim}">${online ? '—' : '--'}</text>
  ${offlineDot(online)}
</svg>`;
    return toDataUri(svg);
  }

  const dotColor = spotlightDotColor(thread);
  const lines = wrapTitle(thread.title, 9, 2);
  const lineMarkup =
    lines.length === 1
      ? `<text x="20" y="88" font-family="${FONT_FAMILY}" font-size="24" font-weight="700" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>`
      : `<text x="20" y="74" font-family="${FONT_FAMILY}" font-size="24" font-weight="700" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>
         <text x="20" y="102" font-family="${FONT_FAMILY}" font-size="24" font-weight="700" fill="${COLORS.textSecondary}">${escapeXml(lines[1])}</text>`;

  const dotCount = Math.min(Math.max(total, 0), 5);
  const activeIdx = dotCount > 0 ? index % dotCount : 0;
  let dotsMarkup = '';
  if (dotCount > 1) {
    const spacing = 12;
    const startX = 24;
    dotsMarkup = Array.from({ length: dotCount }, (_, i) => {
      const cx = startX + i * spacing;
      const isCurrent = i === activeIdx;
      return `<circle cx="${cx}" cy="124" r="${isCurrent ? 3.5 : 2.5}" fill="${isCurrent ? COLORS.textPrimary : '#334155'}"/>`;
    }).join('');
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <circle cx="25" cy="27" r="5" fill="${dotColor}"/>
  <text x="38" y="32" font-family="${FONT_FAMILY}" font-size="13" font-weight="800" letter-spacing="1.6" fill="${COLORS.textSecondary}">NEXT</text>
  ${lineMarkup}
  ${dotsMarkup}
</svg>`;

  return toDataUri(svg);
}

// Legacy generic renderer kept for backward compatibility with older scripts/tests
function renderKey({ bg = COLORS.bg, accent = COLORS.cyan, topLabel = '', mainText = '', subText = '', progress = null }) {
  const bar =
    progress !== null
      ? `<rect x="16" y="114" width="112" height="10" rx="5" fill="${COLORS.track}"/>
         <rect x="16" y="114" width="${Math.max(0, Math.min(100, progress)) * 1.12}" height="10" rx="5" fill="${accent}"/>`
      : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${bg}"/>
  <text x="72" y="30" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="700" fill="${COLORS.textMuted}">${escapeXml(topLabel)}</text>
  <text x="72" y="76" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="36" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(mainText)}</text>
  <text x="72" y="102" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="600" fill="${accent}">${escapeXml(subText)}</text>
  ${bar}
</svg>`;

  return toDataUri(svg);
}

module.exports = {
  COLORS,
  quotaColor,
  wrapTitle,
  renderQuotaKey,
  renderDoubleQuotaKey,
  renderQuotaPaceKey,
  renderAttentionKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
  renderKey,
};
