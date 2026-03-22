const serviceSelect = document.getElementById("serviceSelect");
const serviceName = document.getElementById("serviceName");
const minOrder = document.getElementById("minOrder");
const serviceFee = document.getElementById("serviceFee");
const genreList = document.getElementById("genreList");
const moviesContainer = document.getElementById("moviesContainer");
const orderList = document.getElementById("orderList");
const feesTotal = document.getElementById("total-fees");
const subtotalEl = document.getElementById("subtotal");
const taxEl = document.getElementById("tax");
const totalEl = document.getElementById("total");
const minOrderMsg = document.getElementById("minOrderMsg");
const submitOrderBtn = document.getElementById("submitOrder");

const TAX_RATE = 0.13;
const servicesMeta = [];
const servicesById = new Map();
const currentOrder = {};

let currentService = null;
let currentGenre = "All";

function formatMoney(value) {
    return `$${Number(value).toFixed(2)}`;
}

function initializeServices() {
    fetch("/services")
        .then((response) => {
            if (!response.ok) {
                throw new Error("Failed to load services.");
            }
            return response.json();
        })
        .then((services) => {
            servicesMeta.length = 0;
            services.splice(0).forEach((service) => {
                servicesMeta.push(service);
                servicesById.set(String(service.id), service);
                currentOrder[String(service.id)] = [];
            });

            servicesMeta.forEach((service) => {
                const option = document.createElement("option");
                option.value = String(service.id);
                option.textContent = service.name;
                serviceSelect.appendChild(option);
            });
        })
        .catch((error) => {
            alert(`Unable to load services: ${error.message}`);
        });
}

serviceSelect.addEventListener("change", () => {
    const selectedId = serviceSelect.value;
    if (!selectedId) {
        clearServicePanel();
        return;
    }

    fetch(`/services?id=${encodeURIComponent(selectedId)}`)
        .then((response) => {
            if (!response.ok) {
                if (response.status === 404) {
                    throw new Error("Service not found (404).");
                }
                throw new Error("Failed to load selected service.");
            }
            return response.json();
        })
        .then((service) => {
            currentService = service;
            currentGenre = "All";

            const summary = servicesById.get(String(service.id));
            if (summary) {
                summary.name = service.name;
                summary.minOrder = service.minOrder;
                summary.serviceFee = service.serviceFee;
            }

            displayServiceInfo(service);
            displayGenres(service);
            displayMovies(service);
        })
        .catch((error) => {
            alert(error.message);
            clearServicePanel();
        });
});

function clearServicePanel() {
    currentService = null;
    currentGenre = "All";
    serviceName.textContent = "";
    minOrder.textContent = "";
    serviceFee.textContent = "";
    genreList.innerHTML = "";
    moviesContainer.innerHTML = "";
    document.getElementById("movie-list").textContent = "Movies";
}

function displayServiceInfo(service) {
    serviceName.textContent = service.name;
    minOrder.textContent = `Minimum Order: ${formatMoney(service.minOrder)}`;
    serviceFee.textContent = `Service Fee: ${formatMoney(service.serviceFee)}`;
}

function setGenreActiveState(activeGenre) {
    genreList.querySelectorAll("li").forEach((item) => {
        item.classList.toggle("active", item.dataset.genre === activeGenre);
    });
}

function displayGenres(service) {
    genreList.innerHTML = "";

    const allItem = document.createElement("li");
    allItem.textContent = "All";
    allItem.dataset.genre = "All";
    allItem.addEventListener("click", () => {
        currentGenre = "All";
        setGenreActiveState("All");
        displayMovies(service);
    });
    genreList.appendChild(allItem);

    Object.keys(service.genres).forEach((genre) => {
        const item = document.createElement("li");
        item.textContent = genre;
        item.dataset.genre = genre;
        item.addEventListener("click", () => {
            currentGenre = genre;
            setGenreActiveState(genre);
            displayMovies(service);
        });
        genreList.appendChild(item);
    });

    setGenreActiveState("All");
}

function chooseMovieIcon(movie) {
    if (!currentService) {
        return "images/unselected.svg";
    }
    const serviceMovies = currentOrder[String(currentService.id)] || [];
    const inOrder = serviceMovies.some((item) => item.id === movie.id);
    return inOrder ? "images/selected.svg" : "images/unselected.svg";
}

function displayMovies(service) {
    moviesContainer.innerHTML = "";
    const heading = currentGenre === "All" ? "All Movies" : `${currentGenre} Movies`;
    document.getElementById("movie-list").textContent = heading;

    Object.entries(service.genres).forEach(([genre, movies]) => {
        if (currentGenre !== "All" && currentGenre !== genre) {
            return;
        }

        const ul = document.createElement("ul");
        movies.forEach((movie) => {
            const li = document.createElement("li");
            li.className = "movie-item";
            li.dataset.id = String(movie.id);

            const img = document.createElement("img");
            img.src = chooseMovieIcon(movie);
            img.className = "select-img";
            img.alt = "Toggle selection";
            img.addEventListener("click", () => toggleMovieSelection(movie, img));

            li.innerHTML = `<span class="movie-title">${movie.title} (${movie.year})</span>
                <p class="movie-desc">${movie.description}</p>
                <span class="movie-price">${formatMoney(movie.price)}</span>`;
            li.prepend(img);
            ul.appendChild(li);
        });
        moviesContainer.appendChild(ul);
    });
}

