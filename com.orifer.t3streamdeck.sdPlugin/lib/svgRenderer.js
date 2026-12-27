const FONT_FAMILY = 'Segoe UI, Arial, sans-serif';

const COLORS = {
  bg: '#090D16',
  track: '#1E293B',
  borderMuted: '#1E293B',
  textPrimary: '#F8FAFC',
  textMuted: '#94A3B8',
  textDim: '#475569',
  emerald: '#22C55E',
  amber: '#F59E0B',
  red: '#EF4444',
  cyan: '#38BDF8',
  teal: '#2DD4BF',
  amberBg: '#2B1504',
  redBg: '#2E0B0B',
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

function offlineDot(online) {
  if (online) return '';
  return `<circle cx="124" cy="20" r="6" fill="${COLORS.red}"/>`;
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
  const accent = syncing ? COLORS.cyan : hasValue ? quotaColor(clamped) : COLORS.textDim;
  const dashLen = hasValue ? (clamped / 100) * ARC_LENGTH : 0;

  let centerMarkup;
  if (!hasValue) {
    centerMarkup = `<text x="72" y="84" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="44" font-weight="900" fill="${COLORS.textDim}">--</text>`;
  } else if (showReset && resetsIn) {
    const resetSize = resetsIn.length <= 5 ? 30 : 25;
    centerMarkup = `
      <text x="72" y="54" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="800" letter-spacing="1.2" fill="${COLORS.textMuted}">RESET</text>
      <text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${resetSize}" font-weight="900" fill="${COLORS.cyan}">${escapeXml(resetsIn)}</text>
    `;
  } else {
    const numText = `${clamped}%`;
    const fontSize = clamped >= 100 ? 36 : 44;
    centerMarkup = `<text x="72" y="86" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="900" fill="${COLORS.textPrimary}">${escapeXml(numText)}</text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <path d="${ARC_PATH}" fill="none" stroke="${COLORS.track}" stroke-width="13" stroke-linecap="round"/>
  ${
    hasValue
      ? `<path d="${ARC_PATH}" fill="none" stroke="${accent}" stroke-width="13" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(1)} 400"/>`
      : ''
  }
  ${centerMarkup}
  <text x="72" y="131" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="18" font-weight="800" letter-spacing="1" fill="${syncing ? COLORS.cyan : COLORS.textMuted}">${escapeXml(tag)}</text>
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderAttentionKey({ count = 0, hasFailed = false, pulse = false, online = true } = {}) {
  if (!online) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${COLORS.borderMuted}" stroke-width="3"/>
  <text x="72" y="86" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="48" font-weight="900" fill="${COLORS.textDim}">--</text>
  <text x="72" y="126" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="800" letter-spacing="1" fill="${COLORS.textDim}">WAIT</text>
  ${offlineDot(false)}
</svg>`;
    return toDataUri(svg);
  }

  if (count <= 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${COLORS.emerald}" stroke-opacity="0.25" stroke-width="3"/>
  <circle cx="72" cy="64" r="30" fill="${COLORS.emerald}" fill-opacity="0.14"/>
  <path d="M 56 64 L 67 75 L 89 52" fill="none" stroke="${COLORS.emerald}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="72" y="124" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="17" font-weight="800" letter-spacing="1" fill="${COLORS.textMuted}">CLEAR</text>
</svg>`;
    return toDataUri(svg);
  }

  const accent = hasFailed ? COLORS.red : COLORS.amber;
  const bg = hasFailed ? COLORS.redBg : COLORS.amberBg;
  const borderOpacity = pulse ? '1' : '0.55';
  const label = hasFailed ? 'ERROR' : 'WAIT';
  const countText = count > 99 ? '99+' : String(count);
  const countSize = countText.length > 2 ? 44 : 58;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${bg}"/>
  <rect x="4" y="4" width="136" height="136" rx="14" fill="none" stroke="${accent}" stroke-opacity="${borderOpacity}" stroke-width="7"/>
  <circle cx="30" cy="30" r="14" fill="${accent}"/>
  <text x="30" y="37" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="22" font-weight="900" fill="${COLORS.bg}">!</text>
  <text x="76" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${countSize}" font-weight="900" fill="${COLORS.textPrimary}">${escapeXml(countText)}</text>
  <text x="72" y="125" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="18" font-weight="900" letter-spacing="1.5" fill="${accent}">${label}</text>
</svg>`;

  return toDataUri(svg);
}

function renderWorkingKey({ count = 0, tick = 0, online = true } = {}) {
  const active = online && count > 0;
  const activeDot = ((tick % 3) + 3) % 3;
  const dots = [0, 1, 2]
    .map((i) => {
      const cx = 48 + i * 24;
      const isLit = active && i === activeDot;
      const fill = isLit ? COLORS.cyan : active ? '#1E3A5F' : COLORS.track;
      const r = isLit ? 6.5 : 4.5;
      return `<circle cx="${cx}" cy="118" r="${r}" fill="${fill}"/>`;
    })
    .join('');

  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? COLORS.textPrimary : COLORS.textDim;
  const borderColor = active ? COLORS.cyan : COLORS.borderMuted;
  const borderOpacity = active ? '0.7' : '1';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${borderColor}" stroke-opacity="${borderOpacity}" stroke-width="3"/>
  <text x="72" y="28" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="800" letter-spacing="1.2" fill="${active ? COLORS.cyan : COLORS.textDim}">WORK</text>
  <text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 44 : 58}" font-weight="900" fill="${mainColor}">${escapeXml(mainText)}</text>
  ${dots}
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderIdleKey({ count = 0, online = true } = {}) {
  const active = online && count > 0;
  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? '#E2E8F0' : COLORS.textDim;
  const borderColor = active ? COLORS.teal : COLORS.borderMuted;
  const borderOpacity = active ? '0.35' : '1';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${borderColor}" stroke-opacity="${borderOpacity}" stroke-width="3"/>
  <text x="72" y="28" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="800" letter-spacing="1.2" fill="${active ? COLORS.teal : COLORS.textDim}">IDLE</text>
  <text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 44 : 58}" font-weight="900" fill="${mainColor}">${escapeXml(mainText)}</text>
  <circle cx="72" cy="118" r="6" fill="none" stroke="${active ? COLORS.teal : COLORS.track}" stroke-width="3"/>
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

function spotlightTheme(thread) {
  if (thread?.bucket === 'attention') {
    if (thread.attentionReason === 'failed') {
      return { color: COLORS.red, badge: 'ERROR', bg: '#1D0B0E' };
    }
    return { color: COLORS.amber, badge: 'WAIT', bg: '#1C1308' };
  }
  if (thread?.bucket === 'working') {
    return { color: COLORS.cyan, badge: 'WORK', bg: COLORS.bg };
  }
  return { color: COLORS.teal, badge: 'IDLE', bg: COLORS.bg };
}

function renderSpotlightKey({ thread = null, index = 0, total = 0, online = true } = {}) {
  if (!online || !thread) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${COLORS.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${COLORS.borderMuted}" stroke-width="3"/>
  <text x="72" y="76" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="36" font-weight="800" fill="${COLORS.textDim}">${online ? '—' : '--'}</text>
  <text x="72" y="114" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="16" font-weight="800" letter-spacing="1" fill="${COLORS.textDim}">${online ? 'READY' : 'OFFLINE'}</text>
  ${offlineDot(online)}
</svg>`;
    return toDataUri(svg);
  }

  const theme = spotlightTheme(thread);
  const lines = wrapTitle(thread.title, 9, 2);
  const lineMarkup =
    lines.length === 1
      ? `<text x="26" y="84" font-family="${FONT_FAMILY}" font-size="24" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>`
      : `<text x="26" y="68" font-family="${FONT_FAMILY}" font-size="22" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>
         <text x="26" y="96" font-family="${FONT_FAMILY}" font-size="22" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(lines[1])}</text>`;

  const dotCount = Math.min(Math.max(total, 0), 5);
  const activeIdx = dotCount > 0 ? index % dotCount : 0;
  let dotsMarkup = '';
  if (dotCount > 1) {
    const spacing = 14;
    const startX = 76 - ((dotCount - 1) * spacing) / 2;
    dotsMarkup = Array.from({ length: dotCount }, (_, i) => {
      const cx = startX + i * spacing;
      const isCurrent = i === activeIdx;
      return `<circle cx="${cx.toFixed(1)}" cy="124" r="${isCurrent ? 4.5 : 3}" fill="${isCurrent ? theme.color : '#334155'}"/>`;
    }).join('');
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${theme.bg}"/>
  <rect x="3" y="3" width="138" height="138" rx="15" fill="none" stroke="${theme.color}" stroke-opacity="0.45" stroke-width="3"/>
  <rect x="10" y="16" width="8" height="112" rx="4" fill="${theme.color}"/>
  <text x="26" y="34" font-family="${FONT_FAMILY}" font-size="16" font-weight="900" letter-spacing="1.2" fill="${theme.color}">${theme.badge}</text>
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
  <rect width="144" height="144" rx="18" fill="${bg}"/>
  <rect x="2" y="2" width="140" height="140" rx="16" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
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
  renderAttentionKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
  renderKey,
};
