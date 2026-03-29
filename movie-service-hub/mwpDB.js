
// Get the MongoClient class from the mongodb module.
const { MongoClient } = require("mongodb");

// Connection URL for the MongoDB server (default MongoDB port is 27017).
const url = "mongodb://127.0.0.1:27017"; 
const dbName = "mwp";        // This is the name of our database ("Movie Weekend Planner")

// Create a MongoClient instance
const client = new MongoClient(url);

let db = null;   // The database connection (null upon start)

// Connects once and caches the active database handle.
async function connectToDatabase() {
    if (!db) { // If not already connected, connect now
        try {
            await client.connect();
            db = client.db(dbName);
            console.log("Connected to MongoDB: " + dbName);
        } catch (err) {
            console.error("Error connecting to MongoDB:", err);
            throw err; // re-throw this error so that the caller knows it failed
        }
    }
    return db;
}

// Closes the client connection and clears cached handle.
async function disconnectFromDatabase() {
    try {
        await client.close();
        db = null;  // Reset so next call to connectToDatabase() works properly
        console.log("Disconnected from MongoDB: " + dbName);
    } catch (err) {
        console.error("Error disconnecting from MongoDB:", err);
    }
}

module.exports = { connectToDatabase, disconnectFromDatabase };
