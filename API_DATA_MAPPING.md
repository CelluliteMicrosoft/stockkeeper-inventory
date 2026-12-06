# API Data Mapping: StockKeeper ↔ Third-Party Products API

Base URL: `https://dupermall.com/products`  (configurable with `API_BASE_URL`)

> **Verify in Postman first.** Run the Postman collection in `postman/` and confirm the real
> field names below. If they differ, change only `FIELD_MAP` at the top of `public/app.js`.
> The "API JSON field" column lists the names the app tries, in order (first match wins).

## Field mapping

| Application UI field (form input / table column) | API JSON field (read / write) | Data type | Required | Description / transformation |
|---|---|---|---|---|
| **ID** (table column, read-only) | `id` | number | Auto | Assigned by the API. If a simulated POST returns an id that already exists, the app assigns `max(id)+1` locally. |
| **Item name** (input + column) | `title` → `name` → `product_name` | string | Required | Trimmed. Not empty, max 80 characters. |
| **Category** (input + column + filter) | `category` → `type` | string | Required | Trimmed, not empty. If the API returns an object (`{slug, name}`) the app uses `.name`. |
| **Unit price** (input + column) | `price` → `unit_price` | number (decimal) | Required | Must be a number ≥ 0. Shown as USD currency. |
| **Stock quantity** (input + column) | `stock` → `quantity` → `inventory` → `rating.count` | integer | Required | Whole number ≥ 0. If the API has only a nested count such as `rating.count`, that value is used as stock (read from and written back to the same nested path). |
| **Low stock badge** (column) | none (UI only) | derived | n/a | `stock <= 5` shows "Low stock"; `stock = 0` shows "Out of stock". Never sent to the API. |
| **Summary cards** | none (UI only) | derived | n/a | Total unique items = item count. Total stock units = sum of `stock`. Low stock alerts = count of items with `stock <= 5`. |

## Operation mapping

| CRUD | UI action | HTTP request | Body | Success handling |
|---|---|---|---|---|
| Read | Page load / "Reload from API" | `GET /products` | none | Accepts a bare array or `{products:[…]}` / `{data:[…]}` / `{items:[…]}`; each record mapped with the table above. |
| Create | "Add item" form | `POST /products` | `{title, category, price, stock}` (JSON) | Item added to the list with the returned `id`. |
| Update | "Edit" form | `PUT /products/{id}` | full item (JSON) | List row replaced with the edited values. |
| Update | `−` / `+` stock buttons | `PATCH /products/{id}` | `{stock: n}` only | Stock updated in the list. |
| Delete | "Delete" + confirm prompt | `DELETE /products/{id}` | none | Row removed from the list. |

Headers on every request: `Content-Type: application/json`, `Accept: application/json`.

## Simulated persistence

Public APIs commonly answer 2xx to POST/PUT/PATCH/DELETE but do not store the change. The app
therefore (1) sends the real request, (2) checks the status code, then (3) applies the change to its
in-memory list, so the UI stays correct for the live session. A page reload re-reads the API, so
simulated changes disappear. Items created in the session do not exist remotely, so a later
`404` on them is treated as "applied locally".
