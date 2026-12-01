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
    tags: [],
    source: 'auto',
    userEdited: { name: false, description: false, tags: false },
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
  assert.deepEqual(target.tags, ['tag', 'second']);
  assert.equal(target.ai.at, 10);
  assert.equal(target.ai.confidence, 0.8);
  assert.equal(target.aiError, null);

  const edited = game();
  edited.userEdited.name = true;
  applyAiResults(
    { games: [{ folder: 'Game', name: 'Ignored', confidence: 0.8, matched: true }] },
    [edited],
  );
  assert.equal(edited.name, 'Game');

  const low = game();
  applyAiResults(
    { games: [{ folder: 'Game', name: 'Guess', confidence: 0.2, matched: false }] },
    [low],
  );
  assert.equal(low.name, 'Game');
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
  assert.equal(target.ai.at, 5);
});
