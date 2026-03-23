// ─────────────────────────────────────────────────────────────────────────────
// server.js  –  COMP2406 Assignment 3
// "Movie Weekend" Planner – Express + Pug server
//
// Responsibilities:
//   • Serve all Pug-rendered pages (home, order form, stats, admin)
//   • Manage streaming-service data in memory (loaded from JSON files)
//   • Expose REST routes for viewing and editing services, genres and movies
//   • Record order history and compute statistics
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const fs      = require('fs');
const path    = require('path');

const app = express();

// ─── View Engine ─────────────────────────────────────────────────────────────
// Tell Express to use Pug for rendering .pug template files
app.set('view engine', 'pug');
app.set('views', path.join(__dirname, 'views'));

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());                                        // parse JSON request bodies
app.use(express.urlencoded({ extended: true }));               // parse URL-encoded bodies
app.use(express.static(path.join(__dirname, 'public')));       // serve static files (CSS, JS, images)

// ─── Request Logger ───────────────────────────────────────────────────────────
// Logs every incoming request and its final HTTP status code to the console.
// Useful for debugging and verifying that routes respond correctly.
app.use((req, res, next) => {
    res.on('finish', () => console.log(`${req.method} ${req.url} → ${res.statusCode}`));
    next();
});

// ─── Load Streaming Services on Startup ──────────────────────────────────────
// Read every .json file from the streamingServices/ directory and store the
// parsed objects in the streamingServices array.  This is done once at startup
// so the data is always available in memory while the server is running.
let streamingServices = [];
const ssDir = path.join(__dirname, 'streamingServices');
for (const file of fs.readdirSync(ssDir)) {
    if (file.endsWith('.json')) {
        const raw = fs.readFileSync(path.join(ssDir, file), 'utf-8');
        streamingServices.push(JSON.parse(raw));
    }
}

// ─── Order History ────────────────────────────────────────────────────────────
// Stores every submitted order as an object with this shape:
// {
//   fees:     { "Service Name": feeAmount, ... },
//   subtotal: number,
//   tax:      number,
//   total:    number,
//   movies:   { "Service Name": [ { id, title, price, ... }, ... ], ... }
// }
let orderHistory = [];


// ════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ════════════════════════════════════════════════════════════════════════════

/**
 * getServiceById – looks up a streaming service by its numeric ID.
 * Accepts both string and number so route params can be passed directly.
 * Returns the service object, or undefined if no match is found.
 */
function getServiceById(id) {
    return streamingServices.find(s => s.id === parseInt(id));
}

/**
 * getNextServiceId – generates a new unique service ID.
 * Finds the current highest ID in the array and returns one more.
 * Returns 1 if no services exist yet.
 */
function getNextServiceId() {
    if (streamingServices.length === 0) return 1;
    return Math.max(...streamingServices.map(s => s.id)) + 1;
}

/**
 * getNextMovieId – generates a new movie ID that is globally unique
 * across ALL services and ALL genres.
 * Scans every movie in every genre of every service to find the current
 * maximum, then returns max + 1.
 */
function getNextMovieId() {
    let maxId = 0;
    for (const service of streamingServices) {
        for (const movies of Object.values(service.genres)) {
            for (const movie of movies) {
                if (movie.id > maxId) maxId = movie.id;
            }
        }
    }
    return maxId + 1;
}

/**
 * addService – creates a new streaming service with default values
 * and appends it to the in-memory streamingServices array.
 * Returns the newly created service object.
 */
function addService(name) {
    const newService = {
        id:         getNextServiceId(),  // globally unique service ID
        name:       name.trim(),
        minOrder:   0,                   // default minimum order amount
        serviceFee: 0,                   // default service fee
        genres:     {}                   // starts with no genres or movies
    };
    streamingServices.push(newService);
    return newService;
}

/**
 * updateService – updates the name, serviceFee, and/or minOrder of an
 * existing service.  Only updates fields that are provided in the object.
 *
 * IMPORTANT: When the service name changes, all existing order history entries
 * are updated to use the new name.  Order history uses service names as keys
 * (e.g. order.fees["Cinema Time"], order.movies["Cinema Time"]), so failing to
 * rename those keys would cause the statistics to lose all prior orders for
 * this service after a rename.
 *
 * Returns the updated service, or null if the service ID is not found.
 */
