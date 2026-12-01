'use strict';

function createScanJob({ now = Date.now, log = null } = {}) {
  const job = {
    id: 'scan_' + now().toString(36),
    status: 'running',
    phase: 'discovering',
    total: 0,
    processed: 0,
    current: '',
    newCount: 0,
    updatedCount: 0,
    missingCount: 0,
    skippedCount: 0,
    aiTotal: 0,
    aiDone: 0,
    cancelled: false,
    error: null,
    logs: [],
    startedAt: now(),
    finishedAt: null,
    log(message, level = 'info') {
      this.logs.push({ t: now(), m: message, level });
      if (this.logs.length > 160) this.logs.splice(0, this.logs.length - 160);
      if (log) log(`[scan] ${message}`);
    },
  };
  return job;
}

function scanSummary(job) {
  return {
    id: job.id,
    status: job.status,
    phase: job.phase,
    total: job.total,
    processed: job.processed,
    current: job.current,
    newCount: job.newCount,
    updatedCount: job.updatedCount,
    missingCount: job.missingCount,
    skippedCount: job.skippedCount,
    aiTotal: job.aiTotal,
    aiDone: job.aiDone,
    error: job.error || null,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt || null,
    logs: job.logs.slice(-14),
  };
}

function finishCancelled(job) {
  job.status = 'cancelled';
  job.phase = 'cancelled';
  job.finishedAt = Date.now();
  job.log('扫描已取消', 'warn');
}

module.exports = { createScanJob, scanSummary, finishCancelled };
