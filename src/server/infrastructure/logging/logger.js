'use strict';

const fs = require('node:fs');
const { APP_LOG } = require('../../config/paths');

function appendLog(line) {
  const time = new Date().toISOString();
  const text = `[${time}] ${line}\n`;
  try {
    fs.appendFileSync(APP_LOG, text, 'utf8');
  } catch {
    // Logging must never break the request path.
  }
  if (!process.env.HOSHIMI_QUIET) process.stdout.write(text);
}

module.exports = { appendLog };
