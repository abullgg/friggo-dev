# Phase 6 - Documentation and deployment

**Status:** In progress (production preparation complete; hosting verification pending)

## Objective

I wanted to make food+one accessible through a public demonstration link without depending on my laptop or a local development server.

## Design decisions

I chose a single-origin deployment so the frontend and REST API use the same domain. This preserves the existing cookie-based authentication and avoids introducing cross-origin requests. MongoDB Atlas remains the hosted database.

## Implementation

Express serves the React build from `client/dist` when `NODE_ENV=production`. Direct navigation to frontend pages returns the React entry page, while API routes and the health endpoint keep their own responses. Production startup requires a completed frontend build.

The proposed Render configuration is:

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Branch | `master` |
| Build | `npm ci --include=dev && npm run build` |
| Start | `npm start` |
| Environment | `NODE_ENV=production` |
| Database | `MONGODB_URI` set securely in the hosting dashboard |
| Health check | `/health` |

The hosting service's outbound IP ranges must be added to the Atlas access list. Database credentials remain outside Git.

## Verification

I prepared the production configuration and verified the build and all 28 automated tests. A separate production-mode check used a disposable MongoDB instance and the real Express entry point. The homepage, direct frontend routes, health endpoint, authentication response and unknown API endpoint behaved as expected.

## Limitations

The hosted service and its Atlas connection have not yet been verified. Free-tier hosting may introduce cold starts. Authentication rate limiting currently uses the direct connection IP; proxy configuration should be reviewed if the deployment is expanded beyond the demo.

## Outcome

The application is ready for the proposed hosting configuration. This phase will be closed after the public URL and core workflows have been verified.
