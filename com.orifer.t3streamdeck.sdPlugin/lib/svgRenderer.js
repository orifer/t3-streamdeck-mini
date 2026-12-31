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

const QUOTA_LABEL_SIZE = 14;
const QUOTA_PERIOD_SIZE = 18;
const SINGLE_QUOTA_RING_WIDTH = 11;

function renderQuotaLabel(text, { x = 72, y, anchor = 'middle', color = COLORS.textSecondary, maxWidth = 128 }) {
  const label = String(text || '');
  const units = Array.from(label).reduce((sum, char) =>
    sum + (/[MW%@]/i.test(char) ? 1 : /[I1 |]/.test(char) ? 0.4 : 0.75), 0);
  const fit = units * QUOTA_LABEL_SIZE > maxWidth
    ? ` textLength="${maxWidth}" lengthAdjust="spacingAndGlyphs"`
    : '';
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${FONT_FAMILY}" font-size="${QUOTA_LABEL_SIZE}" font-weight="700" fill="${color}"${fit}>${escapeXml(label)}</text>`;
}

// The classic dial leaves a 90-degree opening for its label.
const ARC_RADIUS = 62;
const ARC_LENGTH = 2 * Math.PI * ARC_RADIUS * 0.75;
const ARC_OFFSET = ARC_RADIUS * Math.SQRT1_2;
const ARC_BOTTOM = (72 + ARC_OFFSET).toFixed(2);
const ARC_PATH = `M ${(72 - ARC_OFFSET).toFixed(2)} ${ARC_BOTTOM} A ${ARC_RADIUS} ${ARC_RADIUS} 0 1 1 ${(72 + ARC_OFFSET).toFixed(2)} ${ARC_BOTTOM}`;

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
    const numSize = clamped === 100 ? 47 : 54;
    centerMarkup = `<text x="72" y="88" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${numSize}" font-weight="700" fill="${COLORS.textPrimary}">${clamped}</text>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <path d="${ARC_PATH}" fill="none" stroke="${COLORS.track}" stroke-width="${SINGLE_QUOTA_RING_WIDTH}" stroke-linecap="round"/>
  ${
    hasValue
      ? `<path d="${ARC_PATH}" fill="none" stroke="${accent}" stroke-width="${SINGLE_QUOTA_RING_WIDTH}" stroke-linecap="round" stroke-dasharray="${dashLen.toFixed(1)} 400"/>`
      : ''
  }
  ${centerMarkup}
  ${renderQuotaLabel(tag, { y: 134, color: syncing || isResetMode ? COLORS.cyan : COLORS.textSecondary })}
  ${offlineDot(online, 127, 16)}
</svg>`;

  return toDataUri(svg);
}

function renderStackedQuotaRow({ period, text, value, available }, index, reset) {
  const y = 57 + 50 * index;
  const color = quotaColor(value);
  const fill = value > 0
    ? `<rect x="16" y="${y + 6}" width="${(value * 1.12).toFixed(2)}" height="6" rx="3" fill="${color}"/>`
    : '';
  return `
  <rect x="16" y="${y + 6}" width="112" height="6" rx="3" fill="${COLORS.track}"/>${fill}
  <text x="16" y="${y}" font-family="${FONT_FAMILY}" font-size="${QUOTA_PERIOD_SIZE}" font-weight="700" fill="${value === null ? COLORS.textSecondary : color}">${period}</text>
  <text x="128" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${reset ? Math.min(24, Math.floor(125 / text.length)) : 30}" font-weight="700" fill="${available ? reset ? COLORS.cyan : COLORS.textPrimary : COLORS.textMuted}">${escapeXml(text)}</text>`;
}

// Keep three-digit values within their column and reserve a separate slot for units.
function renderQuotaNumber({ value, text, available }, { x, y, fontSize, fullWidth, unitSize }) {
  const color = available ? COLORS.textPrimary : COLORS.textSecondary;
  const fit = value === 100 ? ` textLength="${fullWidth}" lengthAdjust="spacingAndGlyphs"` : '';
  return `
  <text x="${x}" y="${y}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="700" fill="${color}"${fit}>${available ? value : escapeXml(text)}</text>
  ${available && unitSize ? `<text x="${x + 3}" y="${y}" font-family="${FONT_FAMILY}" font-size="${unitSize}" font-weight="700" fill="${color}">%</text>` : ''}`;
}

