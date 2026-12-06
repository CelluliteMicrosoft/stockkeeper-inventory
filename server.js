/**
 * StockKeeper server (Node.js + Express).
 *
 * 1. Serves the front-end files in ./public
 * 2. Forwards /api/products[/id] to the third-party API (DummyJSON) and returns its response.
 *    A proxy is used so the browser does not hit CORS rules when calling another website.
 *
 * Env vars: PORT (default 3000) | API_BASE_URL (default https://dummyjson.com/products)
 */
const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 3000;
const API_BASE = (process.env.API_BASE_URL || 'https://dummyjson.com/products').replace(/\/+$/, '');
const IS_DUMMYJSON = API_BASE.includes('dummyjson.com');

const app = express();
app.use(express.json());                                   // parse JSON request bodies into req.body
app.use(express.static(path.join(__dirname, 'public')));  // serve index.html, app.js, style.css

/**
 * Proxy for every method and path under /api/products.
 * Inside app.use('/api/products', ...), req.path is the part after the mount point:
 *   /api/products     -> req.path = '/'
 *   /api/products/12  -> req.path = '/12'
 */
app.use('/api/products', async (req, res) => {
  const rest = req.path === '/' ? '' : req.path;
  const search = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  const isList = req.method === 'GET' && rest === '';

  // DummyJSON creates products with POST /products/add (not POST /products)
  const targetPath = req.method === 'POST' && rest === '' && IS_DUMMYJSON ? '/add' : rest;
  // DummyJSON returns only 30 products by default; limit=0 returns all of them
  const query = isList && IS_DUMMYJSON && !search ? '?limit=0' : search;
  const hasBody = !['GET', 'DELETE', 'HEAD'].includes(req.method);

  try {
    // Real HTTP call to the third-party API: same method, same JSON body
    const r = await fetch(API_BASE + targetPath + query, {
      method: req.method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const text = await r.text();
    res.status(r.status).type(r.headers.get('content-type') || 'application/json').send(text);
  } catch (e) {
    console.warn(`[api] unreachable: ${e.message}`);
    res.status(502).json({ message: 'Third-party API unreachable' });
  }
});

// Invalid JSON from the browser (or Postman) -> clear JSON error instead of an HTML page
app.use((err, req, res, next) => {
  res.status(err.status || 500).json({ message: err.message });
});

app.listen(PORT, () => {
  console.log(`StockKeeper running at http://localhost:${PORT}`);
  console.log(`Third-party API: ${API_BASE}`);
});
