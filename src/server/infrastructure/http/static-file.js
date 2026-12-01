'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isFile } = require('../../shared/path-utils');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function serveFile(req, res, filePath, { cache = false, mime = null } = {}) {
  if (!isFile(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const extension = path.extname(filePath).toLowerCase();
  const type = mime || MIME[extension] || 'application/octet-stream';
  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    // A race can remove the file after the existence check.
  }
  const etag = stat
    ? `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`
    : '';
  const headers = {
    'Content-Type': type,
    'Content-Length': stat ? stat.size : 0,
    'X-Content-Type-Options': 'nosniff',
  };
  if (etag) headers.ETag = etag;
  if (stat) headers['Last-Modified'] = stat.mtime.toUTCString();
  headers['Cache-Control'] = cache ? 'public, max-age=3600' : 'no-cache';
  if (etag && req.headers['if-none-match'] === etag) {
    delete headers['Content-Length'];
    res.writeHead(304, headers);
    res.end();
    return;
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

module.exports = { serveFile, MIME };
