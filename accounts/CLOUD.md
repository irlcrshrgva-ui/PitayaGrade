# Online sync and handoff

The hosted account service and Supabase Auth have distinct responsibilities in this build. The existing server handles website access, local invitations and activity. Supabase verifies ownership of the cloud email and protects individual records. No SQLite password hashes or unverified accounts are imported. The Flask test inbox cannot authorize cloud reads.

## Connect a device

1. Sign into the hosted app with your own email. Open Settings → Cloud sync. Do not use the disposable example.test accounts for real email delivery.
2. Use a private device. Confirm that existing records belong to you. Enter a new cloud password of at least 12 characters. Choose Enable with email verification once. Follow the actual email confirmation link and return to the app to Connect. Existing Supabase users choose Connect directly.
3. On a second device use the same verified cloud identity. Sync now checks the history and rejection records. A standalone build binds its local profile to the first cloud owner. Do not share that profile. The hosted session uses tab storage for its cloud token.
4. Save a scan offline with the app open. Restore connectivity and disable Offline mode. Sync runs on record changes, reconnect, manual request and one-minute foreground checks. Closing the app suspends work. A later connection compares the retained local records with the saved per-record hashes.
5. Check the other device for the same ID. Compare scan grades, notes, review and thumbnail. Test simultaneous edits. A conflict preserves both versions and flags the conflict. Resolve by reviewing both versions before aligning the records. Explicit history deletion syncs a tombstone. Clearing the device cache does not erase cloud history.

## Operator checks

- The publishable client key is public by design. Never bundle server keys. See [schema snapshot](cloud-schema.sql) for ownership policies, activity trigger and private media bucket.
- Configure the real hosted Site URL and authorized redirect URLs in Supabase Authentication before distribution. Verify SMTP sender, quotas and branded templates. Default local test credentials and example.test addresses are unsuitable for live verification.
- Existing thumbnails are stored in the record JSON, limited to 512 KiB per payload. Full original photographs are not uploaded. The private media bucket is reserved for future image uploads.
- Test on a clean HTTPS deployment and a rebuilt APK. The Supabase record audit is independent of the local admin audit. App notifications for incoming changes are generated on sync. There is no closed-app push delivery.
- Run node --test tests/cloud-sync.test.js for the simulated two-device test. Repeat with real authenticated devices before accepting the submission. Test data must never include actual production credentials.
