// Handles profile form validation and update submission on /users/:uID.
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("profileForm");
    if (!form || !canEditProfile) return;

    form.addEventListener("submit", async (e) => {
        e.preventDefault();

        const username = document.getElementById("profileUsername").value.trim();
        const password = document.getElementById("profilePassword").value;
        const confirmPassword = document.getElementById("confirmPassword").value;
        const privacy = document.getElementById("profilePrivacy").checked;

        // Username is always required.
        if (!username) {
            alert("Please complete all required fields.");
            return;
        }

        const wantsPasswordChange = password.length > 0 || confirmPassword.length > 0;
        if (wantsPasswordChange) {
            if (!password || !confirmPassword) {
                alert("To change password, fill both password fields.");
                return;
            }
            if (password !== confirmPassword) {
                alert("Password and confirm password must match.");
                return;
            }
        }

        try {
            const payload = { username, privacy };
            if (wantsPasswordChange) payload.password = password;

            const res = await fetch(`/users/${profileUserId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
            const result = await res.json();

            if (result.success) {
                alert("Profile updated successfully!");
                location.reload();
            } else {
                alert(result.error || "Unable to update profile.");
            }
        } catch (err) {
            console.error(err);
            alert("Error updating profile.");
        }
    });
});
