/**
 * StockKeeper front-end (vanilla JS): book inventory on the Open Library API.
 *
 * READ  (real API, via our /api/ol proxy -> https://openlibrary.org):
 *   GET /api/ol/search.json?q=...&fields=...&limit=20   search results become the catalog
 *   GET /api/ol/works/{id}.json                         "Details" button (one book)
 *   https://covers.openlibrary.org/b/id/{cover_i}-S.jpg cover thumbnails (image URL, no JSON)
 *
 * CREATE / UPDATE / DELETE: Open Library's public API is read-only for books, so these change
 * the app's own list (`books`) and the app says so in its messages.
 * "copies" is an app-only field: the API has no stock number.
 */
'use strict';

const API = '/api/ol';
const FIELDS = 'key,title,author_name,first_publish_year,cover_i'; // only the fields we need
const DEFAULT_QUERY = 'programming';
const LOW_COPIES = 1; // 1 copy or fewer counts as low

/* ---------- DATA MAPPING: Open Library field -> app field ----------
 *  key                 -> key      (work id like "/works/OL27448W", used for Details)
 *  title               -> title
 *  author_name[]       -> author   (first two names joined)
 *  first_publish_year  -> year
 *  cover_i             -> cover    (id used to build the cover image URL)
 *  (none)              -> copies   (app-only stock count, starts at 1)  */
function fromApi(doc, i) {
  return {
    id: doc.key || `ol-${i}`,
    key: doc.key || null,
    title: doc.title || '(untitled)',
    author: (doc.author_name || []).slice(0, 2).join(', ') || 'Unknown author',
    year: doc.first_publish_year ?? null,
    cover: doc.cover_i ?? null,
    copies: 1,
    source: 'api',
  };
}

/* ---------- state + helpers ---------- */
let books = [];
let editingId = null;
let statusFilter = ''; // '', 'low' or 'out'
let localCount = 0;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const find = (id) => books.find((b) => b.id === id);

function toast(msg, kind = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  $('toasts').appendChild(t);
  setTimeout(() => t.remove(), 4500);
}

let pending = 0; // in-flight requests drive the loading bar
const busy = (d) => { pending += d; $('loadbar').hidden = pending === 0; };

function setSource(ok) {
  const chip = $('source');
  chip.className = `source ${ok ? 'live' : 'err'}`;
  chip.lastElementChild.textContent = ok ? 'API CONNECTED' : 'API ERROR';
}

class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/** One place that talks HTTP (GET only). Throws ApiError on failure or non-2xx status. */
async function api(path) {
  busy(1);
  try {
    let res;
    try {
      res = await fetch(API + path, { headers: { Accept: 'application/json' } });
    } catch {
      throw new ApiError('Cannot reach the local server. Is "npm start" running?', 0);
    }
    if (res.status === 502) throw new ApiError('Cannot reach Open Library. Check your internet connection.', 502);
    if (res.status === 429) throw new ApiError('Open Library says too many requests. Wait a moment and try again.', 429);
    if (!res.ok) throw new ApiError(`GET failed: Open Library responded ${res.status} ${res.statusText}`.trim(), res.status);
    return await res.json();
  } finally {
    busy(-1);
  }
}

/* ---------- READ (real API) ---------- */
async function searchBooks(q) {
  $('rows').innerHTML = Array(6).fill('<tr>' + '<td><span class="sk"></span></td>'.repeat(7) + '</tr>').join('');
  try {
    const data = await api(`/search.json?q=${encodeURIComponent(q)}&fields=${FIELDS}&limit=20`);
    // Books added here stay; the old API results are replaced by the new ones
    books = [...books.filter((b) => b.source === 'local'), ...(data.docs || []).map(fromApi)];
    setSource(true);
    toast(`Found ${data.numFound ?? books.length} books for "${q}". Showing ${(data.docs || []).length}.`, 'ok');
  } catch (e) {
    setSource(false);
    toast(e.message, 'err');
  }
  render();
}

