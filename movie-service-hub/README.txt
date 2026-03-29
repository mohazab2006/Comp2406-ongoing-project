COMP2406 Assignment 4 - MongoDB and User Sessions
Student Name: Mohamed Azab
Student ID: 101331588

====================================
FAST START (DO THIS EXACT ORDER)
====================================
1) Open Command Prompt (not PowerShell).
2) Go to the project folder:
3) Install packages:
   npm init -y
   npm install express pug express-session mongodb
4) In a SECOND Command Prompt, start MongoDB:
   mkdir C:\data\db
   "C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe" --dbpath=C:\data\db --bind_ip 127.0.0.1
5) Back in the project terminal, initialize DB:
   node initializeDatabase.js
6) Start the app:
   node server.js
7) Open:
   http://localhost:3000

====================================
DEFAULT ACCOUNTS
====================================
- Admin: admin / admin
- Non-admin example: Jen / Jen
- Other seeded users are in initializeDatabase.js (password = username)

====================================
WHAT IS STORED IN MONGODB
====================================
Database: mwp
Collections:
- services
- users
- orders
- sessions

Note: Project uses mongodb://127.0.0.1:27017 (not localhost) to avoid ::1 IPv6 issues on some Windows setups.

====================================
FEATURES IMPLEMENTED
====================================
- Login, logout, register with session support
- Role-based authorization (logged-out / non-admin / admin)
- Order placement and statistics
- Services admin page and service edit operations
- Users admin page and user delete
- User profile page with privacy setting and order history

====================================
MINIMUM TEST CHECKLIST
====================================
1) Invalid login shows error.
2) Register a new user and verify auto-login.
3) Non-admin does not see Users/Services links.
4) Admin sees Users and Services links.
5) Place an order and verify it appears in profile order history.
6) Turn privacy ON for a user; verify behavior from admin/non-admin views.
7) Logged-out users cannot access /order, /stats, /users, /services.
8) Non-admin users cannot access admin routes.

====================================
ROUTE AUTH EXPECTATION (SUMMARY)
====================================
Public:
- GET /
- GET/POST /login
- GET/POST /register

Logged-in users:
- GET /logout
- GET /order
- GET /stats
- POST /submit-order
- GET /users/:uID
- PUT /users/:uID
- GET /services/:sID

Admin only:
- GET /users
- DELETE /users/:uID
- GET /services
- POST /services
- DELETE /services/:sID
- PUT /services/:sID/info
- POST /services/:sID/genres
- POST /services/:sID/movies
- DELETE /services/:sID/movies/:movieID
