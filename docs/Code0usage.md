# Code0 Development Experience — food+one

## Activity 1 — Architecture and Foundation Review

**Development phase:** Phase 1 — Project Foundation

**Agent used:** Code-Zero

### Objective

Understand and validate the initial MERN application architecture against the implementation plan.

### How Code0 helped

Code0 analysed the repository and explained:

- Frontend and backend project structure.
- npm workspaces and development scripts.
- Express server startup flow.
- MongoDB connectivity and environment configuration.
- Health endpoint implementation.
- Alignment with Phase 1 requirements.

It also identified potential improvements in DNS configuration documentation, error handling and future frontend-to-backend integration.

### Independent Verification

- Started both services using `npm run dev`.
- Verified the React frontend at `localhost:5173`.
- Confirmed successful MongoDB Atlas connectivity.
- Verified that the Express server listens on port 3000.
- Successfully accessed the `/health` endpoint.
- Confirmed that the environment file is excluded from Git.

### Outcome

The MERN foundation was successfully validated through runtime verification. Code0 helped improve my understanding of the application architecture and identify potential configuration improvements.

No application files were modified during this review. The local setup and configuration decisions are documented in [Phase 1](phase-1.md).

## Activity 2 — Authentication Security Review

**Development phase:** Phase 2 — Authentication and Data Models

**Agent used:** Security Reviewer

### Objective

Evaluate the authentication implementation for security vulnerabilities and deviations from the implementation plan.

### How Code0 helped

Code0 reviewed password hashing, session management, cookie security, input validation and MongoDB schema privacy.

It identified two important concerns:

- Missing authentication abuse controls.
- Production cookie security depending on deployment configuration.

No critical vulnerabilities were identified during the source-code review.

### Independent Verification

Manually verified the authentication implementation using Postman and MongoDB Atlas.

**Testing environment:** Local Express server, MongoDB Atlas and Postman.

| Test ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| TC-01 | Register donor | 201 Created | 201 Created | Pass |
| TC-02 | Register NGO | 201 Created | 201 Created | Pass |
| TC-03 | Register volunteer | 201 Created | 201 Created | Pass |
| TC-04 | Login with valid credentials | 200 OK | 200 OK | Pass |
| TC-05 | Retrieve authenticated user | 200 OK | 200 OK | Pass |
| TC-06 | Logout | 204 No Content | 204 No Content | Pass |
| TC-07 | Access protected endpoint after logout | 401 Unauthorized | 401 Unauthorized | Pass |
| TC-08 | Login with incorrect password | 401 Unauthorized | 401 Unauthorized | Pass |
| TC-09 | Register duplicate email | 409 Conflict | 409 Conflict | Pass |
| TC-10 | Register with invalid role | 400 Bad Request | 400 Bad Request | Pass |
| TC-11 | Exceed login rate limit | 429 Too Many Requests | 429 Too Many Requests | Pass |
| TC-12 | Verify database persistence | Three user records with correct roles | All three records verified | Pass |
| TC-13 | Verify password storage | Salted hashes instead of plaintext | Distinct password hashes verified | Pass |
| TC-14 | Register with missing mandatory fields | 400 Bad Request | 400 Bad Request | Pass |

**Test Summary**

- Total test cases: 14
- Passed: 14
- Failed: 0
- Pass rate: 100%

A temporary MongoDB connectivity issue interrupted volunteer registration. Connectivity was restored, and the registration test subsequently passed.

Database inspection also confirmed that the donor's session fields were removed after logout.

### Outcome

Code0's security review identified actionable improvements that were subsequently implemented:

- Authentication rate limiting.
- Concurrent password hashing restrictions.
- Production cookie configuration documentation.

Manual testing confirmed that the core authentication workflows remained functional after these changes.

### Verification Limitations

- Production HTTPS behaviour was not manually tested.
- Concurrent password hashing restrictions were verified through Codex-reported programmatic tests, not independent manual testing.
- Rate limiting activation was manually confirmed, but the exact request threshold and Retry-After header were not independently documented.
- Additional automated authentication and session checks were completed in [Phase 5](phase-5.md).

## Activity 3 — Business Logic and API Review

**Development phase:** Phase 3 — Donation and Claim APIs

**Agent used:** PR Reviewer

### Objective

Review the donation lifecycle, concurrent claiming, authorisation, privacy enforcement and integration test coverage.

### How Code0 helped

Code0 reviewed the Phase 3 implementation and identified:

