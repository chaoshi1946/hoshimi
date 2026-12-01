'use strict';

const { AppError } = require('../../shared/errors');

function deleteGame(games, gameId, { running = false } = {}) {
  if (running) {
    throw new AppError('游戏正在运行，暂时不能移除', 409, 'GAME_RUNNING');
  }
  return games.filter((game) => game.id !== gameId);
}

module.exports = { deleteGame };
