# PitayaGrade hosted accounts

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

Scan and rejection events are device-reported changes, without images or detailed per-record diffs. Failed offline reports are not queued. Device storage is namespaced for convenience, not encrypted or protected from someone with browser profile access. Use separate profiles on shared devices. Audit records are append-only through the service. Anyone controlling the database file remains privileged. Session logout invalidates all sessions for that account.

This is a single-instance evaluation build. SMTP delivery is synchronous. Confirm live mail, device behavior, network failures, session handling and hosting before claiming acceptance. The website, registration, recovery, profile and dashboard share one origin. Use /site/ for public entry, /register for enrollment and /account for sign-in or profile. The hosted gateway does not secure standalone APKs or other copies of the static app.
