# food+one

food+one is a small MERN application that connects people who have surplus food with local NGOs and volunteers. The goal is to reduce unnecessary food waste by making it easier to list food, find available donations and arrange a pickup.

I built this application as part of the Frigga Cloud Software Developer Intern assessment.

**Live demo:** [food+one](https://friggo-dev.onrender.com/)

The demo is hosted on Render's free tier, so the first visit after inactivity may take a little longer to load.

## Features

| Role | What the user can do |
| --- | --- |
| Donor | Create, edit and cancel donations, view their history and acknowledge collections |
| NGO | Find food, claim a donation, arrange pickup, release a claim and confirm collection |
| Volunteer | Find food, claim a donation, arrange pickup, release a claim and confirm collection |

All three roles can register, log in and view their personal impact. The application also supports location and category filters, food expiry checks, a donor declaration, private pickup information, and protection against duplicate claims and stale edits.

## Technology stack

- **Frontend:** React, Vite, CSS
- **Backend:** Node.js, Express.js
- **Database:** MongoDB Atlas, Mongoose
- **Authentication:** HTTP-only session cookies, scrypt password hashing
- **Testing:** Node.js test runner, Playwright, MongoDB Memory Server, Postman
- **Development:** Git, VS Code and Code0

## Architecture

I separated the frontend, backend and database so each part has a clear responsibility.

| Component | Responsibility |
| --- | --- |
| `client/` | React interface, role-based navigation, forms and API requests |
| `server/` | REST APIs, authentication, validation, authorisation and donation lifecycle |
| MongoDB | User accounts, sessions and donation records |
| `tests/` | Automated API, browser and regression tests |
| `docs/` | Development decisions, verification results and Code0 usage |

The React frontend calls `/api/v1`. During local development, Vite forwards requests to Express on port 3000. Express checks the user's session and permissions before reading or updating MongoDB through Mongoose.

The donation lifecycle is **Available → Claimed → Collected**. A claim can be released back to Available, and a donor can cancel an uncollected donation. I used atomic database updates and version checks to prevent duplicate claims and stale edits.

## Setup and installation

### Prerequisites

- Node.js 22.12+ (tested with Node.js 22.22.2) and npm
- A MongoDB database or MongoDB Atlas cluster
- Google Chrome for the automated browser tests

### Installation

Clone this repository, open the project folder and install the dependencies:

```bash
npm install
```

Copy `server/.env.example` to `server/.env`. In PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

Set your own MongoDB connection string in the environment file:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/food-plus-one
PORT=3000
```

For MongoDB Atlas, replace the example URI with your cluster connection string and configure the Atlas IP access list for your development environment. Do not commit the real `.env` file or database credentials.

### Run the application

From the repository root:

```bash
npm run dev
```

- Frontend: `http://localhost:5173` (use the URL shown by Vite if the port differs)
- Backend health: `http://localhost:3000/health`
- API base: `http://localhost:3000/api/v1`

Register separate donor, NGO and volunteer accounts to try the complete workflow.

Other commands:

| Command | Purpose |
| --- | --- |
| `npm test` | Run automated API and browser tests |
| `npm run build` | Build the frontend into `client/dist` |
| `npm start` | Start Express (also serves the React build when `NODE_ENV=production`) |

### Production deployment

In production, Express serves the built React frontend and `/api/v1` on the same origin. Build the frontend before starting the server.

For a Render Node web service, use `npm ci --include=dev && npm run build` as the build command and `npm start` as the start command. Set `NODE_ENV=production` and `MONGODB_URI` in the hosting dashboard, and allow the service's outbound IP ranges in MongoDB Atlas. Use `/health` for the health check. Do not put credentials in the repository.

## Screenshots

These screenshots show the running application using test accounts and sample donations.

### Homepage

![food+one homepage](docs/screenshots/homepage.png)

### Donation discovery

![Donation discovery with city, area and category filters](docs/screenshots/discovery.webp)

### Donation details

![Available donation with food information and protected pickup details](docs/screenshots/donation-details.webp)

### Successful claim

![A successfully claimed donation and pickup coordination](docs/screenshots/successful-claim.webp)

### Donation history

![Donor history displaying a collected donation](docs/screenshots/donation-history.webp)

## Testing and known limitations

The latest recorded automated test run passed **28/28 tests**. It covered authentication, role permissions, validation, race conditions, privacy, impact calculations, session recovery and browser regression checks. Automated tests use disposable MongoDB instances rather than the application database.

I also manually tested registration, all three role workflows, claiming and release, collection, acknowledgement, privacy, mobile layouts and keyboard navigation. The production frontend build passed.

The current MVP does not retain released claims in recipient history, convert between measurement units or certify food safety. Comprehensive physical-device testing and explicit daylight-saving handling were left outside the current scope. The first automated test run may need to download a MongoDB binary.

Full results: [Test plan](docs/p5-test-plan.md), [Phase 5 verification](docs/phase-5.md) and [claim conflict evidence](docs/screenshots/claim-conflict.webp).

## AI development experience

I used Code0 in VS Code to understand the repository, review implementation decisions, identify problems and plan tests. I used Codex for implementation and automated testing alongside independent manual verification.

| Activity | Code0 contribution |
| --- | --- |
| 1. Project foundation | Reviewed the MERN architecture, workspace structure and database configuration |
| 2. Authentication security | Identified authentication abuse controls and production cookie configuration improvements |
| 3. Business logic and API review | Identified gaps in concurrency testing and explored backend feature relationships using Functions |
| 4. Frontend bug hunting | Identified stale edits, privacy refresh and session recovery issues; explored dependency relationships using Graph |
| 5. Test planning | Identified missing coverage and prepared prioritised automated and manual scenarios |

![Code0 dependency graph showing frontend, backend and database relationships](docs/screenshots/code0-graph.webp)

I checked the recommendations against the source code and verified the application through Postman and browser workflows. [Detailed Code0 development experience](docs/Code0usage.md) includes the findings, corrective actions, verification and outcomes for each activity.

## Development notes

My development decisions and results are documented phase by phase:

1. [Requirements and foundation](docs/phase-1.md)
2. [Authentication and data models](docs/phase-2.md)
3. [Donation and claim APIs](docs/phase-3.md)
4. [Responsive frontend](docs/phase-4.md)
5. [Testing and refinement](docs/phase-5.md)
6. [Documentation and deployment](docs/phase-6.md)
