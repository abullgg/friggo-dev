# Phase 1 - Requirements and foundation

**Status:** Completed

## Objective

I wanted to build a simple food-sharing platform where people with surplus food could connect with local NGOs and volunteers. My first priority was to define the workflow and set up a reliable MERN foundation before building any features.

## Design decisions

I kept the first version small and focused on the following:

- Each account has one role: donor, NGO or volunteer. All three roles can register independently.
- A donor can create, edit and cancel their own donations. After a collection, they can acknowledge it.
- An NGO or volunteer can find food, claim an entire donation, release a claim and confirm collection.
- Only one recipient can claim a donation at a time. A donor cannot claim their own donation.
- Pickup arrangements happen directly between the donor and the recipient. Discovery is based on city, area and food category.

### Donation lifecycle

| Current status | Action | New status |
| --- | --- | --- |
| Available | Recipient claims | Claimed |
| Claimed | Recipient releases | Available |
| Claimed | Recipient confirms collection | Collected |
| Available or claimed | Donor cancels | Cancelled |
| Collected | Donor acknowledges | Collected |

I decided to check expiry separately from the donation status. Expired donations stay in history but cannot be discovered or newly claimed. Releasing an expired claim does not make the donation available for discovery again.

Donation details are locked while claimed. Claiming must use an atomic database update so that two recipients cannot successfully claim the same donation.

### Validation and privacy

The backend checks all required fields, normalises email addresses and validates roles. Food listings require a positive quantity, unit, food and location details, preparation and expiry times, storage conditions and a valid pickup window. Preparation must precede expiry, and the pickup window must fall between preparation and expiry.

I included a food safety declaration so that donors confirm their information and handling practices. The application records the declaration version and acceptance time. This is the donor's declaration, not a food safety certification by the platform.

Password hashes and session data must never appear in API responses. The owner can see the pickup address; only the authorised claimant can see it and the donor's contact details while the donation is claimed or collected. Discovery responses do not contain private contact information. Access is revoked when a claim is released or cancelled.

## Implementation

I selected the MERN stack and organised the project as an npm workspace to keep frontend and backend development separate while sharing root commands.

| Component | Technology |
| --- | --- |
| Frontend | React and Vite |
| Backend | Node.js and Express |
| Database | MongoDB Atlas and Mongoose |
| Project structure | `client/`, `server/` and shared npm scripts |

### Local setup

The project requires Node.js 20.19+ or 22.12+, npm and a MongoDB instance.

From the repository root:

```powershell
npm install
Copy-Item server/.env.example server/.env
```

Set `MONGODB_URI` in `server/.env`, then start both services:

```powershell
npm run dev
```

Vite prints the frontend URL. Express uses port 3000 by default. The backend loads its environment file through the workspace scripts and starts listening after connecting to MongoDB.

| Command or endpoint | Purpose |
| --- | --- |
| `npm run dev` | Start frontend and backend |
| `npm start` | Start backend only |
| `npm run build` | Build the frontend |
| `GET http://localhost:3000/health` | Check database connectivity |

The real environment file and database credentials are excluded from Git. Only the example configuration is committed.

## Code0 assistance

I used Code0 to review the project structure, npm workspaces, server startup and MongoDB configuration before starting the application checks.

## Verification

I started both services and verified the following locally:

| Check | Result |
| --- | --- |
| React frontend | Loaded successfully |
| Express server | Listening on port 3000 |
| MongoDB Atlas | Connected successfully |
| Health endpoint | Returned a successful response |
| Environment file | Excluded from Git |

## Limitations

The hosting provider and production configuration were intentionally left for Phase 6. The local backend cannot start if its database connection fails.

## Outcome

The project structure, core requirements and local environment were ready. This gave me a clear basis for implementing authentication and the data models in Phase 2.
