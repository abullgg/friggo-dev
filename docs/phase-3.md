# Phase 3 — Donation and claim APIs

Run `npm start` from the repository root after the [Phase 1 setup](phase-1.md). The default base URL is `http://localhost:3000/api/v1`. All routes below require the Phase 2 session cookie. Use [registration or login](phase-2.md) for each account. In Postman, check `GET /auth/me` before switching roles. The cookie jar for localhost is shared across requests, so keep separate cookie values for concurrent tests.

Send JSON with `Content-Type: application/json` for creation and edits. Action requests take an empty body or `{}`. Replace `:id` with the returned `donation._id`. Creation returns 201. Other successful calls return 200.

## Endpoints

| Method and path | Who can use it | Result |
| --- | --- | --- |
| POST `/donations` | Donor | Create an available listing owned by the signed-in donor |
| GET `/donations` | Any signed-in user | Discover available, unexpired donations |
| GET `/donations/:id` | Any signed-in user for a discoverable listing, otherwise the donor or recorded claimant | Get one donation with access checks |
| PATCH `/donations/:id` | Owning donor | Edit available, unexpired food and pickup details |
| POST `/donations/:id/cancel` | Owning donor | Cancel an available or claimed donation |
| POST `/donations/:id/claim` | NGO or volunteer | Claim the entire available, unexpired donation |
| POST `/donations/:id/release` | Current claimant | Return a claimed donation to available and clear claimant and claim time |
| POST `/donations/:id/collect` | Current claimant | Change claimed to collected and record collection time |
| POST `/donations/:id/acknowledge` | Owning donor | Record acknowledgement once after collection |
| GET `/me/donations` | Any signed-in user | List donations owned by the donor or still linked to the recipient |
| GET `/me/impact` | Any signed-in user | Count that user's collected donations and sum quantities per unit |

## Example requests

Use this body for `POST /donations`. Adjust the dates to your pickup day before testing. Use ISO timestamps with an explicit offset or Z. The server checks preparation ≤ pickup start < pickup end ≤ expiry, and expiry must be in the future.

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

All creation fields are required. Quantity must be a positive JSON number. The v1 declaration means “I confirm the preparation, storage and expiry information is accurate and I have handled the food responsibly.” This is the donor's affirmation. The platform does not certify the food. The server records `declarationVersion` and `declarationAcceptedAt`. Each edit requires fresh acceptance and replaces the prior acceptance. Identity, status, declaration metadata and lifecycle timestamps are server-controlled.

Before opening an edit form, fetch `GET /donations/:id` as the owning donor. Only this detail response includes `donation.version`. Keep the value with the original form data. Versions start at zero and increase with every successful edit or lifecycle transition. Lists, writes, other donors and claimants do not receive this field.

For `PATCH /donations/:id`, send the original `version`, at least one changed field and fresh acceptance. The server validates the merged document, including unchanged times. For a new listing with version zero, the body could be

```json
{ "version": 0, "quantity": 6, "declarationAccepted": true }
```

Missing or invalid versions return 400. Use a non-negative safe JSON integer. Creation does not accept a version. A stale version returns 409 even if a claim and release have restored the original status. Fetch the current details and review the changes before editing again. Never retry the old changes automatically with a new version.

Example discovery and history requests follow.

```http
GET /api/v1/donations?city=kolkata&area=New%20Town&category=grains&page=1&limit=10
GET /api/v1/me/donations?page=1&limit=10
```

Discovery filters are optional, case-insensitive exact matches combined with AND. Both lists return `{ donations, page, limit, hasMore }` newest first. Page defaults to 1 (maximum 999999) and limit defaults to 20 (maximum 100). An empty result has `donations: []`.

Single reads and writes return `{ donation }`. Lists and writes omit addresses and contacts. Use the single GET after claiming. The donor can see the pickup address. During claimed and collected states, the claimant also sees the address and each party sees the other's `contact` with only name and phone.

**Recipient history** includes current and completed claims. If a donor cancels a claimed donation, it stays in the recipient's history without private details. Previously released claims are excluded because release clears the claimant and claim time. The donation stays in the donor's history.

## How to verify in Postman

1. Create a listing as a donor, fetch its details and edit it to 6 kg using the returned version. Repeat the edit with the old version and expect 409. Fetch the new version. Try a pickup end beyond expiry or a client-supplied status and expect 400.
2. Discover it as an NGO. Confirm the address is absent. Send `POST /donations/:id/claim` with `{}`. Fetch the details as both parties and check contact access.
3. As a volunteer, try to claim the same ID (409), release it (403) and collect it (403). As the donor, edit it with the valid PATCH body (409).
4. Release as the NGO. Check that the address is hidden again. Claim as the volunteer, then POST to `/donations/:id/collect`. Check impact before donor acknowledgement. POST to `/donations/:id/acknowledge` as the donor. A repeat or cancellation now returns 409.
5. On a second listing cancel while claimed. Confirm collection fails and the former claimant sees no private details. On another listing use a short future expiry and a valid pickup window. Wait until expiry, then check discovery, donor history and claim rejection.

