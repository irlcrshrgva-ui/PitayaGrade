# PitayaGrade hosted accounts

## Local evaluation

After building www and installing the dependencies below, run `python evaluator.py` from accounts. Open http://127.0.0.1:5179/site/ and use the generated admin and user credentials in `~/.pitaya-review/logins.txt` in separate browser profiles. These are local test identities. The loopback evaluator shows test codes on screen and initializes four labeled synthetic scans per evaluator in a fresh profile. Never expose this server to the network.

1. Compare History on both accounts and export the report. Edit one record. The administrator should see the activity within the next polling cycle.
2. Register a third account. Check its alerts and verify it cannot open /events. On the administrator account search by record ID.
3. Invite a disposable address and change its temporary password. Leave another invitation unused for 15 minutes. The evaluator checks expiry once a minute. On a production gateway run `python -m flask --app server check-invitations` every minute with the gateway environment. Each expired invitation generates one reminder.
4. Run `python -m unittest -v` for role isolation, code reuse, expiry, duplicate event suppression and delivery formatting.

This branch adds an optional hosted gateway for the existing www application. Run from this directory after building the web assets with npm ci and npm run build at repository root. A static Pages deployment and previously distributed APKs do not run Python.

## Setup

1. Use Python 3.11 or later in an isolated virtual environment. Run `python -m pip install -r requirements.txt` and `python -m unittest -v`.
2. Configure PG_SECRET with a persistent random secret of at least 32 bytes. Set PG_DB to a private writable SQLite path outside the web root. Keep backups and restrict database access to the service identity.
3. Provide PG_SMTP (implicit TLS host on 465), PG_USER, PG_PASS and PG_FROM through the host secret manager. Use an approved sender and test mailboxes. Never put credentials in Git or the web bundle.
4. Run `python -m flask --app server init` once. Run `waitress-serve --listen=127.0.0.1:8080 server:app` behind HTTPS on a dedicated origin. Forward all paths to this service. Do not serve www directly. Secure cookies require HTTPS. Set appropriate proxy rate limits. The built-in IP throttle will see a shared proxy IP unless trusted proxy handling is configured.
5. Open /site/ and choose Create account. Enter an email, then enter the one-time code and confirm a new password. For the first administrator, register a test administrator, verify the email code and choose a password. From the service environment run `python -m flask --app server promote` and enter that verified address. Sign in again. Invite a separate test user from Settings → Account & security.

## Demonstration checklist

- [ ] Capture actual verification, temporary password and recovery messages with credentials redacted. Each expires in 15 minutes. Verify blocked access before activation and a required new password after invitation.
- [ ] Show rejection of expired or reused codes and an old password after recovery.
- [ ] Keep an administrator signed in on the dashboard while a second browser registers. Verify a notification within the next polling cycle (five seconds). Test the badge and read/unread controls.
- [ ] Save a scan. Reopen Account & security as administrator, search for scans and filter by user. Confirm that a regular account cannot read /events.
- [ ] Capture the final application build and all roles in the video and manual.

## Evidence and limitations

[Server and schema](server.py) · [Account controls](account.html) · [Event bridge](bridge.js) · [Tests](test_accounts.py)

The test suite uses a disposable database, Flask test clients and mocked mail transport. It checks access restrictions, invitation and reset flows, code expiration and reuse, event filtering, log deletion protection, the app entry page and email composition. No external email is sent.

Scan and rejection events report device changes without images or detailed diffs. The gateway browser queues events in account-scoped storage and retries after reconnecting. Use separate profiles on shared devices. The service enforces append-only audit records. The database operator remains privileged. Logout invalidates all gateway sessions for that account.

This is a single-instance evaluation build. SMTP delivery is synchronous. Confirm live mail, device behavior, network failures, session handling and hosting before claiming acceptance. The website, registration, recovery, profile and dashboard share one origin. Use /site/ for public entry, /register for enrollment and /account for sign-in or profile. The hosted gateway does not secure standalone APKs or other copies of the static app.

### Isolated mail integration test

Use Python 3.11 from a dedicated environment in the repository root. Install the gateway requirements first, then run the following commands with a fresh output folder outside the repository.

```powershell
python -m pip install aiosmtpd==1.4.6 trustme
python accounts/check_smtp.py ../gateway-mail
```

The test uses a disposable database, a temporary certificate authority and a loopback-only SMTP server with implicit TLS. It requires authentication, checks the inline logo and instructions, then consumes the received codes. Only redacted HTML is saved. No external recipients are contacted. The test does not configure Supabase Auth.

For a real implicit TLS provider, PG_SMTP_PORT defaults to 465. Leave PG_SMTP_CA unset to use normal certificate verification. Only specify a PEM file for a trusted private certificate authority. Never put sender credentials in this repository.

### Session events

After cloud-invitations.sql apply [cloud-session-end.sql](cloud-session-end.sql). The private trigger records an account ID, time and generic session end whenever Auth removes a session. This can follow logout, revocation or cleanup. The audit does not infer which occurred or retain tokens, session identifiers or IP addresses. Audit write failure raises a database warning without blocking sign-out.

After a verified reviewer is configured, run [test-session-end.sql](test-session-end.sql) as the database operator in an isolated transaction. It creates a disposable test account and session, checks a single audit record, checks access and redaction, and rolls back. It does not end an existing session. See [Supabase session lifecycle](https://supabase.com/docs/guides/auth/sessions).

To test registration in a browser as well, install Python Playwright in the same environment and use an installed Chrome browser. Run the check with an additional --browser argument. The local server binds only to loopback. The script obtains a verification code from the TLS mail receiver, completes the account form, then checks that the new user can open the scanner. Its screenshots are captured before typing the code and after the form clears it.
