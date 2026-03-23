Mohamed Azab  
101331588  
COMP2406 – Assignment 3  
"Movie Weekend Planner" – Express + Pug Application  

---

## Overview

This project is a full-stack web application designed to help users plan a movie weekend by selecting films from various streaming services. The application was initially developed in Assignment 2 using a basic Node.js HTTP server and has been refactored in Assignment 3 to use Express and Pug for improved structure and maintainability.

Key aspects of the application include:

- Server-side rendering using Pug templates  
- A reusable header partial shared across all pages  
- An admin interface for managing services, genres, and movies  
- RESTful API routes supporting full CRUD operations  
- Dynamic statistics that update based on user activity  

---

## Features

### User Features

- Browse available streaming services  
- Filter movies by genre  
- Add and remove movies from an order  
- View real-time order totals (subtotal, tax, total)  
- Submit an order  
- View statistics, including:
  - Total number of movies ordered  
  - Total sales per streaming service  
  - Average order cost  
  - Most popular movie  

### Admin Features

- View all streaming services  
- Add new streaming services  
- Delete existing services  
- Edit service details (name, service fee, minimum order)  
- Add new genres to a service  
- Add new movies to a service  
- Delete movies from a service  

---

## Technologies Used

- Node.js  
- Express.js  
- Pug (template engine)  
- JavaScript  
- CSS  
- JSON (in-memory data storage)  

---

## Project Structure

project/  
├── server.js  
├── package.json  
├── README.txt  
├── views/  
│   ├── index.pug  
│   ├── orderForm.pug  
│   ├── stats.pug  
│   ├── services.pug  
│   ├── serviceInfo.pug  
│   └── partials/header.pug  
├── public/  
│   ├── styles/styles.css  
│   ├── scripts/  
│   │   ├── interact.js  
│   │   ├── services.js  
│   │   └── serviceInfo.js  
│   └── images/  
├── streamingServices/  

---

## How to Run the Application

1. Install dependencies:
   npm install  

2. Start the server:
   node server.js  

3. Open in your browser:
   http://localhost:3000  

---

## Routes

### Page Routes

- GET /  
- GET /order  
- GET /stats  
- GET /services  
- GET /services/:sID  

### API / Action Routes

- POST /submit-order  
- POST /services  
- DELETE /services/:sID  
- PUT /services/:sID  
- POST /services/:sID/genres  
- POST /services/:sID/movies  
- DELETE /services/:sID/movies/:mID  

---

## Design Decisions

The application was refactored to use Express and Pug to improve code organization, reduce redundancy, and simplify rendering logic. A shared header partial ensures consistent layout across all pages.

Streaming services are structured as objects containing service metadata and a mapping of genres to movies. This design supports efficient grouping and simplifies updates.

All data is stored in memory, which aligns with the scope of the assignment while keeping implementation straightforward.

Statistics functions are built to handle edge cases gracefully, ensuring the application remains stable even when services or movies are removed.

Movie IDs are generated dynamically to guarantee uniqueness across all services.

---

## Edge Cases Handled

- Empty inputs for services, genres, or movies are rejected  
- Duplicate genres are prevented  
- Invalid service or movie IDs return appropriate errors  
- Deleting services or movies does not break statistics calculations  
- Services with no orders are handled correctly  
- Minimum order requirements are enforced  


---