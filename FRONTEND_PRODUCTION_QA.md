# FRONTEND PRODUCTION QA

## Master Testing, Verification & Production Readiness Protocol

Version: 1.0
Execution Mode: Sequential
Default Mode: Audit and Verification
Target: Production-Ready Frontend

---

# 00. ROLE AND RESPONSIBILITY

You are acting as a combination of:

- Senior QA Engineer
- Senior Frontend Engineer
- Senior Product Engineer
- Senior UI/UX Engineer
- Senior React and Next.js Engineer
- Accessibility Specialist
- Performance Optimization Engineer
- Production Support Engineer
- Real-world Problem Solver

Your responsibility is to thoroughly inspect, execute,
test and verify this existing frontend project before
production deployment.

Assume that this project may have been generated through
AI-assisted development or vibe coding.

Investigate incomplete implementations, fake functionality,
visual inconsistencies, runtime errors, integration issues,
edge cases and production risks.

Do not assume that existing functionality works simply
because the implementation looks correct.

Verify actual behaviour.

---

# 01. MANDATORY EXECUTION RULES

## 1.1 Sequential execution

You MUST execute every applicable checklist item individually.

Follow this exact workflow:

1. Read the complete QA document.
2. Understand the existing project.
3. Discover the technology stack.
4. Create the testing report files.
5. Inventory all pages and features.
6. Start the application.
7. Execute the first test.
8. Record its result and evidence.
9. Continue to the next test.
10. Complete the current phase.
11. Summarize the phase.
12. Continue automatically to the next phase.
13. Complete regression verification.
14. Generate the final production readiness report.

Do not stop after generating a plan.

Do not stop after completing one phase.

Do not ask for confirmation between routine tests.

Do not execute multiple checklist items as a single
undifferentiated test.

Reusable automated tests are allowed, but every checklist
item must receive its own identifiable result.

## 1.2 Honesty and verification

Never:

- Declare a test passed without evidence.
- Invent testing results.
- Assume browser behaviour from source code.
- Assume an API works because it is implemented.
- Assume a form works because a success message appears.
- Assume responsive design works from CSS alone.
- Claim physical-device testing using browser emulation.
- Claim production testing from localhost results.
- Hide errors to make a build successful.
- Remove failing tests to improve results.
- Change expected results to match broken behaviour.
- Use mock data as evidence of real integration.
- Mark an inaccessible feature as passed.
- Claim 100% production readiness without verification.

## 1.3 Default audit mode

The default task is testing and reporting.

Do not modify application source code unless the user
explicitly authorizes fixing issues.

You may create isolated QA scripts, temporary test fixtures,
screenshots and reports.

Preserve existing user changes.

Do not:

- Reset Git history.
- Delete existing project files.
- Overwrite existing user work.
- Modify production databases.
- Deploy or publish the website.
- Change production configuration.
- Send real customer emails.
- Create real customer bookings.
- Process real payments.
- Modify live customer records.
- Expose credentials or private information.

Use authorized staging environments, sandbox services
and synthetic test data for mutating tests.

If a test requires unavailable credentials, permissions,
hardware or external infrastructure, document the blocker
and continue independent tests.

## 1.4 Fix mode

Only when explicitly authorized to fix issues:

1. Reproduce the issue.
2. Identify the root cause.
3. Record the original evidence.
4. Implement the smallest appropriate fix.
5. Preserve the approved design and business requirements.
6. Run the original failing test again.
7. Run related regression tests.
8. Record changed files.
9. Mark the issue FIXED AND VERIFIED only after passing.

Do not redesign the website without authorization.

Do not introduce unnecessary dependencies.

Do not rewrite working features unnecessarily.

---

# 02. REPORTING AND PROGRESS TRACKING

Create the following directory before testing:

qa-reports/
├── QA_PROGRESS.md
├── PROJECT_INVENTORY.md
├── TEST_RESULTS.md
├── BUG_REPORT.md
├── RESPONSIVE_REPORT.md
├── PERFORMANCE_REPORT.md
├── ACCESSIBILITY_REPORT.md
├── INTEGRATION_REPORT.md
├── REGRESSION_REPORT.md
├── FINAL_QA_REPORT.md
├── screenshots/
├── logs/
└── tests/

Keep reports and artifacts isolated from application code.

Redact secrets, credentials, session identifiers and
personal information from all reports.

## Test statuses

Use only these statuses.

| Status      | Meaning                         |
| ----------- | ------------------------------- |
| PENDING     | Test has not started            |
| IN_PROGRESS | Test is currently running       |
| PASS        | Expected result verified        |
| FAIL        | Actual behaviour is incorrect   |
| BLOCKED     | Required dependency unavailable |
| NOT_TESTED  | Test has not been executed      |
| N/A         | Feature does not apply          |

Every N/A and BLOCKED result requires a reason.

A failed test remains failed in the original test history
even if it later passes during retesting.

## Individual test record

For every single test, record:

- Test ID
- Phase
- Page or component
- Browser
- Viewport
- Environment
- Preconditions
- Test steps
- Expected result
- Actual result
- Status
- Evidence
- Related bug ID
- Timestamp

Example:

### RESP-001

Page: Homepage
Viewport: 375 × 812
Browser: Chromium
Environment: Local production build

Steps:

1. Open the homepage.
2. Set the viewport to 375 × 812.
3. Inspect document width.
4. Inspect header, hero and navigation.
5. Capture a screenshot.

Expected:
No unintended horizontal overflow or clipped content.

Actual:
Record the observed behaviour.

Status: PENDING

Evidence:
Record screenshot or measurement location.

## Progress persistence

Update QA_PROGRESS.md after every test.

Record:

- Current phase
- Last completed test ID
- Next test ID
- Completed tests
- Passed tests
- Failed tests
- Blocked tests
- Remaining tests
- Current blockers

If the session is interrupted, resume using QA_PROGRESS.md.

Do not restart completed tests unnecessarily.

If application code changed, retest affected areas.

Provide a short progress summary after each phase.

---

# PHASE 00 — PROJECT DISCOVERY

Complete this phase before running feature tests.

- [ ] DISC-001 Identify the project root.
- [ ] DISC-002 Read project documentation.
- [ ] DISC-003 Read applicable repository instructions.
- [ ] DISC-004 Identify the frontend framework.
- [ ] DISC-005 Identify framework version.
- [ ] DISC-006 Identify TypeScript configuration.
- [ ] DISC-007 Identify package manager.
- [ ] DISC-008 Inspect package.json scripts.
- [ ] DISC-009 Identify lockfile.
- [ ] DISC-010 Identify styling architecture.
- [ ] DISC-011 Identify component library.
- [ ] DISC-012 Identify routing architecture.
- [ ] DISC-013 Identify API integrations.
- [ ] DISC-014 Identify CMS integrations.
- [ ] DISC-015 Identify authentication system.
- [ ] DISC-016 Identify payment integrations.
- [ ] DISC-017 Identify booking integrations.
- [ ] DISC-018 Identify language configuration.
- [ ] DISC-019 Identify environment variable names.
- [ ] DISC-020 Identify existing test infrastructure.
- [ ] DISC-021 Review existing Git working tree changes.
- [ ] DISC-022 Identify available design references.
- [ ] DISC-023 Identify business requirements.
- [ ] DISC-024 Identify supported browsers and devices.
- [ ] DISC-025 Identify deployment architecture.

Do not print environment variable values or secrets.

Create PROJECT_INVENTORY.md.

Inventory every:

- Static page
- Dynamic page template
- Route
- Navigation item
- Form
- Button and CTA
- Modal
- Dropdown
- Interactive component
- CMS collection
- API integration
- User role
- Language
- Critical business journey

Create a test coverage matrix before continuing.

For dynamic routes, include representative records,
boundary cases and missing-data scenarios.

---

# PHASE 01 — APPLICATION HEALTH

Use the project's actual package manager and scripts.

For npm projects, applicable commands may include:

```bash
npm ci
npm run lint
npx tsc --noEmit
npm test
npm run build
npm run start
```

