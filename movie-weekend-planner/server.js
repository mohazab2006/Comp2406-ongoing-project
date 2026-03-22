const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, "Solution_From_A1");
const SERVICES_DIR = path.join(__dirname, "streamingServices");
const MAX_BODY_BYTES = 1024 * 1024;

let rootPageName = "orderForm.html";
let servicesList = [];
const servicesById = new Map();
const statsByServiceId = {};

function getMimeType(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    switch (ext) {
        case ".html":
            return "text/html; charset=utf-8";
        case ".css":
            return "text/css; charset=utf-8";
        case ".js":
            return "application/javascript; charset=utf-8";
        case ".json":
            return "application/json; charset=utf-8";
        case ".svg":
            return "image/svg+xml";
        case ".png":
            return "image/png";
        case ".jpg":
        case ".jpeg":
            return "image/jpeg";
        case ".gif":
            return "image/gif";
        case ".ico":
            return "image/x-icon";
        case ".txt":
            return "text/plain; charset=utf-8";
        default:
            return "application/octet-stream";
    }
}

function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
}

function sendText(res, statusCode, message) {
    res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(message);
}

async function fileExists(filePath) {
    try {
        await fs.promises.access(filePath, fs.constants.F_OK);
        return true;
    } catch {
        return false;
    }
}

function makeServiceSummary(service) {
    return {
        id: service.id,
        name: service.name,
        minOrder: service.minOrder,
        serviceFee: service.serviceFee
    };
}

function initializeStatsForService(service) {
    const key = String(service.id);
    if (!statsByServiceId[key]) {
        statsByServiceId[key] = {
            serviceName: service.name,
            totalMoviesOrdered: 0,
            totalRevenueExTax: 0,
            orderCount: 0,
            movieCounts: {}
        };
    }
}

function extractMoviesByServiceFromOrder(order) {
    const results = {};
    if (!order || typeof order !== "object") {
        return results;
    }

    const byServiceId = order.moviesByServiceId;
    if (byServiceId && typeof byServiceId === "object") {
        for (const [serviceId, movies] of Object.entries(byServiceId)) {
            if (Array.isArray(movies)) {
                results[String(serviceId)] = movies;
            }
        }
    }

    const byServiceName = order.moviesByServiceName || order.movies;
    if (byServiceName && typeof byServiceName === "object") {
        for (const [name, movies] of Object.entries(byServiceName)) {
            if (!Array.isArray(movies)) {
                continue;
            }
            const service = servicesList.find((s) => s.name === name);
            if (service) {
                results[String(service.id)] = movies;
            }
        }
    }

    return results;
}

function updateStatsFromOrder(order) {
    const moviesByService = extractMoviesByServiceFromOrder(order);
    for (const [serviceId, movies] of Object.entries(moviesByService)) {
        const service = servicesById.get(String(serviceId));
        if (!service || movies.length === 0) {
            continue;
        }

        initializeStatsForService(service);
        const serviceStats = statsByServiceId[String(service.id)];

        const movieSubtotal = movies.reduce((sum, movie) => {
            const price = Number(movie.price);
            return sum + (Number.isFinite(price) ? price : 0);
        }, 0);

        serviceStats.totalMoviesOrdered += movies.length;
        serviceStats.orderCount += 1;
        serviceStats.totalRevenueExTax += movieSubtotal + Number(service.serviceFee || 0);

        for (const movie of movies) {
            const label = movie && movie.title ? String(movie.title) : `Movie #${movie && movie.id ? movie.id : "Unknown"}`;
            serviceStats.movieCounts[label] = (serviceStats.movieCounts[label] || 0) + 1;
        }
    }
}

function getMostOrderedMovieTitle(movieCounts) {
    let bestTitle = "";
    let bestCount = -1;
    for (const [title, count] of Object.entries(movieCounts)) {
        if (count > bestCount) {
            bestCount = count;
            bestTitle = title;
        }
    }
    return bestTitle || "N/A";
}

function buildStatsResponse() {
    return servicesList.map((service) => {
        const serviceStats = statsByServiceId[String(service.id)] || {
            serviceName: service.name,
            totalMoviesOrdered: 0,
            totalRevenueExTax: 0,
            orderCount: 0,
            movieCounts: {}
        };
        const avg = serviceStats.orderCount > 0 ? serviceStats.totalRevenueExTax / serviceStats.orderCount : 0;
        return {
            id: service.id,
            name: service.name,
            totalMoviesOrdered: serviceStats.totalMoviesOrdered,
            totalRevenueExTax: Number(serviceStats.totalRevenueExTax.toFixed(2)),
            avgOrderCostExTax: Number(avg.toFixed(2)),
            mostOrderedMovieTitle: getMostOrderedMovieTitle(serviceStats.movieCounts)
        };
    });
}