For a fresh donor and volunteer after the first collection, `GET /me/impact` returns the following for each.

```json
{
  "completedCollections": 1,
  "quantities": [{ "unit": "kg", "quantity": 6, "count": 1 }]
}
```

Errors include an `error` string. Expect 400 for invalid fields, IDs or filters, 401 for missing or expired sessions, 403 for wrong role or ownership, 404 for missing or inaccessible detail, 409 for unavailable transitions or conflicting edits, 413 for bodies over 32 KB and 415 for non-JSON bodies.

## Implementation and verification results

`server/src/donations.js` uses `requireUser` and the existing models. `donationInput.js` limits writable fields and query parameters. Claim uses one MongoDB `findOneAndUpdate` matching the ID, available status and `expiresAt > $$NOW`. Once the first write changes status, the next cannot match. A failed update may read the record to choose an error response. Other transitions also check status and ownership in the write. Edits compare the submitted version with MongoDB’s `__v` before validation. The atomic update matches that same version, owner, ID, available status and server-side expiry condition, then increments `__v`. Clients cannot set `__v`.

From the repository root run the following with the configured MongoDB account. It needs permission to create and drop a temporary database. The script starts a loopback Express server with the actual auth and donation routers and uses a random `phase3_` database. It checks the database name before cleanup. If forcibly interrupted, check Atlas for a leftover test database.

```powershell
Set-Location server
node scripts/verify-phase-3.js
```

The December 13, 2026 rerun passed the full suite on Node 22.22.2 and MongoDB Atlas, including four overlapping write cases, exact contact checks and an expired edit. The script removed the temporary database.

The concurrency tests pause a donor's PATCH after document validation and before its database write. While the PATCH is pending, another HTTP request commits an edit or lifecycle change. The test saves a snapshot of the committed MongoDB document, resumes the PATCH and compares the entire stored document with that snapshot. This forces the relevant request order without relying on timing or changing the production routes.

| Check | Observed result |
| --- | --- |
| Invalid creation, unauthenticated discovery, wrong role, ownership and invalid partial edit | Rejected, zero records after invalid creations |
| Valid edit, location and category matching, pagination | Stored quantity and declaration verified, distinct pages returned |
| Concurrent NGO and volunteer claims | One 200 and one 409, stored claimant matched the winner |
| Stale form submitted after another edit or a completed claim and release | Both returned 409 and left the entire stored record unchanged. Missing, malformed and unsafe versions returned 400. |
| Overlapping donor edits | The 7 kg edit returned 200 and advanced the version once. The paused 99 kg edit returned 409 and left the entire winning record unchanged. |
| Pending edit during claim | Claim returned 200, PATCH returned 409, claimed record unchanged |
| Pending edit during cancellation | Cancellation returned 200, PATCH returned 409, cancelled record unchanged |
| Pending edit during claim and release | Both actions returned 200. The version advanced twice, so PATCH returned 409 even though status was available again. The released record was unchanged. |
| Privacy, claimed edit, release and cancellation | Private access restricted, claimed edit blocked, released claim cleared, cancelled collection blocked |
| Contact identity | Four accounts had distinct names and phone numbers. The donor saw the current claimant's exact name and phone, and the claimant saw the donor's. Contact access cleared on release, switched to the new claimant on reclaim and persisted after collection. |
| Collection, acknowledgement and impact | Three collections, 11 kg and 5 packs separately, zero for unrelated recipient |
| Expiry | Moved a claimed fixture's dates into the past in MongoDB, released it, verified absence from discovery, 409 on reclaim and expired donor history |
| Expired donation edit | The owner's valid quantity PATCH on an expired listing with available status returned 409. The complete MongoDB document matched the pre-edit snapshot. |

## Scope and limitations

- Expiry is computed independently of status. There is no deletion job. Expired listings cannot be edited or newly claimed. Existing claims may still be released, cancelled or confirmed. Pickup times describe the agreed window and do not gate confirmation.
- The MVP stores one claimant and no release log. It cannot reconstruct previous recipients or count releases.
- Unit totals combine case variants such as KG and kg, with no conversion between g and kg or reconciliation of different spellings.
- Only structured fields are protected. Keep private details out of public titles and descriptions. See [Phase 4](phase-4.md) for browser integration.
