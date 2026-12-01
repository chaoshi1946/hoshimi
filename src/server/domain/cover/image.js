'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');

function coverHashBuffer(buffer) {
  return crypto.createHash('sha1').update(buffer).digest('hex');
}

function coverHashFile(file) {
  try {
    return coverHashBuffer(fs.readFileSync(file));
  } catch {
    return '';
  }
}

function imageDimensions(buffer) {
  if (!buffer || buffer.length < 16) return null;
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { w: buffer.readUInt32BE(16), h: buffer.readUInt32BE(20), ext: '.png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let index = 2;
    while (index + 9 < buffer.length) {
      if (buffer[index] !== 0xff) {
        index++;
        continue;
      }
      const marker = buffer[index + 1];
      if (marker === 0xff) {
        index++;
        continue;
      }
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        index += 2;
        continue;
      }
      const length = buffer.readUInt16BE(index + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { h: buffer.readUInt16BE(index + 5), w: buffer.readUInt16BE(index + 7), ext: '.jpg' };
      }
      index += 2 + length;
    }
  }
  if (
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    if (buffer.slice(12, 16).toString('ascii') === 'VP8X' && buffer.length >= 30) {
      return { w: 1 + buffer.readUIntLE(24, 3), h: 1 + buffer.readUIntLE(27, 3), ext: '.webp' };
    }
  }
  if (buffer.slice(0, 3).toString('ascii') === 'GIF') {
    return { w: buffer.readUInt16LE(6), h: buffer.readUInt16LE(8), ext: '.gif' };
  }
  return null;
}

module.exports = { coverHashBuffer, coverHashFile, imageDimensions };
