'use strict';

function decodeSmart(buffer, hint = '') {
  if (!buffer || buffer.length === 0) return '';
  if (buffer[0] === 0xff && buffer[1] === 0xfe) {
    try {
      return new TextDecoder('utf-16le').decode(buffer);
    } catch {
      // Fall through to other encodings.
    }
  }
  if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(buffer);
    } catch {
      // Fall through to other encodings.
    }
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    // Not UTF-8.
  }

  const candidates = [];
  for (const encoding of ['gb18030', 'shift_jis', 'big5']) {
    try {
      const text = new TextDecoder(encoding).decode(buffer);
      candidates.push({ encoding, text, score: scoreDecodedText(text, hint) });
    } catch {
      // Encoding unsupported.
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] ? candidates[0].text : buffer.toString('utf8');
}

function scoreDecodedText(text, hint) {
  const fullKana = (text.match(/[\u3040-\u30ff]/g) || []).length;
  const halfKana = (text.match(/[\uff61-\uff9f]/g) || []).length;
  const cjk = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const replacement = (text.match(/\ufffd/g) || []).length;
  const controls = (text.match(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g) || []).length;
  let score = fullKana * 3 + Math.min(cjk, 800) * 0.4 - halfKana * 5 - replacement * 20 - controls * 20;
  if (/[\u3040-\u30ff]/.test(hint)) score += 30;
  if (/[\u4e00-\u9fff]/.test(hint)) score += 12;
  return score;
}

function stripHtml(text) {
  return String(text)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

module.exports = { decodeSmart, scoreDecodedText, stripHtml };
