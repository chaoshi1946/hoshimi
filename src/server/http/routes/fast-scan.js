'use strict';

const { AppError } = require('../../shared/errors');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');

async function handleFastScanRoutes({ req, res, method, pathname, fastScanService, getRoots, getAiJob }) {
  const aiJobMatch = pathname.match(/^\/api\/ai-jobs\/([^/]+)$/);
  if (method === 'GET' && aiJobMatch) {
    const jobId = decodeURIComponent(aiJobMatch[1]);
    const job = fastScanService.getAiJob(jobId) || (typeof getAiJob === 'function' ? getAiJob(jobId) : null);
    if (!job) throw new AppError('AI 补全任务不存在', 404, 'AI_JOB_NOT_FOUND');
    sendJson(res, 200, { ok: true, job });
    return true;
  }
  if (method === 'GET' && pathname === '/api/fast-scan') {
    sendJson(res, 200, { ok: true, scan: fastScanService.status() });
    return true;
  }
  if (method === 'POST' && pathname === '/api/fast-scan') {
    const body = await readBody(req);
    const roots = Array.isArray(body.roots) ? body.roots.map(String).filter(Boolean) : [];
    const mode = ['preview', 'clear', 'single', 'combined'].includes(body.mode) ? body.mode : 'preview';
    const scan = fastScanService.start({
      mode,
      path: String(body.path || '').trim(),
      roots: roots.length ? roots : ((mode === 'clear' || mode === 'combined') ? getRoots() : []),
    });
    sendJson(res, 200, { ok: true, scan });
    return true;
  }
  if (method === 'POST' && pathname === '/api/fast-scan/import') {
    const body = await readBody(req);
    const result = await fastScanService.importSelected(Array.isArray(body.ids) ? body.ids : []);
    sendJson(res, 200, { ok: true, ...result });
    return true;
  }
  if (method === 'POST' && pathname === '/api/fast-scan/cancel') {
    sendJson(res, 200, { ok: true, scan: fastScanService.cancel() });
    return true;
  }
  return false;
}

module.exports = { handleFastScanRoutes };