async function showDetails(id) {
  const b = find(id);
  const box = $('details');
  try {
    const w = await api(`${b.key}.json`); // GET /works/{id}.json
    const desc = typeof w.description === 'string' ? w.description : (w.description && w.description.value) || 'No description available.';
    const subjects = (w.subjects || []).slice(0, 6).join(', ');
    box.innerHTML = `<div class="details-head"><h2>${esc(w.title || b.title)}</h2><button type="button" class="btn sm" id="btnCloseDetails">Close</button></div>
      <div class="details-body">${b.cover ? `<img alt="Cover of ${esc(b.title)}" src="https://covers.openlibrary.org/b/id/${b.cover}-M.jpg">` : ''}
      <div><p>${esc(desc.slice(0, 700))}${desc.length > 700 ? '…' : ''}</p>
      ${subjects ? `<p class="small">Subjects: ${esc(subjects)}</p>` : ''}
      ${w.first_publish_date ? `<p class="small">First published: ${esc(w.first_publish_date)}</p>` : ''}</div></div>`;
    box.hidden = false;
    $('btnCloseDetails').addEventListener('click', () => { box.hidden = true; });
    box.scrollIntoView({ block: 'nearest' });
  } catch (e) {
    toast(e.message, 'err');
  }
}

/* ---------- CREATE / UPDATE / DELETE (in the app) ---------- */
function createBook(v) {
  books.unshift({ id: `local-${++localCount}`, key: null, cover: null, source: 'local', ...v });
  toast(`Added "${v.title}". Saved in this app only (Open Library is read-only).`, 'ok');
}
function updateBook(id, v) {
  Object.assign(find(id), v);
  toast(`Updated "${v.title}". Saved in this app only.`, 'ok');
}
function adjustCopies(id, delta) {
  const b = find(id);
  b.copies = Math.max(0, b.copies + delta);
  toast(`${b.title}: ${b.copies} ${b.copies === 1 ? 'copy' : 'copies'} in stock.`, 'ok');
  render();
}
function deleteBook(id) {
  const b = find(id);
  if (!confirm(`Delete "${b.title}" from the inventory? This cannot be undone.`)) return;
  books = books.filter((x) => x !== b);
  toast(`Deleted "${b.title}" from this app.`, 'ok');
  render();
}

/* ---------- rendering ---------- */
const ICON_MINUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8h10M8 3v10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

function render() {
  $('sumItems').textContent = books.length;
  $('sumUnits').textContent = books.reduce((s, b) => s + b.copies, 0).toLocaleString();
  $('sumLow').textContent = books.filter((b) => b.copies <= LOW_COPIES).length;
  $('sumOut').textContent = books.filter((b) => b.copies === 0).length;
  document.querySelectorAll('.stat[data-status]').forEach((btn) => {
    const on = btn.dataset.status === statusFilter;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on);
  });
  const shown = books.filter((b) => statusFilter === 'low' ? b.copies <= LOW_COPIES : statusFilter === 'out' ? b.copies === 0 : true);
  const empty = books.length ? 'No books match this filter. Pick "Titles" above to clear it.' : 'No books yet. Search Open Library or use "New book".';
  $('rows').innerHTML = shown.length ? shown.map(row).join('') : `<tr><td colspan="7" class="msg">${empty}</td></tr>`;
}

