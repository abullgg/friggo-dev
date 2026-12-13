# Phase 4 — Responsive frontend

Run `npm install` and `npm run dev` from the repository root with the [server configuration](phase-1.md) in place. Use the URL printed by Vite. The development and preview servers proxy `/api/v1` to `http://127.0.0.1:3000`. If Express runs elsewhere, set `API_TARGET` in the shell before starting Vite. Run `npm run build` to produce `client/dist`.

The client uses ordinary page links and checks `/auth/me` on each page. Opening a protected URL while signed out shows the login form in place. The browser sends the HTTP-only cookie. Web storage holds a one-time message, a pending local destination and an account change timestamp for refreshing other tabs. It contains no session tokens or donation form data.

If a donation or account data request returns 401, the client saves the current protected page in tab-local `sessionStorage` and opens `/login`. Both storage and navigation use an allowlist of local page paths. Query strings and fragments survive login. Successful login consumes the destination once and falls back to the role home page if it is missing or invalid. Logout and registration clear it. The browser opens the destination with a fresh read. Failed actions are never replayed and unsaved edits must be re-entered.

| Access | Paths |
| --- | --- |
| Public | `/`, `/register`, `/login` |
| Donors | `/dashboard`, `/new`, `/manage`, `/donations/:id/edit` |
| NGOs and volunteers | `/discover`, `/claims` |
| Signed in | `/donations/:id`, `/history`, `/impact` |

Open a donation to manage it, arrange pickup or confirm a handover. Only the detail response supplies private fields. Visible detail pages with private pickup data recheck access every 15 seconds, on window focus and on tab return. The address, contact and phone link are removed while hidden or checking. A fresh response updates the view in place. A failed check replaces the record with an error or sends the user to login. Changes can still take until the next check to appear. Public listings, edit forms and other pages do not poll.

Discovery uses the API’s case-insensitive exact city, area and category filters. History uses server pagination. Active lists and the donor overview read personal records in batches of 100 and filter locally because there is no status query. Large histories will take more requests. Impact totals come directly from `/me/impact`.

The edit form keeps the original owner-only `donation.version` from the [detail API](phase-3.md) and sends it with changed fields and fresh declaration acceptance. HTTP 409 leaves the form intact and links to the latest details. Reopen the form from those details to apply changes against the current version.

**MVP time limitation.** Forms display local times and submit ISO timestamps. During daylight-saving changes a local time may occur twice or be skipped. The browser resolves the local time without prompting for an offset. Explicit disambiguation is deferred.