function renderLargeQuotaRow(row, index, reset) {
  const { period, text, value, available } = row;
  const panelY = reset ? 27 + 54 * index : 5 + 69 * index;
  const labelY = panelY + (reset ? 33 : 38);
  const valueY = panelY + (reset ? 37 : 49);
  const resetSize = Math.min(26, Math.floor(125 / text.length));
  const accent = reset && available ? COLORS.cyan : quotaColor(value);
  const number = reset
    ? `<text x="133" y="${valueY}" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${resetSize}" font-weight="700" fill="${available ? COLORS.textPrimary : COLORS.textSecondary}">${escapeXml(text)}</text>`
    : renderQuotaNumber(row, { x: 113, y: valueY, fontSize: value === 100 ? 40 : 49, fullWidth: 64, unitSize: 20 });
  return `
  <rect x="5" y="${panelY}" width="134" height="${reset ? 50 : 64}" rx="14" fill="#161F2D"/>
  <rect x="11" y="${labelY - 19}" width="4" height="23" rx="2" fill="${accent}"/>
  <text x="20" y="${labelY}" font-family="${FONT_FAMILY}" font-size="${QUOTA_PERIOD_SIZE}" font-weight="700" fill="${COLORS.textPrimary}">${period}</text>
  ${number}`;
}

const QUOTA_RING_RADII = [66, 56];

function renderQuotaArc(value, radius, strokeWidth = 6) {
  const color = quotaColor(value);
  const angle = Math.PI / 5;
  const dx = radius * Math.cos(angle);
  const endpointY = (72 + radius * Math.sin(angle)).toFixed(2);
  const arc = `M ${(72 - dx).toFixed(2)} ${endpointY} A ${radius} ${radius} 0 1 1 ${(72 + dx).toFixed(2)} ${endpointY}`;
  const length = 2 * radius * (Math.PI - angle);
  const fill = value > 0
    ? `<path d="${arc}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-dasharray="${(value * length / 100).toFixed(1)} 400"/>`
    : '';
  return `<path d="${arc}" fill="none" stroke="${COLORS.track}" stroke-width="${strokeWidth}" stroke-linecap="round"/>${fill}`;
}

function renderConcentricQuotaRow(row, index) {
  const { period, value } = row;
  const radius = QUOTA_RING_RADII[index];
  const y = 64 + 34 * index;
  const labelColor = value === null ? COLORS.textSecondary : quotaColor(value);
  return `
  ${renderQuotaArc(value, radius)}
  <text x="26" y="${y - 2}" font-family="${FONT_FAMILY}" font-size="${QUOTA_PERIOD_SIZE}" font-weight="700" fill="${labelColor}">${period}</text>
  ${renderQuotaNumber(row, { x: 114, y, fontSize: value === 100 ? 35 : 40, fullWidth: 56 })}`;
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
  const reset = online && showReset && Boolean(session.resetsIn || weekly.resetsIn);
  const bars = layout !== 'rings' && layout !== 'large';
  const rings = layout === 'rings' && !reset;
  const large = !bars && !rings;
  const title = reset ? (bars ? 'RESET' : `${tag} | RESET`) : tag;
  const titleY = rings ? 134 : large ? 20 : 24;
  const caption = !large || reset ? renderQuotaLabel(title, {
    x: bars ? 16 : 72,
    y: titleY,
    anchor: bars ? 'start' : 'middle',
    color: reset || syncing ? COLORS.cyan : COLORS.textSecondary,
    maxWidth: bars ? 108 : 128,
  }) : '';
  const windows = [{ ...session, period: '5H' }, { ...weekly, period: '7D' }];
  const renderRow = rings ? renderConcentricQuotaRow : large ? renderLargeQuotaRow : renderStackedQuotaRow;
  const gauges = windows.map(({ period, percent, resetsIn }, index) => {
    const value = online && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, Math.round(percent)))
      : null;
    const available = reset ? Boolean(resetsIn) : value !== null;
    const text = available ? reset ? resetsIn : `${value}%` : '--';
    return renderRow({ period, text, value, available }, index, reset);
  }).join('');

  return toDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  ${gauges}
  ${caption}
  ${offlineDot(online, 127, 16)}
