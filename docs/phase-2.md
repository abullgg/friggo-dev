# Phase 2 authentication and models

Start the server with the Phase 1 setup. No new environment variables are required for local development. Use HTTPS and set `NODE_ENV=production` for secure cookies in production.

## Manual API check

Use a fresh email and a cookie jar in an API client. The base URL is `http://localhost:3000/api/v1/auth`. Send `Content-Type: application/json` on POST requests.

1. POST `/register` with the following body. Expect 201 and a session cookie.

   ```json
   {
     "name": "Example Donor",
     "email": "donor@example.org",
     "password": "example-only-password",
     "role": "donor",
     "phone": "+919876543210",
     "city": "Kolkata",
     "area": "New Town"
   }
   ```

2. GET `/me` with the cookie. Expect 200. Registration, login and session restoration return a `user` object with only `id`, `name`, `role`, `city` and `area`.
3. Repeat registration with a different email case. Expect 409.
4. POST `/logout` with `{}`. Expect 204. GET `/me` should now return 401 even with the old cookie.
5. POST `/login` with just the email and password. Expect 200 and a new cookie. A wrong password returns 401.

Errors include an `error` message. Invalid fields or malformed JSON return 400. Roles are `donor`, `ngo` and `volunteer`. Phone numbers use 7–15 digits with an optional leading plus. Passwords use 8–128 characters. Email is trimmed and lowercased before lookup and storage.

## Production cookies and request limits

Set `NODE_ENV=production` before starting the server and serve the public API over HTTPS. This sets `Secure` when issuing and clearing the session cookie. The setting does not enable TLS itself. Without that exact environment value, local HTTP development is supported and the cookie lacks `Secure`.

Each server process allows five registration attempts and ten login attempts per client IP in separate fixed one-minute windows. Successful attempts and invalid JSON submissions count. Excess requests return 429 with a `Retry-After` value in seconds. Restarting clears counters. Clients sharing an IP share a quota. Express uses the direct peer address by default, so review trusted proxy settings before deploying behind a proxy.

Registration and login share two concurrent scrypt slots per process. When both are busy, additional password operations return 503 with `Retry-After: 1` instead of queuing. Session restoration and logout use neither limit.

## Scope and limitations

- Passwords use salted scrypt. MongoDB stores a SHA-256 digest of a random session token. Only one session per account is active. Login replaces it and logout revokes it. Sessions expire after seven days without sliding renewal. Expired session fields are ignored and replaced on login.
- The API assumes same-site use. Browser integration, including any development proxy, is deferred to the frontend phase.
- Donation validation runs on document validation and save. Query updates bypass document hooks. Future donation handlers must enforce role, ownership, status, declaration acceptance and server-time expiry on writes, including the atomic claim condition. The private-details helper checks donor or claimant identity. Default JSON omits the pickup address even for authorised users.
- Phase 2 checks used a temporary MongoDB database and the mounted Express auth router. Comprehensive testing remains in Phase 5.