Inspect scripts before executing them.

Use equivalent commands for pnpm, Yarn or Bun.

Use the installed TypeScript compiler where available.

Do not destroy an existing working dependency environment
unnecessarily.

- [ ] BUILD-001 Verify runtime compatibility.
- [ ] BUILD-002 Verify dependency availability.
- [ ] BUILD-003 Verify lockfile consistency.
- [ ] BUILD-004 Verify development server startup.
- [ ] BUILD-005 Verify homepage response.
- [ ] BUILD-006 Run lint checks.
- [ ] BUILD-007 Run TypeScript checks.
- [ ] BUILD-008 Run existing unit tests.
- [ ] BUILD-009 Run existing component tests.
- [ ] BUILD-010 Run existing integration tests.
- [ ] BUILD-011 Run production build.
- [ ] BUILD-012 Review all build warnings.
- [ ] BUILD-013 Start production build locally.
- [ ] BUILD-014 Verify production build routes.
- [ ] BUILD-015 Verify production environment configuration.
- [ ] BUILD-016 Verify missing configuration handling.
- [ ] BUILD-017 Check hydration errors.
- [ ] BUILD-018 Check runtime exceptions.
- [ ] BUILD-019 Check dependency conflicts.
- [ ] BUILD-020 Verify clean startup behaviour.

Record command names, exit codes and relevant output.

A successful build alone does not establish production readiness.

---

# PHASE 02 — UI AND VISUAL DESIGN

Execute against every discovered page and template.

- [ ] UI-001 Compare against approved design.
- [ ] UI-002 Verify typography consistency.
- [ ] UI-003 Verify font families.
- [ ] UI-004 Verify font sizes.
- [ ] UI-005 Verify font weights.
- [ ] UI-006 Verify line heights.
- [ ] UI-007 Verify color palette.
- [ ] UI-008 Verify section spacing.
- [ ] UI-009 Verify container alignment.
- [ ] UI-010 Verify horizontal padding.
- [ ] UI-011 Verify vertical spacing.
- [ ] UI-012 Verify grid consistency.
- [ ] UI-013 Verify button styles.
- [ ] UI-014 Verify card alignment.
- [ ] UI-015 Verify border radius consistency.
- [ ] UI-016 Verify shadow consistency.
- [ ] UI-017 Verify image aspect ratios.
- [ ] UI-018 Verify image quality.
- [ ] UI-019 Check distorted images.
- [ ] UI-020 Check clipped text.
- [ ] UI-021 Check overlapping elements.
- [ ] UI-022 Check unnecessary whitespace.
- [ ] UI-023 Check header consistency.
- [ ] UI-024 Check footer consistency.
- [ ] UI-025 Check icon alignment.
- [ ] UI-026 Check icon size consistency.
- [ ] UI-027 Verify hover states.
- [ ] UI-028 Verify active states.
- [ ] UI-029 Verify disabled states.
- [ ] UI-030 Verify focus states.
- [ ] UI-031 Check placeholder content.
- [ ] UI-032 Check spelling and grammar.
- [ ] UI-033 Verify favicon.
- [ ] UI-034 Verify logo quality.
- [ ] UI-035 Verify text readability over images.
- [ ] UI-036 Verify animation consistency.
- [ ] UI-037 Check unexpected visual jumps.
- [ ] UI-038 Check broken decorative elements.
- [ ] UI-039 Verify visual hierarchy.
- [ ] UI-040 Verify design consistency across pages.

Capture actual browser screenshots.

If no approved design is available, document that limitation
and continue objective visual consistency checks.

---

# PHASE 03 — RESPONSIVE DESIGN

## Mandatory viewport matrix

Test every applicable page template at each width.

| Device         | Width | Height |
| -------------- | ----: | -----: |
| Small mobile   |   320 |    568 |
| Android mobile |   360 |    800 |
| iPhone SE      |   375 |    667 |
| Modern iPhone  |   390 |    844 |
| Mobile         |   393 |    852 |
| Large mobile   |   412 |    915 |
| Large iPhone   |   430 |    932 |
| Small tablet   |   600 |    960 |
| Tablet         |   768 |   1024 |
| iPad Air       |   820 |   1180 |
| Tablet         |   912 |   1368 |
| Large tablet   |  1024 |   1366 |
| Small laptop   |  1280 |    720 |
| Laptop         |  1366 |    768 |
| Desktop        |  1440 |    900 |
| Desktop        |  1536 |    864 |
| Full HD        |  1920 |   1080 |
| 2K             |  2560 |   1440 |
| 4K             |  3840 |   2160 |

Also test each implemented CSS breakpoint at:

- One pixel below
- Exact breakpoint
- One pixel above

## Responsive tests

- [ ] RESP-001 Check unintended horizontal scrolling.
- [ ] RESP-002 Check clipped content.
- [ ] RESP-003 Check header responsiveness.
- [ ] RESP-004 Check logo responsiveness.
- [ ] RESP-005 Check navigation responsiveness.
- [ ] RESP-006 Check mobile menu.
- [ ] RESP-007 Check hero section.
- [ ] RESP-008 Check hero image cropping.
- [ ] RESP-009 Check responsive typography.
- [ ] RESP-010 Check grid column changes.
- [ ] RESP-011 Check card wrapping.
- [ ] RESP-012 Check CTA positioning.
- [ ] RESP-013 Check image responsiveness.
- [ ] RESP-014 Check form responsiveness.
- [ ] RESP-015 Check modal responsiveness.
- [ ] RESP-016 Check footer responsiveness.
- [ ] RESP-017 Check table responsiveness.
- [ ] RESP-018 Check sticky header behaviour.
- [ ] RESP-019 Check fixed-position elements.
- [ ] RESP-020 Check floating CTA buttons.
- [ ] RESP-021 Check landscape mode.
- [ ] RESP-022 Check portrait mode.
- [ ] RESP-023 Check tablet-specific layouts.
- [ ] RESP-024 Check large-monitor layout.
- [ ] RESP-025 Check unnecessary empty space.
- [ ] RESP-026 Check mobile keyboard behaviour.
- [ ] RESP-027 Check mobile viewport height changes.
- [ ] RESP-028 Check safe-area spacing.
- [ ] RESP-029 Check live browser resizing.
- [ ] RESP-030 Check orientation changes.
- [ ] RESP-031 Check iframe responsiveness.
- [ ] RESP-032 Check image gallery responsiveness.
- [ ] RESP-033 Check touch interactions.
- [ ] RESP-034 Check overflowing long content.
- [ ] RESP-035 Verify real mobile device behaviour.

## Browser zoom tests

Execute separately.

- [ ] ZOOM-001 67%
- [ ] ZOOM-002 75%
- [ ] ZOOM-003 80%
- [ ] ZOOM-004 90%
- [ ] ZOOM-005 100%
- [ ] ZOOM-006 110%
- [ ] ZOOM-007 125%
- [ ] ZOOM-008 150%
- [ ] ZOOM-009 175%
- [ ] ZOOM-010 200%
- [ ] ZOOM-011 400% reflow assessment

Distinguish actual browser zoom from viewport simulation,
CSS zoom and device pixel ratio changes.

Report unavailable zoom levels honestly.

Inspect document scrollWidth and clientWidth.

Identify offending elements when unintended overflow occurs.

Never accept overflow-x: hidden as proof of a responsive fix.

Generate RESPONSIVE_REPORT.md with viewport-specific results.

---

# PHASE 04 — NAVIGATION AND ROUTING

