# PitayaGrade submission checklist

Page 1 of 11, from the supplied screenshot. Pages 2–11 remain unreviewed. Checked means source evidence exists for the stated local behavior. Device acceptance and video evidence remain open.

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

No registration UI was found in the inspected [app entry page](index.html) or [app controller](js/app.js). These checks remain open.

- [ ] Start verification on new registration.
- [ ] Deliver a verification link or code to the registered address.
- [ ] Block full access until successful verification.
- [ ] Validate links or codes and enforce expiration.

**Demo test** Use a test account. Show restricted access before verification, rejection of an invalid or expired credential, then successful verification and access. Keep live codes out of the recording.

## Cross-cutting submission evidence

- [ ] Cover every feature, module and user role in the repository, user manual and demo video. Start with the [feature inventory](SYSTEM_FEATURES.md).
- [ ] For each required feature, attach a GitHub implementation link or real screenshot and a video timestamp.