- A limitation in recipient history following claim release.
- Missing integration tests for concurrent edits and lifecycle transitions.

It also reviewed the atomic claiming mechanism, ownership checks, expiry enforcement and private-field protection.

No critical issues were identified during the source-code review.

### Functions and feature mapping

During the final repository review, I revisited this phase using Code0's Functions panel. After repository indexing completed, it identified four structural areas: `client`, `server`, `server/src` and `tests`.

I opened the `server/src` feature map to explore how authentication, donation handling, validation, data models and integration tests relate to one another. I cross-checked the displayed relationships against the source code:

| Displayed dependency | Source-code verification |
| --- | --- |
| `auth.js` → `session.js` | Confirmed: authentication imports session management functions |
| `auth.js` → `password.js` | Confirmed: authentication imports password hashing and verification functions |
| `verify-phase-3.js` → `Donation.js` | Confirmed: the integration script imports the donation model to verify stored data |

The feature map was useful for exploring the implementation without relying solely on chat. Automatic feature naming failed with `spawn EINVAL`, so I continued using the structural feature names. The existing maps remained accessible.

### Corrective Actions

- Clarified recipient history requirements in `PLAN.md`.
- Added deterministic concurrency tests.
- Strengthened contact identity and privacy verification.
- Added expired donation editing tests.
- Updated Phase 3 documentation with verification results and known limitations.

### Verification Results

Codex reported successful execution of the complete integration suite against MongoDB Atlas.

| Test Scenario | Reported Result |
|---|---|
| Edit vs claim | Stale edit rejected; database preserved |
| Edit vs cancellation | Stale edit rejected; database preserved |
| Edit vs claim and release | Stale edit rejected despite restored availability |
| Concurrent edit vs edit | One 200, one 409; winning edit preserved |
| Contact privacy | Correct contact identity and access restrictions verified |
| Expired donation editing | 409 Conflict; database unchanged |

### Independent Verification

Reviewed the `server/scripts/verify-phase-3.js` integration test implementation to assess test quality, coverage and reliability.

The source-code review confirmed that the tests:

- Deterministically simulate concurrent operations and race conditions.
- Validate expected HTTP response codes.
- Capture and compare MongoDB document snapshots to detect unintended modifications.
- Verify document version increments and preservation of committed changes.
- Validate contact identity, privacy restrictions and access revocation.
- Use an isolated temporary database with automated cleanup.

Additionally, donor registration was manually verified through Postman, returning `201 Created`.

### Verification Limitations

- Independent execution of the integration suite could not be completed due to MongoDB Atlas DNS resolution issues.
- Comprehensive manual verification through the frontend was completed in [Phase 5](phase-5.md).
- Successful automated test execution results are based on Codex's reported verification.

### Outcome

Code0's review helped identify gaps in concurrency testing and clarify business requirements. Subsequent improvements strengthened database integrity, privacy enforcement and integration test coverage without changing production business logic or introducing additional dependencies.

The activity also improved my understanding of atomic database operations, optimistic concurrency control and deterministic race condition testing.

The released-claim history limitation was accepted as an explicit MVP scope decision.

Phase 3 was completed, with comprehensive manual testing deferred to Phase 5.

## Activity 4 — Frontend Bug Hunting and Integration Review

**Development phase:** Phase 4 — Responsive Frontend

**Agent used:** Bug Hunter

### Objective

Identify functional defects, frontend-backend integration issues, privacy limitations and usability problems in the implemented application.

### How Code0 helped

Code0 analysed the frontend and its interaction with the backend APIs. It identified three significant findings:

- Stale donation edits could overwrite previously committed changes.
- Private pickup details could temporarily remain visible after access was revoked.
- Session expiry during an action could cause users to lose their intended destination.

It also identified a potential daylight-saving time ambiguity and distinguished confirmed source-code findings from issues requiring runtime verification.

### Code Graph and dependency mapping

During the final repository review, I opened Code0's Graph panel at file level to understand the dependencies between the React frontend and Express backend. The initial view displayed 17 nodes and 31 relationships. Enabling third-party dependencies and data collections expanded it to 31 nodes and 68 relationships, including the MongoDB `users` and `donations` collections.

I cross-checked selected relationships against the actual imports:

| Displayed dependency | Source-code verification |
| --- | --- |
| `main.jsx` → `api.js` | Confirmed |
| `main.jsx` → `DonationForm.jsx` | Confirmed |
| `Details.jsx` → `shared.jsx` | Confirmed |
| `auth.js` → `password.js` | Confirmed |
| `donations.js` → `Donation.js` | Confirmed |
| `donations.js` → `donationInput.js` | Confirmed |

