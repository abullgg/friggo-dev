# Phase 1: requirements and foundation

## Roles and permissions

- Every account has exactly one role: donor, NGO, or volunteer. All roles can self-register.
- A donor creates and manages their own donations. They may edit an available donation, cancel an uncollected donation, and acknowledge collection after the claimant confirms it.
- An NGO or volunteer can discover available donations, claim an entire unexpired donation, release their own claim, and confirm collection of their own claim. They cannot claim their own donation through the same account.
- Only one recipient may hold a claim at a time. All permission and ownership checks must be enforced on the server.

## Donation lifecycle

Donations start as `available`. An eligible recipient can claim an unexpired donation, changing it to `claimed`; only the claimant can release it back to `available` or confirm it as `collected`. The donor can cancel an uncollected donation, whether available or claimed, changing it to `cancelled`. Collected and cancelled donations remain in history. The donor may acknowledge a collected donation without changing its status.

Expiry is evaluated using server time, independently of status. Expired donations remain in history but cannot be discovered as available or claimed. A release after expiry does not make the donation discoverable or claimable. Claiming must use a single conditional atomic update to prevent multiple successful claims. Details are locked while claimed.

## Validation rules

- Require the user and donation fields listed in the plan; normalize email and enforce uniqueness. Validate role against the three allowed values.
- Require a positive quantity, a unit, meaningful food and location details, preparation time, storage condition, expiry time, and pickup window. Reject invalid dates, preparation after expiry, a pickup window with an end before its start, and a pickup window outside the safe period from preparation to expiry. New donations must not already be expired.
- Require the donor to affirm that preparation, storage and expiry information is accurate and the food was handled responsibly. Record the declaration version and acceptance time. This is a donor declaration, not platform certification.
- Validate all input and enforce permissions on the server. Exact field lengths, accepted categories and units can be selected when the models and forms are implemented.

## Privacy boundaries

Password hashes are never returned. Pickup addresses and contact details are visible only to the donor and the authorized claimant. Discovery and other responses must omit these details for everyone else, including after a claim is released. Authentication cookies must be HTTP-only, with appropriate expiry and production security settings. Avoid logging secrets or private details.

## Local setup

Install Node.js 20.19+ or 22.12+ and npm, and have a MongoDB instance available. Run `npm install` from the repository root, copy `server/.env.example` to `server/.env`, and set `MONGODB_URI` to the instance's connection string. Run `npm run dev` from the root to start Vite and the server. Vite prints its local URL; the server defaults to port 3000. `GET http://localhost:3000/health` reports database connectivity. The server loads `server/.env` when started through the workspace scripts and exits if MongoDB is unavailable at startup. Run `npm run build` to build the client and `npm start` to start the server alone.

Do not commit `.env` files or credentials. The example URI contains no credentials.
