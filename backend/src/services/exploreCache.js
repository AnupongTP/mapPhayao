// Bounded cache for outside data sources: single flight, failure pause and last good value.
function createSourceCache({
  ttlMs,
  staleMs = 72 * 60 * 60 * 1000,
  failureTtlMs = 5 * 60 * 1000,
  maxEntries = 200,
  now = Date.now,
}) {
  const entries = new Map();

  function remember(key, entry) {
    entries.delete(key);
    while (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
    entries.set(key, entry);
  }

  function lastGoodOrThrow(entry) {
    if (entry.hasValue && now() - entry.storedAt < staleMs) return entry.value;
    throw entry.error;
  }

  async function load(entry, loader) {
    try {
      entry.value = await Promise.resolve().then(loader);
      entry.hasValue = true;
      entry.storedAt = now();
      entry.error = null;
      return entry.value;
    } catch (error) {
      entry.error = error;
      entry.failedAt = now();
      return lastGoodOrThrow(entry);
    } finally {
      entry.pending = null;
    }
  }

  async function get(key, loader) {
    const entry = entries.get(key) || { hasValue: false, error: null, pending: null };
    remember(key, entry);
    if (entry.pending) return entry.pending;
    if (entry.error && now() - entry.failedAt < failureTtlMs) return lastGoodOrThrow(entry);
    if (!entry.error && entry.hasValue && now() - entry.storedAt < ttlMs) return entry.value;
    entry.pending = load(entry, loader);
    return entry.pending;
  }

  return { get };
}

module.exports = { createSourceCache };
