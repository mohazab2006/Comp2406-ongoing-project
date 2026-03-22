COMP2406 Assignment 1 (W2026)

Student: Mohamed Azab
Student Number: 101331588

How to run:
- Open index.html in a browser.

Design decisions:
- When a service is selected, the "All" genre is auto-selected to show all movies immediately.
- The order summary lists movies across all services (fees and totals are computed globally).
- Service fees are shown once per service with at least one selected movie.
- Minimum-order warnings are shown per service until the minimum is met.

Extras:
- Responsive layout: columns stack on smaller screens.
- Subtle hover and active styles for genre buttons.

Notes for the TA:
- The order state is maintained in the required object shape:
  {"Stream It": [], "Movie Verse": [], "Cinema Time": []}
- All UI lists (services, genres, movies) are generated dynamically from data.js.
- Movie selection state is derived from the order object (no separate selection list).

AI disclosure:
- I used AI assistance to generate comments and a clean README because I'm horrible at that.
- I reviewed and understand all code and can explain how it works.
