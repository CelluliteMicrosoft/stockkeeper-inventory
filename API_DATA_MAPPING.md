# API Data Mapping: StockKeeper ↔ DummyJSON Products API

Base URL: `https://dummyjson.com/products`

## Field mapping

| Application UI field (form input / table column) | API JSON field | Data type | Required | Description / transformation |
|---|---|---|---|---|
| ID (table column, read-only) | `id` | number | Auto | Assigned by the API. If a simulated POST returns an id that already exists in the list, the app uses the next free id. |
| Item name | `title` | string | Required | Trimmed, not empty, max 80 characters. |
| Category | `category` | string | Required | Trimmed, not empty. |
| Unit price | `price` | number | Required | Number ≥ 0, shown as USD. |
| Stock quantity | `stock` | integer | Required | Whole number ≥ 0. |
| Status (table column) | none (UI only) | derived | n/a | `stock ≤ 5` is LOW, `stock = 0` is OUT. Never sent to the API. |
| Summary readout | none (UI only) | derived | n/a | Items = count; Units = sum of `stock`; Low = items with `stock ≤ 5`; Out = items with `stock = 0`. |

## Operation mapping

| CRUD | UI action | HTTP request | Body | Result handling |
|---|---|---|---|---|
| Read | Page load / "Reload from API" | `GET /products?limit=0` | none | Reads `products[]`. `limit=0` returns all items (default is only 30). |
| Create | "New item" form | `POST /products/add` | `{title, category, price, stock}` | Item added to the list with the returned `id`. |
| Update | "Edit" form | `PUT /products/{id}` | `{title, category, price, stock}` | Row updated with the edited values. |
| Update | `−` / `+` buttons | `PATCH /products/{id}` | `{stock}` | Stock updated in the list. |
| Delete | "Delete" + confirm | `DELETE /products/{id}` | none | Row removed. The API returns `isDeleted: true`. |

Headers: `Content-Type: application/json`, `Accept: application/json`.

## Simulated persistence
DummyJSON returns success for POST, PUT, PATCH and DELETE but does not store the change. The app sends
the real request, checks the status code, then updates its in-memory list so the table stays correct.
After a page reload the original API data returns. Items created in the session do not exist on the
API, so a later `404` on them is treated as "applied locally".
