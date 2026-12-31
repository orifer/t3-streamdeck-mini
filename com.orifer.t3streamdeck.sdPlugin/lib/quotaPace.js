const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const HISTORY_MS = 30 * MINUTE_MS;
const MIN_SAMPLE_SPAN_MS = 5 * MINUTE_MS;
const STALE_MS = 15 * MINUTE_MS;

function windowKey(account, window) {
  return JSON.stringify([account.id, window.id]);
}

function recordQuotaSamples(previous, quota) {
  const next = new Map();
  for (const account of quota.accounts || []) {
    const checkedAt = Date.parse(account.checkedAt || (!quota.cached && quota.readAt));
    for (const window of account.windows) {
      const key = windowKey(account, window);
      const samples = previous.get(key) || [];
      const last = samples.at(-1);
      const used = Math.max(0, Math.min(100, window.usedPercent ?? (100 - window.remainingPercent)));
      const resetAt = Date.parse(window.resetsAt) || null;
      if (!Number.isFinite(checkedAt) || !Number.isFinite(used) || (last && checkedAt <= last.checkedAt)) {
        next.set(key, samples);
        continue;
      }

      const newWindow = last && (last.resetAt !== resetAt || (resetAt && checkedAt >= resetAt) || used < last.used);
      const recent = newWindow ? [] : samples.filter((sample) => checkedAt - sample.checkedAt <= HISTORY_MS);
      next.set(key, [...recent, { checkedAt, used, resetAt }].slice(-60));
    }
  }
  return next;
}

function readQuotaPace(history, account, window, now) {
  if (!account || !window) return { status: 'unavailable' };
  const resetAt = Date.parse(window.resetsAt) || null;
  if (resetAt && resetAt <= now) return { status: 'stale' };

  const samples = history.get(windowKey(account, window)) || [];
  const first = samples[0];
  const last = samples.at(-1);
  if (!last || first === last) {
    return { status: last && now - last.checkedAt >= STALE_MS ? 'stale' : 'learning', resetAt };
  }
  if (now - last.checkedAt >= STALE_MS || last.resetAt !== resetAt) return { status: 'stale', resetAt };
  const elapsed = last.checkedAt - first.checkedAt;
  if (elapsed < MIN_SAMPLE_SPAN_MS) return { status: 'learning', resetAt };

  const rate = (last.used - first.used) * HOUR_MS / elapsed;
  const emptyAt = rate > 0 ? last.checkedAt + (100 - last.used) * HOUR_MS / rate : null;
  if (last.used >= 100) return { status: 'exhausted', rate, emptyAt, resetAt };
  if (!resetAt) return { status: 'no-reset', rate, emptyAt };
  return { status: emptyAt && emptyAt < resetAt ? 'fast' : 'on-track', rate, emptyAt, resetAt };
}

module.exports = { recordQuotaSamples, readQuotaPace };
