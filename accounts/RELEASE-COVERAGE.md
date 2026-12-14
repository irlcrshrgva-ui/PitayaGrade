# PitayaGrade evaluation guide

The capstone has two supported surfaces. The [website](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/site/index.html) serves the browser scanner, account portal and downloads. The Android package uses Capacitor, native SQLite storage and the Android document picker. Both use ONNX inference. The separate Flask account gateway allows isolated evaluation of temporary passwords and SMTP delivery.

## Scope decisions for evaluator review

- PDF items 99–106, 169 and 174 refer to Windows desktop distribution. PitayaGrade has no Windows executable, installer or Windows service. A Windows user opens the browser application. Android uses a signed APK. The project has no desktop packaging target in its build scripts. Treat these Windows-only checks as inapplicable if approved by the evaluator.
- Item 147 concerns additional accounts. The two application access levels are grower and administrator. A guest is a signed-out browser context. An invited grower changes their password before using the same grower access. Dataset reviewers use research utilities outside the application's account system. None of these states requires another standing application role.
- The hybrid checks still apply. The browser URL, Android landing page, installation file and both account perspectives must be checked. No decision above exempts the group from evidence requirements or represents evaluator approval.

## Feature evidence

| PDF checks | Code and verification | Observable result and limits |
| --- | --- | --- |
| 1–8 | [Notifications](../js/notifications.js), [activity UI](../site/cloud.html), [scheduled reminders](cloud-reminders.sql), [portal checks](../tests/hosted_portal.py) | Android badge changed 3 to 2 to 3. Simulated portal events appeared without reload. Read state is browser-local. |
| 9–21 | [Gateway](server.py), [mail check](check_smtp.py), [invitation function](../supabase/functions/pitaya-invite/index.ts), [hosted setup gate](cloud-invitations.sql) | The gateway sends codes and temporary passwords. A TLS mail sink received all three message types. Hosted invites use one-time setup links. The hosted sender needs separate testing. |
| 22–29 | [Recovery](account.html), [invalid and expired codes](test_accounts.py), [Supabase templates](../supabase/templates/README.md) | The local reset code worked once, then returned 400. The old password failed and the new password worked. The hosted recovery still needs end-to-end verification. |
| 30–43 | [Record events](cloud-schema.sql), [reviewer access](cloud-review.sql), [account events](cloud-invitations.sql), [session ends](cloud-session-end.sql), [rollback test](test-session-end.sql) | Reviewer search covers changes and account events. Session removal records a generic session end. Neither a session token nor a session identifier is exposed. |
| Scanner | [Photo](../js/scanner.js), [live](../js/live-scanner.js), [inference](../js/model-inference.js) | The Android 15 emulator returned Grade B for an imported image and a full virtual camera frame. A close crop was rejected. This is a workflow test of one sample, not an accuracy evaluation. |
| Records | [Storage](../js/storage.js), [history](../js/history.js), [analytics](../js/dashboard.js), [reports](../js/reports.js) | Two records survived restart and both appeared in a CSV saved via Android Downloads. |
| Synchronization | [Client](../js/cloud-sync.js), [two-client test](../tests/cloud-sync.test.js) | Simulated clients exercise reconnects, conflicting edits and deletion. Verification on two signed-in devices is outstanding. |

## Reproduce the portal checks

Install Python Playwright in a test environment with Chrome available. From the repository root run the following command. It intercepts Supabase requests in a disposable browser context. Do not use personal credentials or treat it as a production email test.

```powershell
python tests/hosted_portal.py https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site
```

The [user manual](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/PitayaGrade_UserManual.pdf) includes installation and operation. In the [narrated walkthrough](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/PitayaGrade_DemoVideo.mp4) see the local flow at 00:25, isolated email delivery at 02:03, browser results at 02:35, and Android tests from 03:26.

