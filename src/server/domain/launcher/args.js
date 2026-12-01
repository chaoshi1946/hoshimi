'use strict';

function splitArgs(input) {
  const text = String(input || '').trim();
  if (!text) return [];
  const output = [];
  const expression = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match;
  while ((match = expression.exec(text))) {
    output.push(match[1] ?? match[2] ?? match[3]);
  }
  return output.slice(0, 20);
}

module.exports = { splitArgs };
