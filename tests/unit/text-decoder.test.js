'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  decodeSmart,
  scoreDecodedText,
  stripHtml,
} = require('../../src/server/domain/text/decoder');

test('decodeSmart keeps UTF-8 and UTF-16 BOM behavior', () => {
  assert.equal(decodeSmart(Buffer.from('星见 Galgame', 'utf8')), '星见 Galgame');
  const utf16 = Buffer.concat([
    Buffer.from([0xff, 0xfe]),
    Buffer.from('星见', 'utf16le'),
  ]);
  assert.equal(decodeSmart(utf16), '星见');
});

test('scoreDecodedText favors Japanese kana when hinted', () => {
  const japanese = 'サクラノ詩';
  const mojibake = '�����';
  assert.ok(scoreDecodedText(japanese, 'サクラ') > scoreDecodedText(mojibake, 'サクラ'));
});

test('stripHtml preserves readable text and line breaks', () => {
  const html = '<h1>标题</h1><p>第一段</p><script>alert(1)</script><p>第二段</p>';
  assert.equal(stripHtml(html), '标题\n 第一段\n 第二段');
});
