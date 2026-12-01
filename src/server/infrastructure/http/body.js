'use strict';

const { AppError } = require('../../shared/errors');

function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new AppError('请求体过大', 413, 'PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        return resolve(JSON.parse(raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw));
      } catch {
        reject(new AppError('请求 JSON 格式错误', 400, 'BAD_JSON'));
      }
    });
    req.on('error', reject);
  });
}

module.exports = { readBody };