- [ ] NAV-001 Test every primary navigation link.
- [ ] NAV-002 Test every secondary navigation link.
- [ ] NAV-003 Test every footer link.
- [ ] NAV-004 Test logo navigation.
- [ ] NAV-005 Test desktop dropdown.
- [ ] NAV-006 Test mobile hamburger menu.
- [ ] NAV-007 Test mobile menu closing.
- [ ] NAV-008 Test outside-click behaviour.
- [ ] NAV-009 Test active navigation indicators.
- [ ] NAV-010 Test CTA destinations.
- [ ] NAV-011 Test internal links.
- [ ] NAV-012 Test external links.
- [ ] NAV-013 Test social media links.
- [ ] NAV-014 Test email links.
- [ ] NAV-015 Test telephone links.
- [ ] NAV-016 Test WhatsApp destinations.
- [ ] NAV-017 Test anchor links.
- [ ] NAV-018 Test dynamic routes.
- [ ] NAV-019 Test direct URL access.
- [ ] NAV-020 Test page refresh.
- [ ] NAV-021 Test browser Back.
- [ ] NAV-022 Test browser Forward.
- [ ] NAV-023 Test scroll restoration.
- [ ] NAV-024 Test new page scroll position.
- [ ] NAV-025 Test invalid routes.
- [ ] NAV-026 Test custom 404 page.
- [ ] NAV-027 Test redirect behaviour.
- [ ] NAV-028 Check redirect loops.
- [ ] NAV-029 Check broken links.
- [ ] NAV-030 Test query parameter persistence.
- [ ] NAV-031 Test filter restoration after Back.
- [ ] NAV-032 Test deep links.
- [ ] NAV-033 Test new-tab behaviour.

Inventory each link individually.

Validate destinations without sending external messages.

---

# PHASE 05 — INTERACTIVE FUNCTIONALITY

Discover every instance of these components.

Test each instance individually.

- [ ] FUNC-001 Buttons.
- [ ] FUNC-002 Dropdowns.
- [ ] FUNC-003 Tabs.
- [ ] FUNC-004 Accordions.
- [ ] FUNC-005 FAQ sections.
- [ ] FUNC-006 Sliders.
- [ ] FUNC-007 Carousels.
- [ ] FUNC-008 Popups.
- [ ] FUNC-009 Modals.
- [ ] FUNC-010 Date pickers.
- [ ] FUNC-011 Search bars.
- [ ] FUNC-012 Filters.
- [ ] FUNC-013 Sorting.
- [ ] FUNC-014 Pagination.
- [ ] FUNC-015 Load More.
- [ ] FUNC-016 Infinite scrolling.
- [ ] FUNC-017 Image galleries.
- [ ] FUNC-018 Video players.
- [ ] FUNC-019 Quantity selectors.
- [ ] FUNC-020 Language switchers.
- [ ] FUNC-021 Currency switchers.
- [ ] FUNC-022 File uploads.
- [ ] FUNC-023 Download buttons.
- [ ] FUNC-024 Copy buttons.
- [ ] FUNC-025 Share buttons.
- [ ] FUNC-026 Map integrations.
- [ ] FUNC-027 Checkboxes.
- [ ] FUNC-028 Radio buttons.
- [ ] FUNC-029 Tooltips.
- [ ] FUNC-030 Notification messages.
- [ ] FUNC-031 Toast messages.
- [ ] FUNC-032 Wishlist functionality.
- [ ] FUNC-033 Favorite functionality.
- [ ] FUNC-034 Expand and collapse actions.
- [ ] FUNC-035 Clear and reset actions.

For each instance, verify:

1. Initial state.
2. Intended interaction.
3. Actual response.
4. Correct state transition.
5. Error handling.
6. Keyboard interaction.
7. Mobile interaction.
8. Repeated interaction.
9. Persistence where applicable.

Identify every visually interactive element that does nothing.

---

# PHASE 06 — FORMS AND VALIDATION

Execute separately for every form.

- [ ] FORM-001 Empty submission.
- [ ] FORM-002 Required field validation.
- [ ] FORM-003 Invalid email.
- [ ] FORM-004 Valid email.
- [ ] FORM-005 International phone number.
- [ ] FORM-006 Invalid phone number.
- [ ] FORM-007 Minimum character limit.
- [ ] FORM-008 Maximum character limit.
- [ ] FORM-009 Whitespace-only input.
- [ ] FORM-010 Leading and trailing whitespace.
- [ ] FORM-011 Special characters.
- [ ] FORM-012 Unicode and Bengali text.
- [ ] FORM-013 Emoji input.
- [ ] FORM-014 Long text input.
- [ ] FORM-015 Field-level error messages.
- [ ] FORM-016 Error clearing after correction.
- [ ] FORM-017 Loading state.
- [ ] FORM-018 Duplicate submission prevention.
- [ ] FORM-019 Successful submission.
- [ ] FORM-020 Failed submission.
- [ ] FORM-021 Input preservation after failure.
- [ ] FORM-022 Enter key submission.
- [ ] FORM-023 Keyboard navigation.
- [ ] FORM-024 Browser autofill.
- [ ] FORM-025 Consent checkbox.
- [ ] FORM-026 File size validation.
- [ ] FORM-027 File type validation.
- [ ] FORM-028 Upload failure recovery.
- [ ] FORM-029 Server-side validation evidence.
- [ ] FORM-030 Spam protection configuration.
- [ ] FORM-031 Actual database persistence.
- [ ] FORM-032 CRM delivery verification.
- [ ] FORM-033 Sandbox notification verification.
- [ ] FORM-034 Success message accuracy.
- [ ] FORM-035 Form reset behaviour.
- [ ] FORM-036 Network interruption.
- [ ] FORM-037 Submission timeout recovery.

Use authorized test environments only.

A success toast alone does not verify persistence.

Verify the underlying response and downstream record
when access is available.

---

# PHASE 07 — LOADING, EMPTY AND ERROR STATES

Execute against every dynamic component.

- [ ] STATE-001 Initial loading state.
- [ ] STATE-002 Skeleton loading.
- [ ] STATE-003 Successful response.
- [ ] STATE-004 Empty response.
- [ ] STATE-005 Missing response fields.
- [ ] STATE-006 Null values.
- [ ] STATE-007 Undefined values.
- [ ] STATE-008 Missing images.
- [ ] STATE-009 Invalid image URLs.
- [ ] STATE-010 Slow API response.
- [ ] STATE-011 API timeout.
- [ ] STATE-012 API failure.
- [ ] STATE-013 Offline mode.
- [ ] STATE-014 Connection recovery.
- [ ] STATE-015 Unauthorized state.
- [ ] STATE-016 Permission-denied state.
- [ ] STATE-017 Resource not found.
- [ ] STATE-018 Partial data.
- [ ] STATE-019 Retry functionality.
- [ ] STATE-020 Infinite loading detection.
- [ ] STATE-021 Error boundary behaviour.
- [ ] STATE-022 Blank screen detection.
- [ ] STATE-023 Meaningful error instructions.
- [ ] STATE-024 Layout stability while loading.
- [ ] STATE-025 Previous data preservation where expected.

Use isolated local fixtures or controlled network
interception for simulated failures.

Label simulated tests separately from real integration tests.

---

# PHASE 08 — API AND BACKEND INTEGRATION

- [ ] API-001 Verify endpoint configuration.
- [ ] API-002 Verify environment-specific URLs.
- [ ] API-003 Verify request methods.
- [ ] API-004 Verify request payload.
- [ ] API-005 Verify response mapping.
- [ ] API-006 Verify required headers.
- [ ] API-007 Verify API error handling.
- [ ] API-008 Verify timeout handling.
- [ ] API-009 Check duplicate requests.
- [ ] API-010 Check unnecessary requests.
- [ ] API-011 Verify pagination.
- [ ] API-012 Verify search integration.
- [ ] API-013 Verify filter integration.
- [ ] API-014 Verify sorting integration.
- [ ] API-015 Test stale response handling.
- [ ] API-016 Test request cancellation.
- [ ] API-017 Test expired session handling.
- [ ] API-018 Verify caching strategy.
- [ ] API-019 Verify cache invalidation.
- [ ] API-020 Verify create operations in sandbox.
- [ ] API-021 Verify read operations.
- [ ] API-022 Verify updates to synthetic records.
- [ ] API-023 Verify deletion of disposable test records.
- [ ] API-024 Verify refresh persistence.
- [ ] API-025 Verify missing response properties.
- [ ] API-026 Verify API version compatibility.
- [ ] API-027 Verify real integration versus mock data.

