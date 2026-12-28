const FONT_FAMILY = 'Segoe UI, Arial, sans-serif';

const COLORS = {
  bg: '#070B14',
  track: '#162033',
  borderMuted: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textDim: '#475569',
  emerald: '#22C55E',
  emeraldBright: '#4ADE80',
  amber: '#F59E0B',
  amberBright: '#FBBF24',
  red: '#EF4444',
  redBright: '#F87171',
  cyan: '#38BDF8',
  cyanBright: '#7DD3FC',
  teal: '#2DD4BF',
  tealBright: '#5EEAD4',
  amberTop: '#451A03',
  amberBot: '#180B02',
  redTop: '#450A0A',
  redBot: '#180406',
};

let gradSeq = 0;
function nextId(prefix) {
  gradSeq = (gradSeq + 1) % 1000000;
  return `${prefix}${gradSeq}`;
}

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
  return `<circle cx="122" cy="22" r="10" fill="${COLORS.red}" fill-opacity="0.25"/><circle cx="122" cy="22" r="6" fill="${COLORS.red}"/>`;
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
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
  const gid = nextId('qg');
  const hasValue = online && typeof percent === 'number' && !Number.isNaN(percent);
  const clamped = hasValue ? Math.max(0, Math.min(100, Math.round(percent))) : 0;
  const isResetMode = hasValue && showReset && Boolean(resetsIn);
  const accent = syncing || isResetMode ? COLORS.cyan : hasValue ? quotaColor(clamped) : COLORS.textDim;
  const dashLen = hasValue ? (clamped / 100) * ARC_LENGTH : 0;
  const tip = hasValue && clamped > 2 ? polarToCartesian(72, 72, ARC_RADIUS, 135 + (clamped / 100) * 270) : null;

  let centerMarkup;
  if (!hasValue) {
    centerMarkup = `<text x="72" y="85" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="44" font-weight="800" fill="${COLORS.textDim}">--</text>`;
  } else if (isResetMode) {
    const resetSize = resetsIn.length <= 5 ? 29 : 24;
    centerMarkup = `
      <text x="72" y="55" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12" font-weight="800" letter-spacing="1.8" fill="${COLORS.cyanBright}">RESETS IN</text>
      <text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${resetSize}" font-weight="900" fill="${COLORS.textPrimary}">${escapeXml(resetsIn)}</text>
    `;
  } else {
    const numSize = clamped >= 100 ? 36 : 46;
    const pctSize = clamped >= 100 ? 18 : 22;
    centerMarkup = `<text x="70" y="86" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${numSize}" font-weight="900" fill="${COLORS.textPrimary}">${clamped}<tspan font-size="${pctSize}" font-weight="800" fill="${COLORS.textMuted}" dx="2">%</tspan></text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <radialGradient id="${gid}" cx="50%" cy="22%" r="72%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="${hasValue ? '0.20' : '0.04'}"/>
      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1.5"/>
  <path d="${ARC_PATH}" fill="none" stroke="${COLORS.track}" stroke-width="13" stroke-linecap="round"/>
  ${
    hasValue
      ? `<path d="${ARC_PATH}" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="21" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(1)} 400"/>
         <path d="${ARC_PATH}" fill="none" stroke="${accent}" stroke-width="13" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(1)} 400"/>`
      : ''
  }
  ${tip ? `<circle cx="${tip.x.toFixed(1)}" cy="${tip.y.toFixed(1)}" r="4" fill="#FFFFFF" fill-opacity="0.9"/>` : ''}
  ${centerMarkup}
  <rect x="46" y="111" width="52" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.07"/>
  <text x="72" y="126.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="800" letter-spacing="1.4" fill="${syncing || isResetMode ? COLORS.cyanBright : COLORS.textSecondary}">${escapeXml(tag)}</text>
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderAttentionKey({ count = 0, hasFailed = false, pulse = false, online = true } = {}) {
  const gid = nextId('ag');

  if (!online) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.5"/>
  <text x="72" y="86" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="46" font-weight="800" fill="${COLORS.textDim}">--</text>
  <rect x="40" y="109" width="64" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.05"/>
  <text x="72" y="124.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" font-weight="800" letter-spacing="1.4" fill="${COLORS.textDim}">WAIT</text>
  ${offlineDot(false)}
</svg>`;
    return toDataUri(svg);
  }

  if (count <= 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <radialGradient id="${gid}" cx="50%" cy="40%" r="65%">
      <stop offset="0%" stop-color="${COLORS.emerald}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="${COLORS.emerald}" stroke-opacity="0.25" stroke-width="1.5"/>
  <circle cx="72" cy="60" r="30" fill="${COLORS.emerald}" fill-opacity="0.14" stroke="${COLORS.emerald}" stroke-opacity="0.35" stroke-width="2"/>
  <path d="M 57 60 L 67 70 L 88 49" fill="none" stroke="${COLORS.emeraldBright}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="38" y="109" width="68" height="22" rx="11" fill="${COLORS.emerald}" fill-opacity="0.12"/>
  <text x="72" y="124.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" font-weight="800" letter-spacing="1.6" fill="${COLORS.emeraldBright}">CLEAR</text>
</svg>`;
    return toDataUri(svg);
  }

  const accent = hasFailed ? COLORS.redBright : COLORS.amberBright;
  const stroke = hasFailed ? COLORS.red : COLORS.amber;
  const topBg = hasFailed ? COLORS.redTop : COLORS.amberTop;
  const botBg = hasFailed ? COLORS.redBot : COLORS.amberBot;
  const borderOpacity = pulse ? '1' : '0.55';
  const label = hasFailed ? 'ERROR' : 'WAIT';
  const countText = count > 99 ? '99+' : String(count);
  const countSize = countText.length > 2 ? 46 : 64;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${topBg}"/>
      <stop offset="100%" stop-color="${botBg}"/>
    </linearGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="3.5" y="3.5" width="137" height="137" rx="17" fill="none" stroke="${stroke}" stroke-opacity="${borderOpacity}" stroke-width="5"/>
  <rect x="9" y="9" width="126" height="126" rx="12" fill="none" stroke="${accent}" stroke-opacity="0.22" stroke-width="1.5"/>
  <rect x="28" y="16" width="88" height="24" rx="12" fill="${stroke}" fill-opacity="0.24"/>
  <circle cx="41" cy="28" r="4.5" fill="${accent}"/>
  <text x="80" y="32.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" font-weight="900" letter-spacing="1.6" fill="${accent}">${label}</text>
  <text x="72" y="102" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${countSize}" font-weight="900" fill="#FFFFFF">${escapeXml(countText)}</text>
  <rect x="46" y="118" width="52" height="5" rx="2.5" fill="${accent}" fill-opacity="${pulse ? '0.9' : '0.45'}"/>
