const statsRoot = document.getElementById("statsRoot");

function formatMoney(value) {
    return `$${Number(value).toFixed(2)}`;
}

function renderStats(statsRows) {
    statsRoot.innerHTML = "";

    if (!Array.isArray(statsRows) || statsRows.length === 0) {
        statsRoot.innerHTML = "<p>No services found.</p>";
        return;
    }

    statsRows.forEach((row) => {
        const card = document.createElement("section");
        card.className = "stat-card";
        card.innerHTML = `
            <h3>${row.name}</h3>
            <p><strong>Total Movies Ordered:</strong> ${row.totalMoviesOrdered}</p>
            <p><strong>Total Revenue (Ex Tax):</strong> ${formatMoney(row.totalRevenueExTax)}</p>
            <p><strong>Average Order Cost (Ex Tax):</strong> ${formatMoney(row.avgOrderCostExTax)}</p>
            <p><strong>Most Ordered Movie:</strong> ${row.mostOrderedMovieTitle}</p>
        `;
        statsRoot.appendChild(card);
    });
}

async function loadStats() {
    try {
        const response = await fetch("/stats-data");
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const data = await response.json();
        renderStats(data);
    } catch (error) {
        statsRoot.innerHTML = `<p class="error-message">Failed to load statistics: ${error.message}</p>`;
    }
}

loadStats();
