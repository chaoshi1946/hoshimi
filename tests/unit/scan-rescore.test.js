'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  collectDetectedCandidates,
  rescoreDetectedUnits,
} = require('../../src/server/application/scan/rescore-units');

test('collectDetectedCandidates flattens candidates with folder paths', () => {
  const detected = [
    {
      folderPath: 'C:\\Games\\A',
      candidates: [{ path: 'game.exe', name: 'game.exe' }],
    },
    {
      folderPath: 'C:\\Games\\B',
      candidates: [{ path: 'other.exe', name: 'other.exe' }],
    },
  ];
  const candidates = collectDetectedCandidates(detected);
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].folderPath, 'C:\\Games\\A');
  assert.equal(candidates[1].folderPath, 'C:\\Games\\B');
});

test('rescoreDetectedUnits applies version metadata and caps candidates', () => {
  const detected = [
    {
      folderPath: 'C:\\Games\\A',
      folderName: 'Game',
      readmeText: '',
      candidates: Array.from({ length: 30 }, (_, index) => ({
        path: `tool${index}.exe`,
        name: `tool${index}.exe`,
        ext: '.exe',
        depth: 1,
        size: 1000,
      })),
    },
  ];
  const allCandidates = detected[0].candidates.map((candidate) => ({
    ...candidate,
    folderPath: 'C:\\Games\\A',
    fileDescription: '',
    productName: '',
  }));
  rescoreDetectedUnits(detected, allCandidates);
  assert.equal(detected[0].candidates.length, 24);
  assert.equal(typeof detected[0].lowConfidence, 'boolean');
});

test('rescoreDetectedUnits promotes a Chinese version from metadata', () => {
  const detected = [
    {
      folderPath: 'C:\\Games\\A',
      folderName: 'Sakura',
      readmeText: '',
      candidates: [
        { path: 'english.exe', name: 'english.exe', ext: '.exe', depth: 0, size: 8 * 1024 * 1024 },
        { path: 'japanese.exe', name: 'japanese.exe', ext: '.exe', depth: 0, size: 8 * 1024 * 1024 },
      ],
    },
  ];
  const allCandidates = [
    { ...detected[0].candidates[0], folderPath: 'C:\\Games\\A', fileDescription: '', productName: '' },
    {
      ...detected[0].candidates[1],
      folderPath: 'C:\\Games\\A',
      fileDescription: '汉化版 Sakura',
      productName: '',
    },
  ];
  rescoreDetectedUnits(detected, allCandidates);
  assert.equal(detected[0].candidates[0].name, 'japanese.exe');
  assert.ok(detected[0].candidates[0].reasons.includes('中文版本信息'));
});
