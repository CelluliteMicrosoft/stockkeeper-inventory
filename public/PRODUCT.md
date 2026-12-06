# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Node.js server + vanilla HTML/CSS/JS, localhost only (user decision).

## Users
[inferred] Stockroom / small-shop staff checking and correcting stock counts at a desk during the day. Secondary audience: course panel grading a live demo.

## Product Purpose
Inventory & stock management CRUD tool: see what is in stock, add products, correct quantities, remove discontinued items. ITE 109 final project; data comes from a third-party products REST API.

## Capabilities and Constraints
- Create, read, update, delete through real HTTP calls to the third-party API (dupermall.com/products, unverified).
- Writes may be simulated by the API; the app mirrors responses into local state.
- Low stock threshold: 5 units or fewer. Out of stock: 0.
- Must show loading, success and error feedback; inline validation.

## Brand Commitments
Name "StockKeeper". Direction given by user: warehouse/ops console, dense and utilitarian.

## Evidence on Hand
No real catalogue yet; demo data in server.js. Do not fabricate customers or metrics.

## Product Principles
- Scan first: state of stock is readable in seconds.
- Corrections in one step: adjust quantity without opening a form.
- Honest data: always show whether numbers come from the live API or demo data.
