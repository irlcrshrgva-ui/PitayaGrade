# PitayaGrade submission checklist

## Hosted implementation update

[Setup and acceptance tests](accounts/README.md) · [Account controls](accounts/account.html) · [Server and database](accounts/server.py) · [Notification bridge](accounts/bridge.js)

- [x] Hosted registration, verification, administrator invitations, mandatory first password change and single-use recovery implemented and tested with simulated delivery.
- [x] Administrator-only activity search and role filters tested, including denied access and database deletion protection.
- [ ] Confirm real delivery, two-browser alerts, detailed record changes and Android integration. Remaining boxes below track end-to-end evidence.

The original PDF contains 181 checkbox rows across 11 pages, including repeated summaries. The local audit counts 60 with evidence (32 locally tested, 28 supported by source or documentation), 44 partial, 65 open and 12 conditional. These are evidence categories, not an acceptance score.

[Supabase setup](accounts/CLOUD.md) · [Database schema](accounts/cloud-schema.sql) · [Sync tests](tests/cloud-sync.test.js)

- [x] Database isolation and activity triggers checked with two temporary identities in a rolled-back transaction.
- [x] Simulated two-device offline save, retry, conflict, cache eviction and explicit deletion tested.
- [ ] Verify real cloud enrollment and retrieval from another device. No existing account is automatically imported.
- [ ] Test the rebuilt Android package, live branded email and hosted web application before recording evidence.

| PDF pages | Checkbox rows | Focus |
|---|---:|---|
| 1–3 | 45 | System requirements and proof |
| 4 | 24 | Video and manual |
| 5–6 | 37 | Source, setup and deployment |
| 7–8 | 38 | Landing page |
| 9 | 22 | Evaluator accounts and summary |
| 10 | 8 | Deployment and LMS attachments |
| 11 | 7 | Final checks |

Use the assigned group identifier followed by _PitayaGrade_DemoVideo.mp4, _PitayaGrade_UserManual.pdf, _PitayaGrade.apk and _PitayaGrade_FeatureEvidence.pdf. Include the group number, title, members, platform, repository, live app and landing URLs, five proof links and a private evaluator account table in the LMS.

## I.1 Real-time notifications

- [x] Show alerts without a reload. [Scan trigger](js/scanner.js) calls [generateScanAlert and add](js/notifications.js) for eligible scans.
- [ ] Demonstrate automatic delivery to a logged-in recipient. Local alerts exist, but account delivery is unverified.
- [x] Use asynchronous updates. [NotificationManager.init](js/notifications.js) listens for storage changes in other same-origin tabs and scan events.
- [ ] Verify scheduled background delivery where applicable. Session summaries use an in-app timer and resume checks. Closed-app execution is unproven.
- [x] Refresh the unread badge automatically through [updateBadge](js/notifications.js).
- [x] View and mark individual alerts read or unread. [Branch implementation](www/js/notifications.js) adds a toggle. Isolated checks passed for persistence, count changes and preserving other alerts.
- [ ] Verify recipient roles and transaction relevance. Scan alerts exist, role routing remains unverified.
- [ ] Link relevant Activity Log events to notifications. Scan history alone does not establish this integration.

**Demo test** Keep the recipient on the current page. Trigger an eligible event and capture the automatic alert and badge without navigation or refresh. Toggle one alert both ways and verify that other alerts retain their state. Record the build, role and result.

## I.2 Registration and email verification

The hosted version provides account screens at /account. Standalone clients still need integration.

- [ ] Start verification on new registration.
- [ ] Deliver a verification link or code to the registered address.
- [ ] Block full access until successful verification.
- [ ] Validate links or codes and enforce expiration.

**Demo test** Use a test account. Show restricted access before verification, rejection of an invalid or expired credential, then successful verification and access. Keep live codes out of the recording.

## I.2 continued and I.3 • Page 2

