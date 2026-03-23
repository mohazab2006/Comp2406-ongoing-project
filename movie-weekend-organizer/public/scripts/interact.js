// ─────────────────────────────────────────────────────────────────────────────
// interact.js  –  Client-side logic for the Order Form page (/order)
//
// Responsibilities:
//   • Read server-injected service data (no fetch on page load)
//   • Fetch full service details (genres + movies) when a service is selected
//   • Display genres and movies for the selected service
//   • Manage the current order (add/remove movies, calculate totals)
//   • Submit the completed order to the server
// ─────────────────────────────────────────────────────────────────────────────

// ── DOM Element References ────────────────────────────────────────────────────
// Grab all the page elements we'll need to read from or update
const serviceSelect   = document.getElementById("serviceSelect");
const minOrderEl      = document.getElementById("minOrder");
const serviceFeeEl    = document.getElementById("serviceFee");
const genreListEl     = document.getElementById("genreList");
const movieListEl     = document.getElementById("movieList");
const moviesContainer = document.getElementById("moviesContainer");
const feesTotal       = document.getElementById("totalFees");
const subtotalEl      = document.getElementById("subtotal");
const taxEl           = document.getElementById("tax");
const totalEl         = document.getElementById("total");
const minOrderMsg     = document.getElementById("minOrderMsg");
const submitOrderBtn  = document.getElementById("submitOrder");
const orderList       = document.getElementById("orderList");

// ── State Variables ───────────────────────────────────────────────────────────
// streamingServicesData is a global var injected by the server into orderForm.pug
// It holds basic info only: id, name, serviceFee, minOrder (no genres/movies)
let streamingServices = null;  // will be set from streamingServicesData on load
let currentService    = null;  // full service object fetched when user picks a service
let currentGenre      = "All"; // which genre tab is currently active
let currentOrder      = {};    // accumulates the user's selections


// ── Initialise on Page Load ───────────────────────────────────────────────────
// Use the server-injected data instead of fetching /services.
// The <select> dropdown options are already rendered by the server (Pug template),
// so we only need to initialise the JS state variables here.
window.addEventListener("DOMContentLoaded", () => {
    streamingServices = streamingServicesData; // assigned from server-rendered script block
    eraseOrder();  // set up an empty order structure with slots for each service
});


// ── eraseOrder ────────────────────────────────────────────────────────────────
// Resets currentOrder to an empty state.
// Creates an empty movies array for every service so we can safely add to any
// service at any time without checking whether the key exists first.
function eraseOrder() {
    currentOrder = {
        fees:     {},  // service name → fee amount (populated when movies are added)
        subtotal: 0,
        tax:      0,
        total:    0,
        movies:   {}   // service name → array of ordered movie objects
    };
    // Pre-create an empty slot for each service
    for (const service of streamingServices)
        currentOrder.movies[service.name] = [];
}


// ── Service Selection ─────────────────────────────────────────────────────────
// Fires when the user picks a service from the dropdown.
// Fetches the full service data (including genres and movies) from the server
// using the /services/:sID route with Accept: application/json.
serviceSelect.addEventListener("change", () => {
    const selectedServiceID = parseInt(serviceSelect.value);

    // If the placeholder option was selected, clear the display
    if (!selectedServiceID) {
        currentService = null;
        minOrderEl.textContent    = "";
        serviceFeeEl.textContent  = "";
        genreListEl.innerHTML     = "";
        moviesContainer.innerHTML = "";
        return;
    }

    // Fetch full service data (genres + movies) for the selected service
    fetch("/services/" + selectedServiceID, {
        headers: { "Accept": "application/json" }  // tell server we want JSON, not HTML
    })
    .then(res => res.json())
    .then(data => {
        currentService = data;
        currentGenre   = "All"; // reset to show all genres on service change

        // Show the service's fee and minimum order requirement
        minOrderEl.textContent   = `Minimum Order: $${currentService.minOrder.toFixed(2)}`;
        serviceFeeEl.textContent = `Service Fee: $${currentService.serviceFee.toFixed(2)}`;

        // Rebuild the genre tabs and movie list for this service
        displayGenres();
        displayMovies();
    })
    .catch(err => {
        console.error("Error fetching service data:", err);
        genreListEl.innerHTML     = "";
        moviesContainer.innerHTML = "";
        currentService = null;
    });
});