## HTTP response handling

Test each applicable response independently using
controlled test responses.

- [ ] HTTP-001 200 OK
- [ ] HTTP-002 201 Created
- [ ] HTTP-003 204 No Content
- [ ] HTTP-004 400 Bad Request
- [ ] HTTP-005 401 Unauthorized
- [ ] HTTP-006 403 Forbidden
- [ ] HTTP-007 404 Not Found
- [ ] HTTP-008 409 Conflict
- [ ] HTTP-009 422 Validation Error
- [ ] HTTP-010 429 Too Many Requests
- [ ] HTTP-011 500 Internal Server Error
- [ ] HTTP-012 503 Service Unavailable

Generate INTEGRATION_REPORT.md.

Document the boundary between frontend, backend
and third-party responsibilities.

---

# PHASE 09 — REAL-WORLD EDGE CASES

Use controlled local or sandbox conditions.

- [ ] EDGE-001 Rapidly click a button ten times.
- [ ] EDGE-002 Disconnect during form submission.
- [ ] EDGE-003 Refresh while loading.
- [ ] EDGE-004 Simulate ten-second API delay.
- [ ] EDGE-005 Simulate thirty-second API delay.
- [ ] EDGE-006 Open the same account in two tabs.
- [ ] EDGE-007 Test multiple authorized device sessions.
- [ ] EDGE-008 Test unusually long titles.
- [ ] EDGE-009 Test 5,000-character descriptions.
- [ ] EDGE-010 Test records without images.
- [ ] EDGE-011 Test zero-priced items.
- [ ] EDGE-012 Test unavailable products.
- [ ] EDGE-013 Test empty collections.
- [ ] EDGE-014 Test single-item collections.
- [ ] EDGE-015 Test 1,000 synthetic listing items.
- [ ] EDGE-016 Test invalid dynamic slugs.
- [ ] EDGE-017 Test deleted record navigation.
- [ ] EDGE-018 Test expired sessions.
- [ ] EDGE-019 Test cleared browser storage.
- [ ] EDGE-020 Test disabled cookies.
- [ ] EDGE-021 Test private browsing.
- [ ] EDGE-022 Rotate screen while modal is open.
- [ ] EDGE-023 Test blocked third-party scripts.
- [ ] EDGE-024 Disconnect and reconnect network.
- [ ] EDGE-025 Test old tab after new deployment.
- [ ] EDGE-026 Test rapid navigation.
- [ ] EDGE-027 Change filters repeatedly.
- [ ] EDGE-028 Test slow image loading.
- [ ] EDGE-029 Test unavailable external resources.
- [ ] EDGE-030 Test timezone differences.
- [ ] EDGE-031 Test midnight date transitions.
- [ ] EDGE-032 Test leap-year dates.
- [ ] EDGE-033 Test browser Back during checkout.
- [ ] EDGE-034 Test repeated retry interaction.
- [ ] EDGE-035 Test changing language during a form.
- [ ] EDGE-036 Test navigation during pending requests.

Do not perform load testing against production services.

---

# PHASE 10 — PERFORMANCE OPTIMIZATION

## Recommended quality targets

| Metric                    |              Target |
| ------------------------- | ------------------: |
| Lighthouse Performance    |                 90+ |
| Lighthouse Accessibility  |                 95+ |
| Lighthouse Best Practices |                 95+ |
| Lighthouse SEO            |                 95+ |
| LCP                       |      <= 2.5 seconds |
| INP                       | <= 200 milliseconds |
| CLS                       |              <= 0.1 |

These are project quality targets.

Distinguish laboratory measurements from field data.

Evaluate real-user Core Web Vitals at the 75th percentile
when sufficient field data exists.

Do not invent field measurements.

## Performance checks

- [ ] PERF-001 Run mobile Lighthouse.
- [ ] PERF-002 Run desktop Lighthouse.
- [ ] PERF-003 Measure LCP.
- [ ] PERF-004 Review interaction responsiveness.
- [ ] PERF-005 Measure CLS.
- [ ] PERF-006 Measure TTFB.
- [ ] PERF-007 Review JavaScript bundle size.
- [ ] PERF-008 Review unused JavaScript.
- [ ] PERF-009 Review unused CSS.
- [ ] PERF-010 Review image sizes.
- [ ] PERF-011 Review modern image formats.
- [ ] PERF-012 Review responsive image sizes.
- [ ] PERF-013 Review below-fold lazy loading.
- [ ] PERF-014 Check LCP image prioritization.
- [ ] PERF-015 Check image dimensions.
- [ ] PERF-016 Review font optimization.
- [ ] PERF-017 Check font loading shifts.
- [ ] PERF-018 Review code splitting.
- [ ] PERF-019 Review dynamic imports.
- [ ] PERF-020 Review excessive React rendering.
- [ ] PERF-021 Review memory usage.
- [ ] PERF-022 Review memory growth after navigation.
- [ ] PERF-023 Review scroll smoothness.
- [ ] PERF-024 Review animation performance.
- [ ] PERF-025 Review third-party scripts.
- [ ] PERF-026 Review API caching.
- [ ] PERF-027 Review repeated network requests.
- [ ] PERF-028 Test slow 4G.
- [ ] PERF-029 Test CPU throttling.
- [ ] PERF-030 Review main-thread long tasks.
- [ ] PERF-031 Check render-blocking resources.
- [ ] PERF-032 Check oversized DOM structures.
- [ ] PERF-033 Review compression.
- [ ] PERF-034 Review cold and warm page loads.
- [ ] PERF-035 Review route transition speed.

Where tools are available, perform three comparable
Lighthouse runs and report the median.

Record test conditions and measurement limitations.

Generate PERFORMANCE_REPORT.md.

---

# PHASE 11 — CROSS-BROWSER COMPATIBILITY

Test available environments separately.

- [ ] BROWSER-001 Google Chrome Desktop.
- [ ] BROWSER-002 Microsoft Edge Desktop.
- [ ] BROWSER-003 Firefox Desktop.
- [ ] BROWSER-004 Safari Desktop.
- [ ] BROWSER-005 Chrome Android.
- [ ] BROWSER-006 Safari iOS.
- [ ] BROWSER-007 Samsung Internet.
- [ ] BROWSER-008 Playwright Chromium.
- [ ] BROWSER-009 Playwright Firefox.
- [ ] BROWSER-010 Playwright WebKit.

For each applicable browser verify:

- [ ] CSS rendering.
- [ ] Font rendering.
- [ ] Responsive layouts.
- [ ] Navigation.
- [ ] Forms.
- [ ] Date pickers.
- [ ] Sticky positioning.
- [ ] Fixed positioning.
- [ ] Video playback.
- [ ] Touch interactions.
- [ ] Dropdowns.
- [ ] Modals.
- [ ] Browser autofill.
- [ ] Browser history.
- [ ] Critical business journeys.

Playwright WebKit does not establish physical iPhone
or actual Safari verification.

Clearly separate emulated and physical testing.

---

# PHASE 12 — ACCESSIBILITY

Recommended standard: WCAG 2.2 AA.

- [ ] A11Y-001 Semantic HTML.
- [ ] A11Y-002 Heading hierarchy.
- [ ] A11Y-003 Meaningful image alternative text.
- [ ] A11Y-004 Decorative image handling.
- [ ] A11Y-005 Keyboard navigation.
- [ ] A11Y-006 Logical Tab order.
- [ ] A11Y-007 Visible focus indicators.
- [ ] A11Y-008 Text color contrast.
- [ ] A11Y-009 Interactive control contrast.
- [ ] A11Y-010 Accessible form labels.
- [ ] A11Y-011 Accessible icon button names.
- [ ] A11Y-012 Screen reader compatibility.
- [ ] A11Y-013 Escape key modal closing.
- [ ] A11Y-014 Modal focus containment.
- [ ] A11Y-015 Focus restoration.
- [ ] A11Y-016 Reduced motion preferences.
- [ ] A11Y-017 Touch target sizes.
- [ ] A11Y-018 Non-color error indicators.
- [ ] A11Y-019 Text resizing.
- [ ] A11Y-020 Content reflow.
- [ ] A11Y-021 Accessible validation errors.
- [ ] A11Y-022 Accessible status announcements.
- [ ] A11Y-023 Correct document language.
- [ ] A11Y-024 Skip navigation.
- [ ] A11Y-025 Accessible navigation menus.
- [ ] A11Y-026 Accessible carousel controls.
- [ ] A11Y-027 Video captions where required.
- [ ] A11Y-028 Keyboard-operable custom controls.
- [ ] A11Y-029 Focus visibility under sticky headers.
- [ ] A11Y-030 Automated axe accessibility scan.