The graph made it easier to identify shared components, backend dependencies and database relationships. However, the frontend and backend appeared as separate clusters, with no service-to-service edge displayed. I verified that `client/src/api.js` sends requests to `/api/v1` and that `client/vite.config.js` proxies those requests to Express. The application connection works, even though the graph did not represent it. I treated this as a limitation of the observed dependency view rather than an application defect.

### Corrective Actions

- Implemented client-aware optimistic concurrency control.
- Added mandatory version validation to donation edits.
- Reduced private detail refresh intervals and masked sensitive information during revalidation.
- Preserved intended destinations after session expiry while preventing open redirects.
- Extended regression tests and updated API documentation.

### Verification Results

| Test Scenario | Reported Result |
|---|---|
| Stale edit after competing update | 409 Conflict; database unchanged |
| Stale edit after claim and release | 409 Conflict; database unchanged |
| Existing concurrent write scenarios | Pass |
| Private detail masking and revalidation | Pass |
| Session recovery and redirect validation | Pass |
| Production build | Pass |

### Independent Verification

- Reviewed the corrective changes against the reported defects.
- Examined version validation, atomic update conditions and database integrity assertions.
- Verified frontend-to-backend API connectivity.
- Successfully executed the production build.
- Confirmed that the Git whitespace check passed.
- Verified basic browser compatibility using Chrome and Zen Browser.

### Verification Limitations

- Backend integration and focused browser regression results were reported by Codex.
- Daylight-saving ambiguity handling was deferred due to the geographical scope of the MVP.
- Comprehensive end-to-end testing was completed in [Phase 5](phase-5.md).

### Outcome

Code0's Bug Hunter identified actionable defects that might have remained unnoticed during ordinary functional testing.

The corrective changes improved data integrity, privacy enforcement and session recovery without introducing additional dependencies or unnecessary architectural complexity.

This activity strengthened my understanding of frontend-backend integration, stale client state, optimistic concurrency control and session-aware navigation.

Phase 4 was successfully completed following the corrective review.

## Activity 5 - Test Planning and Regression Verification

**Development phase:** Phase 5 - Testing and Refinement

**Agent used:** Test Writer

### Objective

Identify gaps in existing test coverage and develop a focused verification plan for the application's critical workflows.

### How Code0 helped

Code0 reviewed the existing integration tests, application implementation and development plan. It identified coverage gaps involving authentication and session lifecycle, competing donation transitions, role permissions, input boundaries, privacy and frontend error recovery.

It proposed 16 automated and five manual test scenarios, including priorities, preconditions, steps and expected results. The plan was recorded in [p5-test-plan.md](p5-test-plan.md).

### Implementation and Verification Results

Code0's attempt to implement the tests was blocked by its planning and command-approval workflow. Consequently, Codex implemented and executed the tests using Code0's test plan. Testing revealed and corrected decimal impact calculation errors and stale donation details after failed actions.

| Verification | Reported result |
| --- | --- |
| HTTP integration tests | 16 passed |
| Browser tests | 11 passed |
| Existing Phase 3 suite wrapper | 1 passed |
| Total automated tests | 28 passed, 0 failed |
| Production build | Pass |

### Independent Verification

- Manually completed donor, NGO and volunteer workflows using the frontend connected to MongoDB Atlas.
- Verified creation, editing, competing claims, release, collection, acknowledgement, history and impact calculations.
- Verified contact privacy before claiming and after cancellation.
- Checked mobile responsiveness in Chrome device simulation and basic compatibility with Chrome and Zen Browser.
- Verified midnight-crossing pickup times, keyboard navigation and form validation.

Manual testing identified three minor usability issues: missing signed-in account identity, stale claim confirmation notifications and ambiguous historical claim timestamp labels. All three were corrected, covered by additional regression tests and manually retested successfully.

### Verification Limitations

- Automated execution results were reported by Codex, not Code0.
- Exact privacy refresh latency was not independently timed.
- Physical-device, comprehensive cross-browser and daylight-saving transition testing remain outside the MVP scope.

### Outcome

Code0's Test Writer helped identify meaningful coverage gaps and establish a structured, prioritised test plan. The resulting implementation and independent manual verification improved data integrity, usability and confidence in the application.

Phase 5 was successfully closed. Detailed verification results are documented in [phase-5.md](phase-5.md).

