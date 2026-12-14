# Phase 3 - Donation and claim APIs

**Status:** Completed

## Objective

I wanted to build the main food-sharing workflow, from publishing a donation to confirming collection. My main concerns were preventing duplicate claims, protecting private information and ensuring that competing requests could not corrupt the database.

## Design decisions

I chose to keep each donation as a single listing with one claimant. An NGO or volunteer claims the entire quantity rather than part of it. This keeps pickup coordination and inventory management simple.

I decided that released claims would not remain in recipient history. Release clears the claimant and claim time, while the listing remains in the donor's history. A cancelled claim, however, remains visible to the recipient without the private pickup details. A separate claim history model was unnecessary for the first version.

Only the owner can edit, cancel or acknowledge a donation. Only the current claimant can release it or confirm collection. The backend checks these permissions independently of the frontend.

## Implementation

### API routes

The base URL is `http://localhost:3000/api/v1`. Start the backend with `npm start` after completing the [Phase 1 setup](phase-1.md). All donation routes require the session cookie described in [Phase 2](phase-2.md).

| Method and path | Access | Purpose |
| --- | --- | --- |
| POST `/donations` | Donor | Create an available donation owned by the signed-in donor |
| GET `/donations` | Signed-in user | Discover available, unexpired donations |
| GET `/donations/:id` | Signed-in user with access | View a donation and any authorised private details |
| PATCH `/donations/:id` | Owner | Edit an available, unexpired donation |
| POST `/donations/:id/cancel` | Owner | Cancel an available or claimed donation |
| POST `/donations/:id/claim` | NGO or volunteer | Claim an available, unexpired donation |
| POST `/donations/:id/release` | Current claimant | Release a claim and clear its claimant and claim time |
| POST `/donations/:id/collect` | Current claimant | Confirm collection |
| POST `/donations/:id/acknowledge` | Owner | Acknowledge collection once |
| GET `/me/donations` | Signed-in user | View personal donation or claim history |
| GET `/me/impact` | Signed-in user | View completed collections and quantities by unit |

### Data validation and example requests

Creation accepts a JSON body, uses `Content-Type: application/json` and returns 201. Dates use ISO timestamps with an explicit offset or Z, and the expiry must be in the future. The preparation time must be at or before pickup start, pickup start must precede pickup end, and pickup end must be at or before expiry.

```json
{
  "title": "Rice packs",
  "description": "Five sealed packets of rice",
  "category": "Grains",
  "quantity": 5,
  "unit": "kg",
  "preparedAt": "2030-01-10T09:00:00+05:30",
  "storageCondition": "Sealed and dry",
  "expiresAt": "2030-01-10T18:00:00+05:30",
  "city": "Kolkata",
  "area": "New Town",
  "pickupAddress": "12 Example Road, Gate 2",
  "pickupStart": "2030-01-10T11:00:00+05:30",
  "pickupEnd": "2030-01-10T14:00:00+05:30",
  "declarationAccepted": true
}
```

Every creation field is required. Quantity must be a positive JSON number. The application records the donor's declaration version (`v1`) and acceptance time. Donors confirm that the preparation, storage and expiry information is accurate and that the food was handled responsibly. Each edit requires fresh acceptance. The server controls ownership, status, declaration metadata and lifecycle timestamps.

For edits, the owner first retrieves `GET /donations/:id` and keeps the returned `donation.version` with the original form. A PATCH contains the original version and at least one changed field:

```json
{
  "version": 0,
  "quantity": 6,
  "declarationAccepted": true
}
```

The server validates the merged listing. Versions start at zero and increase with every successful edit or lifecycle transition. Missing or invalid versions return 400; stale versions return 409. A version must be a non-negative safe JSON integer. Creation does not accept a version, and the client cannot set MongoDB's internal version field directly.

Action requests accept an empty body or `{}`. Other successful reads and writes return 200.

### Concurrency and database integrity

I used conditional MongoDB updates instead of a separate read followed by an unconditional write. This is important because two recipients might attempt to claim the same donation at the same time.

The claim route uses a single `findOneAndUpdate` matching the donation ID, available status and the condition `expiresAt > $$NOW`. The first matching request changes the status to claimed; the second can no longer match. Other lifecycle operations also check status and ownership as part of their update.

The original implementation protected overlapping writes on the server. After reviewing stale forms in Phase 4, I extended this design to check the version originally loaded by the client. An edit matches the ID, owner, available status, submitted version and server-side expiry condition. It increments the version only if the update succeeds. This also catches a stale edit submitted after a claim and release have returned the listing to available.

The logic is in `server/src/donations.js`. Input validation and query parameter checks are handled in `donationInput.js`.

### Discovery, privacy and impact

Example queries:

```http
GET /api/v1/donations?city=kolkata&area=New%20Town&category=grains&page=1&limit=10
GET /api/v1/me/donations?page=1&limit=10
```

