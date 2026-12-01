'use strict';

const fs = require('node:fs');
const { DATA_DIR, COVER_DIR, LOG_DIR, TMP_DIR } = require('../../config/paths');

function ensureDirs() {
  for (const dir of [DATA_DIR, COVER_DIR, LOG_DIR, TMP_DIR]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // A later write will surface the actual error.
    }
  }
}

module.exports = { ensureDirs };
