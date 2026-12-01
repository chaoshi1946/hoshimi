'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deleteGame } = require('../../src/server/application/game/delete-game');

const games = [
  { id: 'g1', name: 'One' },
  { id: 'g2', name: 'Two' },
];

test('deleteGame removes only the requested game', () => {
  const result = deleteGame(games, 'g1');
  assert.deepEqual(result.map((game) => game.id), ['g2']);
  assert.equal(games.length, 2);
});

test('deleteGame refuses a running game', () => {
  assert.throws(
    () => deleteGame(games, 'g1', { running: true }),
    (error) => error.code === 'GAME_RUNNING' && error.status === 409,
  );
});

test('deleteGame is a no-op for an unknown id', () => {
  const result = deleteGame(games, 'missing');
  assert.equal(result.length, 2);
});
