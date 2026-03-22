/* global streamingServices */

// Holds movie orders for each streaming service.
const order = {
  "Stream It": [],
  "Movie Verse": [],
  "Cinema Time": [],
};

let currentService = null;
let currentGenre = null;

/**
 * Initialize the app once the DOM is ready.
 */
function init() {
  createEmptyOrder();
  populateServiceDropdown();
  document.getElementById("serviceSelect").addEventListener("change", handleServiceChange);
  resetUISections();
}

/**
 * Initialize each service with an empty order list.
 */
function createEmptyOrder() {
  Object.keys(order).forEach((serviceName) => {
    order[serviceName] = [];
  });
}

/**
 * Populate the service dropdown from the data list.
 */
function populateServiceDropdown() {
  const select = document.getElementById("serviceSelect");
  select.querySelectorAll("option:not([value=''])").forEach((opt) => opt.remove());

  streamingServices.forEach((service) => {
    const option = document.createElement("option");
    option.value = service.name;
    option.textContent = service.name;
    select.appendChild(option);
  });
}

/**
 * Handle service selection changes and refresh the UI.
 */
function handleServiceChange() {
  const serviceName = document.getElementById("serviceSelect").value;
  currentService = streamingServices.find((s) => s.name === serviceName) || null;

  if (!currentService) {
    resetUISections();
    return;
  }

  renderServiceInfo(currentService);
  renderGenres(currentService);
  document.getElementById("mainContent").classList.remove("hidden");

  currentGenre = "All";
  setActiveGenre(currentGenre);
  renderMovies(currentService, currentGenre);
  renderOrderSummary();
}

/**
 * Render the selected service info panel.
 * @param {Object} service
 */
function renderServiceInfo(service) {
  const info = document.getElementById("serviceInfo");
  info.innerHTML = `
    <div><strong>Service:</strong> ${service.name}</div>
    <div><strong>Minimum Order:</strong> ${formatMoney(service.minOrder)}</div>
    <div><strong>Service Fee:</strong> ${formatMoney(service.serviceFee)}</div>
  `;
  info.classList.remove("hidden");
}

/**
 * Render the genre buttons for the current service.
 * @param {Object} service
 */
function renderGenres(service) {
  const genreBar = document.getElementById("genreBar");
  genreBar.innerHTML = "";

  const genres = ["All", ...Object.keys(service.genres)];
  genres.forEach((genre) => {
    const btn = document.createElement("button");
    btn.className = "genre-item";
    btn.textContent = genre;
    btn.addEventListener("click", () => handleGenreClick(genre));
    genreBar.appendChild(btn);
  });

  genreBar.classList.remove("hidden");
}

/**
 * Update active state on the current genre button.
 * @param {string} genreName
 */
function setActiveGenre(genreName) {
  document.querySelectorAll(".genre-item").forEach((item) => {
    item.classList.toggle("active", item.textContent === genreName);
  });
}

/**
 * Handle genre selection and re-render the movie list.
 * @param {string} genreName
 */
function handleGenreClick(genreName) {
  if (!currentService) return;
  currentGenre = genreName;
  setActiveGenre(genreName);
  renderMovies(currentService, genreName);
}

/**
 * Get movies for a service + genre (dedupe for "All").
 * @param {Object} service
 * @param {string} genreName
 * @returns {Array}
 */
function getMoviesForServiceAndGenre(service, genreName) {
  if (genreName === "All") {
    const movieMap = new Map();
    Object.values(service.genres).forEach((movieList) => {
      movieList.forEach((movie) => movieMap.set(movie.id, movie));
    });
    return Array.from(movieMap.values());
  }
  return service.genres[genreName] || [];
}

/**
 * Check whether a movie is already selected for a service.
 * @param {string} serviceName
 * @param {number} movieId
 * @returns {boolean}
 */
function isMovieSelected(serviceName, movieId) {
  return order[serviceName].some((movie) => movie.id === movieId);
}

/**
 * Toggle a movie in the order for the given service.
 * @param {string} serviceName
 * @param {Object} movieObj
 */
function toggleMovieSelection(serviceName, movieObj) {
  if (isMovieSelected(serviceName, movieObj.id)) {
    removeMovieFromOrder(serviceName, movieObj.id);
  } else {
    order[serviceName].push(movieObj);
  }
  renderMovies(currentService, currentGenre);
  renderOrderSummary();
}

/**
 * Remove a movie from a service order by id.
 * @param {string} serviceName
 * @param {number} movieId
 */
function removeMovieFromOrder(serviceName, movieId) {
  order[serviceName] = order[serviceName].filter((movie) => movie.id !== movieId);
}

/**
 * Render the movie cards for a service + genre.
 * @param {Object} service
 * @param {string} genreName
 */
function renderMovies(service, genreName) {
  const moviesHeading = document.getElementById("moviesHeading");
  const moviesList = document.getElementById("moviesList");
  const movies = getMoviesForServiceAndGenre(service, genreName);

  moviesHeading.textContent = `${genreName} Movies`;
  moviesList.innerHTML = "";

  movies.forEach((movie) => {
    const card = document.createElement("div");
    card.className = "movie-card";

    const btn = document.createElement("button");
    btn.className = "icon-button";
    const img = document.createElement("img");
    const selected = isMovieSelected(service.name, movie.id);
    img.alt = selected ? "Selected movie" : "Unselected movie";
    img.src = selected ? "selected.svg" : "unselected.svg";
    btn.appendChild(img);
    btn.addEventListener("click", () => toggleMovieSelection(service.name, movie));

    const info = document.createElement("div");
    info.className = "movie-info";
    info.innerHTML = `
      <h3>${movie.title} (${movie.year})</h3>
      <p>${movie.description}</p>
      <div class="movie-price">${formatMoney(movie.price)}</div>
    `;

    card.appendChild(btn);
    card.appendChild(info);
    moviesList.appendChild(card);
  });
}

