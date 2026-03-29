const path = require("path");
const express = require("express");
const session = require("express-session");
const { ObjectId } = require("mongodb");
const { connectToDatabase } = require("./mwpDB");

const app = express();
const PORT = 3000;

app.set("view engine", "pug");
app.set("views", path.join(__dirname, "pages"));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/scripts", express.static(path.join(__dirname, "scripts")));
app.use("/styles", express.static(path.join(__dirname, "styles")));
app.use("/images", express.static(path.join(__dirname, "images")));

let db;

// Persists express-session data inside MongoDB so sessions survive restarts.
class MongoSessionStore extends session.Store {
    constructor(options = {}) {
        super();
        this.collectionName = options.collectionName || "sessions";
        this.defaultTTLms = options.ttlMs || 1000 * 60 * 60 * 24;
    }

    get(sid, callback) {
        db.collection(this.collectionName).findOne({ _id: sid })
            .then(doc => {
                if (!doc) return callback(null, null);

                if (doc.expires && doc.expires <= new Date()) {
                    return this.destroy(sid, () => callback(null, null));
                }

                callback(null, doc.session || null);
            })
            .catch(err => callback(err));
    }

    set(sid, sess, callback) {
        const expires = sess?.cookie?.expires
            ? new Date(sess.cookie.expires)
            : new Date(Date.now() + this.defaultTTLms);

        db.collection(this.collectionName).updateOne(
            { _id: sid },
            { $set: { session: sess, expires } },
            { upsert: true }
        )
            .then(() => callback && callback(null))
            .catch(err => callback && callback(err));
    }

    destroy(sid, callback) {
        db.collection(this.collectionName).deleteOne({ _id: sid })
            .then(() => callback && callback(null))
            .catch(err => callback && callback(err));
    }
}

app.use(session({
    secret: "mwp-secret-key",
    resave: false,
    saveUninitialized: false,
    store: new MongoSessionStore(),
    cookie: { maxAge: 1000 * 60 * 60 * 24 }
}));

// Returns all streaming services sorted by numeric service id.
async function getAllServices() {
    return db.collection("services").find().sort({ id: 1 }).toArray();
}

// Returns one service document by its numeric id.
async function getServiceById(serviceId) {
    return db.collection("services").findOne({ id: serviceId });
}

// Replaces mutable fields of one service document (matched by service.id).
async function updateService(service) {
    const serviceCopy = { ...service };
    delete serviceCopy._id;

    await db.collection("services").updateOne(
        { id: service.id },
        { $set: serviceCopy }
    );
}

// Returns every order document from the orders collection.
async function getAllOrders() {
    return db.collection("orders").find().toArray();
}

// Computes one service's contribution in a single order (fee + movie prices).
function orderAmountForService(order, serviceName) {
    let total = 0;
    if (order.fees && order.fees[serviceName]) total += Number(order.fees[serviceName]);

    if (order.movies && order.movies[serviceName]) {
        for (const movie of order.movies[serviceName]) {
            total += Number(movie.price || 0);
        }
    }
    return total;
}

// Builds the stats payload expected by stats.pug from services + orders data.
async function buildStatsData() {
    const [services, orders] = await Promise.all([getAllServices(), getAllOrders()]);
    const statsData = {};

    for (const service of services) {
        let totalOrdered = 0;
        let totalSales = 0;
        let validOrders = 0;
        const movieCounts = {};

        for (const order of orders) {
            const serviceMovies = order.movies?.[service.name] || [];
            totalOrdered += serviceMovies.length;

            if (serviceMovies.length > 0 || order.fees?.[service.name]) {
                validOrders += 1;
                totalSales += orderAmountForService(order, service.name);
            }

            for (const movie of serviceMovies) {
                movieCounts[movie.id] = (movieCounts[movie.id] || 0) + 1;
            }
        }

        const allMovies = Object.values(service.genres || {}).flat();
        let mostPopular = "";
        let bestCount = -1;

        for (const movieId of Object.keys(movieCounts)) {
            const count = movieCounts[movieId];
            if (count >= bestCount) {
                const movie = allMovies.find(m => m.id === Number(movieId));
                if (movie) {
                    bestCount = count;
                    mostPopular = movie.title;
                }
            }
        }

        statsData[service.name] = {
            name: service.name,
            totalOrdered,
            totalSales,
            avgCost: validOrders === 0 ? 0 : totalSales / validOrders,
            mostPopular
        };
    }

    return statsData;
}

