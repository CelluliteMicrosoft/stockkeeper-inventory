# StockKeeper: Inventory & Stock Management (ITE 109 Final Project)

A CRUD web app (Node.js + Express + HTML/CSS/JavaScript) that runs on `localhost` and uses the
**DummyJSON Products API** (https://dummyjson.com/products) for all its data.

## Requirements
- Node.js 18 or newer (`node -v`)
- Postman

## Run on localhost
```bash
npm install     # first time only: installs Express
npm start
```
Open **http://localhost:3000**. The header shows **API CONNECTED** when the data loaded from the API.

Optional: `PORT=4000 npm start` (Mac/Linux) or `$env:PORT=4000; npm start` (PowerShell) to change the port.

## Files
```
server.js           Express server: serves the page and forwards /api/products requests to DummyJSON
public/index.html   page layout, summary readout, table, add/edit form
public/app.js       CRUD calls, validation, field mapping, rendering
public/style.css    styles
postman/            Postman collection (6 requests with tests)
API_DATA_MAPPING.md field mapping table
```

## Test the 4 CRUD operations
1. **Read:** the table loads from `GET /products?limit=0`. Use Search, the Category filter, and the Low / Out filters.
2. **Create:** "New item". Empty names, negative prices or decimal stock show inline errors. A valid item is sent with `POST /products/add`.
3. **Update:** "Edit" sends `PUT /products/{id}`. The `−` / `+` buttons send `PATCH /products/{id}`.
4. **Delete:** "Delete", confirm, then `DELETE /products/{id}`.

DummyJSON only **simulates** writes: it answers success but does not store the change. The app updates its own list after each successful response, so changes stay visible until you reload the page.

## Test in Postman
1. **Import** `postman/StockKeeper.postman_collection.json`.
2. Variables: `apiBase` (`https://dummyjson.com/products`) and `id` (an existing product id, e.g. `1`).
3. Send each request. The **Test Results** tab checks the status code and response.

## Submission (from the activity design)
- `Groupnumber_SourceCode.link`: the repository link
- `Groupnumber_Presentation.pdf` / `.pptx`
- `Groupnumber_API_DataMapping.pdf`: export of `API_DATA_MAPPING.md`
