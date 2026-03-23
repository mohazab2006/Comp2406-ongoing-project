// ─────────────────────────────────────────────────────────────────────────────
// serviceInfo.js  –  Client-side logic for the Service Detail page (/services/:sID)
//
// Responsibilities:
//   • Save changes to service info (name, fee, min order) via PUT
//   • Add a new genre to the service via POST
//   • Add a new movie to a genre via POST
//   • Delete a movie from the service via DELETE
//   • Show alert messages for success or failure on every action
//   • Reload the page after genre/movie changes so the UI stays in sync
// ─────────────────────────────────────────────────────────────────────────────

// ── Get the Service ID from the URL ──────────────────────────────────────────
// The current page URL is /services/:sID, so the last path segment is the ID.
const pathParts = window.location.pathname.split("/");
const sID = pathParts[pathParts.length - 1];


// ── request (helper) ──────────────────────────────────────────────────────────
// A small utility that wraps fetch to always return { ok, text } regardless of
// whether the request succeeded or failed.  This avoids repeating the same
// .then(res => res.text().then(text => ({ ok: res.ok, text }))) pattern everywhere.
//
// Parameters:
//   url    – the endpoint to call
//   method – HTTP method ("GET", "POST", "PUT", "DELETE")
//   body   – optional object to send as the JSON request body
function request(url, method, body) {
    const opts = {
        method,
        headers: { "Content-Type": "application/json" }
    };
    // Only attach a body for requests that send data
    if (body !== undefined) opts.body = JSON.stringify(body);
    return fetch(url, opts).then(res => res.text().then(text => ({ ok: res.ok, text })));
}


// ── Save Changes ───────────────────────────────────────────────────────────────
// Fires when the "Save Changes" button is clicked.
// Reads the current values from the name, serviceFee, and minOrder input fields
// and sends them to the server via PUT /services/:sID.
document.getElementById("saveChanges").addEventListener("click", () => {
    const name       = document.getElementById("serviceName").value.trim();
    const serviceFee = parseFloat(document.getElementById("serviceFee").value);
    const minOrder   = parseFloat(document.getElementById("minOrder").value);

    // Client-side validation: service name must not be blank
    if (!name) {
        alert("Service name must not be blank.");
        return;
    }

    // Send the updated fields to the server
    request(`/services/${sID}`, "PUT", { name, serviceFee, minOrder })
    .then(({ ok, text }) => {
        // Inform the user whether the save succeeded or failed
        alert(ok ? "Changes saved successfully!" : "Could not save changes: " + text);
    })
    .catch(err => alert("Error: " + err));
});


// ── Add Genre ──────────────────────────────────────────────────────────────────
// Fires when the "Add Genre" button is clicked.
// Reads the genre name from the text field, validates it is not blank,
// then POSTs it to POST /services/:sID/genres.
// Reloads the page on success so the new genre appears in the dropdown and list.
document.getElementById("addGenre").addEventListener("click", () => {
    const genreInput = document.getElementById("genreName");
    const genre      = genreInput.value.trim();

    // Client-side validation: genre name must not be blank
    if (!genre) {
        alert("Genre name must not be blank.");
        return;
    }

    // Send the new genre name to the server
    request(`/services/${sID}/genres`, "POST", { genre })
    .then(({ ok, text }) => {
        alert(ok ? "Genre added successfully!" : "Could not add genre: " + text);
        // Reload so the genre appears in the dropdown and movie-list section
        if (ok) location.reload();
    })
    .catch(err => alert("Error: " + err));
});


// ── Add Movie ──────────────────────────────────────────────────────────────────
// Fires when the "Add Movie" button is clicked (only present when genres exist).
// Reads all movie fields and the selected genre, validates nothing is blank,
// then POSTs the movie to POST /services/:sID/movies.
// Reloads the page on success so the new movie appears in the grouped list.
const addMovieBtn = document.getElementById("addMovie");
if (addMovieBtn) {  // guard: button may not exist if there are no genres yet
    addMovieBtn.addEventListener("click", () => {
        const genreSelect = document.getElementById("genreSelect");
        const genre       = genreSelect ? genreSelect.value : "";
        const title       = document.getElementById("movieTitle").value.trim();
        const description = document.getElementById("movieDesc").value.trim();
        const year        = document.getElementById("movieYear").value.trim();
        const price       = document.getElementById("moviePrice").value.trim();

        // A genre must be selected from the dropdown
        if (!genre) {
            alert("Please select a genre first.");
            return;
        }

        // All four movie fields are required
        if (!title || !description || !year || !price) {
            alert("All movie fields (title, description, year, price) are required.");
            return;
        }

        // Send the new movie to the server, grouped under the selected genre
        request(`/services/${sID}/movies`, "POST", {
            genre,
            movie: { title, description, year, price }
        })
        .then(({ ok, text }) => {
            alert(ok ? "Movie added successfully!" : "Could not add movie: " + text);
            // Reload so the new movie appears in the grouped table at the bottom
            if (ok) location.reload();
        })
        .catch(err => alert("Error: " + err));
    });
}


// ── Delete Movie ───────────────────────────────────────────────────────────────
// Attaches a click handler to every remove icon (remove.svg) in the movie table.
// Asks the user to confirm, then sends DELETE /services/:sID/movies/:mID.
// Reloads the page on success so the deleted movie disappears from the list.
// The movie ID is stored in each icon's data-id attribute.
document.querySelectorAll(".remove-img").forEach(img => {
    img.addEventListener("click", () => {
        const mID = img.dataset.id; // movie ID from the element's data attribute

        // Confirm with the user before permanently deleting
        if (!confirm("Are you sure you want to delete this movie?")) return;

        // Send the delete request to the server
        request(`/services/${sID}/movies/${mID}`, "DELETE")
        .then(({ ok, text }) => {
            alert(ok ? "Movie deleted successfully." : "Could not delete movie: " + text);
            // Reload so the deleted movie no longer appears in the table
            if (ok) location.reload();
        })
        .catch(err => alert("Error: " + err));
    });
});