</svg>`;

  return toDataUri(svg);
}

function renderWorkingKey({ count = 0, tick = 0, online = true } = {}) {
  const gid = nextId('wg');
  const active = online && count > 0;
  const activeIdx = ((tick % 3) + 3) % 3;

  // Elongated kinetic pill slides across 3 positions while active; 3 muted dots when idle/zero
  let indicatorMarkup;
  if (active) {
    const positions = [
      [
        { x: 35, w: 28, lit: true },
        { x: 71, w: 10, lit: false },
        { x: 89, w: 10, lit: false },
      ],
      [
        { x: 35, w: 10, lit: false },
        { x: 58, w: 28, lit: true },
        { x: 99, w: 10, lit: false },
      ],
      [
        { x: 45, w: 10, lit: false },
        { x: 63, w: 10, lit: false },
        { x: 81, w: 28, lit: true },
      ],
    ][activeIdx];

    indicatorMarkup = positions
      .map(
        (p) =>
          `<rect x="${p.x}" y="116" width="${p.w}" height="8" rx="4" fill="${p.lit ? COLORS.cyan : '#1E3A5F'}"/>`
      )
      .join('');
  } else {
    indicatorMarkup = [48, 72, 96]
      .map((cx) => `<circle cx="${cx}" cy="120" r="4" fill="${COLORS.track}"/>`)
      .join('');
  }

  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? COLORS.textPrimary : COLORS.textDim;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <radialGradient id="${gid}" cx="50%" cy="18%" r="72%">
      <stop offset="0%" stop-color="${COLORS.cyan}" stop-opacity="${active ? '0.24' : '0.03'}"/>
      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="2" y="2" width="140" height="140" rx="18" fill="none" stroke="${active ? COLORS.cyan : '#FFFFFF'}" stroke-opacity="${active ? '0.55' : '0.08'}" stroke-width="${active ? '2.5' : '1.5'}"/>
  ${active ? `<circle cx="44" cy="26" r="4" fill="${COLORS.cyan}"/>` : ''}
  <text x="${active ? '77' : '72'}" y="31" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="800" letter-spacing="1.6" fill="${active ? COLORS.cyanBright : COLORS.textDim}">WORK</text>
  <text x="72" y="96" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 44 : 62}" font-weight="900" fill="${mainColor}">${escapeXml(mainText)}</text>
  ${indicatorMarkup}
  ${offlineDot(online)}
</svg>`;

  return toDataUri(svg);
}

