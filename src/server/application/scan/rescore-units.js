'use strict';

const {
  readmeHints,
  scoreCandidate,
  UTILITY_RE,
  HELPER_RE,
} = require('../../domain/game/entry-scoring');
const { naturalCompare } = require('../../shared/path-utils');

function collectDetectedCandidates(detected) {
  const candidates = [];
  for (const info of detected) {
    for (const candidate of info.candidates) {
      candidates.push({ ...candidate, folderPath: info.folderPath });
    }
  }
  return candidates;
}

function rescoreDetectedUnits(detected, allCandidates) {
  for (const info of detected) {
    const hints = readmeHints(info.readmeText);
    const scored = info.candidates.map((candidate) => {
      const withMeta = allCandidates.find(
        (item) => item.folderPath === info.folderPath && item.path === candidate.path,
      );
      return scoreCandidate({ ...candidate, ...(withMeta || {}) }, info.folderName, hints);
    });
    const usable = scored.filter(
      (candidate) =>
        !UTILITY_RE.test(candidate.name.toLowerCase()) &&
        !HELPER_RE.test(candidate.name.toLowerCase()) &&
        candidate.score > -100,
    );
    const pool = usable.length ? usable : scored;
    pool.sort((a, b) => b.score - a.score || naturalCompare(b.path, a.path));
    info.candidates = pool.slice(0, 24);
    info.lowConfidence =
      !usable.length || info.candidates.length === 0 || info.candidates[0].score < 10;
  }
  return detected;
}

module.exports = { collectDetectedCandidates, rescoreDetectedUnits };
