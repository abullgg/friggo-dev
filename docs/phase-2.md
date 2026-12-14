# Phase 2 - Authentication and data models

**Status:** Completed

## Objective

I wanted users to register, log in and access the correct workflows securely. Before building the donation APIs, I needed reliable user and donation models and clear rules for session management.

## Design decisions

I chose cookie-based sessions instead of storing authentication tokens in browser storage. Passwords are hashed with salted scrypt, and MongoDB stores only a SHA-256 digest of each random session token.

Each account has one active session. A new login replaces the previous session, logout revokes it, and sessions expire after seven days without automatic renewal.

I also added the following controls to limit authentication abuse:

- Registration: five attempts per IP address per minute.
- Login: ten attempts per IP address per minute.
- Password hashing: up to two concurrent operations per server process.

These controls keep the MVP simple while reducing unnecessary password-processing work. Excess authentication attempts return `429` with a `Retry-After` header. When both hashing slots are busy, the API returns `503` with `Retry-After: 1`.

## Implementation

### Data models

| Model | Main responsibilities |
| --- | --- |
| User | Identity, unique normalised email, immutable role, contact details, password hash and session expiry |
| Donation | Food details, quantity, preparation and expiry, pickup window, donor and claimant references, status, declaration and lifecycle timestamps |

Emails are trimmed and lowercased. Passwords must contain 8-128 characters. Phone numbers must contain 7-15 digits, with an optional leading plus sign. Only the roles `donor`, `ngo` and `volunteer` are accepted.

User responses contain only the user's ID, name, role, city and area. Password hashes, session hashes, email and phone are excluded from normal user responses. The donation model hides the pickup address by default and checks whether the requesting user is authorised to see it.

Donation model validation checks quantities, date ordering, declaration acceptance and lifecycle consistency. Since database query updates bypass document validation hooks, the donation routes must enforce their own permission and state checks.

### Authentication API

The base URL during local development is `http://localhost:3000/api/v1/auth`. POST requests use JSON.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/register` | Create an account and issue a session cookie |
| POST | `/login` | Validate credentials and start a new session |
| GET | `/me` | Restore the current authenticated user |
| POST | `/logout` | Revoke the session and clear the cookie |

Example registration body:

```json
{
  "name": "Example Donor",
  "email": "donor@example.org",
  "password": "example-only-password",
  "role": "donor",
  "phone": "+12025550101",
  "city": "Kolkata",
  "area": "New Town"
}
```

Login requires only email and password; logout accepts `{}`. The session cookie is HTTP-only and uses SameSite=Lax. Setting `NODE_ENV=production` enables the Secure cookie attribute, so the production API must be served over HTTPS. This setting does not enable TLS on its own.

## Code0 assistance

I used Code0's Security Reviewer to examine authentication and session handling. Its findings helped me decide to add rate limiting, restrict concurrent password hashing and document production cookie settings.

## Verification

I tested the authentication APIs through Postman and checked the stored records in MongoDB Atlas.

| ID | Check | Actual result |
| --- | --- | --- |
| TC-01 | Register donor | 201 Created |
| TC-02 | Register NGO | 201 Created |
| TC-03 | Register volunteer | 201 Created |
| TC-04 | Valid login | 200 OK |
| TC-05 | Retrieve current user | 200 OK |
| TC-06 | Logout | 204 No Content |
| TC-07 | Use session after logout | 401 Unauthorized |
| TC-08 | Incorrect password | 401 Unauthorized |
| TC-09 | Duplicate email | 409 Conflict |
| TC-10 | Invalid role | 400 Bad Request |
| TC-11 | Exceed login rate limit | 429 Too Many Requests |
| TC-12 | Database persistence | Three records with correct roles |
| TC-13 | Password storage | Salted hashes, not plaintext |
| TC-14 | Missing mandatory fields | 400 Bad Request |

All 14 manual checks passed. I also confirmed that the session fields were removed after logout. A temporary Atlas connection issue interrupted volunteer registration, but the test passed after connectivity was restored.

Further automated authentication and session checks are recorded in [Phase 5](phase-5.md).

## Limitations

- Rate limiting uses separate fixed one-minute windows in memory. Restarting the server resets the counters, and users sharing an IP share the same quota. Trusted proxy settings need to be reviewed for deployment.
- I did not manually test production HTTPS or concurrent hashing limits during this phase.
- Browser integration was left for Phase 4. The API assumes same-site cookie usage.

## Outcome

All three roles could register, authenticate and log out. Session handling and database privacy were in place, so I could proceed with the donation lifecycle APIs.