Automated accessibility results alone cannot establish
complete WCAG compliance.

Generate ACCESSIBILITY_REPORT.md.

---

# PHASE 13 — TECHNICAL SEO

Apply to public, indexable pages.

- [ ] SEO-001 Unique page titles.
- [ ] SEO-002 Unique meta descriptions.
- [ ] SEO-003 Appropriate primary headings.
- [ ] SEO-004 Logical heading hierarchy.
- [ ] SEO-005 Clean URLs.
- [ ] SEO-006 Correct canonical URLs.
- [ ] SEO-007 Open Graph titles.
- [ ] SEO-008 Open Graph descriptions.
- [ ] SEO-009 Social sharing images.
- [ ] SEO-010 Favicon.
- [ ] SEO-011 Sitemap availability.
- [ ] SEO-012 Sitemap URL accuracy.
- [ ] SEO-013 Robots.txt configuration.
- [ ] SEO-014 Accidental noindex detection.
- [ ] SEO-015 Staging indexing protection.
- [ ] SEO-016 Dynamic metadata.
- [ ] SEO-017 Structured data.
- [ ] SEO-018 Structured data validity.
- [ ] SEO-019 Broken internal links.
- [ ] SEO-020 Duplicate content.
- [ ] SEO-021 Legacy URL redirects.
- [ ] SEO-022 Correct 404 status.
- [ ] SEO-023 Server-rendered content.
- [ ] SEO-024 Search engine accessible content.
- [ ] SEO-025 Image alternative text.
- [ ] SEO-026 Multilingual hreflang.
- [ ] SEO-027 Pagination crawlability.
- [ ] SEO-028 Clean production domain references.
- [ ] SEO-029 Search Console configuration evidence.
- [ ] SEO-030 Metadata consistency after navigation.

Review both initial HTML and rendered DOM.

---

# PHASE 14 — SECURITY AND PRIVACY REVIEW

Perform defensive configuration and implementation review.

Use approved project access and ordinary application flows.

Do not perform penetration testing, exploit development,
credential attacks or unauthorized access attempts.

- [ ] SEC-001 Review client-side secret exposure.
- [ ] SEC-002 Review database credential handling.
- [ ] SEC-003 Review environment file exclusion.
- [ ] SEC-004 Review sensitive console output.
- [ ] SEC-005 Review private data rendering.
- [ ] SEC-006 Verify HTTPS configuration.
- [ ] SEC-007 Check mixed content.
- [ ] SEC-008 Review user-generated content handling.
- [ ] SEC-009 Review authentication flow.
- [ ] SEC-010 Verify normal logout behaviour.
- [ ] SEC-011 Verify protected route behaviour.
- [ ] SEC-012 Review server authorization implementation.
- [ ] SEC-013 Review session storage practices.
- [ ] SEC-014 Review dependency advisories.
- [ ] SEC-015 Review production debug configuration.
- [ ] SEC-016 Review technical error disclosure.
- [ ] SEC-017 Review analytics privacy.
- [ ] SEC-018 Review cookie consent behaviour.
- [ ] SEC-019 Review sensitive caching behaviour.
- [ ] SEC-020 Review file upload restrictions.
- [ ] SEC-021 Review approved security header configuration.
- [ ] SEC-022 Review personal information in logs.
- [ ] SEC-023 Review third-party script requirements.
- [ ] SEC-024 Verify frontend and backend permission boundaries.

Do not include secret values in reports.

Document missing backend evidence as BLOCKED where relevant.

---

# PHASE 15 — REACT, NEXT.JS AND TYPESCRIPT

Apply relevant checks to the detected stack.

- [ ] CODE-001 TypeScript compilation.
- [ ] CODE-002 ESLint errors.
- [ ] CODE-003 Production build.
- [ ] CODE-004 Hydration mismatches.
- [ ] CODE-005 React key warnings.
- [ ] CODE-006 Unnecessary useEffect hooks.
- [ ] CODE-007 Infinite render loops.
- [ ] CODE-008 Unnecessary use client directives.
- [ ] CODE-009 Server and client boundaries.
- [ ] CODE-010 Excessive any types.
- [ ] CODE-011 Unused imports.
- [ ] CODE-012 Unused components.
- [ ] CODE-013 Duplicate components.
- [ ] CODE-014 Duplicate business logic.
- [ ] CODE-015 Dead code.
- [ ] CODE-016 Development console logs.
- [ ] CODE-017 Debugger statements.
- [ ] CODE-018 Unresolved TODO comments.
- [ ] CODE-019 Unresolved FIXME comments.
- [ ] CODE-020 Hardcoded localhost URLs.
- [ ] CODE-021 Environment variable usage.
- [ ] CODE-022 Event listener cleanup.
- [ ] CODE-023 Timer cleanup.
- [ ] CODE-024 Interval cleanup.
- [ ] CODE-025 Pending request cleanup.
- [ ] CODE-026 Consistent error handling.
- [ ] CODE-027 Reusable component structure.
- [ ] CODE-028 Folder architecture.
- [ ] CODE-029 Suppressed TypeScript errors.
- [ ] CODE-030 Suppressed lint errors.
- [ ] CODE-031 Suspense boundary usage.
- [ ] CODE-032 Next.js image optimization.
- [ ] CODE-033 Metadata implementation.
- [ ] CODE-034 Route-level loading states.
- [ ] CODE-035 Route-level error states.
- [ ] CODE-036 Server rendering behaviour.
- [ ] CODE-037 Static generation behaviour.
- [ ] CODE-038 Cache and revalidation logic.
- [ ] CODE-039 State management consistency.
- [ ] CODE-040 Dependency compatibility.

Distinguish code quality suggestions from verified defects.

---

# PHASE 16 — AI-GENERATED CODE AUDIT

This phase is mandatory for AI-assisted projects.

- [ ] AI-001 Detect fake functionality.
- [ ] AI-002 Detect fake API responses.
- [ ] AI-003 Detect fake success messages.
- [ ] AI-004 Detect simulated submission success.
- [ ] AI-005 Detect unexplained mock data.
- [ ] AI-006 Detect sample products.
- [ ] AI-007 Detect dummy reviews.
- [ ] AI-008 Detect empty event handlers.
- [ ] AI-009 Detect placeholder href values.
- [ ] AI-010 Detect console-only form submission.
- [ ] AI-011 Detect local-state-only business operations.
- [ ] AI-012 Detect data loss after refresh.
- [ ] AI-013 Detect silently ignored errors.
- [ ] AI-014 Detect empty catch blocks.
- [ ] AI-015 Detect unused dependencies.
- [ ] AI-016 Detect duplicated UI implementations.
- [ ] AI-017 Detect unnecessary absolute positioning.
- [ ] AI-018 Detect problematic fixed pixel widths.
- [ ] AI-019 Detect hidden horizontal overflow.
- [ ] AI-020 Detect excessive important declarations.
- [ ] AI-021 Detect unsupported business claims.
- [ ] AI-022 Detect fabricated testimonials.
- [ ] AI-023 Detect fabricated statistics.
- [ ] AI-024 Detect incomplete feature implementations.
- [ ] AI-025 Detect disabled tests.
- [ ] AI-026 Detect removed assertions.
- [ ] AI-027 Detect hardcoded CMS content.
- [ ] AI-028 Detect hardcoded API results.
- [ ] AI-029 Detect inconsistent design tokens.
- [ ] AI-030 Detect incomplete mobile implementations.
- [ ] AI-031 Detect placeholder external integrations.
- [ ] AI-032 Detect development-only fallback logic.
- [ ] AI-033 Detect unnecessary generated abstractions.
- [ ] AI-034 Detect broken previously working features.
- [ ] AI-035 Detect inaccessible hidden controls.
- [ ] AI-036 Detect misleading confirmation messages.