</svg>`);
}

const SINGLE_QUOTA_PANEL = '<rect x="5" y="8" width="134" height="108" rx="17" fill="#161F2D"/>';

function renderStyledQuotaKey({
  tag = 'QUO',
  layout,
  percent = null,
  resetsIn = '',
  showReset = false,
  online = true,
  syncing = false,
} = {}) {
  const value = online && Number.isFinite(percent)
    ? Math.max(0, Math.min(100, Math.round(percent)))
    : null;
  const reset = value !== null && showReset && Boolean(resetsIn);
  const bars = layout === 'bars';
  const rings = layout === 'rings';
  const color = quotaColor(value);
  let indicator;

  if (rings) {
    indicator = renderQuotaArc(value, 64, SINGLE_QUOTA_RING_WIDTH);
  } else if (bars) {
    indicator = `${SINGLE_QUOTA_PANEL}
  <rect x="19" y="96" width="106" height="12" rx="6" fill="${COLORS.track}"/>`;
    if (value > 0) {
      indicator += `<rect x="19" y="96" width="${(value * 1.06).toFixed(2)}" height="12" rx="6" fill="${color}"/>`;
    }
  } else {
    indicator = `${SINGLE_QUOTA_PANEL}
  <rect x="12" y="44" width="4" height="30" rx="2" fill="${color}"/>`;
  }

  const fontSize = reset ? Math.min(34, Math.floor(166 / resetsIn.length)) : (value === 100 ? 48 : 58);
  const number = value === null ? '--' : reset
    ? escapeXml(resetsIn)
    : rings ? String(value) : `${value}<tspan font-size="24">%</tspan>`;
  const countY = bars ? 82 : 90;
  const caption = renderQuotaLabel(tag, {
    y: 134,
    color: reset || syncing ? COLORS.cyan : COLORS.textSecondary,
  });

  return toDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  ${indicator}
  ${caption}
  ${reset ? renderQuotaLabel('RESET', { y: bars ? 35 : 39, color: COLORS.cyan }) : ''}
  <text x="72" y="${countY}" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${fontSize}" font-weight="700" fill="${value === null ? COLORS.textSecondary : COLORS.textPrimary}">${number}</text>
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

function renderSessionStatusKey({ help = 0, review = 0, run = 0, hasFailed = false, online = true } = {}) {
  const groups = [
    {
      name: 'HELP',
      title: hasFailed ? 'NEEDS HELP' : 'NEEDS INPUT',
      count: help,
      color: hasFailed ? COLORS.redPulse : COLORS.amberPulse,
      panel: hasFailed ? '#341B21' : '#322611',
    },
    { name: 'REVIEW', title: 'READY TO REVIEW', count: review, color: COLORS.emerald, panel: '#132E21' },
    { name: 'RUN', title: 'RUNNING', count: run, color: COLORS.cyan, panel: '#0F2937' },
  ];
  const priority = online ? groups.find(({ count }) => count > 0) : null;
  const title = priority ? priority.title : online ? 'ALL CLEAR' : 'OFFLINE';
  const accent = priority ? priority.color : online ? COLORS.emerald : COLORS.redPulse;
  const countText = priority ? (priority.count > 99 ? '99+' : String(priority.count)) : '--';
  const mainContent = online && !priority
    ? `<path d="M 54 53 l12 12 24 -26" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<text x="72" y="65" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${countText.length > 2 ? 43 : 59}" font-weight="800" fill="${COLORS.textPrimary}">${countText}</text>`;

  const footer = [groups[0], groups[2], groups[1]].filter((group) => group !== priority).slice(-2);
  const footerCards = footer.map(({ name, color, count }, index) => {
    const x = 8 + index * 65;
    const value = online ? (count > 99 ? '99+' : String(count)) : '--';
    const active = online && count > 0;
    return `
  <rect x="${x}" y="101" width="63" height="35" rx="8" fill="#161F2D"/>
  <text x="${x + 5}" y="123" font-family="${FONT_FAMILY}" font-size="${name === 'REVIEW' ? 9 : 12}" font-weight="700" fill="${active ? color : COLORS.textSecondary}">${name}</text>
  <text x="${x + 58}" y="125" text-anchor="end" font-family="${FONT_FAMILY}" font-size="${value.length > 2 ? 14 : 21}" font-weight="700" fill="${active ? COLORS.textPrimary : COLORS.textSecondary}">${value}</text>`;
  }).join('');

  return toDataUri(`<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="20" fill="${COLORS.bg}"/>
  <rect x="8" y="8" width="128" height="88" rx="13" fill="${priority?.panel || '#161F2D'}"/>
  ${mainContent}
  <text x="72" y="84" text-anchor="middle" font-family="${FONT_FAMILY}" font-size="${title.length > 12 ? 13 : 16}" font-weight="700" fill="${accent}">${title}</text>
  ${footerCards}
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
  renderStyledQuotaKey,
  renderQuotaPaceKey,
  renderAttentionKey,
  renderSessionStatusKey,
  renderWorkingKey,
  renderIdleKey,
  renderSpotlightKey,
  renderKey,
};
