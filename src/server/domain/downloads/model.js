'use strict';

function currentDownloadLink(task) {
  return task.links && task.links[task.currentIndex] ? task.links[task.currentIndex] : null;
}

function taskLog(task, message, { now = Date.now } = {}) {
  if (!message) return;
  task.logs.push({ t: now(), m: String(message).slice(0, 300) });
  if (task.logs.length > 80) task.logs.splice(0, task.logs.length - 80);
  task.updatedAt = now();
}

function updateDownloadAggregate(task) {
  const links = task.links || [];
  const current = currentDownloadLink(task);
  const completed = links.filter((link) => link.status === 'done').length;
  const fraction =
    completed + (current && current.status !== 'done' ? (Number(current.progress) || 0) / 100 : 0);
  task.progress = links.length ? Math.min(100, (fraction / links.length) * 100) : 0;
  if (task.status === 'done' || task.status === 'extracting' || task.status === 'processing') {
    task.progress = 100;
  }
  task.got = links.reduce((sum, link) => sum + (Number(link.got) || 0), 0);
  task.size = links.reduce((sum, link) => sum + (Number(link.size) || 0), 0);
  task.speed = current ? Number(current.speed) || 0 : 0;
  task.eta = current ? Number(current.eta) || 0 : 0;
  const last = current || links[Math.min(task.currentIndex, links.length - 1)] || null;
  task.node = last?.node || '';
  task.colo = last?.colo || '';
  task.threads = last?.threads || 0;
  task.filename = current?.filename || links[0]?.filename || task.filename || '';
  task.url = current?.url || links[0]?.url || task.url || '';
}

module.exports = { currentDownloadLink, taskLog, updateDownloadAggregate };