Filters use case-insensitive exact matches, combined with AND. Both lists return `{ donations, page, limit, hasMore }`, with newest records first. The page defaults to 1 (maximum 999999) and limit defaults to 20 (maximum 100). No results are represented by an empty donations array.

Single reads and writes return `{ donation }`. Lists and write responses omit pickup addresses and contacts. Only the owner's detail response includes the edit version. A recipient can view private pickup information only while they are the claimant of a claimed or collected donation. During those states, each party receives the other's name and phone. Cancelling or releasing a claim removes recipient access.

Impact counts collected donations once, even before the donor acknowledges collection. It groups quantities by measurement unit. For example:

```json
{
  "completedCollections": 1,
  "quantities": [{ "unit": "kg", "quantity": 6, "count": 1 }]
}
```

Error responses include an `error` message.

| Status | Meaning |
| --- | --- |
| 400 | Invalid fields, IDs, filters or edit version |
| 401 | Missing or expired session |
| 403 | Wrong role or ownership |
| 404 | Missing or inaccessible donation |
| 409 | Conflicting edits or unavailable transition |
| 413 | Request exceeds 32 KB |
| 415 | Expected JSON body |

## Code0 assistance

I used Code0's PR Reviewer to review the donation APIs, identify gaps in concurrency testing and clarify how released claims are handled. I later explored the backend's feature map in the Functions panel to check code relationships.

## Verification

The Phase 3 integration script was designed to run against an isolated database with fresh test accounts. It starts a local Express server using the actual routes and creates a random `phase3_` database, then removes it after testing.

The recorded MongoDB Atlas run on 13 December 2026 passed using Node.js 22.22.2. I reviewed the test source to understand how it verifies persisted records, not just HTTP responses. The Atlas run could not be independently repeated during this review because of DNS resolution issues. A later repeatable isolated suite is documented in [Phase 5](phase-5.md).

| Check | Recorded result |
| --- | --- |
| Invalid creation, invalid edit and unauthorised actions | Rejected; invalid creations left zero records |
| Valid edit, filtering and pagination | Stored quantity and declaration correct; distinct pages |
| Concurrent NGO and volunteer claims | One 200 and one 409; stored claimant matched the winner |
| Overlapping donor edits | Winning 7 kg edit preserved; paused 99 kg edit rejected with 409 |
| Edit during claim or cancellation | Stale edit rejected; committed record unchanged |
| Edit during claim followed by release | Version advanced twice; stale edit rejected despite available status |
| Stale form after completed edit or claim and release | 409; complete record unchanged |
| Missing, malformed and unsafe versions | 400 |
| Contact privacy | Exact counterpart name and phone verified; access revoked or reassigned correctly |
| Collection and acknowledgement | Three collections, 11 kg and 5 packs separately; unrelated recipient had zero impact |
| Expiry | Expired listing absent from discovery and reclaim rejected |
| Expired edit | 409; stored document unchanged |

The overlapping-write tests pause an edit after real validation but before its database update. A competing request commits a change, the test takes a snapshot of the document, and the paused edit resumes. The test then compares the complete record with the snapshot and checks the version increase.

The original script can be run with a configured MongoDB account that has permission to create and remove its temporary database:

```powershell
Set-Location server
node scripts/verify-phase-3.js
```

Phase 5 also includes this script in the standard `npm test` command, using a disposable local database instead of the application database.

### Manual API checks

I validated the registration endpoint independently through Postman and later exercised the complete donation lifecycle through the frontend in Phase 5. For reproducing the API workflow in Postman:

1. Create a donation as a donor, retrieve its version and edit the quantity. Submitting the old version again should return 409.
2. Discover and claim the donation as an NGO. Check the private details from both accounts.
3. Attempt a duplicate claim as the volunteer (409), release or collect as the wrong recipient (403), and edit as the donor while claimed (409).
4. Release as the NGO, reclaim and collect as the volunteer, verify impact and acknowledge as the donor.
5. Cancel another claimed donation and confirm the recipient can no longer see private details or collect it. Check expired listings are excluded from discovery and cannot be claimed.

The Postman cookie jar is shared for localhost, so separate session cookies or account logins are required when switching roles. Checking `GET /auth/me` confirms the active account.

## Limitations

- Released claims are not retained in recipient history. There is no separate log of earlier claimants or releases.
- Expiry is independent of status. Expired listings remain in history; existing claims may still be released, cancelled or confirmed. Pickup window times describe the arrangement, rather than gating collection confirmation.
- Impact combines case variants such as KG and kg but does not convert units or reconcile different spellings.
- Only structured private fields are protected. Donors should not include private contact details in public descriptions.

## Outcome

The donation lifecycle was implemented with server-side permissions, privacy protections and atomic database updates. The API contracts were ready for frontend integration, and the remaining end-to-end verification was completed in Phase 5.