function updateService(id, { name, serviceFee, minOrder }) {
    const service = getServiceById(id);
    if (!service) return null;

    // Handle name change — must also patch order history keys
    if (name !== undefined && name.trim() !== service.name) {
        const oldName = service.name;
        const newName = name.trim();

        // Walk every historical order and rename the keys that reference this service
        for (const order of orderHistory) {
            // Rename the fee entry (if this service was used in that order)
            if (order.fees && order.fees[oldName] !== undefined) {
                order.fees[newName] = order.fees[oldName];
                delete order.fees[oldName];
            }
            // Rename the movies entry (always present as an array, even if empty)
            if (order.movies && order.movies[oldName] !== undefined) {
                order.movies[newName] = order.movies[oldName];
                delete order.movies[oldName];
            }
        }

        service.name = newName; // apply the rename to the service itself
    }

    // Update fee and minimum order if provided
    if (serviceFee !== undefined) service.serviceFee = parseFloat(serviceFee);
    if (minOrder   !== undefined) service.minOrder   = parseFloat(minOrder);

    return service;
}

/**
 * deleteService – removes a service from the in-memory array by ID.
 * Returns true if the service was found and removed, false otherwise.
 * Note: existing orders that reference this service are kept in orderHistory
 * but are simply skipped when computing statistics for active services.
 */
function deleteService(id) {
    const index = streamingServices.findIndex(s => s.id === parseInt(id));
    if (index === -1) return false;
    streamingServices.splice(index, 1);  // remove 1 element at the found index
    return true;
}

/**
 * addGenre – adds a new, empty genre to a service's genres object.
 * Returns:
 *   true  – genre was added successfully
 *   false – genre already exists in this service (duplicate)
 *   null  – service ID was not found
 */
function addGenre(serviceId, genreName) {
    const service = getServiceById(serviceId);
    if (!service) return null;

    // Prevent duplicate genres (case-sensitive check)
    if (service.genres[genreName] !== undefined) return false;

    // Add the genre as an empty array (no movies yet)
    service.genres[genreName] = [];
    return true;
}

/**
 * addMovie – adds a new movie to a specific genre within a service.
 * Assigns the movie a globally unique ID using getNextMovieId().
 * Returns:
 *   the new movie object  – on success
 *   null                  – if the service or genre was not found
 */
function addMovie(serviceId, genreName, movieData) {
    const service = getServiceById(serviceId);
    if (!service) return null;

    // Make sure the genre exists before trying to add to it
    if (service.genres[genreName] === undefined) return null;

    const movie = {
        id:          getNextMovieId(),           // unique across ALL services
        title:       movieData.title.trim(),
        description: movieData.description.trim(),
        year:        parseInt(movieData.year),
        price:       parseFloat(movieData.price)
    };
    service.genres[genreName].push(movie);
    return movie;
}

/**
 * deleteMovie – removes a movie (by its ID) from whichever genre it belongs
 * to inside the given service.  Searches all genres because the caller only
 * knows the movie ID, not which genre it is in.
 * Returns:
 *   true  – movie was found and removed
 *   false – movie ID was not found in this service
 *   null  – service ID was not found
 */
function deleteMovie(serviceId, movieId) {
    const service = getServiceById(serviceId);
    if (!service) return null;

    const mId = parseInt(movieId);

    // Search every genre for the movie
    for (const genre in service.genres) {
        const idx = service.genres[genre].findIndex(m => m.id === mId);
        if (idx !== -1) {
            service.genres[genre].splice(idx, 1);  // remove the movie
            return true;
        }
    }
    return false; // movie not found in any genre of this service
}


// ════════════════════════════════════════════════════════════════════════════
// STATS HELPER FUNCTIONS
// ════════════════════════════════════════════════════════════════════════════

/**
 * calcTotalMovies – counts how many movies from a given service have been
 * ordered across all orders in the order history.
 * Guards against orders that have no entry for this service (e.g., orders
 * placed before the service was added).
 */
function calcTotalMovies(serviceName) {
    let count = 0;
    for (const order of orderHistory) {
        const movies = order.movies[serviceName];
        if (movies) count += movies.length;  // skip if this service wasn't in the order
    }
    return count;
}

/**
 * calcTotalSales – sums all revenue earned from a given service across all
 * orders.  Revenue includes both the per-order service fee and each movie's
 * rental price.
 */
function calcTotalSales(serviceName) {
    let total = 0;
    for (const order of orderHistory) {
        // Add the service fee for orders that included this service
        if (order.fees && order.fees[serviceName]) total += order.fees[serviceName];

        // Add the price of every movie rented from this service
        const movies = order.movies[serviceName];
        if (movies) {
            for (const movie of movies) total += movie.price;
        }
    }
    return total;
}

