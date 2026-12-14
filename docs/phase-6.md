# Phase 6 - Documentation and deployment

**Status:** Deployed (public smoke checks passed)

## Objective

I wanted to make food+one accessible through a public demonstration link without depending on my laptop or a local development server.

## Design decisions

I chose a single-origin deployment so the frontend and REST API use the same domain. This preserves the existing cookie-based authentication and avoids introducing cross-origin requests. MongoDB Atlas remains the hosted database.

## Implementation

Express serves the React build from `client/dist` when `NODE_ENV=production`. Direct navigation to frontend pages returns the React entry page, while API routes and the health endpoint keep their own responses. Production startup requires a completed frontend build.

The Render configuration is:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Branch | `master` |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Environment | `NODE_ENV=production` |
| Database | `MONGODB_URI` set securely in the hosting dashboard |
| Health check | `/health` |

The hosting service needs access through the Atlas IP access list. Database credentials remain outside Git. The initial deployment failed because Vite was missing from the production dependency installation, followed by a database connection failure. After the build and database access issues were addressed, the service became accessible.

## Verification

I prepared the production configuration and verified the build and all 28 automated tests. A separate production-mode check used a disposable MongoDB instance and the real Express entry point. The homepage, direct frontend routes, health endpoint, authentication response and unknown API endpoint behaved as expected.

The public demo is available at [friggo-dev.onrender.com](https://friggo-dev.onrender.com/). On 14 December 2026, the following live checks were independently performed without writing to the hosted database:

| Check | Result |
| --- | --- |
| Homepage | Loaded over HTTPS without a service error |
| `/health` | Returned `status: ok` and `database: connected` |
| `/api/v1/auth/me` without a session | Returned the expected Authentication required response |
| `/login` | Loaded the React login page directly |

## Limitations

Free-tier hosting may introduce cold starts. The complete authenticated donation workflow was verified during Phase 5 but has not been independently repeated against the public deployment during these smoke checks. Authentication rate limiting currently uses the direct connection IP; proxy configuration should be reviewed if the deployment is expanded beyond the demo.

## Outcome

The application is deployed and accessible through its public demonstration link. The frontend, API and database connectivity passed the live smoke checks.
