// Handles admin-side user deletion from the /users table.
document.addEventListener("DOMContentLoaded", () => {
    // Event delegation lets rows be removed without re-binding handlers.
    document.addEventListener("click", async (e) => {
        if (!e.target.classList.contains("remove-user-icon")) return;

        if (!confirm("Are you sure you want to delete this user?")) return;

        const userId = e.target.dataset.id;
        try {
            const res = await fetch(`/users/${userId}`, { method: "DELETE" });
            const result = await res.json();

            if (result.success) {
                const row = e.target.closest("tr");
                if (row) row.remove();
                alert("User removed!");
            } else {
                alert(result.error || "Could not remove user.");
            }
        } catch (err) {
            console.error(err);
            alert("Error removing user.");
        }
    });
});
