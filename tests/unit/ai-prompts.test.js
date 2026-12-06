'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  parseAiJson,
  shortenDisplayName,
  applyAiResults,
  applyVndbFallback,
} = require('../../src/server/application/ai/ai-prompts');

function game(overrides = {}) {
  return {
    folderName: 'Game',
    name: 'Game',
    description: '',
    originalTitle: '',
    releaseYear: null,
    tags: [],
    source: 'auto',
    userEdited: { name: false, description: false, tags: false, releaseYear: false },
    ai: null,
    aiError: 'old',
    ...overrides,
  };
}

test('parseAiJson accepts plain, fenced, object, and array payloads', () => {
  assert.deepEqual(parseAiJson('{"games":[]}'), { games: [] });
  assert.deepEqual(parseAiJson('```json\n{"games":[]}\n```'), { games: [] });
  assert.deepEqual(parseAiJson('prefix {"name":"A"} suffix'), { name: 'A' });
  assert.deepEqual(parseAiJson('[{"name":"A"}]'), [{ name: 'A' }]);
  assert.throws(() => parseAiJson('nope'), (error) => error.code === 'AI_BAD_JSON');
});

test('shortenDisplayName removes long subtitles but keeps franchise prefixes', () => {
  assert.equal(
    shortenDisplayName('圣女不死心 ～不受欢迎形单影只的死灵法师转生成为圣女，努力结交新的朋友～'),
    '圣女不死心',
  );
  assert.equal(shortenDisplayName('9-nine- ARTEISIA ~something~'), '9-nine- ARTEISIA ~something~');
  assert.equal(shortenDisplayName('Short'), 'Short');
});

test('applyAiResults respects user edits, low confidence, and sources', () => {
  const target = game();
  const applied = applyAiResults(
    {
      games: [
        {
          folder: 'Game',
          name: 'New Name',
          description: 'Description',
          releaseYear: 2019,
          ageRating: 'R18',
          textLength: 120.5,
          playTimeNormal: 8,
          playTimeSlow: 20,
          companies: ['AliceSoft', 'AliceSoft', 'Eushully'],
          tags: ['tag', 'tag', 'second'],
          confidence: 0.8,
          matched: true,
          evidence: ['VNDB v1 · Title', 'Web · Site'],
        },
      ],
    },
    [target],
    [],
    { now: () => 10 },
  );
  assert.equal(applied, 1);
  assert.equal(target.name, 'New Name');
  assert.equal(target.description, 'Description');
  assert.equal(target.releaseYear, 2019);
  assert.equal(target.ageRating, 'R18');
  assert.equal(target.textLength, 120.5);
  assert.equal(target.playTimeNormal, 8);
  assert.equal(target.playTimeSlow, 20);
  assert.deepEqual(target.companies, ['AliceSoft']);
  assert.deepEqual(target.tags, ['tag', 'second']);
  assert.equal(target.ai.at, 10);
  assert.equal(target.ai.confidence, 0.8);
  assert.equal(target.aiError, null);

  const edited = game();
  edited.userEdited.name = true;
  edited.userEdited.releaseYear = true;
  edited.releaseYear = 2018;
  applyAiResults(
    {
      games: [{
        folder: 'Game',
        name: 'Ignored',
        releaseYear: 2020,
        confidence: 0.8,
        matched: true,
      }],
    },
    [edited],
  );
  assert.equal(edited.name, 'Game');
  assert.equal(edited.releaseYear, 2018);

  const low = game();
  applyAiResults(
    { games: [{ folder: 'Game', name: 'Guess', confidence: 0.2, matched: false }] },
    [low],
  );
  assert.equal(low.name, 'Game');
});

test('applyAiResults can fill only reference fields', () => {
  const target = game();
  applyAiResults(
    { games: [{ folder: 'Game', textLength: 30, playTimeNormal: 5, playTimeSlow: 15, confidence: 0.8, matched: true }] },
    [target],
  );
  assert.equal(target.textLength, 30);
  assert.equal(target.playTimeNormal, 5);
  assert.equal(target.playTimeSlow, 15);
  assert.equal(target.name, 'Game');
});
test('applyAiResults fillMissing only fills empty fields', () => {
  const target = game({
    name: 'Existing Name',
    description: 'Existing description',
    originalTitle: 'Existing original',
    releaseYear: 2018,
    ageRating: '全年龄',
    textLength: 50,
    playTimeNormal: 4,
    playTimeSlow: 12,
    tags: ['existing'],
    companies: [],
  });
  target.userEdited = { name: true, description: true, tags: true, releaseYear: true, companies: true };
  applyAiResults(
    {
      games: [{
        folder: 'Game',
        name: 'New Name',
        description: 'New description',
        originalTitle: 'New original',
        releaseYear: 2024,
        ageRating: 'R18',
        textLength: 200,
        playTimeNormal: 10,
        playTimeSlow: 30,
        tags: ['new'],
        companies: ['新会社'],
        confidence: 0.9,
        matched: true,
      }],
    },
    [target],
    [],
    { fillMissing: true, now: () => 10 },
  );
  assert.equal(target.name, 'Existing Name');
  assert.equal(target.description, 'Existing description');
  assert.equal(target.originalTitle, 'Existing original');
  assert.equal(target.releaseYear, 2018);
  assert.equal(target.ageRating, '全年龄');
  assert.equal(target.textLength, 50);
  assert.equal(target.playTimeNormal, 4);
  assert.equal(target.playTimeSlow, 12);
  assert.deepEqual(target.tags, ['existing']);
  assert.deepEqual(target.companies, ['新会社']);
});

test('applyVndbFallback uses a high scoring VNDB entry', () => {
  const target = game({ name: 'Game_ver1.0' });
  const changed = applyVndbFallback(
    target,
    {
      vndb: [
        {
          matchScore: 40,
          chineseTitle: '中文名',
          alttitle: '日本語名',
          title: 'Romaji',
          released: '2019-07-26',
        },
      ],
    },
    ['VNDB v1'],
    false,
    { now: () => 5, normalizeText: () => '' },
  );
  assert.equal(changed, true);
  assert.equal(target.name, '中文名');
  assert.equal(target.originalTitle, '日本語名');
  assert.equal(target.releaseYear, 2019);
  assert.equal(target.ai.at, 5);
});
