// Fireshare Cloud waitlist. Every signup form on the site uses this file.
//
// Signups go to the Fireshare Cloud panel (manage.fireshare.net), which keeps
// the list, emails each address a confirmation link and shows the signups in
// its admin console under /admin/waitlist. The endpoint is
// src/app/api/waitlist/route.ts in the panel's repository.
//
// The panel sends CORS headers for fireshare.net (its WAITLIST_ORIGINS
// setting), so the reply can be read here:
//   200 { ok: true }                 signed up, or already on the list
//   400 { error: "invalid_email" }
//   429 { error: "rate_limited" }    too many signups from one network
//
// On localhost the forms post to a panel running locally on port 3000. For
// another port, run this in the browser console:
//   localStorage.setItem("waitlist-endpoint", "http://localhost:3006/api/waitlist")
(() => {
  const PRODUCTION = "https://manage.fireshare.net/api/waitlist";
  const LOCAL = "http://localhost:3000/api/waitlist";

  const endpoint = (() => {
    if (!["localhost", "127.0.0.1"].includes(location.hostname)) return PRODUCTION;
    try {
      return localStorage.getItem("waitlist-endpoint") || LOCAL;
    } catch {
      return LOCAL;
    }
  })();

  // Markup each form needs, inside an element with data-waitlist="<name>"
  // (the name is sent as `source`, so the panel can count signups per form):
  //   [data-waitlist-signup]  the form and its copy, hidden after a signup
  //   form > input[type=email], button[type=submit] > .label
  //   form input[name=website]  honeypot, hidden from people
  //   [data-waitlist-error]   message line, starts hidden
  //   [data-waitlist-done]    success panel, starts hidden, tabindex="-1"
  //     [data-waitlist-email]   filled with the address
  //     [data-waitlist-again]   button that brings the form back
  document.querySelectorAll("[data-waitlist]").forEach((box) => {
    const signup = box.querySelector("[data-waitlist-signup]");
    const done = box.querySelector("[data-waitlist-done]");
    const error = box.querySelector("[data-waitlist-error]");
    const form = box.querySelector("form");
    const email = form.querySelector('input[type="email"]');
    const honeypot = form.querySelector('input[name="website"]');
    const button = form.querySelector('button[type="submit"]');
    const label = button.querySelector(".label");
    const idle = label.textContent;

    const fail = (message) => {
      error.textContent = message;
      error.classList.remove("hidden");
    };
    const finish = () => {
      done.querySelector("[data-waitlist-email]").textContent =
        email.value.trim();
      signup.classList.add("hidden");
      done.classList.remove("hidden");
      done.focus();
    };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.classList.add("hidden");
      // A filled-in honeypot means a bot: thank it and send nothing.
      if (honeypot && honeypot.value) return finish();

      button.disabled = true;
      label.textContent = "Sending…";
      try {
        // A form-encoded body keeps this a simple request: no CORS preflight.
        const res = await fetch(endpoint, {
          method: "POST",
          body: new URLSearchParams({
            email: email.value.trim(),
            source: box.dataset.waitlist,
          }),
        });
        if (res.ok) {
          finish();
          // Counts signups per form in Umami. The address is never sent there.
          window.umami?.track?.("cloud-waitlist-signup", {
            form: box.dataset.waitlist,
          });
        } else if (res.status === 400) {
          fail("That doesn't look like an email address. Check it and try again.");
          email.focus();
        } else if (res.status === 429) {
          fail("Too many signups from your network. Please try again later.");
        } else {
          fail("Something went wrong on our end. Please try again in a few minutes.");
        }
      } catch {
        fail("That didn't go through. Check your connection and try again.");
      } finally {
        button.disabled = false;
        label.textContent = idle;
      }
    });

    done.querySelector("[data-waitlist-again]").addEventListener("click", () => {
      done.classList.add("hidden");
      signup.classList.remove("hidden");
      email.value = "";
      email.focus();
    });
  });
})();