// Checks whether the client explicitly accepts JSON in the response.
function acceptsJSON(req) {
    const accept = req.get("Accept") || "";
    return accept.includes("application/json");
}

// Standard unauthenticated response: JSON 401 for APIs, redirect for pages.
function denyUnauthenticated(req, res) {
    if (acceptsJSON(req) || req.method !== "GET") {
        return res.status(401).json({ error: "Authentication required" });
    }
    return res.redirect("/login");
}

// Standard forbidden response: JSON 403 for APIs, text 403 for pages.
function denyForbidden(req, res) {
    if (acceptsJSON(req) || req.method !== "GET") {
        return res.status(403).json({ error: "Forbidden" });
    }
    return res.status(403).send("Forbidden");
}

// Route guard: allows only authenticated users.
function requireLoggedIn(req, res, next) {
    if (!req.user) return denyUnauthenticated(req, res);
    next();
}

// Route guard: blocks authenticated users from login/register routes.
function requireLoggedOut(req, res, next) {
    if (req.user) return res.redirect("/");
    next();
}

// Route guard: allows only authenticated admin users.
function requireAdmin(req, res, next) {
    if (!req.user) return denyUnauthenticated(req, res);
    if (!req.user.admin) return denyForbidden(req, res);
    next();
}

// Access rule for /users/:uID page based on admin/self/privacy state.
function canViewUserProfile(viewer, profileUser) {
    if (!viewer || !profileUser) return false;
    if (viewer.admin) return true;
    if (String(viewer._id) === String(profileUser._id)) return true;
    return !profileUser.privacy;
}

// Resolves req.user from the session, then exposes it to all Pug templates.
app.use(async (req, res, next) => {
    try {
        if (req.session?.userId && ObjectId.isValid(req.session.userId)) {
            req.user = await db.collection("users").findOne({ _id: new ObjectId(req.session.userId) });
            if (!req.user) {
                req.session.destroy(() => {});
            }
        } else {
            req.user = null;
        }

        res.locals.currentUser = req.user || null;
        next();
    } catch (err) {
        next(err);
    }
});

// Home page (available to everyone).
app.get("/", (req, res) => {
    res.render("index", { activePage: "home" });
});

// Login form (logged-out users only).
app.get("/login", requireLoggedOut, (req, res) => {
    res.render("login", { activePage: "login", errorMessage: "" });
});

// Login submit: verifies credentials then stores user id in session.
app.post("/login", requireLoggedOut, async (req, res) => {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "").trim();

    const user = await db.collection("users").findOne({ username, password });
    if (!user) {
        return res.status(401).render("login", {
            activePage: "login",
            errorMessage: "Invalid username or password."
        });
    }

    req.session.userId = String(user._id);
    res.redirect("/");
});

// Registration form (logged-out users only).
app.get("/register", requireLoggedOut, (req, res) => {
    res.render("register", { activePage: "login", errorMessage: "", formData: { username: "", privacy: false } });
});

// Registration submit: creates non-admin user and logs them in.
app.post("/register", requireLoggedOut, async (req, res) => {
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "").trim();
    const privacy = req.body.privacy === "on";

    if (!username || !password) {
        return res.status(400).render("register", {
            activePage: "login",
            errorMessage: "Username and password are required.",
            formData: { username, privacy }
        });
    }

    const existingUser = await db.collection("users").findOne({ username });
    if (existingUser) {
        return res.status(409).render("register", {
            activePage: "login",
            errorMessage: "That username is already taken.",
            formData: { username, privacy }
        });
    }

    const result = await db.collection("users").insertOne({
        username,
        password,
        privacy,
        admin: false
    });

    req.session.userId = String(result.insertedId);
    res.redirect("/");
});

// Logout: destroys the current session.
app.get("/logout", requireLoggedIn, (req, res) => {
    req.session.destroy(() => {
        res.redirect("/");
    });
});

