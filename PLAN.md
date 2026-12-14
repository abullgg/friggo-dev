# food+one — MVP Implementation Plan

## Context and Decisions

Build a responsive MERN application that connects surplus food donors with NGOs and volunteers to reduce food waste.

### Technology Stack

- MongoDB with Mongoose
- Express.js
- React with Vite
- Node.js

### Confirmed Requirements

- Donors, NGOs and volunteers can self-register.
- Each account has one role.
- NGOs and volunteers can independently claim an entire donation listing.
- Only one recipient can claim a listing.
- Donors and recipients coordinate directly using contact details.
- Discovery filters by city or area within a single region.
- Claimants can release their claims.
- Donors can cancel uncollected donations.
- Only the claimant can confirm collection.
- The donor may subsequently acknowledge collection.
- Donation details are locked while a listing is claimed.
- Expired donations cannot be claimed.
- Hosting was left open during planning; Render with MongoDB Atlas was selected in Phase 6.

### Food Safety Declaration

Require donors to affirm that the supplied preparation, storage and expiry information is accurate and that the food has been handled responsibly.

Record the accepted declaration version and acceptance time.

This is a donor declaration, not platform certification.

## Phase 1 — Requirements and Foundation

Define role permissions, donation lifecycle, validation rules and privacy boundaries.

Establish a small npm workspace with:

- `client/` — React and Vite.
- `server/` — Express and Mongoose.
- Shared root development scripts.
- Environment configuration examples.
- MongoDB connection.
- Health endpoint.
- Git ignore configuration.

Use a minimal dependency set and preserve existing repository content.

**Acceptance:** Both services start successfully, the server connects to a configured MongoDB instance, and no secrets are committed.

## Phase 2 — Authentication and Data Models

Implement email-and-password authentication, secure session handling, server-side authorisation and input validation.

Each account has one role: donor, NGO or volunteer.

### User Schema

- Name
- Normalised unique email
- Password hash
- Role
- Contact details
- City
- Area
- Timestamps

### Donation Schema

- Donor reference
- Food title and description
- Food category
- Quantity and unit
- Preparation time
- Storage condition
- Expiry time
- City and area
- Pickup address
- Pickup window
- Status
- Claimant reference
- Food safety declaration version and acceptance timestamp
- Claim and collection timestamps
- Optional donor acknowledgement timestamp
- Creation and modification timestamps

Use the following donation statuses:

- `available`
- `claimed`
- `collected`
- `cancelled`

Evaluate expiry against server time. Expired listings remain in history but cannot be discovered as available or claimed.

Use secure password hashing, HTTP-only authentication cookies, appropriate session expiry and server-side role and ownership checks.

**Acceptance:** Registration, login, logout and session restoration work. Duplicate emails and invalid food times are rejected. Password hashes and private contact information are not exposed.

## Phase 3 — Listings, Discovery and Pickup Coordination

Provide a versioned JSON API under `/api/v1`.

### Authentication

- POST `/auth/register`
- POST `/auth/login`
- POST `/auth/logout`
- GET `/auth/me`

### Donations

- POST `/donations`
- GET `/donations`
- GET `/donations/:id`
- PATCH `/donations/:id`
- POST `/donations/:id/cancel`

### Claim and Collection

- POST `/donations/:id/claim`
- POST `/donations/:id/release`
- POST `/donations/:id/collect`
- POST `/donations/:id/acknowledge`

### History and Impact

- GET `/me/donations`
- GET `/me/impact`

For the MVP, recipient history includes current and completed claims. Donations cancelled by the donor while claimed also remain visible to that recipient without private pickup details. Releasing a claim clears the recipient link, so previously released claims are excluded. The MVP keeps no separate claim history.

Donation discovery supports pagination and filtering by city, area and food category.

A claim must use a single conditional atomic database update requiring the listing to be available and unexpired.

When multiple recipients attempt to claim the same donation, exactly one succeeds and the others receive a conflict response.

Pickup addresses and contact details are visible only to the donor and authorised claimant.

Claimed donation details cannot be edited. Only the claimant can confirm collection, and the donor may acknowledge it afterward.

**Acceptance:** Donation creation, discovery, claiming, release, cancellation and collection work according to the defined permissions. Duplicate claims are prevented, expired donations cannot be claimed, and private information is protected.

## Phase 4 — Responsive Frontend

Build a modern, responsive and approachable interface for food+one.

### Shared Pages

- Landing page
- Registration
- Login
- Donation details

### Donor Pages

- Donor dashboard
- Create donation
- Edit donation
- Manage donations
- Donation history
- Impact dashboard

### NGO and Volunteer Pages

- Donation discovery
- Search and filters
- Active claims
- Collection confirmation
- Claim history
- Impact dashboard

Display preparation, storage, expiry and pickup information clearly.

Include role-aware navigation, accessible controls, loading states, empty states, validation messages and conflict handling.

The impact dashboard should count completed collections and group food quantities by compatible measurement units.

**Acceptance:** Each role can complete its intended workflow on desktop and mobile. Claim conflicts are explained, private information is restricted, and dashboard statistics reflect actual donation records.

## Phase 5 — Testing and Refinement

Once the core application is functional:

- Verify authentication and role permissions.
- Verify donation creation and claiming.
- Check concurrent claims and expiry handling.
- Verify privacy restrictions.
- Test the complete donor-to-recipient workflow.
- Fix identified defects.
- Add focused automated tests for critical functionality.
- Run the production build.

**Acceptance:** Core workflows function correctly, critical tests pass, and the production build succeeds.

## Phase 6 — Documentation and Deployment

- Complete the project README.
- Document installation and local setup.
- Document environment variables.
- Provide a brief architecture and API overview.
- Configure production settings.
- Select a suitable hosting provider.
- Deploy the application after approval.

**Acceptance:** The application can be set up using the documented instructions and is ready for deployment.

## Out of Scope

- Partial donation claims
- Interactive maps
- Live GPS tracking
- In-app messaging
- External notifications
- Payment processing
- AI-based matching
- Administrative verification
- Food safety certification
- Automated expiry deletion

## Implementation Guidelines

- Follow the phases sequentially.
- Prioritise core functionality.
- Maintain clean and modular code.
- Avoid unnecessary dependencies and overengineering.
- Preserve existing repository content.
- Report blockers and unresolved decisions.
- Review each phase before proceeding to the next.
- Do not deploy without approval.

## Implementation status

| Phase | Status |
| --- | --- |
| [1 - Requirements and foundation](docs/phase-1.md) | Completed |
| [2 - Authentication and data models](docs/phase-2.md) | Completed |
| [3 - Donation and claim APIs](docs/phase-3.md) | Completed |
| [4 - Responsive frontend](docs/phase-4.md) | Completed |
| [5 - Testing and refinement](docs/phase-5.md) | Completed |
| [6 - Documentation and deployment](docs/phase-6.md) | Deployed; public smoke checks passed |
