# Phase 5 - Testing and refinement

**Status:** Closed

## Objective

With the main application working, I wanted to make sure all three roles could complete their workflows and that the backend remained reliable when requests failed, conflicted or attempted unauthorised actions.

I focused on testing the existing features rather than adding new ones.

## Design decisions

I used a [test plan](p5-test-plan.md) covering 16 automated scenarios and five manual checks. I prioritised the areas that could affect data integrity, access control, privacy or the ability to complete a donation.

I chose to combine automated API and browser tests with my own manual testing. Automated tests handle repeatable edge cases and concurrency checks, while manual testing helps me understand how the interface behaves during real use.

## Implementation

The automated suite uses actual Express routes, disposable MongoDB instances and headless Chrome through Playwright. The existing Phase 3 integration script is preserved and included in the overall suite.

I kept test data separate from the application's Atlas database. Each test file starts an isolated loopback MongoDB instance and stops it after execution.

### Defects found and corrected

| Finding | Correction |
| --- | --- |
| Decimal quantities such as 0.1 kg and 0.2 kg produced a total of 0.30000000000000004 kg | Sum the quantities as decimals before converting the result to a JSON number |
| A failed action could leave an outdated confirmation open | Reload the donation details before offering further actions |
| The navigation did not identify the signed-in account | Display the user's name and role on desktop and in the mobile menu |
| An old claim confirmation could remain visible after cancellation | Hide the notification when the refreshed donation state no longer matches the action |
| The historical claim timestamp could be confused with the current status | Use distinct labels for the claim, collection and donor acknowledgement |

The last three issues were found during my manual walkthrough. I added them to the regression coverage and confirmed the fixes during a second manual check.

Success messages for donation actions now depend on the listing ID, status, update timestamp and expiry flag returned by the write. A change in another session becomes visible at the next access check, which runs every 15 seconds for visible private details and on focus or tab return.

## Code0 assistance

I used Code0's Test Writer to review the existing tests and identify missing coverage. Its proposed test plan helped me prioritise the automated tests and organise my independent manual checks.

## Verification

### Automated test results

The recorded test run on 14 December 2026 completed in 25.48 seconds using Windows, Node.js 22.22.2, MongoDB 7.0.24 and headless Chrome 158. The suite covered all 10 P0 and six P1 automated scenarios, along with three additional browser regressions.

| Test group | Passed |
| --- | ---: |
| HTTP integration tests | 16 |
| Browser tests | 11 |
| Existing Phase 3 suite wrapper | 1 |
| **Total** | **28** |

No failures, cancellations, skips or pending tests were reported.

| Test plan areas | Recorded results |
| --- | --- |
| A01-A03, A05 - Authentication | Normalised login, restoration, logout, invalid credentials, session replacement and seven-day expiry passed. Production cookies included Secure, HttpOnly, SameSite=Lax, the API path and expected lifetime. The sixth registration and eleventh login returned 429 with Retry-After; requests worked after the window reset. |
| A04, P01 - Authorisation and privacy | Denied actions left the listing unchanged. Write, discovery and history responses stayed redacted. Authorised details returned the exact pickup address and counterpart contact. Access was removed after release, reassignment or cancellation as applicable. |
| L01-L03 - Lifecycle races and repeated actions | Each concurrent pair produced one successful operation and one conflict. Both possible winners were checked through ordered requests. Repeated actions preserved stored state, timestamps and impact. |
| V01-V02 - Validation and boundaries | Missing, null, oversized, malformed and disallowed inputs failed without persisting changes. Positive fractional quantities, maximum title length, time ordering, offsets, leap dates and expiry were checked. |
| H01 - History and impact | Only the correct user's records counted. Collections counted once before and after acknowledgement, and different units remained separate. Decimal totals were corrected. |
| F01-F02 - Session recovery and conflicts | Expired sessions returned users through login without replaying the action. Simulated server and network failures recovered correctly. Two separate browser sessions produced a real claim conflict without leaking contact details. |
| F03-F04 - Loading states and large histories | Loading, empty, error and unavailable states were distinguishable. With 113 seeded records, the dashboard showed seven available, five claimed and 90 collected; all 12 active records and all 113 history entries were accounted for. |
| UI regressions | Names and roles displayed at 1280 px and 375 px. Refresh after cancellation or acknowledgement removed obsolete success messages and updated historical labels. |

The production build also passed. Vite 6.4.6 transformed 29 modules, and the generated JavaScript, CSS, HTML and three font assets were verified in `client/dist`.

### My independent manual testing

On 14 December 2026, I tested the running application using React, Express and MongoDB Atlas. I used separate browser sessions for the donor, NGO and volunteer in Chrome and Zen Browser, and used Chrome device simulation for mobile testing.

| ID | Scenario | What I observed | Result |
| --- | --- | --- | --- |
| M01 | Complete role workflows | I created and edited a donation to 14 pcs. Both recipients discovered it. The NGO claimed it, the volunteer's competing claim was rejected, and the NGO released it. The volunteer reclaimed and collected it, and I acknowledged collection as the donor. History and impact were correct. I also completed the NGO collection workflow during mobile testing. | Pass |
| M02 | Mobile navigation and forms | I completed the mobile workflow without overlapping elements or layout problems. The details stacked vertically and the menu remained usable. | Pass |
| M03 | Open-tab privacy refresh | When I cancelled a claimed donation as the donor, both detail pages displayed Cancelled. The claimant could no longer see the pickup address or donor's contact, while the donor retained their own address. I found a stale notification and an unclear timeline label, then verified both corrections. | Pass after refinement |
| M04 | Date entry and keyboard accessibility | The pickup window from 14 December, 12:30 to 15 December, 00:40 displayed correctly. I verified keyboard navigation, form validation and controls. | Pass |
| M05 | Production build | The build completed and generated the expected client artifacts, as recorded in the automated build check. | Pass |

I also noticed that the navigation did not show which account was signed in. After adding the account name and role, I checked that the identification was clear on both desktop and mobile.

All three UI issues found manually were corrected, covered by automated regression tests and retested successfully.

### How to repeat the tests

From the repository root, with development dependencies installed:

```powershell
npm test
npm run build
```

The tests use an isolated MongoDB instance rather than `server/.env` or the application database. On the first test run, `mongodb-memory-server-core` downloads and caches a MongoDB binary unless `MONGOMS_SYSTEM_BINARY` points to a local executable. Playwright uses installed Chrome by default; `TEST_BROWSER` can select another installed Chromium channel.

The test suite uses controlled clocks for session expiry, rate limiting and validation. MongoDB retains its own clock: V02 accepts a write one millisecond ahead of the frozen application time, then checks expiry at equality. MongoDB sees that fixture as expired for discovery and claiming.

Some browser tests intercept selected responses to simulate errors, delays and empty data. The large-history test seeds known records and checks them through the actual API.

## Limitations

- I did not independently measure the exact privacy refresh delay or separately document a hidden-tab cancellation run.
- Mobile verification used browser simulation instead of a physical device.
- I verified basic Chrome and Zen Browser compatibility. Comprehensive cross-browser and daylight-saving testing remained outside the MVP.
- An Atlas connectivity issue interrupted initial manual setup. I completed testing after the connection was restored; the suspected IP access-list cause was not independently confirmed.
- The automated results above are from the recorded test run; the manual observations are my own independent checks.

## Outcome

The automated suite finished with 28 passing tests, the production build passed, and my manual checks were completed. The defects found during testing were corrected and retested. No outstanding defects remained from the recorded checks.

I closed Phase 5 without adding new features or starting deployment. The next phase is final documentation and deployment.
