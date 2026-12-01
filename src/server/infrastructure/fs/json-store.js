'use strict';

const fs = require('node:fs');

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function readJsonSync(file, fallback) {
  try {
    return JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, value) {
  const text = JSON.stringify(value, null, 2);
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, text, 'utf8');
  try {
    fs.renameSync(temporary, file);
  } catch {
    try {
      fs.copyFileSync(temporary, file);
    } finally {
      try {
        fs.unlinkSync(temporary);
      } catch {
        // Best effort cleanup.
      }
    }
  }
}

module.exports = { stripBom, readJsonSync, writeJsonAtomic };