// Order page: provides minimal service data used by interact.js.
app.get("/order", requireLoggedIn, async (req, res) => {
    const services = await getAllServices();
    const basicServiceData = services.map(s => ({
        id: s.id,
        name: s.name,
        minOrder: s.minOrder,
        serviceFee: s.serviceFee
    }));

    res.render("orderForm", { basicServiceData, activePage: "order" });
});

// Stats page: computed from all persisted orders.
app.get("/stats", requireLoggedIn, async (req, res) => {
    const statsData = await buildStatsData();
    res.render("stats", { statsData, activePage: "stats" });
});

// Persists an order and attaches the authenticated user's MongoDB _id.
app.post("/submit-order", requireLoggedIn, async (req, res) => {
    const order = req.body || {};

    if (typeof order !== "object" || Array.isArray(order)) {
        return res.status(400).json({ error: "Invalid order payload" });
    }
    if (!order.movies || typeof order.movies !== "object") {
        return res.status(400).json({ error: "Order must include movies by service" });
    }
    if (!order.fees || typeof order.fees !== "object") {
        return res.status(400).json({ error: "Order must include service fees" });
    }
    const orderedMovies = Object.values(order.movies).flat();
    if (!Array.isArray(orderedMovies) || orderedMovies.length === 0) {
        return res.status(400).json({ error: "Order must contain at least one movie" });
    }
    for (const movie of orderedMovies) {
        if (!movie || typeof movie !== "object") {
            return res.status(400).json({ error: "Invalid movie entry in order" });
        }
        if (!movie.title || !Number.isFinite(Number(movie.price)) || !Number.isInteger(Number(movie.year))) {
            return res.status(400).json({ error: "Each ordered movie must include title, price, and year" });
        }
    }
    for (const numericField of ["subtotal", "tax", "total"]) {
        const value = Number(order[numericField]);
        if (!Number.isFinite(value) || value < 0) {
            return res.status(400).json({ error: `Invalid ${numericField}` });
        }
        order[numericField] = value;
    }

    order.user = req.user._id;
    order.createdAt = new Date();

    await db.collection("orders").insertOne(order);
    res.send("Order received");
});

// Services directory (admin only): JSON API or HTML admin page.
app.get("/services", requireAdmin, async (req, res) => {
    const services = await getAllServices();
    const basicServicesList = {
        count: services.length,
        services: services.map(s => ({ id: s.id, name: s.name }))
    };

    if (acceptsJSON(req)) {
        return res.json(basicServicesList);
    }

    res.render("services", { services: basicServicesList.services, activePage: "services" });
});

// Service details: JSON for order flow, HTML for read/edit service page.
app.get("/services/:id", requireLoggedIn, async (req, res) => {
    const id = Number(req.params.id);
    const service = await getServiceById(id);
    if (!service) return res.status(404).send("Service not found");

    if (acceptsJSON(req)) return res.json(service);
    res.render("serviceInfo", { service, activePage: req.user.admin ? "services" : "", canEdit: !!req.user.admin });
});

// Admin update: service name, minimum order, and fee.
app.put("/services/:sID/info", requireAdmin, async (req, res) => {
    const sID = Number(req.params.sID);
    const service = await getServiceById(sID);
    if (!service) return res.status(404).json({ error: "Service not found" });

    if (req.body.name !== undefined) {
        const name = String(req.body.name).trim();
        if (!name) return res.status(400).json({ error: "Service name required" });
        const duplicate = await db.collection("services").findOne({ name, id: { $ne: sID } });
        if (duplicate) return res.status(409).json({ error: "Service name already exists" });
        service.name = name;
    }
    if (req.body.minOrder !== undefined) {
        const minOrder = Number(req.body.minOrder);
        if (!Number.isFinite(minOrder) || minOrder < 0) {
            return res.status(400).json({ error: "Invalid minimum order value" });
        }
        service.minOrder = minOrder;
    }
    if (req.body.serviceFee !== undefined) {
        const serviceFee = Number(req.body.serviceFee);
        if (!Number.isFinite(serviceFee) || serviceFee < 0) {
            return res.status(400).json({ error: "Invalid service fee value" });
        }
        service.serviceFee = serviceFee;
    }

    await updateService(service);
    res.json({ success: true, service });
});