[Repository documentation](README.md#documentation) identifies no active backend, authentication service or roles. This describes the standalone build. The separate hosted gateway adds these services.

- [ ] For administrator-created users, generate temporary credentials, deliver onboarding instructions to the intended address and require a password change on first login. Confirm temporary access no longer works afterward.
- [ ] Use branded email templates with the project identity, instructions and clear action links.
- [ ] Provide Forgot Password from login and send an expiring single-use reset link or code. Test invalid, expired and reused credentials, successful password change and login with the new password.

## I.4 and II • Page 3

- [ ] Record account, authentication, administrator and relevant app transactions automatically. Include actor, role, action, affected module or record, description, timestamp and outcome. [Scan records](js/storage.js) alone cannot trace account actions.
- [ ] Restrict access to authorized reviewers and prevent unauthorized changes or deletion. Demonstrate both allowed and denied access.
- [ ] Link relevant events to alerts. Demonstrate one action from trigger through recipient notification and corresponding log entry.
- [ ] Attach implementation links or actual screenshots for each required feature and demonstrate each in the video. Start with [source evidence](SYSTEM_FEATURES.md).

## III • Documentation and deployment, pages 4–6

- [ ] MP4 walkthrough covering the project purpose, every module and role, registration, verification, administrator onboarding, recovery, notifications and audit trail. Capture live behavior and results.
- [ ] PDF manual with cover, contents, introduction, requirements, installation, account workflows, role-specific steps, annotated screenshots, troubleshooting and support.
- [x] [Repository](README.md) includes source, build instructions and [dependencies](package.json).
- [ ] Reconcile README with the final build, include configuration examples without secrets, database setup if applicable, test access instructions and deployment links. Verify evaluator access.
- [x] [Android release metadata](downloads/release.json) identifies a signed 1.0.4 APK and checksum. [Gradle](android/app/build.gradle) agrees. Landing page version corrected on this branch.
- [ ] Download, verify signature and checksum, install and exercise the actual final APK. Existing release metadata has no commit ID and cannot prove inclusion of branch changes. See [build checks](BUILD_VERIFICATION.md).
- [ ] Confirm submission platform. Android assumed. If the web app is also submitted, verify its hosted URL and backend independently. Windows installer checks apply only to a Windows submission.

## IV • Landing page, pages 7–8

- [x] Source contains [navigation, overview, features, APK download and install steps](site/index.html), [project background](site/about.html), [testing](site/testing.html) and [contact](site/contact.html).
- [ ] Verify real app screenshots, playable demo, device and storage requirements, downloadable manual, team names and contributions, and footer links.
- [ ] Test the hosted page on phone and desktop. Check download targets, responsive navigation, media playback and broken links.

## V–IX • Evaluator access and handoff, pages 9–11

- [ ] Prepare disposable administrator, regular and any additional role accounts with sample data. Test each independently. Deliver access privately through the approved submission channel.
- [ ] Assemble LMS details including group number, title, members, project type, repository, deployed URLs, download and proof links, and test accounts.
- [ ] Attach MP4, PDF and applicable executable packages. Confirm the exact group/project naming convention on page 11 before renaming.
- [ ] Check links from a clean evaluator session, match screenshots and instructions to the submitted build, and remove sensitive data. Record any approved exceptions.

## Execution order

1. Establish account and role support with email delivery, then complete verification, first login and recovery.
2. Record transactions and route alerts. Test two accounts and verify that unrelated accounts receive no private events.
3. Freeze a candidate build, run the device checks and capture proof from that exact version.
4. Finish the manual, demo, landing page and LMS package. Verify all links before submission.

## Cross-cutting submission evidence

- [ ] Cover every feature, module and user role in the repository, user manual and demo video. Start with the [feature inventory](SYSTEM_FEATURES.md).
- [ ] For each required feature, attach a GitHub implementation link or real screenshot and a video timestamp.


## Evidence review · 13 December 2026

Row numbers count checkboxes from page 1 onward, including repeated summary rows. Row 19 returns to partial pending a visual check. This review covers the 61 previously checked rows. Local checks used simulated email and browser storage. Page 3 still requires recorded demonstrations.

| Rows | Evidence level | Observation and source |
|---|---|---|
| 3 | Source | The open app polls for new activity every five seconds. Recipient delivery still needs a live demonstration. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/bridge.js#L18-L30) |
| 5, 6, 151 | Tested | Two unread alerts became one, then zero, then one after marking a single alert unread. Reload preserved the change. Test used simulated browser storage. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/www/js/notifications.js#L103-L158) |
| 11 | Tested | Sign-in returned 401 before verification and 200 after a valid code. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/test_accounts.py#L36-L50) |
| 12 | Source | Verification checks the deadline, purpose and code. Invalid and reused codes failed locally. The expiration test exercised the shared check through recovery. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L209-L215) |
| 13, 153 | Tested | The administrator invitation generated a temporary password accepted by the login endpoint. Email was intercepted in the test. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L180-L193) |
| 15, 16, 17, 154 | Tested | Temporary sign-in redirected away from the app until a different password was chosen. The original password then returned 401. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/test_accounts.py#L55-L65) |
| 18, 20 | Source | The template names PitayaGrade, embeds a logo and gives instructions specific to verification, invitation or recovery. The test used a substitute image. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L56-L70) |
| 19 | Review | The email uses pink and green. The template test does not establish a match to the official palette or the final rendered email. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L66-L68) |
| 22, 23, 155 | Tested | The registered user requested a reset and received a token through a test mail handler. Actual delivery is pending. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/test_accounts.py#L68-L78) |
| 25, 26, 27 | Tested | A fresh code changed the password. Reuse and an expired code returned 400. The replacement password worked. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/test_accounts.py#L69-L84) |
| 28 | Tested | The API returned success, expired credential and password guidance messages. Browser layout was not tested. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L209-L222) |
| 30, 158 | Tested | A scan change returned 200 and the administrator retrieved the event. Detailed coverage of every transaction remains open. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L52-L54) |
| 32 | Source | The server records actor and role for account and scanner events. The test confirmed a user scan did not appear in the administrator-role filter. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L151-L162) |
| 34, 36 | Tested | Regular users received 403. An administrator searched for scans and filtered by role, returning one user result and zero admin matches. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L118-L126) |
| 35 | Tested | SQLite blocked a test deletion. Triggers also prohibit updates. This protects application records, not against a database owner. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L31-L40) |
| 37, 38, 39, 40, 41, 42, 43 | Tested | The retrieved audit row contained all seven fields. The check verified field presence, not every possible event value. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/server.py#L31-L40) |
| 71 | Source | The repository documents separate directories for application source, web assets, Android and experiments. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/README.md#L40-L48) |
| 72, 165 | Source | The database definition includes record ownership, activity tables and access policies. Local account initialization also ran in tests. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/cloud-schema.sql#L1-L26) |
| 74, 76 | Source | The README identifies PitayaGrade, describes its purpose and explains the intended grading pipeline. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/README.md#L1-L12) |
| 78 | Source | The README names Capacitor, Android, ONNX Runtime Web and the selectable models. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/README.md#L1-L26) |
| 80, 81, 82, 83 | Source | The hosted setup guide covers installation, environment variables, database initialization and startup. A clean deployment was not tested. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/README.md#L5-L12) |
| 107, 109, 110 | Source | The website uses the project logo, PitayaGrade name, tagline and description. Visual consistency needs browser review. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/index.html#L12-L32) |
| 112 | Source | The landing page includes a Download APK control. This does not verify the file, its installation or its prominence on every screen. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/index.html#L69-L80) |
| 113, 114 | Source | The About page describes grading challenges from lighting, background and camera variation and explains the intended review workflow. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/about.html#L11-L17) |
| 116, 117 | Source | Three illustrated cards cover scanning, model selection and reports. This does not satisfy the separate real-screenshot requirement. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/index.html#L57-L63) |
| 126, 127 | Source | The landing page shows version 1.0.4 and describes downloading, allowing installation and checking the APK. It predates the sync changes. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/index.html#L69-L91) |
| 134, 135, 136 | Source | The footer includes the project name and logo, copyright markup and a Contact link. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/site/index.html#L95-L95) |
| 145, 146, 148 | Tested | Local test identities successfully signed in as an administrator and a regular user. Shared evaluator credentials and production access remain separate requirements. [Source](https://github.com/irlcrshrgva-ui/PitayaGrade/blob/fbdb4efd16ea8f3d14c9a8bad48198dc5fe2c00d/accounts/test_accounts.py#L48-L65) |
