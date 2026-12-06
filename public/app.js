/**
 * StockKeeper front-end (vanilla JS).
 *
 * HTTP map (all calls go to our local proxy /api/products, which forwards to the third-party API):
 *   GET    /api/products        -> read the whole catalogue on page load
 *   POST   /api/products        -> create an item          (JSON body)
 *   PUT    /api/products/{id}   -> edit item details       (JSON body, full item)
 *   PATCH  /api/products/{id}   -> quick stock +/- buttons  (JSON body, stock field only)
 *   DELETE /api/products/{id}   -> delete an item
 *
 * Many public APIs only SIMULATE writes (they answer 2xx but store nothing). So after every
 * successful response we update our own in-memory list (`items`), which keeps the UI correct
 * for the whole live session.
 */
'use strict';

const BASE = '/api/products';
const LOW_STOCK = 5; // stock <= 5 counts as low

/* ---------- DATA MAPPING: API JSON field <-> app field ----------
 * The first candidate found in the API response wins when reading, and the same key is reused
 * when writing. If your API uses different names, edit ONLY this table.
 * A dotted path ("rating.count") means a nested JSON field. */
const FIELD_MAP = {
  name:     ['title', 'name', 'product_name'],
  category: ['category', 'type'],
  price:    ['price', 'unit_price'],
  stock:    ['stock', 'quantity', 'inventory', 'rating.count'],
};
const writeKeys = { name: 'title', category: 'category', price: 'price', stock: 'stock' };

const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.');
  let c = o;
  ks.slice(0, -1).forEach((k) => { c = c[k] ??= {}; });
  c[ks[ks.length - 1]] = v;
}

/** Find which API key holds each field (so POST/PUT use the API's own names). */
function detectKeys(sample) {
  for (const field of Object.keys(FIELD_MAP)) {
    const hit = FIELD_MAP[field].find((k) => getPath(sample, k) != null);
    if (hit) writeKeys[field] = hit;
  }
}

/** API record -> app item. Missing/odd values are coerced to safe defaults. */
function fromApi(raw, i) {
  const pick = (f) => { for (const k of FIELD_MAP[f]) { const v = getPath(raw, k); if (v != null) return v; } };
  let cat = pick('category');
  if (cat && typeof cat === 'object') cat = cat.name || cat.slug || 'Uncategorized'; // e.g. {slug,name,url}
  return {
    id: raw.id ?? i + 1,
    name: String(pick('name') ?? '(unnamed)'),
    category: String(cat ?? 'Uncategorized'),
    price: Number(pick('price')) || 0,
    stock: Math.max(0, Math.trunc(Number(pick('stock'))) || 0),
  };
}

/** App item -> JSON body for POST / PUT. */
function toApi(item) {
  const body = {};
  for (const f of Object.keys(writeKeys)) setPath(body, writeKeys[f], item[f]);
  return body;
}

/** Accept a bare array or an envelope like {products:[...]}, {data:[...]}, {items:[...]}. */
function extractList(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const k of ['products', 'data', 'items', 'results']) if (Array.isArray(data[k])) return data[k];
    const any = Object.values(data).find(Array.isArray);
    if (any) return any;
  }
  throw new Error('API response did not contain a product list.');
}

/* ---------- state + helpers ---------- */
let items = [];
let editingId = null;
let statusFilter = ''; // '', 'low' or 'out'
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const nextId = () => items.reduce((m, i) => Math.max(m, Number(i.id) || 0), 0) + 1;
const find = (id) => items.find((i) => String(i.id) === String(id));

function toast(msg, kind = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), 4500);
}

let pending = 0; // number of in-flight requests drives the loading bar
const busy = (d) => { pending += d; $('loadbar').hidden = pending === 0; };

function setSource(src) {
  if (!src) return;
  const chip = $('source');
  chip.className = `source ${src === 'mock' ? 'demo' : 'live'}`;
  chip.lastElementChild.textContent = src === 'mock' ? 'DEMO DATA: API unreachable' : 'LIVE API';
}

