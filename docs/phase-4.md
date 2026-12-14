# Phase 4 - Responsive frontend

**Status:** Completed

## Objective

I wanted to turn the working backend into a usable application for all three roles. My focus was on clear workflows, a welcoming appearance and reliable communication with the existing APIs.

## Design decisions

I chose a warm colour palette with ivory backgrounds, forest green and restrained terracotta accents. I wanted food+one to feel like a community initiative rather than a generic dashboard.

The interface uses locally hosted fonts, an original food-sharing illustration and simple layouts. I kept navigation specific to the account's role and used clear feedback instead of adding unnecessary animations or UI libraries.

I also chose to keep private pickup data on the donation detail page rather than sharing it through listings or storing it in browser storage.

## Implementation

### Pages and workflows

| Access | Paths | Purpose |
| --- | --- | --- |
| Public | `/`, `/register`, `/login` | Landing page and authentication |
| Donor | `/dashboard`, `/new`, `/manage`, `/donations/:id/edit` | Create, edit and manage donations |
| NGO and volunteer | `/discover`, `/claims` | Find food and manage active claims |
| Signed-in users | `/donations/:id`, `/history`, `/impact` | Donation details, history and personal impact |

The application uses normal page navigation and checks `/auth/me` when a page loads. Role-specific screens are protected, while the backend remains responsible for enforcing permissions.

### Backend integration

I used the existing cookie-based API rather than introducing a separate frontend authentication system. Vite forwards `/api/v1` requests to `http://127.0.0.1:3000` during development and preview. The target can be changed using `API_TARGET` before starting Vite.

The app can be run with `npm run dev` from the repository root. The production frontend is generated in `client/dist` using `npm run build`.

### Handling stale data and errors

After reviewing the implementation, I decided to address three areas that needed extra care:

- **Stale edits:** The edit form keeps the original donation version and sends it with the changed fields and fresh declaration acceptance. The backend rejects stale updates with HTTP 409. The form keeps the user's changes and links to the latest details so they can review them before editing again.
- **Private details:** A visible page containing private pickup data checks access every 15 seconds and when the window regains focus or the tab is reopened. Private fields are hidden during revalidation. A successful response updates the page in place, while a failed response removes the record or redirects to login.
- **Session expiry:** When a protected API request returns 401, the current local page is saved in tab-local session storage. Login returns the user to that page once, preserving the query string and fragment. Only allowed local routes are accepted. Failed actions are not replayed, and unsaved edits must be re-entered.

No session tokens or donation form data are stored in browser storage. Storage is used only for temporary messages, a pending local destination and an account-change notification for other tabs. Logout and registration clear the saved destination.

Discovery uses case-insensitive exact filters for city, area and category. History uses API pagination. The donor overview and active lists fetch personal records in batches of 100 and filter them locally. Impact values come directly from the backend.

## Code0 assistance

I used Code0's Bug Hunter to identify stale edits, delayed removal of private details and lost navigation context after session expiry. I also used its Graph panel during the final review to explore the frontend and backend dependencies.

## Verification

The logged frontend verification covered registration, login, donation creation and editing, competing claims, release, collection, cancellation, privacy, history and impact. Responsive checks were completed in Chrome at 320, 390, 768 and 1366 px.

I independently checked the working frontend, API connectivity and basic behaviour in Chrome and Zen Browser. The earlier service-unavailable error was traced to the Vite proxy not being applied by the running development instance. Restarting the development server resolved the issue.

The production build passed. Focused regression checks for stale edits, privacy revalidation and session recovery also passed as reported by the automated test run. My complete manual workflow verification is documented in [Phase 5](phase-5.md).

## Limitations

- Large personal histories require multiple API requests because the backend does not have status filtering.
- Private data changes can take until the next check to appear. Public detail pages, edit forms and unrelated pages do not poll.
- The browser displays local times and submits ISO timestamps. Daylight-saving ambiguity is not explicitly handled because the MVP is focused on India.
- Comprehensive physical-device and cross-browser testing was outside the MVP scope.

## Outcome

Users could complete their role-specific workflows through the frontend. The interface was responsive, and the review improvements reduced the risks of stale edits, outdated private details and lost navigation context. The application was ready for full verification in Phase 5.