function renderIdleKey({ count = 0, online = true } = {}) {
  const gid = nextId('ig');
  const active = online && count > 0;
  const mainText = !online ? '--' : String(count > 99 ? '99+' : count);
  const mainColor = !online ? COLORS.textDim : active ? COLORS.textSecondary : COLORS.textDim;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <radialGradient id="${gid}" cx="50%" cy="18%" r="72%">
      <stop offset="0%" stop-color="${COLORS.teal}" stop-opacity="${active ? '0.12' : '0.03'}"/>
      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="${active ? COLORS.teal : '#FFFFFF'}" stroke-opacity="${active ? '0.28' : '0.08'}" stroke-width="1.5"/>
  <text x="72" y="31" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="14" font-weight="800" letter-spacing="1.6" fill="${active ? COLORS.tealBright : COLORS.textDim}">IDLE</text>
  <text x="72" y="95" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${mainText.length > 2 ? 44 : 60}" font-weight="900" fill="${mainColor}">${escapeXml(mainText)}</text>
  <rect x="56" y="117" width="32" height="5" rx="2.5" fill="${active ? COLORS.teal : COLORS.track}" fill-opacity="${active ? '0.4' : '1'}"/>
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
      return { color: COLORS.red, bright: COLORS.redBright, badge: 'ERROR' };
    }
    return { color: COLORS.amber, bright: COLORS.amberBright, badge: 'WAIT' };
  }
  if (thread?.bucket === 'working') {
    return { color: COLORS.cyan, bright: COLORS.cyanBright, badge: 'WORK' };
  }
  return { color: COLORS.teal, bright: COLORS.tealBright, badge: 'IDLE' };
}

function renderSpotlightKey({ thread = null, index = 0, total = 0, online = true } = {}) {
  const gid = nextId('sg');

  if (!online || !thread) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.5"/>
  <text x="72" y="76" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="36" font-weight="800" fill="${COLORS.textDim}">${online ? '—' : '--'}</text>
  <rect x="38" y="109" width="68" height="22" rx="11" fill="#FFFFFF" fill-opacity="0.05"/>
  <text x="72" y="124.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="13" font-weight="800" letter-spacing="1.4" fill="${COLORS.textDim}">${online ? 'READY' : 'OFFLINE'}</text>
  ${offlineDot(online)}
</svg>`;
    return toDataUri(svg);
  }

  const theme = spotlightTheme(thread);
  const lines = wrapTitle(thread.title, 9, 2);
  const lineMarkup =
    lines.length === 1
      ? `<text x="26" y="84" font-family="${FONT_FAMILY}" font-size="24" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>`
      : `<text x="26" y="70" font-family="${FONT_FAMILY}" font-size="23" font-weight="800" fill="${COLORS.textPrimary}">${escapeXml(lines[0])}</text>
         <text x="26" y="98" font-family="${FONT_FAMILY}" font-size="23" font-weight="800" fill="#E2E8F0">${escapeXml(lines[1])}</text>`;

  const dotCount = Math.min(Math.max(total, 0), 5);
  const activeIdx = dotCount > 0 ? index % dotCount : 0;
  let paginationMarkup = '';
  if (dotCount > 1) {
    const activeWidth = 18;
    const dotDiam = 6;
    const gap = 8;
    const totalW = activeWidth + (dotCount - 1) * dotDiam + (dotCount - 1) * gap;
    let cursorX = 76 - totalW / 2;
    paginationMarkup = Array.from({ length: dotCount }, (_, i) => {
      if (i === activeIdx) {
        const el = `<rect x="${cursorX.toFixed(1)}" y="119" width="${activeWidth}" height="6" rx="3" fill="${theme.bright}"/>`;
        cursorX += activeWidth + gap;
        return el;
      }
      const cx = cursorX + dotDiam / 2;
      const el = `<circle cx="${cx.toFixed(1)}" cy="122" r="3" fill="#334155"/>`;
      cursorX += dotDiam + gap;
      return el;
    }).join('');
  }

  const pillWidth = theme.badge.length >= 5 ? 76 : 68;
  const pillTextX = theme.badge.length >= 5 ? 67 : 64;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <radialGradient id="${gid}" cx="14%" cy="16%" r="85%">
      <stop offset="0%" stop-color="${theme.color}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${COLORS.bg}" stop-opacity="1"/>
    </radialGradient>
  </defs>
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect width="144" height="144" rx="20" fill="url(#${gid})"/>
  <rect x="1.5" y="1.5" width="141" height="141" rx="18.5" fill="none" stroke="${theme.color}" stroke-opacity="0.4" stroke-width="1.8"/>
  <rect x="11" y="16" width="6" height="112" rx="3" fill="${theme.color}"/>
  <rect x="25" y="16" width="${pillWidth}" height="22" rx="11" fill="${theme.color}" fill-opacity="0.22"/>
  <circle cx="37" cy="27" r="3.8" fill="${theme.bright}"/>
  <text x="${pillTextX}" y="31.5" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="12" font-weight="900" letter-spacing="1.2" fill="${theme.bright}">${theme.badge}</text>
  ${lineMarkup}
  ${paginationMarkup}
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
  <rect x="2" y="2" width="140" height="140" rx="18" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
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
