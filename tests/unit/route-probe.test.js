'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  routeHost,
  probeDownloadRoute,
  resolveRouteCandidates,
  chooseDownloadRoutes,
  ipv4InCidr,
  isCloudflareIp,
} = require('../../src/server/infrastructure/downloads/route-probe');

test('IPv4 CIDR and Cloudflare checks match the legacy ranges', () => {
  assert.equal(ipv4InCidr('104.16.1.1', '104.16.0.0/13'), true);
  assert.equal(ipv4InCidr('104.32.1.1', '104.16.0.0/13'), false);
  assert.equal(ipv4InCidr('bad', '104.16.0.0/13'), false);
  assert.equal(isCloudflareIp('104.16.1.1'), true);
  assert.equal(isCloudflareIp('8.8.8.8'), false);
});

test('routeHost extracts the host and tolerates bad URLs', () => {
  assert.equal(routeHost('https://example.com/a.zip'), 'example.com');
  assert.equal(routeHost('not a url'), '');
});

test('probeDownloadRoute rejects non-https and bad links', async () => {
  const http = await probeDownloadRoute('http://example.com/a.zip');
  assert.equal(http.ok, false);
  assert.equal(http.error, '不是 https');
  const bad = await probeDownloadRoute('not a url');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, '链接无效');
});

test('single route candidates are selected without probing', async () => {
  const candidates = await resolveRouteCandidates(['https://127.0.0.1/a.zip']);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].ip, '127.0.0.1');
  const routes = await chooseDownloadRoutes(['https://127.0.0.1/a.zip']);
  assert.equal(routes.length, 1);
  assert.equal(routes[0].single, true);
  assert.equal(routes[0].selected, true);
});