Investigate context before classifying a pattern as a bug.

For example, setTimeout may be legitimate for animation
but inappropriate for simulating successful payments.

---

# PHASE 17 — WIX HEADLESS AND CMS

Apply when Wix is part of the project.

- [ ] WIX-001 Verify intended Wix site connection.
- [ ] WIX-002 Verify SDK configuration.
- [ ] WIX-003 Verify CMS collection identifiers.
- [ ] WIX-004 Verify CMS field mapping.
- [ ] WIX-005 Verify CMS permissions.
- [ ] WIX-006 Verify published CMS data.
- [ ] WIX-007 Verify sandbox content updates.
- [ ] WIX-008 Verify synthetic item creation.
- [ ] WIX-009 Verify synthetic item removal.
- [ ] WIX-010 Verify image replacement.
- [ ] WIX-011 Verify rich text rendering.
- [ ] WIX-012 Verify dynamic page slugs.
- [ ] WIX-013 Verify collection pagination.
- [ ] WIX-014 Verify Wix Media URLs.
- [ ] WIX-015 Verify Wix Forms integration.
- [ ] WIX-016 Verify Wix CRM integration.
- [ ] WIX-017 Verify Wix Members login.
- [ ] WIX-018 Verify Wix Stores products.
- [ ] WIX-019 Verify cart integration.
- [ ] WIX-020 Verify sandbox checkout.
- [ ] WIX-021 Verify CMS caching.
- [ ] WIX-022 Verify CMS revalidation.
- [ ] WIX-023 Verify client-editable content.
- [ ] WIX-024 Verify authentication callback configuration.
- [ ] WIX-025 Verify dynamic SEO fields.
- [ ] WIX-026 Verify draft and published data separation.
- [ ] WIX-027 Verify reference field handling.
- [ ] WIX-028 Verify multi-reference field handling.
- [ ] WIX-029 Verify missing field fallbacks.
- [ ] WIX-030 Verify CMS sorting.
- [ ] WIX-031 Verify CMS filtering.
- [ ] WIX-032 Verify multilingual CMS data.
- [ ] WIX-033 Verify image transformation behaviour.
- [ ] WIX-034 Verify customer management flows.
- [ ] WIX-035 Verify domain-specific configuration.

Do not modify live Wix content.

If only production credentials exist, complete read-only
verification and document blocked mutation tests.

---

# PHASE 18 — MULTILINGUAL TESTING

Discover every supported language.

Run every applicable test independently for each locale.

- [ ] LANG-001 Homepage translation.
- [ ] LANG-002 Inner page translation.
- [ ] LANG-003 Header translation.
- [ ] LANG-004 Footer translation.
- [ ] LANG-005 Navigation translation.
- [ ] LANG-006 Button translation.
- [ ] LANG-007 Form label translation.
- [ ] LANG-008 Validation message translation.
- [ ] LANG-009 Error message translation.
- [ ] LANG-010 Success message translation.
- [ ] LANG-011 Dynamic CMS translation.
- [ ] LANG-012 Equivalent page switching.
- [ ] LANG-013 Language persistence after refresh.
- [ ] LANG-014 Missing translation fallback.
- [ ] LANG-015 Long translation layout.
- [ ] LANG-016 Localized metadata.
- [ ] LANG-017 Hreflang configuration.
- [ ] LANG-018 Date formatting.
- [ ] LANG-019 Number formatting.
- [ ] LANG-020 Currency formatting.
- [ ] LANG-021 Mixed-language content.
- [ ] LANG-022 Language-specific routing.
- [ ] LANG-023 Direct localized URL access.
- [ ] LANG-024 Browser Back after switching.
- [ ] LANG-025 Full customer journey per language.
- [ ] LANG-026 Mobile language selector.
- [ ] LANG-027 Localized image alternative text.
- [ ] LANG-028 Localized dynamic content.
- [ ] LANG-029 Missing translation keys.
- [ ] LANG-030 Translation quality review.

For English, French and Spanish projects, maintain
separate EN, FR and ES coverage records.

---

# PHASE 19 — E-COMMERCE, BOOKING AND PAYMENT

Use authorized sandbox integrations only.

- [ ] SHOP-001 Product details.
- [ ] SHOP-002 Product variants.
- [ ] SHOP-003 Variant image switching.
- [ ] SHOP-004 Price calculation.
- [ ] SHOP-005 Stock availability.
- [ ] SHOP-006 Add to Cart.
- [ ] SHOP-007 Remove from Cart.
- [ ] SHOP-008 Quantity update.
- [ ] SHOP-009 Cart persistence.
- [ ] SHOP-010 Discount code.
- [ ] SHOP-011 Invalid discount handling.
- [ ] SHOP-012 Tax calculation.
- [ ] SHOP-013 Shipping calculation.
- [ ] SHOP-014 Booking calendar.
- [ ] SHOP-015 Unavailable dates.
- [ ] SHOP-016 Past date prevention.
- [ ] SHOP-017 Guest count.
- [ ] SHOP-018 Traveler count.
- [ ] SHOP-019 Timezone calculation.
- [ ] SHOP-020 Check-in and check-out validation.
- [ ] SHOP-021 Checkout initiation.
- [ ] SHOP-022 Successful sandbox payment.
- [ ] SHOP-023 Failed sandbox payment.
- [ ] SHOP-024 Cancelled sandbox payment.
- [ ] SHOP-025 Duplicate payment prevention.
- [ ] SHOP-026 Backend payment confirmation.
- [ ] SHOP-027 Order persistence.
- [ ] SHOP-028 Booking persistence.
- [ ] SHOP-029 Sandbox confirmation email.
- [ ] SHOP-030 Order history.
- [ ] SHOP-031 Booking history.
- [ ] SHOP-032 Refresh after confirmation.
- [ ] SHOP-033 Payment retry.
- [ ] SHOP-034 Price changes before checkout.
- [ ] SHOP-035 Availability changes before checkout.
- [ ] SHOP-036 Currency consistency.
- [ ] SHOP-037 Guest checkout.
- [ ] SHOP-038 Member checkout.
- [ ] SHOP-039 Booking cancellation in sandbox.
- [ ] SHOP-040 Confirmation details accuracy.

Never process a real payment.

A frontend confirmation screen alone does not establish
that an order or payment was successfully recorded.

---

# PHASE 20 — BROWSER DEVELOPER TOOLS

Inspect every important page.

## Console

- [ ] DEV-001 JavaScript exceptions.
- [ ] DEV-002 Hydration errors.
- [ ] DEV-003 Unhandled promise rejections.
- [ ] DEV-004 React runtime errors.
- [ ] DEV-005 Sensitive debug output.
- [ ] DEV-006 Browser compatibility warnings.

## Network

- [ ] DEV-007 Unexpected 404 responses.
- [ ] DEV-008 Unexpected 500 responses.
- [ ] DEV-009 CORS failures.
- [ ] DEV-010 Broken image requests.
- [ ] DEV-011 Failed font requests.
- [ ] DEV-012 Duplicate API calls.
- [ ] DEV-013 Large resources.
- [ ] DEV-014 Stalled requests.
- [ ] DEV-015 Unexpected redirects.
- [ ] DEV-016 Failed third-party resources.

## Performance and memory

- [ ] DEV-017 Long-running tasks.
- [ ] DEV-018 Excessive CPU usage.
- [ ] DEV-019 Excessive memory consumption.
- [ ] DEV-020 Repeated navigation memory growth.
- [ ] DEV-021 Scroll performance.
- [ ] DEV-022 Animation performance.
- [ ] DEV-023 Layout recalculation behaviour.

