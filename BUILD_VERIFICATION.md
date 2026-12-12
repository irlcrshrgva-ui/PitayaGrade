# PitayaGrade build verification • 13 December 2026

Reviewed branch snapshot 5a7b7218. This comparison covers source files only. The installed APK version and the PDF criteria remain unverified.

## Static checks completed

- [x] Both entry pages reference 11 local application scripts under js/. All 11 were readable in each tree.
- [x] No duplicate double-quoted HTML IDs found in either entry page (135 source IDs, 134 bundled IDs).
- [x] Compared those scripts after removing carriage returns. Five match and six differ. The entry pages also differ, including the tutorialFruitSkin ID.

## Test the actual release candidate

[Build script](scripts/sync-web.js) copies editable source into www during a build. A new build can therefore differ from a previously installed APK. Record the installed version and candidate commit separately. Preserve existing data and use a test profile.

| Files that differ | Test to run | Pass condition |
|---|---|---|
| storage.js, app.js | Restart after saving a scan and rejection feedback. | Both records persist without duplicates or data loss. |
| history.js | Edit notes and review, leave the screen, reopen and restart. | Both edits are retained. |
| model-inference.js, scanner.js | Try a fruit photo and an unrelated photo with the full-frame grader. | A grade has a localized fruit, and an unrelated photo receives no grade. |
| dashboard.js | Compare available chart ranges with dated test records. | Displayed totals match records within the selected range. |

- [ ] Identify the exact APK and device. Record observed results beside each test.
- [ ] In an isolated branch checkout, run npm ci, npm run build, npm test, npm run test:inference and npm run readiness. Retain failures as well as passes.
- [ ] Cross-reference [feature evidence](SYSTEM_FEATURES.md) with the official checklist before deciding which changes are required.