// ── displayGenres ─────────────────────────────────────────────────────────────
// Builds the genre navigation bar for the currently selected service.
// Creates an "All" tab followed by one tab per genre.
// Clicking a tab updates currentGenre and re-renders the movie list.
function displayGenres() {
    genreListEl.innerHTML = ""; // clear previous genre tabs

    // Add the "All" tab first — shows every movie regardless of genre
    const allLi = document.createElement("li");
    allLi.textContent = "All";
    allLi.classList.add("active"); // "All" is selected by default
    allLi.addEventListener("click", () => {
        currentGenre = "All";
        // Remove active class from all tabs, then re-add to this one
        document.querySelectorAll("#genreList li").forEach(li => li.classList.remove("active"));
        allLi.classList.add("active");
        displayMovies();
    });
    genreListEl.appendChild(allLi);

    // Add one tab for each genre in the selected service
    Object.keys(currentService.genres).forEach(genre => {
        const li = document.createElement("li");
        li.textContent = genre;
        li.addEventListener("click", () => {
            currentGenre = genre;
            document.querySelectorAll("#genreList li").forEach(l => l.classList.remove("active"));
            li.classList.add("active");
            displayMovies();
        });
        genreListEl.appendChild(li);
    });
}


// ── displayMovies ─────────────────────────────────────────────────────────────
// Renders the list of movies for the current service and genre filter.
// If currentGenre is "All", every movie from every genre is shown.
// Each movie gets a select/deselect icon that reflects its order status.
function displayMovies() {
    moviesContainer.innerHTML = "";               // clear previous movie list
    movieListEl.textContent   = currentGenre + " Movies"; // update the heading

    // Get the appropriate subset of movies to display
    const moviesToShow = currentGenre === "All"
        ? Object.values(currentService.genres).flat()   // all genres combined
        : (currentService.genres[currentGenre] || []);  // just the selected genre

    const ul = document.createElement("ul");

    moviesToShow.forEach(movie => {
        const li = document.createElement("li");
        li.className     = "movie-item";
        li.dataset.id    = movie.id;
        li.dataset.price = movie.price;

        // Icon image shows whether the movie is in the order or not
        const img = document.createElement("img");
        img.src       = chooseMovieIcon(movie);
        img.className = "select-img";
        img.addEventListener("click", () => toggleMovieSelection(movie, img));

        // Movie details (title, year, description, price)
        li.innerHTML = `<span class="movie-title">${movie.title} (${movie.year})</span>
                        <p class="movie-desc">${movie.description}</p>
                        <span class="movie-price">$${movie.price.toFixed(2)}</span>`;
        li.prepend(img); // icon goes before the text
        ul.appendChild(li);
    });

    moviesContainer.appendChild(ul);
}

// ── chooseMovieIcon ───────────────────────────────────────────────────────────
// Returns the path to the selected or unselected icon depending on whether the
// movie already exists in the current order (across any service).
function chooseMovieIcon(movie) {
    const allOrdered = Object.values(currentOrder.movies).flat();
    return allOrdered.some(m => m.id === movie.id)
        ? "/images/selected.svg"
        : "/images/unselected.svg";
}


// ── toggleMovieSelection ──────────────────────────────────────────────────────
// Adds or removes a movie from the current order when its icon is clicked.
// Updates the icon image to reflect the new selection state, then recalculates
// the order summary.
function toggleMovieSelection(movie, imgEl) {
    const serviceMovies = currentOrder.movies[currentService.name];
    const index = serviceMovies.findIndex(m => m.id === movie.id);

    if (index === -1) {
        // Movie not in order yet — add it and show as selected
        serviceMovies.push(movie);
        imgEl.src = "/images/selected.svg";
    } else {
        // Movie already in order — remove it and show as unselected
        serviceMovies.splice(index, 1);
        imgEl.src = "/images/unselected.svg";
    }

    // Recalculate and redisplay all totals
    updateOrderSummary();
}


