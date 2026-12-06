/**
 * StockKeeper server (zero dependencies, Node >= 18).
 *
 * Does two jobs:
 *   1. Serves the static front-end in ./public
 *   2. Proxies /api/products[/id] to the third-party API (DummyJSON).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_BASE = (process.env.API_BASE_URL || 'https://dummyjson.com/products').replace(/\/+$/, '');
const PUBLIC = path.join(__dirname, 'public');
let useMock = process.env.USE_MOCK === '1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
};

// Fallback demo data used only if your internet is disconnected
const SEED = [
  [1, 'Wireless Mouse', 'Electronics', 19.99, 42],
  [2, 'Mechanical Keyboard', 'Electronics', 69.5, 4],
  [3, 'USB-C Cable 1m', 'Accessories', 7.25, 120],
  [4, '27" Monitor', 'Electronics', 189, 12],
  [5, 'Notebook A5', 'Stationery', 2.8, 300],
  [6, 'Gel Pens (12 pack)', 'Stationery', 5.4, 5],
  [7, 'Desk Lamp', 'Home Office', 24.9, 18],
  [8, 'Office Chair', 'Furniture', 129, 3],
  [9, 'Laptop Stand', 'Accessories', 29.95, 27],
  [10, 'Webcam 1080p', 'Electronics', 39, 0],
  [11, 'Water Bottle', 'Home Office', 11.5, 64],
  [12, 'Sticky Notes', 'Stationery', 1.99, 210],
].map(([id, title, category, price, stock]) => ({ id, title, category, price, stock }));

const send = (res, status, obj, src) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'X-Data-Source': src });
  res.end(JSON.stringify(obj));
};

function mock(res, method, rest, rawBody) {
  let body = {};
  try { body = JSON.parse(rawBody || '{}'); } catch {}
  const id = rest.slice(1);
  const found = SEED.find((p) => String(p.id) === id);
  if (method === 'GET' && !id) return send(res, 200, { products: SEED, total: SEED.length }, 'mock');
  if (method === 'GET') return found ? send(res, 200, found, 'mock') : send(res, 404, { message: 'Not found' }, 'mock');
  if (method === 'POST') return send(res, 201, { id: SEED.length + 1, ...body }, 'mock');
  if (!found) return send(res, 404, { message: 'Not found' }, 'mock');
  if (method === 'DELETE') return send(res, 200, { ...found, isDeleted: true }, 'mock');
  return send(res, 200, { ...found, ...body }, 'mock');
}

async function proxy(req, res, rest, search, rawBody) {
  const isList = req.method === 'GET' && rest === '';
  if (!useMock) {
    try {
      // DummyJSON uses /products/add for creating items via POST
      const targetPath = (req.method === 'POST' && rest === '' && API_BASE.includes('dummyjson.com'))
        ? '/add'
        : rest;

      const r = await fetch(API_BASE + targetPath + search, {
        method: req.method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: ['GET', 'DELETE', 'HEAD'].includes(req.method) ? undefined : rawBody,
        signal: AbortSignal.timeout(8000),
      });
      const text = await r.text();
      let usable = true;
      if (isList) {
        try { JSON.parse(text); } catch { usable = false; }
        if (!r.ok) usable = false;
      }
      if (usable) {
        res.writeHead(r.status, {
          'Content-Type': r.headers.get('content-type') || 'application/json',
          'X-Data-Source': 'api',
        });
        return res.end(text);
      }
      console.warn(`[api] list request unusable (HTTP ${r.status}); switching to demo data`);
    } catch (e) {
      console.warn(`[api] unreachable: ${e.message}`);
      if (!isList) return send(res, 502, { message: 'Third-party API unreachable' }, 'api');
    }
    useMock = true;
  }
  mock(res, req.method, rest, rawBody);
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/api/products' || u.pathname.startsWith('/api/products/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return proxy(req, res, u.pathname.slice('/api/products'.length), u.search, Buffer.concat(chunks).toString());
  }
  let rel;
  try { rel = decodeURIComponent(u.pathname); } catch { res.writeHead(400); return res.end(); }
  const file = path.join(PUBLIC, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(PORT, () => {
  console.log(`StockKeeper running at http://localhost:${PORT}`);
  console.log(useMock ? 'Mode: demo data (USE_MOCK=1)' : `Upstream API: ${API_BASE}`);
});