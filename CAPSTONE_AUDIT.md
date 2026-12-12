# PitayaGrade submission plan

This is a repository review. Mapping to Capstone_Final_Submission_Checklist_Updated.pdf is pending access to the file. Checked items reflect the [October 31 scorecard](research/COMPLETION_SCORECARD.md) and [project overview](README.md). No new tests were run. Recheck later evidence before repeating work.

## Recorded as complete

- [x] Scope, architecture and limitations documented.
- [x] Photo and live scans, model selection, local history, analytics and reports implemented.
- [x] 3,050 quality and maturity records reviewed and manifests frozen.
- [x] Three quality models evaluated on 226 held-out images. See [evaluation](research/FINAL_QUALITY_MODEL_EVALUATION_2026-10-27.md).
- [x] Six-chapter manuscript and [defense deck](deliverables/PitayaGrade_Defense_Deck_v1.pptx) prepared.
- [x] Debug APK and automated checks reported passing.

## Work in dependency order

| Stage | Action | Evidence needed to close |
|---|---|---|
| 1. Audit | Transcribe each PDF criterion with its page, match it to an artifact and check newer records. | One row per criterion with status, evidence and next action. |
| 2. Baseline | Run npm ci and npm run progress on this branch. Reproduce the debug build and regression checks. | Commit ID, logs and APK checksum. |
| 3. Disease analysis | Obtain reviewed lesion masks, freeze independent splits, train and evaluate segmentation, then integrate the evaluated ONNX asset. Keep the HSV fallback labeled. | Reviewed annotations, split manifest, held-out mask metrics, model checksum and photo/live results. Image labels alone cannot establish lesion area. |
| 4. Field validation | Prepare test scripts alongside model work. Run the candidate on target phones and collect genuine user acceptance results. | Device and build IDs, scan results, failures, fixes, retests and anonymized participant feedback. |
| 5. Release | Use authorized signing credentials privately. Verify signature and installation on a target phone. | Signed build, checksum, verification output and smoke-test log. |
| 6. Submission | Update Chapter 5 and slides with measured results and limitations. Check all PDF rows against the final package. | Indexed deliverables, working links and explicit unresolved items. |

Automation can cover implementation, reproducible checks, analysis, test forms and packaging. Reviewers, participants, hardware access and signing authority are external dependencies. Keep raw participant data and signing secrets out of Git.