class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** One place that talks HTTP. Throws ApiError on network failure or non-2xx status. */
async function api(method, path = '', body) {
  busy(1);
  try {
    let res;
    try {
      res = await fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, // JSON headers
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError('Cannot reach the local server. Is "npm start" running?', 0);
    }
    setSource(res.headers.get('X-Data-Source'));
    const text = await res.text();
    if (!res.ok) throw new ApiError(`${method} failed: API responded ${res.status} ${res.statusText}`.trim(), res.status);
    try { return text ? JSON.parse(text) : null; } catch { return null; }
  } finally {
    busy(-1);
  }
}

/** Write call that tolerates simulated APIs: items created this session do not exist remotely,
 *  so a 404 on them is expected and is applied locally instead of shown as a failure. */
async function write(method, path, body, item) {
  try {
    return await api(method, path, body);
  } catch (e) {
    if (e.status === 404 && item && item._local) {
      toast('API does not store items created this session. Change applied locally.', 'info');
      return null;
    }
    throw e;
  }
}

/* ---------- CRUD operations ---------- */
async function loadItems() {
  // Skeleton rows instead of a spinner in the middle of the table
  $('rows').innerHTML = Array(6).fill('<tr>' + '<td><span class="sk"></span></td>'.repeat(7) + '</tr>').join('');
  try {
    const list = extractList(await api('GET'));
    if (list[0]) detectKeys(list[0]);
    items = list.map(fromApi);
    toast(`Loaded ${items.length} items.`, 'ok');
  } catch (e) {
    items = [];
    toast(e.message, 'err');
  }
  render();
}

async function createItem(v) {
  const created = await api('POST', '', toApi(v)); // 201 + {id,...} on most APIs
  let id = created && created.id;
  // Simulated APIs often return an id that already exists; keep ours unique.
  if (id == null || find(id)) id = nextId();
  items.push({ ...v, id, _local: true });
  toast(`Added "${v.name}".`, 'ok');
}

async function updateItem(id, v) {
  const item = find(id);
  await write('PUT', `/${encodeURIComponent(id)}`, toApi(v), item);
  Object.assign(item, v);
  toast(`Updated "${v.name}".`, 'ok');
}

