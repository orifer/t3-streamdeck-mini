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

function renderKey({ bg = '#0f172a', accent = '#38bdf8', topLabel = '', mainText = '', subText = '', progress = null }) {
  const bar =
    progress !== null
      ? `<rect x="16" y="114" width="112" height="10" rx="5" fill="#1e293b"/>
         <rect x="16" y="114" width="${Math.max(0, Math.min(100, progress)) * 1.12}" height="10" rx="5" fill="${accent}"/>`
      : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="18" fill="${bg}"/>
  <rect x="2" y="2" width="140" height="140" rx="16" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
  <text x="72" y="30" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#94a3b8">${escapeXml(topLabel)}</text>
  <text x="72" y="76" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="700" fill="#f8fafc">${escapeXml(mainText)}</text>
  <text x="72" y="102" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="500" fill="${accent}">${escapeXml(subText)}</text>
  ${bar}
</svg>`;

  return toDataUri(svg);
}

module.exports = {
  renderKey,
};