function row(b) {
  const tag = b.copies === 0 ? '<span class="tag out">OUT</span>' : b.copies <= LOW_COPIES ? '<span class="tag low">LOW</span>' : '<span class="tag ok">OK</span>';
  const id = esc(b.id);
  const cover = b.cover ? `<img class="cover" loading="lazy" alt="" src="https://covers.openlibrary.org/b/id/${b.cover}-S.jpg" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'cover'}))">` : '<span class="cover"></span>';
  return `<tr class="${b.copies === 0 ? 'is-out' : ''}">
    <td>${cover}</td>
    <td class="title">${esc(b.title)}${b.source === 'local' ? '<span class="tag local">LOCAL</span>' : ''}</td>
    <td>${esc(b.author)}</td>
    <td class="num">${b.year ?? ''}</td>
    <td class="num"><span class="qty">
      <button class="btn sm icon" data-act="dec" data-id="${id}" aria-label="Remove 1 copy of ${esc(b.title)}">${ICON_MINUS}</button>
      <b>${b.copies}</b>
      <button class="btn sm icon" data-act="inc" data-id="${id}" aria-label="Add 1 copy of ${esc(b.title)}">${ICON_PLUS}</button></span></td>
    <td>${tag}</td>
    <td><span class="row-actions">
      ${b.key ? `<button class="btn sm" data-act="details" data-id="${id}">Details</button>` : ''}
      <button class="btn sm" data-act="edit" data-id="${id}">Edit</button>
      <button class="btn sm danger" data-act="del" data-id="${id}">Delete</button></span></td>
  </tr>`;
}

/* ---------- form + validation ---------- */
const form = $('form');
const FIELDS_FORM = ['title', 'author', 'year', 'copies'];

function openForm(id) {
  editingId = id ?? null;
  const b = id == null ? { title: '', author: '', year: '', copies: 1 } : find(id);
  $('formTitle').textContent = id == null ? 'New book' : 'Edit book';
  for (const f of FIELDS_FORM) form.elements[f].value = b[f] ?? '';
  showErrors({});
  form.hidden = false;
  form.elements.title.focus();
  form.scrollIntoView({ block: 'nearest' });
}

function validate(raw) {
  const errors = {};
  const title = raw.title.trim(), author = raw.author.trim(), year = raw.year.trim();
  if (!title) errors.title = 'Title is required.';
  if (!author) errors.author = 'Author is required.';
  if (year !== '' && (!/^\d{3,4}$/.test(year) || Number(year) > new Date().getFullYear() + 1)) errors.year = 'Enter a year like 1999, or leave it empty.';
  if (!/^\d+$/.test(raw.copies.trim())) errors.copies = 'Copies must be a whole number, 0 or more.';
  return { errors, values: { title, author, year: year === '' ? null : Number(year), copies: Number(raw.copies) } };
}

function showErrors(errors) {
  for (const f of FIELDS_FORM) {
    $(`err-${f}`).textContent = errors[f] || '';
    form.elements[f].setAttribute('aria-invalid', errors[f] ? 'true' : 'false');
  }
}

form.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const { errors, values } = validate(Object.fromEntries(new FormData(form)));
  showErrors(errors);
  if (Object.keys(errors).length) { form.querySelector('[aria-invalid="true"]').focus(); return; }
  if (editingId == null) createBook(values); else updateBook(editingId, values);
  form.hidden = true;
  render();
});

/* ---------- wiring ---------- */
$('btnAdd').addEventListener('click', () => openForm());
$('btnCancel').addEventListener('click', () => { form.hidden = true; });
$('searchForm').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const q = $('search').value.trim();
  if (q) searchBooks(q);
  else toast('Type a title, author or subject to search.', 'info');
});
$('btnReload').addEventListener('click', () => { $('search').value = ''; books = []; searchBooks(DEFAULT_QUERY); });
document.querySelectorAll('.stat[data-status]').forEach((b) => b.addEventListener('click', () => {
  statusFilter = statusFilter === b.dataset.status ? '' : b.dataset.status;
  render();
}));
$('rows').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  if (act === 'edit') openForm(id);
  else if (act === 'del') deleteBook(id);
  else if (act === 'details') showDetails(id);
  else adjustCopies(id, act === 'inc' ? 1 : -1);
});
document.addEventListener('keydown', (ev) => {
  const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (ev.key === '/' && !typing) { ev.preventDefault(); $('search').focus(); }
  if (ev.key === 'Escape' && !form.hidden) form.hidden = true;
});

searchBooks(DEFAULT_QUERY);