async function adjustStock(id, delta) {
  const item = find(id);
  const stock = Math.max(0, item.stock + delta);
  if (stock === item.stock) return;
  const body = {};
  setPath(body, writeKeys.stock, stock); // PATCH sends only the changed field
  try {
    await write('PATCH', `/${encodeURIComponent(id)}`, body, item);
    item.stock = stock;
    toast(`${item.name}: stock now ${stock}.`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
  render();
}

async function deleteItem(id) {
  const item = find(id);
  if (!confirm(`Delete "${item.name}" from inventory? This cannot be undone.`)) return;
  try {
    await write('DELETE', `/${encodeURIComponent(id)}`, undefined, item);
    items = items.filter((i) => i !== item);
    toast(`Deleted "${item.name}".`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
  render();
}

/* ---------- rendering ---------- */
function render() {
  const q = $('search').value.trim().toLowerCase();
  const cat = $('catFilter').value;

  // Category dropdown + form suggestions, rebuilt from current items
  const cats = [...new Set(items.map((i) => i.category))].sort();
  $('catFilter').innerHTML = '<option value="">All categories</option>' + cats.map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('');
  $('catList').innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join('');

  // Summary cards
  // Readout strip: Low includes out-of-stock items (stock <= 5), Out is the stock = 0 subset
  $('sumItems').textContent = items.length;
  $('sumUnits').textContent = items.reduce((s, i) => s + i.stock, 0).toLocaleString();
  $('sumLow').textContent = items.filter((i) => i.stock <= LOW_STOCK).length;
  $('sumOut').textContent = items.filter((i) => i.stock === 0).length;
  document.querySelectorAll('.stat[data-status]').forEach((b) => {
    const on = b.dataset.status === statusFilter;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  });

  const shown = items.filter((i) =>
    (!cat || i.category === cat) &&
    (!q || `${i.name} ${i.category}`.toLowerCase().includes(q)) &&
    (statusFilter === 'low' ? i.stock <= LOW_STOCK : statusFilter === 'out' ? i.stock === 0 : true));
  const empty = items.length ? 'No items match the current filters. Clear the search or pick "Items" above.' : 'No items yet. Use "New item" to add the first one.';
  $('rows').innerHTML = shown.length ? shown.map(row).join('') : `<tr><td colspan="7" class="msg">${empty}</td></tr>`;
}

const ICON_MINUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10M8 3v10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function row(i) {
  const tag = i.stock === 0 ? '<span class="tag out">OUT</span>' : i.stock <= LOW_STOCK ? '<span class="tag low">LOW</span>' : '<span class="tag ok">OK</span>';
  const id = esc(i.id);
  return `<tr class="${i.stock === 0 ? 'is-out' : ''}">
    <td class="id">${id}</td><td>${esc(i.name)}</td><td>${esc(i.category)}</td>
    <td class="num">${money.format(i.price)}</td>
    <td class="num"><span class="qty">
      <button class="btn sm icon" data-act="dec" data-id="${id}" aria-label="Deduct 1 from ${esc(i.name)}">${ICON_MINUS}</button>
      <b>${i.stock}</b>
      <button class="btn sm icon" data-act="inc" data-id="${id}" aria-label="Add 1 to ${esc(i.name)}">${ICON_PLUS}</button></span></td>
    <td>${tag}</td>
    <td><span class="row-actions">
      <button class="btn sm" data-act="edit" data-id="${id}">Edit</button>
      <button class="btn sm danger" data-act="del" data-id="${id}">Delete</button></span></td>
  </tr>`;
}

/* ---------- form + validation ---------- */
const form = $('form'); // inline panel above the table (no modal)

function openForm(id) {
  editingId = id ?? null;
  const item = id == null ? { name: '', category: '', price: '', stock: '' } : find(id);
  $('formTitle').textContent = id == null ? 'New item' : `Edit item ${id}`;
  for (const f of ['name', 'category', 'price', 'stock']) form.elements[f].value = item[f];
  showErrors({});
  form.hidden = false;
  form.elements.name.focus();
  form.scrollIntoView({ block: 'nearest' });
}

function validate(raw) {
  const errors = {};
  const name = raw.name.trim(), category = raw.category.trim();
  if (!name) errors.name = 'Item name is required.';
  if (!category) errors.category = 'Category is required.';
  if (raw.price.trim() === '' || !Number.isFinite(Number(raw.price)) || Number(raw.price) < 0) errors.price = 'Enter a price of 0 or more.';
  if (!/^\d+$/.test(raw.stock.trim())) errors.stock = 'Stock must be a whole number, 0 or more.';
  return { errors, values: { name, category, price: Number(raw.price), stock: Number(raw.stock) } };
}

function showErrors(errors) {
  for (const f of ['name', 'category', 'price', 'stock']) {
    $(`err-${f}`).textContent = errors[f] || '';
    form.elements[f].setAttribute('aria-invalid', errors[f] ? 'true' : 'false');
  }
}

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const { errors, values } = validate(Object.fromEntries(new FormData(form)));
  showErrors(errors);
  if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]').focus(); return; }
  $('btnSave').disabled = true;
  try {
    if (editingId == null) await createItem(values); else await updateItem(editingId, values);
    form.hidden = true;
    render();
  } catch (e) {
    toast(e.message, 'err'); // form stays open so the user can retry
  } finally {
    $('btnSave').disabled = false;
  }
});

/* ---------- wiring ---------- */
$('btnAdd').addEventListener('click', () => openForm());
$('btnCancel').addEventListener('click', () => { form.hidden = true; });
$('btnReload').addEventListener('click', loadItems);
$('search').addEventListener('input', render);
$('catFilter').addEventListener('change', render);
document.querySelectorAll('.stat[data-status]').forEach((b) => b.addEventListener('click', () => {
  statusFilter = statusFilter === b.dataset.status ? '' : b.dataset.status; // click again to clear
  render();
}));
document.addEventListener('keydown', (ev) => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (ev.key === '/' && !typing) { ev.preventDefault(); $('search').focus(); }
  if (ev.key === 'Escape' && !form.hidden) form.hidden = true;
});
$('rows').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  if (act === 'edit') openForm(id);
  else if (act === 'del') deleteItem(id);
  else adjustStock(id, act === 'inc' ? 1 : -1);
});

loadItems();
