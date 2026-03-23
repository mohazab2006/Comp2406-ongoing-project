// ─────────────────────────────────────────────────────────────────────────────
// services.js  –  Client-side logic for the Admin Services page (/services)
//
// Responsibilities:
//   • Send a POST /services request to add a new streaming service
//   • Send a DELETE /services/:sID request to remove a streaming service
//   • Show appropriate alert messages on success or failure
//   • Reload the page after any change so the list stays up to date
// ─────────────────────────────────────────────────────────────────────────────


// ── Add Service ───────────────────────────────────────────────────────────────
// Fires when the "Add Service" button is clicked.
// Reads the service name from the text field, validates it is not blank,
// then POSTs the name to the server as JSON.
document.getElementById("addService").addEventListener("click", () => {
    const nameInput = document.getElementById("newServiceName");
    const name      = nameInput.value.trim();

    // Client-side validation: name must not be blank
    if (!name) {
        alert("Service name must not be blank.");
        return;
    }

    // Send the new service name to the server
    fetch("/services", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name })
    })
    // Parse the response: capture both the status and the body text
    .then(res => res.text().then(text => ({ ok: res.ok, text })))
    .then(({ ok, text }) => {
        if (ok) {
            alert("Service added successfully!");
            location.reload(); // refresh the list so the new service appears
        } else {
            alert("Could not add service: " + text); // show server error message
        }
    })
    .catch(err => alert("Error: " + err));
});


// ── Delete Service ────────────────────────────────────────────────────────────
// Attaches a click handler to every remove icon (remove.svg) on the page.
// Asks the user to confirm before sending a DELETE request to the server.
// The service ID is stored in the image's data-id attribute.
document.querySelectorAll(".remove-img").forEach(img => {
    img.addEventListener("click", () => {
        const sID = img.dataset.id; // get the service ID from the element's data attribute

        // Ask for confirmation before permanently deleting
        if (!confirm("Are you sure you want to delete this service? This cannot be undone."))
            return;

        // Send the delete request to the server
        fetch(`/services/${sID}`, { method: "DELETE" })
        .then(res => res.text().then(text => ({ ok: res.ok, text })))
        .then(({ ok, text }) => {
            if (ok) {
                alert("Service deleted successfully.");
                location.reload(); // refresh so the deleted service disappears
            } else {
                alert("Could not delete service: " + text); // show server error
            }
        })
        .catch(err => alert("Error: " + err));
    });
});