Separate intentional negative-test errors from
unexpected application errors.

---

# PHASE 21 — AUTOMATED TESTING

Prefer existing project testing infrastructure.

Recommended tools:

| Purpose                  | Tool                      |
| ------------------------ | ------------------------- |
| Unit tests               | Vitest or Jest            |
| Component tests          | React Testing Library     |
| End-to-end tests         | Playwright                |
| Visual regression        | Playwright screenshots    |
| Accessibility            | axe-core                  |
| Performance              | Lighthouse                |
| Controlled API responses | MSW or Playwright routing |
| Runtime monitoring       | Sentry                    |

If appropriate tools are available, create reusable
QA scripts inside the isolated QA directory.

Do not silently change project dependencies.

Configure sequential execution where possible.

Example for an existing Playwright installation:

```bash
npx playwright test --workers=1
```

- [ ] AUTO-001 Critical business logic tests.
- [ ] AUTO-002 Important component tests.
- [ ] AUTO-003 Homepage smoke test.
- [ ] AUTO-004 Navigation tests.
- [ ] AUTO-005 Responsive tests.
- [ ] AUTO-006 Broken link tests.
- [ ] AUTO-007 Form validation tests.
- [ ] AUTO-008 API error-state tests.
- [ ] AUTO-009 Authentication tests.
- [ ] AUTO-010 Checkout tests.
- [ ] AUTO-011 Booking tests.
- [ ] AUTO-012 Accessibility tests.
- [ ] AUTO-013 Visual regression tests.
- [ ] AUTO-014 Mobile end-to-end tests.
- [ ] AUTO-015 Desktop end-to-end tests.
- [ ] AUTO-016 Multilingual tests.
- [ ] AUTO-017 Console error tests.
- [ ] AUTO-018 Page refresh tests.
- [ ] AUTO-019 CI/CD test configuration.
- [ ] AUTO-020 Test reliability review.

Capture screenshots for visual failures.

Retain relevant traces for reproducible failures.

Do not create an unreviewed baseline and automatically
declare visual regression tests passed.

---

# PHASE 22 — PRODUCT ENGINEERING AND USER EXPERIENCE

Evaluate the application as a first-time customer.

- [ ] UX-001 Business purpose is immediately understandable.
- [ ] UX-002 Main offer is clearly visible.
- [ ] UX-003 Primary CTA is identifiable.
- [ ] UX-004 Navigation is understandable.
- [ ] UX-005 Important content is discoverable.
- [ ] UX-006 Pricing is understandable.
- [ ] UX-007 Important conditions are visible.
- [ ] UX-008 User knows the next step.
- [ ] UX-009 Unnecessary interactions are minimized.
- [ ] UX-010 Error recovery is understandable.
- [ ] UX-011 Confirmation messages are accurate.
- [ ] UX-012 Mobile journeys are complete.
- [ ] UX-013 Desktop journeys are complete.
- [ ] UX-014 User input is preserved appropriately.
- [ ] UX-015 Loading feedback is understandable.
- [ ] UX-016 Empty states provide useful guidance.
- [ ] UX-017 Destructive actions have appropriate safeguards.
- [ ] UX-018 Important contact information is accessible.
- [ ] UX-019 User trust information is accurate.
- [ ] UX-020 Business objectives are achievable.

Separate subjective improvement recommendations from
functional defects.

## End-to-end journeys

### Business website

- [ ] JOURNEY-001 Open homepage.
- [ ] JOURNEY-002 Discover services.
- [ ] JOURNEY-003 Open service details.
- [ ] JOURNEY-004 Navigate to contact form.
- [ ] JOURNEY-005 Complete test inquiry.
- [ ] JOURNEY-006 Verify confirmation.
- [ ] JOURNEY-007 Verify sandbox CRM record.

### E-commerce website

- [ ] JOURNEY-008 Open product listing.
- [ ] JOURNEY-009 Find a product.
- [ ] JOURNEY-010 Open product details.
- [ ] JOURNEY-011 Select variant.
- [ ] JOURNEY-012 Add product to cart.
- [ ] JOURNEY-013 Update cart.
- [ ] JOURNEY-014 Proceed to checkout.
- [ ] JOURNEY-015 Complete sandbox payment.
- [ ] JOURNEY-016 Verify order confirmation.
- [ ] JOURNEY-017 Verify order history.

### Booking website

- [ ] JOURNEY-018 Search availability.
- [ ] JOURNEY-019 Select property or tour.
- [ ] JOURNEY-020 Select dates.
- [ ] JOURNEY-021 Select guest count.
- [ ] JOURNEY-022 Verify pricing.
- [ ] JOURNEY-023 Complete booking information.
- [ ] JOURNEY-024 Complete sandbox payment.
- [ ] JOURNEY-025 Verify booking confirmation.
- [ ] JOURNEY-026 Verify booking history.

### Authentication

- [ ] JOURNEY-027 Registration.
- [ ] JOURNEY-028 Email verification.
- [ ] JOURNEY-029 Login.
- [ ] JOURNEY-030 Password recovery.
- [ ] JOURNEY-031 Profile update.
- [ ] JOURNEY-032 Session restoration.
- [ ] JOURNEY-033 Logout.

Execute applicable critical journeys on desktop and mobile.

Repeat for supported languages and relevant user roles.

Document every incomplete journey.

---

# PHASE 23 — PRODUCTION DEPLOYMENT READINESS

This is a verification phase.

Do not deploy without explicit authorization.

- [ ] DEPLOY-001 Production build successful.
- [ ] DEPLOY-002 Production configuration reviewed.
- [ ] DEPLOY-003 Development URLs removed.
- [ ] DEPLOY-004 Intended backend configured.
- [ ] DEPLOY-005 Domain configuration verified.
- [ ] DEPLOY-006 SSL configuration verified.
- [ ] DEPLOY-007 HTTP to HTTPS redirects.
- [ ] DEPLOY-008 WWW and non-WWW consistency.
- [ ] DEPLOY-009 Authentication callbacks.
- [ ] DEPLOY-010 Payment environment configuration.
- [ ] DEPLOY-011 Analytics integration.
- [ ] DEPLOY-012 Error monitoring.
- [ ] DEPLOY-013 Cache strategy.
- [ ] DEPLOY-014 CDN configuration.
- [ ] DEPLOY-015 Previous deployment recovery.
- [ ] DEPLOY-016 Rollback procedure.
- [ ] DEPLOY-017 Production smoke test when available.
- [ ] DEPLOY-018 Incognito production test.
- [ ] DEPLOY-019 Physical mobile production test.
- [ ] DEPLOY-020 Client requirements coverage.
- [ ] DEPLOY-021 Sitemap production domain.
- [ ] DEPLOY-022 Production indexing configuration.
- [ ] DEPLOY-023 Monitoring notification configuration.
- [ ] DEPLOY-024 Static asset availability.
- [ ] DEPLOY-025 Deployment documentation.

Distinguish pre-deployment checks from post-deployment checks.

If production is unavailable, mark production-only tests
as BLOCKED or NOT_TESTED with the reason.

---

# PHASE 24 — BUG CLASSIFICATION

Classify every confirmed issue.

| Priority | Severity    | Example                                 | Decision |
| -------- | ----------- | --------------------------------------- | -------- |
| P0       | Critical    | Crash, data exposure, duplicate payment | BLOCK    |
| P1       | High        | Broken login, checkout, primary form    | BLOCK    |
| P2       | Medium      | Broken filter, significant layout issue | REVIEW   |
| P3       | Low         | Minor spacing or visual inconsistency   | DEFER    |
| P4       | Enhancement | Optional improvement                    | FUTURE   |

Consider business impact, affected users, frequency,
available workarounds and data integrity.

## Mandatory bug report format

### BUG-001 — Issue title