/**
 * calcAvgOrder – calculates the average amount spent per order on a given
 * service.  Only orders that actually included this service are counted.
 * Returns 0 if the service has never been ordered from.
 */
function calcAvgOrder(serviceName) {
    let allOrdersTotal = 0;
    let validOrders    = 0;

    for (const order of orderHistory) {
        // Skip orders where this service was not used
        if (!order.fees || !order.fees[serviceName]) continue;

        // Start with the service fee, then add each movie's price
        let orderTotal = order.fees[serviceName];
        const movies   = order.movies[serviceName];
        if (movies) {
            for (const movie of movies) orderTotal += movie.price;
        }

        allOrdersTotal += orderTotal;
        validOrders++;
    }

    // Avoid division by zero when no orders exist for this service
    return validOrders === 0 ? 0 : allOrdersTotal / validOrders;
}

/**
 * findMostPopular – finds the title of the most frequently ordered movie for
 * a given service.
 *
 * IMPORTANT: Only movies that STILL EXIST in the service are considered.
 * If the most-ordered movie was deleted, this function correctly falls back
 * to the next most popular movie rather than crashing or returning stale data.
 *
 * Returns the movie title string, or '' if no movies have been ordered.
 */
function findMostPopular(service) {
    // Build a set of IDs for movies that currently exist in this service
    const allMovies      = Object.values(service.genres).flat();
    const activeMovieIds = new Set(allMovies.map(m => m.id));

    // Count how many times each (still-existing) movie was ordered
    const counts = {};
    for (const order of orderHistory) {
        const movies = order.movies[service.name];
        if (!movies) continue;
        for (const movie of movies) {
            // Only tally movies that haven't been deleted
            if (activeMovieIds.has(movie.id))
                counts[movie.id] = (counts[movie.id] || 0) + 1;
        }
    }

    // Find the movie ID with the highest order count
    let bestCount = -1;
    let bestId    = null;
    for (const movieId in counts) {
        if (counts[movieId] > bestCount) {
            bestCount = counts[movieId];
            bestId    = parseInt(movieId);
        }
    }

    // Return the title of the winning movie (if one exists)
    if (bestId !== null) {
        const movie = allMovies.find(m => m.id === bestId);
        return movie ? movie.title : '';
    }
    return ''; // no orders yet for this service
}

/**
 * buildStatsData – compiles a statistics summary for every currently active
 * streaming service and returns it as an object keyed by service name.
 * This object is passed directly to the stats.pug template for rendering.
 */
function buildStatsData() {
    const statsData = {};
    for (const service of streamingServices) {
        statsData[service.name] = {
            name:         service.name,
            totalOrdered: calcTotalMovies(service.name),
            totalSales:   calcTotalSales(service.name),
            avgCost:      calcAvgOrder(service.name),
            mostPopular:  findMostPopular(service)
        };
    }
    return statsData;
}


// ════════════════════════════════════════════════════════════════════════════
// PAGE ROUTES
// ════════════════════════════════════════════════════════════════════════════

// GET /  –  Render the home page
app.get('/', (req, res) => {
    res.render('index', { page: 'home' });
});

// GET /order  –  Render the order form page
// Only the basic service data (id, name, serviceFee, minOrder) is passed to
// the template — genres and movies are NOT included here.  The client fetches
// the full service detail on demand when the user selects a service.
app.get('/order', (req, res) => {
    const basicServices = streamingServices.map(s => ({
        id:         s.id,
        name:       s.name,
        serviceFee: s.serviceFee,
        minOrder:   s.minOrder
    }));
    res.render('orderForm', { page: 'order', services: basicServices });
});

// GET /stats  –  Render the statistics page
// All stats are computed server-side; no client-side fetch is needed.
app.get('/stats', (req, res) => {
    const statsData = buildStatsData();
    res.render('stats', { page: 'stats', statsData });
});

// POST /submit-order  –  Accept and store an order, then render the stats page
// The order object is sent as JSON from the client (interact.js).
app.post('/submit-order', (req, res) => {
    try {
        orderHistory.push(req.body);          // save the order to history
        const statsData = buildStatsData();   // recompute stats with new order
        res.render('stats', { page: 'stats', statsData });
    } catch (e) {
        console.error(e);
        res.status(400).send('Invalid order data');
    }
});

