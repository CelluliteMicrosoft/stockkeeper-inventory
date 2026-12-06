/**
 * StockKeeper server (no dependencies, Node >= 18).
 *
 * 1. Serves the front-end files in ./public
 * 2. Forwards /api/products[/id] to the third-party API (DummyJSON) and returns its response.
 *    A proxy is used so the browser does not hit CORS rules when calling another website.
 *
 * Env vars: PORT (default 3000) | API_BASE_URL (default https://dummyjson.com/products)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_BASE = (process.env.API_BASE_URL || 'https://dummyjson.com/products').replace(/\/+$/, '');
const IS_DUMMYJSON = API_BASE.includes('dummyjson.com');
const PUBLIC = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
};

async function proxy(req, res, rest, search, rawBody) {
  const isList = req.method === 'GET' && rest === '';
  // DummyJSON creates products with POST /products/add (not POST /products)
  const targetPath = req.method === 'POST' && rest === '' && IS_DUMMYJSON ? '/add' : rest;
  // DummyJSON returns only 30 products by default; limit=0 returns all of them
  const query = isList && IS_DUMMYJSON && !search ? '?limit=0' : search;
  try {
    // Real HTTP call to the third-party API: same method, same JSON body
    const r = await fetch(API_BASE + targetPath + query, {
      method: req.method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: ['GET', 'DELETE', 'HEAD'].includes(req.method) ? undefined : rawBody,
      signal: AbortSignal.timeout(10000),
    });
    const text = await r.text();
    res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' });
    res.end(text);
  } catch (e) {
    console.warn(`[api] unreachable: ${e.message}`);
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Third-party API unreachable' }));
  }
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/api/products' || u.pathname.startsWith('/api/products/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    return proxy(req, res, u.pathname.slice('/api/products'.length), u.search, Buffer.concat(chunks).toString());
  }
  // Static files, with a path-traversal guard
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
  console.log(`Third-party API: ${API_BASE}`);
});