function toggleMovieSelection(movie, imgEl) {
    if (!currentService) {
        return;
    }
    const key = String(currentService.id);
    const list = currentOrder[key] || [];
    const index = list.findIndex((item) => item.id === movie.id);

    if (index === -1) {
        list.push(movie);
        imgEl.src = "images/selected.svg";
    } else {
        list.splice(index, 1);
        imgEl.src = "images/unselected.svg";
    }
    currentOrder[key] = list;
    updateOrderSummary();
}

function removeMovieFromOrder(serviceId, movieId) {
    const list = currentOrder[String(serviceId)] || [];
    const index = list.findIndex((movie) => movie.id === movieId);
    if (index === -1) {
        return;
    }
    const [removedMovie] = list.splice(index, 1);
    currentOrder[String(serviceId)] = list;

    if (currentService && String(currentService.id) === String(serviceId)) {
        const movieIcon = document.querySelector(`.movie-item[data-id='${removedMovie.id}'] img`);
        if (movieIcon) {
            movieIcon.src = "images/unselected.svg";
        }
    }
    updateOrderSummary();
}

function updateOrderSummary() {
    orderList.innerHTML = "";

    const serviceFeeParts = [];
    let feeTotal = 0;
    let moviesSubtotal = 0;
    let hasMinOrderError = false;
    minOrderMsg.innerHTML = "";

    servicesMeta.forEach((service) => {
        const serviceId = String(service.id);
        const movies = currentOrder[serviceId] || [];
        if (movies.length === 0) {
            return;
        }

        const perServiceMoviesSubtotal = movies.reduce((sum, movie) => sum + Number(movie.price), 0);
        moviesSubtotal += perServiceMoviesSubtotal;
        feeTotal += Number(service.serviceFee);
        serviceFeeParts.push(`${service.name}: ${formatMoney(service.serviceFee)}`);

        if (perServiceMoviesSubtotal < Number(service.minOrder)) {
            hasMinOrderError = true;
            const remaining = Number(service.minOrder) - perServiceMoviesSubtotal;
            minOrderMsg.innerHTML += `Add ${formatMoney(remaining)} more from "${service.name}" to meet minimum order.<br>`;
        }

        movies.forEach((movie) => {
            const li = document.createElement("li");
            li.innerHTML = `<img src="images/remove.svg" class="remove-img" alt="Remove">
                ${service.name}: ${movie.title} (${movie.year}) - ${formatMoney(movie.price)}`;

            li.querySelector("img").addEventListener("click", () => {
                if (confirm(`Remove "${movie.title}" from order?`)) {
                    removeMovieFromOrder(serviceId, movie.id);
                }
            });

            orderList.appendChild(li);
        });
    });

    const subtotalExTax = moviesSubtotal + feeTotal;
    const tax = subtotalExTax * TAX_RATE;
    const total = subtotalExTax + tax;

    if (subtotalExTax > 0) {
        feesTotal.textContent = `Total fees: ${serviceFeeParts.join(" + ")} = ${formatMoney(feeTotal)}`;
        subtotalEl.textContent = `Subtotal: ${formatMoney(subtotalExTax)}`;
        taxEl.textContent = `Tax (13%): ${formatMoney(tax)}`;
        totalEl.textContent = `Total: ${formatMoney(total)}`;
    } else {
        feesTotal.textContent = "";
        subtotalEl.textContent = "";
        taxEl.textContent = "";
        totalEl.textContent = "";
    }

    if (subtotalExTax > 0 && !hasMinOrderError) {
        submitOrderBtn.classList.remove("hidden");
    } else {
        submitOrderBtn.classList.add("hidden");
    }
}

function buildOrderPayload() {
    const moviesByServiceId = {};
    servicesMeta.forEach((service) => {
        const serviceId = String(service.id);
        const movies = currentOrder[serviceId] || [];
        if (movies.length > 0) {
            moviesByServiceId[serviceId] = movies;
        }
    });

    const moviesSubtotal = Object.values(moviesByServiceId)
        .flat()
        .reduce((sum, movie) => sum + Number(movie.price), 0);

    const serviceFeesTotal = Object.keys(moviesByServiceId).reduce((sum, serviceId) => {
        const service = servicesById.get(String(serviceId));
        return sum + (service ? Number(service.serviceFee) : 0);
    }, 0);

    const subtotalExTax = moviesSubtotal + serviceFeesTotal;
    const tax = subtotalExTax * TAX_RATE;
    const total = subtotalExTax + tax;

    return {
        moviesByServiceId,
        moviesSubtotal: Number(moviesSubtotal.toFixed(2)),
        serviceFeesTotal: Number(serviceFeesTotal.toFixed(2)),
        subtotalExTax: Number(subtotalExTax.toFixed(2)),
        tax: Number(tax.toFixed(2)),
        total: Number(total.toFixed(2))
    };
}

submitOrderBtn.addEventListener("click", () => {
    const payload = buildOrderPayload();

    fetch("/submit-order", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    })
        .then((response) => {
            if (!response.ok) {
                throw new Error("Order submission failed.");
            }
            return response.json();
        })
        .then(() => {
            alert("Order submitted successfully.");
            resetPage();
        })
        .catch((error) => {
            alert(`Unable to submit order: ${error.message}`);
        });
});

function resetPage() {
    serviceSelect.value = "";
    clearServicePanel();

    servicesMeta.forEach((service) => {
        currentOrder[String(service.id)] = [];
    });

    updateOrderSummary();
}

initializeServices();