// GET /services  –  List all streaming services
// Responds with HTML (services.pug) or JSON depending on the Accept header.
// JSON format: { "count": n, "services": [ { id, name }, ... ] }
app.get('/services', (req, res) => {
    const accept = req.get('Accept') || '';
    if (accept.includes('application/json')) {
        // API / client-side request → return compact JSON (id + name only)
        res.json({
            count:    streamingServices.length,
            services: streamingServices.map(s => ({ id: s.id, name: s.name }))
        });
    } else {
        // Browser request → render the admin services list page
        res.render('services', { page: 'services', services: streamingServices });
    }
});

// GET /services/:sID  –  Get a single streaming service by ID
// Responds with HTML (serviceInfo.pug) or the full JSON object depending on
// the Accept header.  Returns 404 if the service ID does not exist.
app.get('/services/:sID', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    const accept = req.get('Accept') || '';
    if (accept.includes('application/json')) {
        // API / client-side request → return the complete service object
        res.json(service);
    } else {
        // Browser request → render the admin service-detail page
        res.render('serviceInfo', { page: 'serviceInfo', service });
    }
});


// ════════════════════════════════════════════════════════════════════════════
// ACTION ROUTES
// ════════════════════════════════════════════════════════════════════════════

// POST /services  –  Add a new streaming service
// Expects JSON body: { "name": "Service Name" }
// Returns 400 if the name is blank, 201 + the new service object on success.
app.post('/services', (req, res) => {
    const { name } = req.body;

    // Validate: name must be provided and not just whitespace
    if (!name || name.trim().length === 0) {
        return res.status(400).send('Service name must not be blank');
    }

    const newService = addService(name);
    res.status(201).json({ message: 'Service added successfully', service: newService });
});

// DELETE /services/:sID  –  Remove a streaming service by ID
// Returns 404 if the service does not exist, 200 on success.
app.delete('/services/:sID', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    deleteService(req.params.sID);
    res.json({ message: 'Service deleted successfully' });
});

// PUT /services/:sID  –  Update a service's name, fee, and/or minimum order
// Expects JSON body: { "name": "...", "serviceFee": 1.99, "minOrder": 4.00 }
// Returns 404 if the service does not exist, 200 + updated service on success.
app.put('/services/:sID', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    const updated = updateService(req.params.sID, req.body);
    res.json({ message: 'Service updated successfully', service: updated });
});

// POST /services/:sID/genres  –  Add a new genre to a service
// Expects JSON body: { "genre": "Genre Name" }
// Returns 404 if service not found, 400 if name is blank or duplicate, 201 on success.
app.post('/services/:sID/genres', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    const { genre } = req.body;

    // Validate: genre name must be provided and not just whitespace
    if (!genre || genre.trim().length === 0) {
        return res.status(400).send('Genre name must not be blank');
    }

    const result = addGenre(req.params.sID, genre.trim());
    if (result === false) return res.status(400).send('Genre already exists in this service');

    res.status(201).json({ message: 'Genre added successfully' });
});

// POST /services/:sID/movies  –  Add a new movie to a specific genre
// Expects JSON body: { "genre": "...", "movie": { title, description, year, price } }
// Returns 404 if service not found, 400 for missing/invalid data, 201 on success.
app.post('/services/:sID/movies', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    const { genre, movie } = req.body;

    // Both genre and movie fields must be present in the request body
    if (!genre || !movie) return res.status(400).send('Missing genre or movie data');

    // The specified genre must already exist in this service
    if (!service.genres.hasOwnProperty(genre)) {
        return res.status(400).send('Genre does not exist in this service');
    }

    // All four movie fields are required
    if (!movie.title || !movie.description || !movie.year || !movie.price) {
        return res.status(400).send('All movie fields (title, description, year, price) are required');
    }

    const newMovie = addMovie(req.params.sID, genre, movie);
    if (!newMovie) return res.status(400).send('Could not add movie');

    res.status(201).json({ message: 'Movie added successfully', movie: newMovie });
});

// DELETE /services/:sID/movies/:mID  –  Remove a movie from a service
// Returns 404 if either the service or movie ID is not found, 200 on success.
app.delete('/services/:sID/movies/:mID', (req, res) => {
    const service = getServiceById(req.params.sID);
    if (!service) return res.status(404).send('Service not found');

    const result = deleteMovie(req.params.sID, req.params.mID);
    if (result === null)  return res.status(404).send('Service not found');
    if (result === false) return res.status(404).send('Movie not found');

    res.json({ message: 'Movie deleted successfully' });
});


// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(3000, () => {
    console.log('"Movie Weekend" Planner Server running on http://localhost:3000');
});