function collectRequestBody(req, maxBytes) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let totalBytes = 0;

        req.on("data", (chunk) => {
            totalBytes += chunk.length;
            if (totalBytes > maxBytes) {
                reject(new Error("Payload too large"));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });

        req.on("end", () => {
            resolve(Buffer.concat(chunks).toString("utf8"));
        });

        req.on("error", reject);
    });
}

function safeResolvePublicPath(requestPathname) {
    const decodedPath = decodeURIComponent(requestPathname || "/");
    const relativePath = decodedPath.replace(/^\/+/, "");
    const resolved = path.resolve(PUBLIC_DIR, relativePath);
    const publicRoot = path.resolve(PUBLIC_DIR);

    if (resolved !== publicRoot && !resolved.startsWith(publicRoot + path.sep)) {
        return null;
    }
    return resolved;
}

async function serveStatic(requestPathname, res) {
    let targetPathname = requestPathname;
    if (targetPathname === "/") {
        targetPathname = "/" + rootPageName;
    } else if (targetPathname === "/stats") {
        targetPathname = "/stats.html";
    }

    const filePath = safeResolvePublicPath(targetPathname);
    if (!filePath) {
        sendText(res, 403, "Forbidden");
        return;
    }

    try {
        const stats = await fs.promises.stat(filePath);
        if (stats.isDirectory()) {
            sendText(res, 404, "Not found");
            return;
        }
        const data = await fs.promises.readFile(filePath);
        res.writeHead(200, { "Content-Type": getMimeType(filePath) });
        res.end(data);
    } catch {
        // Compatibility fallback for icon requests at root path.
        const basename = path.basename(targetPathname);
        const imageFallback = path.join(PUBLIC_DIR, "images", basename);
        try {
            const stats = await fs.promises.stat(imageFallback);
            if (stats.isDirectory()) {
                sendText(res, 404, "Not found");
                return;
            }
            const data = await fs.promises.readFile(imageFallback);
            res.writeHead(200, { "Content-Type": getMimeType(imageFallback) });
            res.end(data);
            return;
        } catch {
            sendText(res, 404, "Not found");
        }
    }
}

async function handleApiRoutes(req, res, parsedUrl) {
    const pathname = parsedUrl.pathname;

    if (req.method === "GET" && pathname === "/services") {
        const idParam = parsedUrl.query.id;
        if (idParam === undefined) {
            return sendJson(res, 200, servicesList.map(makeServiceSummary));
        }

        const service = servicesById.get(String(idParam));
        if (!service) {
            return sendJson(res, 404, { error: "Not found" });
        }
        return sendJson(res, 200, service);
    }

    if (req.method === "POST" && pathname === "/submit-order") {
        try {
            const rawBody = await collectRequestBody(req, MAX_BODY_BYTES);
            const order = JSON.parse(rawBody || "{}");
            updateStatsFromOrder(order);
            return sendJson(res, 200, { ok: true });
        } catch (error) {
            if (error && error.message === "Payload too large") {
                return sendJson(res, 413, { error: "Payload too large" });
            }
            return sendJson(res, 400, { error: "Invalid JSON body" });
        }
    }

    if (req.method === "GET" && pathname === "/stats-data") {
        return sendJson(res, 200, buildStatsResponse());
    }

    return false;
}

async function handleRequest(req, res) {
    const parsedUrl = url.parse(req.url, true);
    const apiHandled = await handleApiRoutes(req, res, parsedUrl);
    if (apiHandled !== false) {
        return;
    }

    if (req.method !== "GET") {
        sendText(res, 404, "Not found");
        return;
    }

    await serveStatic(parsedUrl.pathname, res);
}

async function loadServicesFromDisk() {
    const entries = await fs.promises.readdir(SERVICES_DIR, { withFileTypes: true });
    const jsonFiles = entries
        .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
        .map((entry) => entry.name);

    const loaded = [];
    for (const fileName of jsonFiles) {
        const fullPath = path.join(SERVICES_DIR, fileName);
        const content = await fs.promises.readFile(fullPath, "utf8");
        const parsed = JSON.parse(content);
        loaded.push(parsed);
    }

    loaded.sort((a, b) => Number(a.id) - Number(b.id));
    servicesList = loaded;
    servicesById.clear();
    for (const service of servicesList) {
        servicesById.set(String(service.id), service);
        initializeStatsForService(service);
    }
}

async function detectRootPage() {
    const indexPath = path.join(PUBLIC_DIR, "index.html");
    rootPageName = (await fileExists(indexPath)) ? "index.html" : "orderForm.html";
}

async function start() {
    await detectRootPage();
    await loadServicesFromDisk();

    const server = http.createServer((req, res) => {
        handleRequest(req, res).catch((error) => {
            console.error("Unhandled request error:", error);
            sendJson(res, 500, { error: "Internal server error" });
        });
    });

    server.listen(PORT, () => {
        console.log(`Server running at http://localhost:${PORT}`);
    });
}

start().catch((error) => {
    console.error("Server failed to start:", error);
    process.exit(1);
});
