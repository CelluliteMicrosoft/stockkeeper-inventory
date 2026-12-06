# API Data Mapping: StockKeeper ↔ Open Library API

Base URL: `https://openlibrary.org` (cover images: `https://covers.openlibrary.org`)
Source: Public REST APIs collection on Postman (Books → Open Library: Book, Covers, Search).

## Field mapping

| Application field (table column / form input) | Open Library JSON field | Data type | Required | Description / transformation |
|---|---|---|---|---|
| Cover (column) | `cover_i` | number | Optional | Used to build the image URL `https://covers.openlibrary.org/b/id/{cover_i}-S.jpg`. Blank if missing. |
| Title (column + input) | `title` | string | Required | Shown as is. Form: not empty, max 120 characters. |
| Author (column + input) | `author_name` | array of strings | Required | First two names joined with a comma. "Unknown author" if missing. Form: text, not empty. |
| Year (column + input) | `first_publish_year` | integer | Optional | Shown as is. Form: 3 or 4 digits, or empty. |
| Work key (hidden) | `key` | string | Auto | Like `/works/OL27448W`. Used by the Details button to call `GET {key}.json`. |
| Copies in stock (column + input) | none (app only) | integer | Required | Open Library has no stock number. Starts at 1 for every API result. Whole number, 0 or more. |
| Status (column) | none (app only) | derived | n/a | `copies ≤ 1` is LOW, `copies = 0` is OUT. |
| Description / subjects (Details panel) | `description`, `subjects` | string or `{value}`, array | Optional | `description` may be a string or an object with `value`; the app handles both. |

## Operation mapping

| CRUD | UI action | Request | Where it happens |
|---|---|---|---|
| Read | Page load / "Search" | `GET /search.json?q={query}&fields=key,title,author_name,first_publish_year,cover_i&limit=20` | Open Library API (real) |
| Read | "Details" | `GET /works/{id}.json` | Open Library API (real) |
| Read | Cover thumbnails | `GET https://covers.openlibrary.org/b/id/{cover_i}-S.jpg` | Open Library Covers API (real) |
| Create | "New book" form | none | In the app only |
| Update | "Edit" form, `−` / `+` copies | none | In the app only |
| Delete | "Delete" + confirm | none | In the app only |

Headers on API requests: `Accept: application/json` and a `User-Agent` that identifies the project.

## Why Create, Update and Delete stay in the app
Open Library's public API is read-only for books. Changing a record needs a logged-in account and would
edit real public data, so the app does not send writes to it. The app keeps its own list and tells the
user in every message that the change is saved in the app only. A new search replaces the API results but
keeps books created in the app. "Reset" clears everything and searches again.
