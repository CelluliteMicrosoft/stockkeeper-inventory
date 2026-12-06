# StockKeeper: Inventory & Stock Management (ITE 109 Final Project)

CRUD web app (Node.js + vanilla HTML/CSS/JS) that runs on `localhost` and consumes a third-party
products REST API. Zero npm dependencies.

## Requirements
- Node.js 18 or newer (`node -v`)
- Postman (to test the API)

## Run on localhost
```bash
cd inventory-app
npm start            # no npm install needed
```
Open **http://localhost:3000**.

Windows PowerShell options: `$env:PORT=4000; npm start` · `$env:API_BASE_URL="https://other.api/products"; npm start`
macOS/Linux: `PORT=4000 npm start` · `API_BASE_URL=https://other.api/products npm start`

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `3000` | Local port |
| `API_BASE_URL` | `https://dupermall.com/products` | Third-party API |
| `USE_MOCK` | off | `1` = skip the API and use built-in demo data |

If the API is unreachable or returns an unusable list, the server switches to demo data and the
header chip shows **"Demo data (API unreachable)"**. With a working API it shows **"Live third-party API"**.

## How the app is built
```
server.js          static server + proxy to the API (avoids browser CORS, adds demo fallback)
public/index.html  page, summary cards, table, add/edit dialog
public/app.js      CRUD calls, validation, field mapping (FIELD_MAP), rendering
public/style.css   styles
postman/           Postman collection with all 6 requests + status tests
API_DATA_MAPPING.md  field mapping table (export to PDF for submission)
```

## Test the 4 CRUD operations
1. **Read**: page loads; cards show Total Unique Items, Total Stock Units, Low Stock Alerts (≤ 5). Type in Search or pick a Category.
2. **Create**: *Add item*. Submit empty/negative/decimal-stock values to see inline errors. Then add a valid item: it appears in the table and a success toast shows.
3. **Update**: *Edit* an item and save; use `−` / `+` to adjust stock (a row at ≤ 5 gets the *Low stock* badge, at 0 *Out of stock*).
4. **Delete**: *Delete* → confirm prompt → row disappears.
5. **Errors**: stop the server (Ctrl+C) and click an action: a red toast shows instead of a crash.

## Test in Postman
1. Postman → **Import** → `postman/StockKeeper.postman_collection.json`.
2. Collection variables: `apiBase` (real API URL), `id` (an existing product id).
3. Send each request; the **Test Results** tab checks the status code. Note the real JSON field names and update `FIELD_MAP` in `public/app.js` and `API_DATA_MAPPING.md` if they differ.
4. To test through the local app instead, set `apiBase` to `http://localhost:3000/api/products`.

## Submission checklist (from the activity design)
- `Groupnumber_SourceCode.link`: repository link
- `Groupnumber_Presentation.pdf` / `.pptx`: purpose, stack, API and why, data mapping, roles, live demo
- `Groupnumber_API_DataMapping.pdf`: export of `API_DATA_MAPPING.md`
- 3 to 4 members, each with a stated role, and each able to use Postman and explain the code
