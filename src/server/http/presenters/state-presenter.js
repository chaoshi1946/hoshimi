'use strict';

function presentState(
  {
    appName,
    appVersion,
    games,
    collections,
    settings,
    activeScan = null,
  },
  { now = Date.now } = {},
) {
  const list = games.slice().sort((a, b) => b.createdAt - a.createdAt);
  const totalSeconds = list.reduce((sum, game) => sum + (game.playSeconds || 0), 0);
  return {
    app: { name: appName, version: appVersion },
    games: list,
    collections,
    settings,
    stats: {
      total: list.length,
      favorites: list.filter((game) => game.favorite).length,
      playSeconds: totalSeconds,
      missing: list.filter((game) => !game.folderExists || !game.entryExists).length,
      running: list.filter((game) => game.running).length,
    },
    activeScan,
    now: now(),
  };
}

module.exports = { presentState };