// Admin update: append a new movie to one existing genre.
app.post("/services/:sID/movies", requireAdmin, async (req, res) => {
    const sID = Number(req.params.sID);
    const service = await getServiceById(sID);
    if (!service) return res.status(404).json({ error: "Service not found" });

    const { genre, movie } = req.body;
    if (!genre || !movie) return res.status(400).json({ error: "Genre and movie required" });
    if (!service.genres[genre]) return res.status(400).json({ error: "Genre does not exist" });
    if (!movie.title || !movie.description) {
        return res.status(400).json({ error: "Movie title and description are required" });
    }

    const price = Number(movie.price);
    const year = Number(movie.year);
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Invalid movie price" });
    if (!Number.isInteger(year) || year < 1888) return res.status(400).json({ error: "Invalid movie year" });

    const allMovies = Object.values(service.genres).flat();
    const maxId = allMovies.reduce((max, m) => Math.max(max, Number(m.id) || 0), 0);
    movie.id = maxId + 1;
    movie.title = String(movie.title).trim();
    movie.description = String(movie.description).trim();
    movie.price = price;
    movie.year = year;

    service.genres[genre].push(movie);
    await updateService(service);

    res.json({ success: true, service });
});

// Admin update: create a new empty genre on a service.
app.post("/services/:sID/genres", requireAdmin, async (req, res) => {
    const sID = Number(req.params.sID);
    const service = await getServiceById(sID);
    if (!service) return res.status(404).json({ error: "Service not found" });

    const genreName = String(req.body.genre || "").trim();
    if (!genreName) return res.status(400).json({ error: "Genre name required" });
    if (!/^[A-Za-z0-9 _-]{2,30}$/.test(genreName)) {
        return res.status(400).json({ error: "Genre name contains invalid characters" });
    }
    const existingGenreName = Object.keys(service.genres).find(
        g => g.toLowerCase() === genreName.toLowerCase()
    );
    if (existingGenreName) return res.status(400).json({ error: "Genre already exists" });

    service.genres[genreName] = [];
    await updateService(service);
    res.json({ success: true, service });
});

// Admin update: remove movie by id from all genres of one service.
app.delete("/services/:sID/movies/:movieID", requireAdmin, async (req, res) => {
    const sID = Number(req.params.sID);
    const movieID = Number(req.params.movieID);

    const service = await getServiceById(sID);
    if (!service) return res.status(404).json({ error: "Service not found" });

    let deleted = false;
    for (const genre of Object.keys(service.genres)) {
        const originalLength = service.genres[genre].length;
        service.genres[genre] = service.genres[genre].filter(m => Number(m.id) !== movieID);
        if (service.genres[genre].length < originalLength) deleted = true;
    }

    if (!deleted) return res.status(404).json({ error: "Movie not found" });

    await updateService(service);
    res.json({ success: true, service });
});

// Admin update: delete one service by numeric id.
app.delete("/services/:sID", requireAdmin, async (req, res) => {
    const sID = Number(req.params.sID);
    const result = await db.collection("services").deleteOne({ id: sID });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Service not found" });
    res.json({ success: true });
});

// Admin update: create a new blank service with a generated numeric id.
app.post("/services", requireAdmin, async (req, res) => {
    const name = String(req.body.name || "").trim();
    if (!name) return res.status(400).json({ error: "Service name required" });
    const services = await getAllServices();
    const duplicate = services.find(s => String(s.name).toLowerCase() === name.toLowerCase());
    if (duplicate) return res.status(409).json({ error: "Service name already exists" });
    const maxId = services.length ? Math.max(...services.map(s => s.id)) : 0;

    const newService = {
        id: maxId + 1,
        name,
        minOrder: 0,
        serviceFee: 0,
        genres: {}
    };

    await db.collection("services").insertOne(newService);
    res.json({ success: true, service: newService });
});

