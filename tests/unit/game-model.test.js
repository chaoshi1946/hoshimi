'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeGame } = require('../../src/server/domain/game/model');
const {
  coverHashBuffer,
  imageDimensions,
} = require('../../src/server/domain/cover/image');

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nGQAAAAASUVORK5CYII=',
  'base64',
);

test('normalizeGame fills legacy defaults', () => {
  const game = normalizeGame({
    id: 'g_test',
    folderPath: 'D:\\Games\\Test',
    folderName: 'Test_ver1.2',
  });
  assert.equal(game.name, 'Test');
  assert.equal(game.entry, null);
  assert.deepEqual(game.tags, []);
  assert.equal(game.favorite, false);
  assert.deepEqual(game.userEdited, {
    name: false,
    description: false,
    tags: false,
    entry: false,
  });
  assert.equal(game.coverPath, null);
  assert.equal(game.accent.length, 2);
});

test('normalizeGame preserves custom flags and limits tags', () => {
  const game = normalizeGame({
    id: 'g_test',
    folderPath: 'D:\\Games\\Test',
    folderName: 'Test',
    name: 'Custom',
    tags: Array.from({ length: 20 }, (_, index) => `tag${index}`),
    userEdited: { name: true, entry: true },
  });
  assert.equal(game.name, 'Custom');
  assert.equal(game.tags.length, 12);
  assert.equal(game.userEdited.name, true);
  assert.equal(game.userEdited.entry, true);
  assert.equal(game.userEdited.description, false);
});

test('imageDimensions reads PNG size and hashes stable buffers', () => {
  assert.deepEqual(imageDimensions(png), { w: 1, h: 1, ext: '.png' });
  assert.equal(coverHashBuffer(png), coverHashBuffer(Buffer.from(png)));
  assert.equal(coverHashBuffer(png).length, 40);
  assert.equal(imageDimensions(Buffer.from('not an image')), null);
});
