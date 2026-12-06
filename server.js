/**
 * StockKeeper server (Node.js + Express): book inventory on the Open Library API.
 *
 * 1. Serves the front-end files in ./public
 * 2. Forwards GET requests under /api/ol/* to https://openlibrary.org/* (search, works, ISBN lookups).
 *    A proxy avoids browser CORS rules and lets us send an identifying User-Agent, which Open Library asks for.
 *
 * Open Library's public API is READ-ONLY for books (editing needs a login and changes real public records),
 * so only GET is forwarded. Create / Update / Delete are handled inside the app.
 *
 * Env vars: PORT (default 3000) | OPENLIBRARY_BASE_URL (default https://openlibrary.org)
 */
const express = require('express');
const path = require('path');

const PORT = process.env.PORT || 3000;
const OL_BASE = (process.env.OPENLIBRARY_BASE_URL || 'https://openlibrary.org').replace(/\/+$/, '');

const app = express();
app.use(express.static(path.join(__dirname, 'public'))); // index.html, app.js, style.css

// Inside app.use('/api/ol', ...), req.url is the rest, e.g. '/search.json?q=tolkien'
app.use('/api/ol', async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    return res.status(405).json({ message: 'Open Library is read-only. Only GET requests are allowed.' });
  }
  try {
    // Real HTTP call to the third-party API
    const r = await fetch(OL_BASE + req.url, {
      headers: { Accept: 'application/json', 'User-Agent': 'StockKeeper-ITE109-student-project' },
      signal: AbortSignal.timeout(15000),
    });
    const text = await r.text();
    res.status(r.status).type(r.headers.get('content-type') || 'application/json').send(text);
  } catch (e) {
    console.warn(`[api] unreachable: ${e.message}`);
    res.status(502).json({ message: 'Open Library unreachable' });
  }
});

app.listen(PORT, () => {
  console.log(`StockKeeper running at http://localhost:${PORT}`);
  console.log(`Third-party API: ${OL_BASE}`);
});
