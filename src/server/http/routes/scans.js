'use strict';

const { AppError } = require('../../shared/errors');
const { readBody } = require('../../infrastructure/http/body');
const { sendJson } = require('../../infrastructure/http/response');

async function handleScanRoutes({
  req,
  res,
  method,
  pathname,
  startScan,
  getActiveScan,
  scanSummary,
}) {
  if (method === 'POST' && pathname === '/api/scan') {
    const body = await readBody(req);
    const job = await startScan({ useAI: body.ai !== false });
    sendJson(res, 200, { ok: true, job: scanSummary(job) });
    return true;
  }

  const scanMatch = pathname.match(/^\/api\/scan\/([^/]+)$/);
  if (method === 'GET' && scanMatch) {
    const activeScan = getActiveScan();
    if (!activeScan || activeScan.id !== scanMatch[1]) {
      throw new AppError('扫描任务不存在', 404, 'SCAN_NOT_FOUND');
    }
    sendJson(res, 200, scanSummary(activeScan));
    return true;
  }

  const scanCancelMatch = pathname.match(/^\/api\/scan\/([^/]+)\/cancel$/);
  if (method === 'POST' && scanCancelMatch) {
    const activeScan = getActiveScan();
    if (activeScan && activeScan.id === scanCancelMatch[1] && activeScan.status === 'running') {
      activeScan.cancelled = true;
      activeScan.log('收到取消请求…', 'warn');
    }
    sendJson(res, 200, { ok: true });
    return true;
  }

  return false;
}

module.exports = { handleScanRoutes };
