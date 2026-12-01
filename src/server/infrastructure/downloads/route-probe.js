'use strict';

const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const dns = require('node:dns');

function routeHost(url) {
  try {
    return new URL(String(url || '')).host;
  } catch {
    return '';
  }
}

function probeDownloadRoute(url, ip = '', depth = 0, options = {}) {
  return new Promise((resolve) => {
    const host = routeHost(url);
    const maxBytes = Number(options.maxBytes) || 65536;
    const sampleTimeout = Number(options.timeout) || 3500;
    const base = { url, host, ip };
    if (depth > 3) {
      return resolve({ ...base, ok: false, status: 0, latency: 0, speed: 0, bytes: 0, error: '重定向过多' });
    }
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return resolve({ ...base, ok: false, status: 0, latency: 0, speed: 0, bytes: 0, error: '链接无效' });
    }
    if (parsed.protocol !== 'https:') {
      return resolve({ ...base, ok: false, status: 0, latency: 0, speed: 0, bytes: 0, error: '不是 https' });
    }
    let request = null;
    let timer = null;
    let settled = false;
    let headersAt = 0;
    let firstByteAt = 0;
    let bytes = 0;
    let status = 0;
    const started = Date.now();
    const finish = (extra) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        request?.destroy();
      } catch {
        // Ignore a socket that is already closed.
      }
      const stopped = Date.now();
      const latency = headersAt ? headersAt - started : 0;
      const transfer = firstByteAt ? Math.max(1, stopped - firstByteAt) : 0;
      const speed = transfer ? Math.round(bytes / (transfer / 1000)) : 0;
      resolve({
        ...base,
        ok: bytes > 0 && status >= 200 && status < 300,
        status,
        latency,
        speed,
        bytes,
        ...extra,
      });
    };
    try {
      const requestOptions = {
        protocol: 'https:',
        hostname: ip || parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: 'GET',
        headers: {
          Host: parsed.host,
          'User-Agent': 'Hoshimi/1.0 route-probe',
          Accept: '*/*',
          'Accept-Encoding': 'identity',
          Range: 'bytes=0-' + Math.max(0, maxBytes - 1),
          Connection: 'close',
        },
        timeout: sampleTimeout + 1500,
      };
      if (ip) requestOptions.servername = parsed.hostname;
      request = https.request(requestOptions, (res) => {
        status = Number(res.statusCode) || 0;
        headersAt = Date.now();
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && depth < 3) {
          const next = new URL(res.headers.location, url).href;
          res.resume();
          settled = true;
          clearTimeout(timer);
          try {
            request.destroy();
          } catch {
            // Ignore.
          }
          const nextHost = routeHost(next);
          probeDownloadRoute(next, nextHost === host ? ip : '', depth + 1, options).then(resolve);
          return;
        }
        if (status >= 400 || status < 200) {
          res.resume();
          finish({ error: 'HTTP ' + status });
          return;
        }
        res.on('data', (chunk) => {
          if (settled) return;
          if (!firstByteAt) firstByteAt = Date.now();
          bytes += chunk.length;
          if (bytes >= maxBytes) finish();
        });
        res.on('end', () => finish());
        res.on('error', (error) => finish({ error: error.message }));
      });
      request.on('timeout', () => finish({ error: bytes ? '' : '测速超时' }));
      request.on('error', (error) => finish({ error: error.message }));
      timer = setTimeout(() => finish({ error: bytes ? '' : '测速超时' }), sampleTimeout);
      request.end();
    } catch (error) {
      finish({ error: error.message });
    }
  });
}

const CLOUDFLARE_RANGES = [
  '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '104.16.0.0/13', '104.24.0.0/14', '108.162.192.0/18',
  '131.0.72.0/22', '141.101.64.0/18', '162.158.0.0/15',
  '172.64.0.0/13', '173.245.48.0/20', '188.114.96.0/20',
  '190.93.240.0/20', '197.234.240.0/22', '198.41.128.0/17',
];

const CLOUDFLARE_ANYCAST_IPS = [
  '104.16.0.1', '104.17.0.1', '104.18.0.1', '104.19.0.1',
  '104.20.0.1', '104.21.0.1', '104.22.0.1', '104.23.0.1',
  '104.24.0.1', '104.25.0.1', '104.26.0.1', '104.27.0.1',
  '104.28.0.1', '104.29.0.1', '104.30.0.1', '104.31.0.1',
  '172.64.0.1', '172.65.0.1', '172.66.0.1', '172.67.0.1',
  '162.158.0.1', '162.159.0.1', '188.114.96.1', '188.114.97.1',
  '198.41.128.1', '173.245.48.1', '141.101.64.1',
  '104.27.200.69', '104.16.123.96', '104.20.200.69',
  '172.67.200.69', '104.24.200.69', '104.18.200.69',
];