/**
 * Render the order summary for all services.
 */
function renderOrderSummary() {
  const summary = document.getElementById("orderSummary");
  summary.innerHTML = "";

  const allItems = [];
  streamingServices.forEach((service) => {
    order[service.name].forEach((movie) => {
      allItems.push({ serviceName: service.name, movie });
    });
  });

  if (allItems.length === 0) {
    summary.textContent = "No movies selected yet.";
    return;
  }

  allItems.forEach(({ serviceName, movie }) => {
    const row = document.createElement("div");
    row.className = "order-item";

    const details = document.createElement("div");
    details.className = "order-details";
    details.innerHTML = `
      <strong>${movie.title} (${movie.year})</strong>
      <span>${formatMoney(movie.price)}</span>
    `;

    const removeBtn = document.createElement("button");
    removeBtn.className = "icon-button";
    const removeImg = document.createElement("img");
    removeImg.src = "remove.svg";
    removeImg.alt = "Remove movie";
    removeBtn.appendChild(removeImg);
    removeBtn.addEventListener("click", () => {
      const ok = window.confirm("Remove this movie from the order?");
      if (!ok) return;
      removeMovieFromOrder(serviceName, movie.id);
      if (currentService && currentService.name === serviceName) {
        renderMovies(currentService, currentGenre);
      }
      renderOrderSummary();
    });

    row.appendChild(details);
    row.appendChild(removeBtn);
    summary.appendChild(row);
  });

  const stats = computeOrderStats();
  const feeInfo = stats.feeInfo;
  const totals = stats.totals;
  const minInfo = stats.minInfo;

  const feesBlock = document.createElement("div");
  feesBlock.className = "fees";
  const feeExpression = feeInfo.feeItems.length
    ? `(${feeInfo.feeItems
      .map((f) => `${f.serviceName}: ${formatMoney(f.fee)}`)
      .join(" + ")}) = ${formatMoney(feeInfo.feeTotal)}`
    : "$0.00";
  feesBlock.innerHTML = `<strong>Service Fees:</strong> ${feeExpression}`;

  const totalsBlock = document.createElement("div");
  totalsBlock.className = "totals";
  totalsBlock.innerHTML = `
    <div class="totals-row"><span>Subtotal:</span><span>${formatMoney(totals.subtotal)}</span></div>
    <div class="totals-row"><span>Tax (13%):</span><span>${formatMoney(totals.tax)}</span></div>
    <div class="totals-row"><strong>Total:</strong><strong>${formatMoney(totals.total)}</strong></div>
  `;

  summary.appendChild(feesBlock);
  summary.appendChild(totalsBlock);

  if (minInfo.messages.length > 0) {
    const messageBlock = document.createElement("div");
    messageBlock.className = "min-messages";
    minInfo.messages.forEach((msg) => {
      const p = document.createElement("div");
      p.textContent = msg;
      messageBlock.appendChild(p);
    });
    summary.appendChild(messageBlock);
  } else if (minInfo.canSubmit && allItems.length > 0) {
    const submitBtn = document.createElement("button");
    submitBtn.className = "submit-btn";
    submitBtn.textContent = "Submit Order";
    submitBtn.addEventListener("click", () => {
      window.alert("Order submitted!");
      resetApp();
    });
    summary.appendChild(submitBtn);
  }
}

/**
 * Compute all order-derived values in a single pass.
 * @returns {{feeInfo: Object, movieTotals: Object, totals: Object, minInfo: Object}}
 */
function computeOrderStats() {
  const feeItems = [];
  const perService = {};
  const messages = [];
  let feeTotal = 0;
  let overall = 0;

  streamingServices.forEach((service) => {
    const movies = order[service.name];
    let serviceTotal = 0;

    movies.forEach((movie) => {
      serviceTotal += movie.price;
    });

    perService[service.name] = serviceTotal;
    overall += serviceTotal;

    if (movies.length > 0) {
      feeItems.push({ serviceName: service.name, fee: service.serviceFee });
      feeTotal += service.serviceFee;
    }

    if (serviceTotal > 0 && serviceTotal < service.minOrder) {
      const remaining = service.minOrder - serviceTotal;
      messages.push(`${service.name}: add ${formatMoney(remaining)} more to meet the minimum order.`);
    }
  });

  const subtotal = overall + feeTotal;
  const tax = subtotal * 0.13;
  const total = subtotal + tax;

  return {
    feeInfo: { feeItems, feeTotal },
    movieTotals: { perService, overall },
    totals: {
      movieTotal: overall,
      feesTotal: feeTotal,
      subtotal,
      tax,
      total,
    },
    minInfo: { messages, canSubmit: messages.length === 0 },
  };
}

/**
 * Reset all UI and order state to the initial view.
 */
function resetApp() {
  streamingServices.forEach((service) => {
    order[service.name] = [];
  });

  currentService = null;
  currentGenre = null;

  const select = document.getElementById("serviceSelect");
  select.value = "";

  resetUISections();
}

/**
 * Hide sections and clear content for the initial view.
 */
function resetUISections() {
  document.getElementById("serviceInfo").classList.add("hidden");
  document.getElementById("genreBar").classList.add("hidden");
  document.getElementById("mainContent").classList.add("hidden");
  document.getElementById("moviesList").innerHTML = "";
  document.getElementById("orderSummary").innerHTML = "";
  document.getElementById("moviesHeading").textContent = "Movies";
}

/**
 * Format a number as currency with two decimals.
 * @param {number} amount
 * @returns {string}
 */
function formatMoney(amount) {
  return `$${amount.toFixed(2)}`;
}

document.addEventListener("DOMContentLoaded", init);
