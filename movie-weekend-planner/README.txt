COMP2406 Assignment 2 - Movie Weekend Planner
Student: Mohamed Azab
Student ID: 101331588

How to run
1. Open a terminal in the project root (the folder containing server.js).
2. Run: node server.js
3. Open: http://localhost:3000

Implementation constraints
- No Express and no external npm packages are used.
- Server uses Node built-ins only (http, fs, path, url).
- Service data is loaded from streamingServices/*.json before server.listen() is called.
- Adding a new .json file to streamingServices/ requires no code changes.

Public site and pages
- Static files are served from: Solution_From_A1/
- Home page: GET /
- Order form page: GET /orderForm.html
- Statistics page: GET /stats (served by stats.html)

API routes
- GET /services
  Returns service summaries only:
  [{ id, name, minOrder, serviceFee }, ...]

- GET /services?id=N
  Returns full service object for id N (including genres/movies).
  Returns 404 JSON { "error": "Not found" } if id is invalid.

- POST /submit-order
  Accepts JSON order payload from client and updates in-memory aggregates.
  Returns JSON { "ok": true } on success.

- GET /stats-data
  Returns per-service statistics:
  - name
  - totalMoviesOrdered
  - totalRevenueExTax
  - avgOrderCostExTax
  - mostOrderedMovieTitle

Stats behavior
- Stats are kept in memory only.
- Restarting the server resets all stats/order history.


Client behavior
- Order page uses fetch().then().catch() for:
  - GET /services
  - GET /services?id=...
  - POST /submit-order
- Stats page uses async/await for GET /stats-data.
- Tax is computed correctly as 13% of (movies subtotal + service fees).