function ipv4ToInt(value) {
  const parts = String(value || '').split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function ipv4InCidr(ip, cidr) {
  const [base, bitsText] = String(cidr).split('/');
  const value = ipv4ToInt(ip);
  const baseValue = ipv4ToInt(base);
  const bits = Number(bitsText);
  if (value === null || baseValue === null || !Number.isInteger(bits)) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (value & mask) === (baseValue & mask);
}

function isCloudflareIp(ip) {
  return CLOUDFLARE_RANGES.some((range) => ipv4InCidr(ip, range));
}

async function resolveRouteCandidates(urls) {
  const unique = [...new Set((urls || []).map((value) => String(value || '').trim()).filter(Boolean))];
  const candidates = [];
  for (const url of unique) {
    const host = routeHost(url);
    let ips = [];
    try {
      const looked = await dns.promises.lookup(host, { all: true, family: 4 });
      ips = looked.map((item) => item.address);
    } catch {
      // Fall through to resolve4.
    }
    if (!ips.length) {
      try {
        ips = await dns.promises.resolve4(host);
      } catch {
        // Leave the host without pinned IPs.
      }
    }
    ips = [...new Set(ips)];
    if (ips.some(isCloudflareIp)) {
      for (const ip of CLOUDFLARE_ANYCAST_IPS) {
        if (!ips.includes(ip)) ips.push(ip);
      }
    }
    ips = ips.slice(0, 48);
    if (ips.length) {
      for (const ip of ips) candidates.push({ url, host, ip });
    } else {
      candidates.push({ url, host, ip: '' });
    }
  }
  const seen = new Set();
  return candidates.filter((candidate) => {
    const key = candidate.url + '|' + candidate.ip;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function chooseDownloadRoutes(urls) {
  const candidates = await resolveRouteCandidates(urls);
  if (candidates.length <= 1) {
    const candidate = candidates[0] || { url: '', host: '', ip: '' };
    return [{ ...candidate, ok: true, status: 0, latency: 0, speed: 0, bytes: 0, selected: true, single: true }];
  }
  const quickRoutes = await Promise.all(
    candidates.map((candidate) =>
      probeDownloadRoute(candidate.url, candidate.ip, 0, { maxBytes: 65536, timeout: 3000 }),
    ),
  );
  const quickRanked = quickRoutes
    .filter((route) => route.ok)
    .sort((a, b) => b.speed - a.speed || a.latency - b.latency);
  const finalists = quickRanked.slice(0, 6);
  const sustainedRoutes = await Promise.all(
    finalists.map((route) =>
      probeDownloadRoute(route.url, route.ip, 0, { maxBytes: 2 * 1024 * 1024, timeout: 4500 }),
    ),
  );
  const sustainedByKey = new Map();
  for (const route of sustainedRoutes) {
    if (route.ok) sustainedByKey.set(route.url + '|' + (route.ip || ''), route);
  }
  const routes = quickRoutes.map((route) => {
    const sustained = sustainedByKey.get(route.url + '|' + (route.ip || ''));
    return sustained
      ? {
          ...route,
          speed: sustained.speed,
          latency: sustained.latency,
          bytes: sustained.bytes,
          sustained: true,
          quickSpeed: route.speed,
        }
      : route;
  });
  const tested = routes
    .filter((route) => route.ok && route.sustained)
    .sort((a, b) => b.speed - a.speed || a.latency - b.latency);
  const winner = tested[0] || quickRanked[0] || null;
  return routes.map((route) => ({
    ...route,
    selected: !!winner && route.url === winner.url && (route.ip || '') === (winner.ip || ''),
  }));
}

function startPinnedProxy(pinnedHost, pinnedIp) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('CONNECT only');
    });
    server.on('connect', (req, clientSocket, head) => {
      const target = String(req.url || '');
      const split = target.lastIndexOf(':');
      const targetHost = split > 0 ? target.slice(0, split) : target;
      const targetPort = split > 0 ? Number(target.slice(split + 1)) || 443 : 443;
      const connectHost = targetHost === pinnedHost ? pinnedIp : targetHost;
      const upstream = net.connect({ host: connectHost, port: targetPort }, () => {
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head && head.length) upstream.write(head);
        upstream.pipe(clientSocket);
        clientSocket.pipe(upstream);
      });
      upstream.on('error', () => {
        try {
          clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n');
        } catch {
          // Ignore.
        }
      });
      clientSocket.on('error', () => {
        try {
          upstream.destroy();
        } catch {
          // Ignore.
        }
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function closeRouteProxy(runtime) {
  if (!runtime?.proxyServer) return;
  try {
    runtime.proxyServer.close();
  } catch {
    // Ignore an already closed server.
  }
  runtime.proxyServer = null;
}

module.exports = {
  routeHost,
  probeDownloadRoute,
  resolveRouteCandidates,
  chooseDownloadRoutes,
  startPinnedProxy,
  closeRouteProxy,
  ipv4InCidr,
  isCloudflareIp,
};
