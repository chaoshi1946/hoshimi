'use strict';

const path = require('node:path');
const { AppError } = require('../shared/errors');
const { isInside, isFile } = require('../shared/path-utils');
const { sendJson } = require('../infrastructure/http/response');
const { serveFile } = require('../infrastructure/http/static-file');

function createRequestHandler({
  publicDir,
  handleApi,
  originAllowed,
  appendLog,
}) {
  return async function handleRequest(req, res) {
    let pathname = '/';
    let query = new URLSearchParams();
    try {
      const parsed = new URL(req.url, 'http://127.0.0.1');
      pathname = decodeURIComponent(parsed.pathname);
      query = parsed.searchParams;
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }

    if (pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && !originAllowed(req)) {
        sendJson(res, 403, { error: 'Origin 不被允许', code: 'FORBIDDEN_ORIGIN' });
        return;
      }
      try {
        await handleApi(req, res, pathname, query);
      } catch (error) {
        const status = error instanceof AppError ? error.status : 500;
        const message =
          error instanceof AppError
            ? error.message
            : '服务器内部错误：' + (error.message || error);
        if (status >= 500) appendLog('API 错误：' + (error.stack || error.message));
        if (!res.headersSent) {
          sendJson(res, status, {
            error: message,
            code: error.code || 'INTERNAL',
            details: error.details || null,
          });
        }
      }
      return;
    }

    const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.join(publicDir, relative);
    if (!isInside(publicDir, file)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!isFile(file)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    serveFile(req, res, file, { cache: false });
  };
}

module.exports = { createRequestHandler };
