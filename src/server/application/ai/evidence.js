'use strict';

function createEvidenceCollector({
  buildSearchQueries,
  vndbSearch,
  scoreVn,
  makeVndbEvidence,
  bingSearch,
}) {
  return async function collectWebEvidence(game, context) {
    const queries = buildSearchQueries(game, context);
    const vndb = [];
    for (const query of queries.slice(0, 3)) {
      const results = await vndbSearch(query);
      if (!results.length) continue;
      const scored = results
        .map((vn, index) => ({ vn, score: scoreVn(vn, query, game.folderName) + (5 - index) * 3 }))
        .sort((a, b) => b.score - a.score);
      for (const item of scored.slice(0, 2)) {
        if (!vndb.some((entry) => entry.id === item.vn.id)) {
          vndb.push(makeVndbEvidence(item.vn, item.score));
        }
      }
      if (scored[0].score >= 45) break;
    }
    vndb.sort((a, b) => b.matchScore - a.matchScore);
    const topVndb = vndb.filter((item) => item.matchScore >= 8).slice(0, 3);

    let web = [];
    if (!topVndb.length || topVndb[0].matchScore < 45) {
      const webQueries = [];
      for (const query of queries.slice(0, 2)) {
        if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(query)) webQueries.push(query + ' 游戏');
        else webQueries.push(query + ' galgame');
        webQueries.push(query);
      }
      for (const query of [...new Set(webQueries)].slice(0, 3)) {
        const results = await bingSearch(query);
        for (const item of results) {
          if (!web.some((entry) => entry.url === item.url)) web.push(item);
        }
        if (web.length >= 4) break;
      }
    }

    return { queries, vndb: topVndb, web: web.slice(0, 5) };
  };
}

module.exports = { createEvidenceCollector };