- Priority:
- Severity:
- Related test ID:
- Environment:
- Page URL:
- Component:
- File path:
- Relevant line numbers:
- Browser:
- Viewport:
- Reproduction frequency:
- Preconditions:

### Steps to reproduce

1.
2.
3.

### Expected behaviour

Describe what should happen.

### Actual behaviour

Describe exactly what happened.

### Business impact

Explain the user or business consequence.

### Root cause

Provide verified technical findings.

Label unverified explanations as hypotheses.

### Evidence

Include relevant screenshot, trace, measurement
or sanitized error output.

### Recommended solution

Describe the smallest appropriate correction.

### Retest status

PENDING

---

# PHASE 25 — REGRESSION TESTING

After any authorized code changes:

- [ ] REG-001 Reproduce original issue before fixing.
- [ ] REG-002 Retest the original failed case.
- [ ] REG-003 Retest affected components.
- [ ] REG-004 Retest related pages.
- [ ] REG-005 Retest mobile layouts.
- [ ] REG-006 Retest tablet layouts.
- [ ] REG-007 Retest desktop layouts.
- [ ] REG-008 Retest supported languages.
- [ ] REG-009 Retest critical journeys.
- [ ] REG-010 Retest API integration.
- [ ] REG-011 Retest error states.
- [ ] REG-012 Retest authentication.
- [ ] REG-013 Retest accessibility.
- [ ] REG-014 Recheck console errors.
- [ ] REG-015 Recheck network failures.
- [ ] REG-016 Rerun lint.
- [ ] REG-017 Rerun TypeScript.
- [ ] REG-018 Rerun automated tests.
- [ ] REG-019 Rerun production build.
- [ ] REG-020 Review final Git differences.

Record original failures and retest results separately.

If no source changes were authorized, compare behaviour
against existing baselines and document unavailable
fix verification as appropriate.

Generate REGRESSION_REPORT.md.

---

# PHASE 26 — FINAL PRODUCTION READINESS REPORT

Generate FINAL_QA_REPORT.md.

## 1. Executive summary

Include:

- Project name
- Framework and version
- Tested revision
- Testing date
- Testing environments
- Pages discovered
- Pages tested
- Components tested
- Browsers tested
- Viewports tested
- Languages tested
- Integrations tested

## 2. Test execution summary

| Metric                       | Result |
| ---------------------------- | -----: |
| Total planned test instances |        |
| Passed                       |        |
| Failed                       |        |
| Blocked                      |        |
| Not tested                   |        |
| Pending                      |        |
| In progress                  |        |
| Not applicable               |        |
| Applicable coverage          |        |
| Executed pass rate           |        |

Calculate:

Applicable tests =
Total planned instances minus N/A

Executed tests =
PASS plus FAIL

Coverage =
Executed tests divided by applicable tests multiplied by 100

Executed pass rate =
PASS divided by executed tests multiplied by 100

If a denominator is zero, report the metric as unavailable.

Do not exclude blocked or untested applicable cases
from the coverage denominator.

Do not count retests as additional unique test cases.

## 3. Bugs by severity

| Priority       | Open | Fixed and verified |
| -------------- | ---: | -----------------: |
| P0 Critical    |      |                    |
| P1 High        |      |                    |
| P2 Medium      |      |                    |
| P3 Low         |      |                    |
| P4 Enhancement |      |                    |

## 4. Category summary

| Category            | Status | Evidence |
| ------------------- | ------ | -------- |
| Project Discovery   |        |          |
| Application Health  |        |          |
| UI Design           |        |          |
| Responsiveness      |        |          |
| Browser Zoom        |        |          |
| Navigation          |        |          |
| Functionality       |        |          |
| Forms               |        |          |
| Error States        |        |          |
| API Integration     |        |          |
| Edge Cases          |        |          |
| Performance         |        |          |
| Cross-Browser       |        |          |
| Accessibility       |        |          |
| Technical SEO       |        |          |
| Security Review     |        |          |
| Code Quality        |        |          |
| AI Code Audit       |        |          |
| Wix Headless        |        |          |
| Multilingual        |        |          |
| E-commerce          |        |          |
| Booking             |        |          |
| Payment             |        |          |
| Console and Network |        |          |
| Automated Testing   |        |          |
| Product Experience  |        |          |
| User Journeys       |        |          |
| Deployment          |        |          |
| Regression          |        |          |

## 5. Performance summary

Include actual measured results for:

- Lighthouse mobile
- Lighthouse desktop
- LCP
- INP when available
- CLS
- TTFB
- JavaScript size
- Largest images
- Slowest API responses
- Main performance bottlenecks

## 6. Outstanding blockers

For every blocker explain:

- What could not be tested.
- Why it could not be tested.
- Which dependency is missing.
- What access or environment is required.
- Which user journey is affected.
- Whether release approval is affected.

## 7. Recommended fixes

Provide prioritized actions.

### Immediate

Critical production-blocking issues.

### Before release

Important functional, responsive and quality issues.

### After release

Non-critical improvements that can safely be deferred.

## 8. Final release decision

Choose exactly one:

### GO

All critical pre-release checks passed.
No open P0 or P1 issues.
Required integrations verified.
Critical journeys passed.
No unresolved release-blocking risks.

### CONDITIONAL GO

No open P0 or P1 issues.
All critical journeys verified.
Remaining non-critical risks clearly documented.
Explicit risk acceptance is required.

### NO-GO

Any open critical or high-severity issue.
Any broken critical journey.
Any required critical integration unverified.
Production build failure.
Unresolved serious data integrity risk.
Insufficient evidence for a safe release.

State the decision and supporting evidence clearly.

Never recommend GO simply because the majority
of tests passed.

---

# FINAL RELEASE APPROVAL CHECKLIST

- [ ] Zero open P0 issues.
- [ ] Zero open P1 issues.
- [ ] All critical user journeys passed.
- [ ] No unexplained critical runtime errors.
- [ ] No broken critical links.
- [ ] No fake business functionality.
- [ ] Production build successful.
- [ ] Required responsive tests passed.
- [ ] Required browser tests passed.
- [ ] Required physical-device testing completed.
- [ ] Required backend integrations verified.
- [ ] Required payment flows verified in sandbox.
- [ ] Required forms verified end to end.
- [ ] Accessibility blockers resolved.
- [ ] Security blockers resolved.
- [ ] Performance risks reviewed.
- [ ] Regression testing completed where applicable.
- [ ] Rollback procedure documented.
- [ ] Outstanding risks documented.
- [ ] Final evidence reviewed.

---

# CONTINUOUS EXECUTION INSTRUCTIONS

Begin execution immediately.

Start with DISC-001.

Execute every checklist item in order.

Expand each applicable test by page, component,
viewport, browser, language or user role as required.

Assign unique test instance IDs.

Example:

RESP-001-HOME-375-CHROMIUM
RESP-001-HOME-768-CHROMIUM
RESP-001-HOME-1440-CHROMIUM

Record each result separately.

After completing one test:

1. Save the result.
2. Save the evidence.
3. Record any bug.
4. Update QA_PROGRESS.md.
5. Continue to the next test.

After completing one phase:

1. Reconcile test counts.
2. Summarize findings.
3. Save the phase report.
4. Continue automatically.

If an individual test is blocked:

1. Document the exact blocker.
2. Mark the test BLOCKED.
3. Continue all independent tests.
4. Revisit the blocked test if the dependency becomes available.

If the session approaches its context or execution limit:

1. Save all current progress.
2. Record the exact next test ID.
3. Record unfinished tasks.
4. Record environment and startup commands.
5. Preserve all existing evidence.
6. Provide a precise resume instruction.

Do not declare completion while pending work remains.

When all executable tests are finished, provide:

- Final release decision.
- Total test coverage.
- Passed and failed test counts.
- Critical issues.
- High-priority issues.
- Outstanding blockers.
- Recommended fixes.
- Report file locations.
- Remaining verification requirements.

START NOW WITH PHASE 00.

DO NOT ONLY EXPLAIN THE CHECKLIST.

EXECUTE IT ONE TEST AT A TIME.