// Users directory (admin only): JSON list or HTML page.
app.get("/users", requireAdmin, async (req, res) => {
    const users = await db.collection("users").find().sort({ username: 1 }).toArray();

    if (acceptsJSON(req)) {
        return res.json(users.map(user => ({
            id: String(user._id),
            username: user.username,
            privacy: !!user.privacy
        })));
    }

    res.render("users", { users, activePage: "users" });
});

// Admin update: delete a user and all their orders.
app.delete("/users/:uID", requireAdmin, async (req, res) => {
    const uID = req.params.uID;
    if (!ObjectId.isValid(uID)) return res.status(400).json({ error: "Invalid user id" });
    if (String(req.user._id) === uID) {
        return res.status(400).json({ error: "Admin cannot delete their own account." });
    }

    const targetId = new ObjectId(uID);
    const user = await db.collection("users").findOne({ _id: targetId });
    if (!user) return res.status(404).json({ error: "User not found" });

    await db.collection("users").deleteOne({ _id: targetId });
    await db.collection("orders").deleteMany({ user: targetId });

    res.json({ success: true });
});

// Profile page: self/admin always allowed, others depend on privacy flag.
app.get("/users/:uID", requireLoggedIn, async (req, res) => {
    const uID = req.params.uID;
    if (!ObjectId.isValid(uID)) return res.status(400).send("Invalid user id");

    const profileUser = await db.collection("users").findOne({ _id: new ObjectId(uID) });
    if (!profileUser) return res.status(404).send("User not found");

    if (!canViewUserProfile(req.user, profileUser)) return res.status(403).send("Forbidden");

    const orders = await db.collection("orders")
        .find({ user: profileUser._id })
        .sort({ createdAt: -1, _id: -1 })
        .toArray();

    const activePage = String(req.user._id) === String(profileUser._id) ? "profile" : "";

    res.render("userProfile", {
        profileUser,
        orders,
        activePage,
        canEdit: String(req.user._id) === String(profileUser._id)
    });
});

// Profile update: allowed for self or admin.
app.put("/users/:uID", requireLoggedIn, async (req, res) => {
    const uID = req.params.uID;
    if (!ObjectId.isValid(uID)) return res.status(400).json({ error: "Invalid user id" });

    const isSelf = String(req.user._id) === uID;
    if (!isSelf && !req.user.admin) return res.status(403).json({ error: "Forbidden" });

    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "").trim();
    const privacy = !!req.body.privacy;

    if (!username) {
        return res.status(400).json({ error: "Username is required" });
    }

    const duplicate = await db.collection("users").findOne({
        username,
        _id: { $ne: new ObjectId(uID) }
    });
    if (duplicate) return res.status(409).json({ error: "Username already in use" });

    const updates = { username, privacy };
    if (password.length > 0) updates.password = password;

    await db.collection("users").updateOne(
        { _id: new ObjectId(uID) },
        { $set: updates }
    );

    res.json({ success: true });
});

// Fallback 404 handler.
app.use((req, res) => {
    res.status(404).send("Not Found");
});

// Centralized error handler for both HTML and API routes.
app.use((err, req, res, next) => {
    console.error(err);
    if (acceptsJSON(req) || req.method !== "GET") {
        return res.status(500).json({ error: "Server error" });
    }
    res.status(500).send("Server error");
});

// Startup log to verify initializeDatabase.js populated required collections.
async function logDatabaseState() {
    const services = await db.collection("services").find().toArray();
    console.log("Here are the streaming services in the database:");
    services.forEach(p => console.log(JSON.stringify(p, null, 2)));

    const users = await db.collection("users").find().toArray();
    console.log("Here are the users in the database:");
    users.forEach(p => console.log(JSON.stringify(p, null, 2)));

    const orders = await db.collection("orders").find().toArray();
    console.log("Here are the orders in the database:");
    orders.forEach(p => console.log(JSON.stringify(p, null, 2)));
}

// Initializes DB connection first, then starts HTTP server.
async function startServer() {
    db = await connectToDatabase();

    await logDatabaseState();

    app.listen(PORT, () => {
        console.log(`"Weekend Movie" Planner Server running on http://localhost:${PORT}`);
    });
}

startServer().catch(err => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