// ── updateOrderSummary ────────────────────────────────────────────────────────
// Redraws the "Current Order" panel on the right side of the page.
// Calculates service fees, validates minimum order amounts, and computes
// subtotal, tax (13%), and total.  Shows or hides the Place Order button
// depending on whether all minimums have been met.
function updateOrderSummary() {
    orderList.innerHTML = ""; // clear the displayed order list

    // ── Build the ordered-movies list ─────────────────────────────────────────
    for (const serviceName in currentOrder.movies) {
        let mvs = currentOrder.movies[serviceName];
        if (!mvs || mvs.length === 0) continue; // skip services with no movies ordered

        for (let i = 0; i < mvs.length; i++) {
            const movie = mvs[i];
            const li    = document.createElement("li");
            li.dataset.id    = movie.id;
            li.dataset.price = movie.price;

            // Each item shows a remove icon, the movie title, year, and price
            li.innerHTML = `<img src="/images/remove.svg" class="remove-img" alt="Remove">
                            ${movie.title} (${movie.year}) - $${movie.price.toFixed(2)}`;

            // Clicking the remove icon asks for confirmation then removes the movie
            li.querySelector("img").addEventListener("click", () => {
                if (confirm(`Remove "${movie.title}" from order?`)) {
                    // Filter the movie out of the order array
                    currentOrder.movies[serviceName] =
                        currentOrder.movies[serviceName].filter(m => m.id !== movie.id);

                    // Flip the movie's icon back to unselected in the movie list
                    const movieItem = document.querySelector(`.movie-item[data-id='${movie.id}'] img`);
                    if (movieItem) movieItem.src = "/images/unselected.svg";

                    updateOrderSummary(); // redraw after removal
                }
            });
            orderList.appendChild(li);
        }
    }

    // ── Calculate service fees ────────────────────────────────────────────────
    // A service fee is charged once per order if at least one movie was ordered
    // from that service.
    let feeTotal = 0;
    let feeString = "";
    const serviceFeeAmt = {};

    for (const service of streamingServices) {
        const serviceMovies = currentOrder.movies[service.name];
        if (serviceMovies && serviceMovies.length > 0) {
            serviceFeeAmt[service.name] = service.serviceFee; // record fee for this service
            if (feeString.length > 0) feeString += " + ";     // separate multiple fees with "+"
            feeString += "$" + service.serviceFee.toFixed(2);
            feeTotal  += service.serviceFee;
        }
    }
    currentOrder.fees = serviceFeeAmt; // store fees in order object for submission

    // ── Validate minimum order amounts ────────────────────────────────────────
    // Each service has a minimum order requirement.  If the user has movies from
    // a service but hasn't reached the minimum, display a warning and hide submit.
    minOrderMsg.innerHTML = "";
    let meetsMin = true;

    for (const service of streamingServices) {
        const serviceMovies = currentOrder.movies[service.name];
        if (!serviceMovies || serviceMovies.length === 0) continue; // not ordering from this service

        const movieTotal = serviceMovies.reduce((sum, m) => sum + m.price, 0);
        if (movieTotal > 0 && movieTotal < service.minOrder) {
            meetsMin = false;
            const remaining = (service.minOrder - movieTotal).toFixed(2);
            minOrderMsg.innerHTML +=
                `Add $${remaining} more from '${service.name}' to meet the minimum order.<br>`;
        }
    }

    // ── Calculate totals ──────────────────────────────────────────────────────
    // subtotal = sum of all movie prices + all applicable service fees
    // tax      = 13% of subtotal
    // total    = subtotal + tax
    const movieSubtotal = Object.values(currentOrder.movies)
        .flat()
        .reduce((sum, m) => sum + m.price, 0);

    const subtotal = movieSubtotal + feeTotal; // include fees in subtotal
    const tax      = subtotal * 0.13;           // 13% HST
    const total    = subtotal + tax;

    if (total > 0) {
        // Display all the totals
        feesTotal.textContent  = `Total fees: (${feeString}) = $${feeTotal.toFixed(2)}`;
        subtotalEl.textContent = `Subtotal: $${subtotal.toFixed(2)}`;
        taxEl.textContent      = `Tax (13%): $${tax.toFixed(2)}`;
        totalEl.textContent    = `Total: $${total.toFixed(2)}`;

        // Show the Place Order button only if all minimums are satisfied
        if (meetsMin && minOrderMsg.innerHTML.length === 0) {
            submitOrderBtn.classList.remove("hidden");
            currentOrder.subtotal = subtotal; // store final values for submission
            currentOrder.tax      = tax;
            currentOrder.total    = total;
        } else {
            submitOrderBtn.classList.add("hidden"); // hide until requirements are met
        }
    } else {
        // Order is empty — clear all totals and hide the button
        feesTotal.textContent  = "";
        subtotalEl.textContent = "";
        taxEl.textContent      = "";
        totalEl.textContent    = "";
        submitOrderBtn.classList.add("hidden");
    }
}


// ── Submit Order ───────────────────────────────────────────────────────────────
// Sends the completed order to the server as JSON via POST /submit-order.
// On success, navigates the user to the statistics page to see the results.
submitOrderBtn.addEventListener("click", () => {
    fetch("/submit-order", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(currentOrder) // send the full order object
    })
    .then(res => {
        if (res.ok) {
            // Order was accepted — go to the stats page to see updated numbers
            window.location.href = "/stats";
        } else {
            alert("Error submitting order. Please try again.");
        }
    })
    .catch(err => alert("Error submitting order: " + err));
});
