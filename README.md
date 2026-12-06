# StockKeeper: Book Inventory (ITE 109 Final Project)

A CRUD web app (Node.js + Express + HTML/CSS/JavaScript) that runs on `localhost` and reads its book data
from the **Open Library API** (https://openlibrary.org), from the Postman Public REST APIs collection.

## Requirements
- Node.js 18 or newer (`node -v`)
- Postman

## Run on localhost
```bash
npm install     # first time only: installs Express
npm start
```
Open **http://localhost:3000**. The header shows **API CONNECTED** when the search loaded from Open Library.

## Files
```
server.js           Express server: serves the page and forwards GET /api/ol/* to openlibrary.org
public/index.html   page layout, readout, search, table, add/edit form, details panel
public/app.js       API calls, validation, field mapping, rendering
public/style.css    styles
postman/            Postman collection (4 requests with tests)
API_DATA_MAPPING.md field mapping table
```

## Test the 4 CRUD operations
1. **Read:** the page loads books with `GET /search.json`. Type a title, author or subject and press Search. "Details" calls `GET /works/{id}.json`. Covers come from the Covers API.
2. **Create:** "New book". Empty title or author, or a bad year or copies value, shows an inline error. A valid book is added to the table with a LOCAL tag.
3. **Update:** "Edit", or the `−` / `+` copies buttons. The Status column shows LOW (1 copy or fewer) or OUT (0).
4. **Delete:** "Delete", confirm, and the row disappears.

**Important:** Open Library's public API is read-only for books, so Create, Update and Delete change the app's own
list and every message says so. Searching again replaces the API results but keeps books created here.

## Test in Postman
1. **Import** `postman/StockKeeper.postman_collection.json`.
2. Variables: `query`, `workId`, `isbn`, `coverId` already have working defaults.
3. Send each request. The **Test Results** tab checks the status code and the response shape.
4. Also open the **Public REST APIs** collection, fork it, and send its Open Library requests (Book, Covers, Search).

## Submission (from the activity design)
- `Groupnumber_SourceCode.link`: the repository link
- `Groupnumber_Presentation.pdf` / `.pptx`
- `Groupnumber_API_DataMapping.pdf`: export of `API_DATA_MAPPING.md`
