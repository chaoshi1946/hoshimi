'use strict';

async function detectScanEntries(
  entries,
  {
    detectUnits,
    concurrency = 5,
    isCancelled = () => false,
    onCurrent = () => {},
    onUnits = () => {},
    onSkipped = () => {},
    onError = () => {},
    onProcessed = () => {},
  },
) {
  const detected = [];
  let cursor = 0;
  const workerCount = Math.min(concurrency, Math.max(1, entries.length));

  const workers = Array.from({ length: workerCount }, async () => {
    while (true) {
      if (isCancelled()) return;
      const index = cursor++;
      if (index >= entries.length) return;
      const entry = entries[index];
      onCurrent(entry.name);
      try {
        const units = await detectUnits(entry.folderPath);
        if (!units.length) {
          onSkipped(entry);
        } else {
          for (const unit of units) detected.push(unit);
          onUnits(units, entry);
        }
      } catch (error) {
        onError(entry, error);
      } finally {
        onProcessed(entry);
      }
    }
  });

  await Promise.all(workers);
  return detected;
}

module.exports = { detectScanEntries };
