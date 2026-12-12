# PitayaGrade feature evidence

Scope: existing [Capacitor web bundle](www/index.html). A check means implementation found in source. Runtime checks and PDF matching remain open. Preserve current screens and workflows.

| Source check | Implementation | Acceptance test still needed |
|---|---|---|
| [x] Photo analysis | [Scanner](www/js/scanner.js) loadImage, analyze, _buildRejectionResult | Analyze a fruit photo and a non-fruit image. Confirm the rejection is excluded from grades. |
| [x] Live capture | [Live scanner](www/js/live-scanner.js) startCamera, switchCamera, captureAndAnalyze | Allow camera access, capture a stable frame, leave the screen and verify camera release. |
| [x] Quality grading | [Registry](www/js/model-registry.js) and [settings](www/js/app.js) | Run each selectable model on a fixed image and verify the reported model after reopening. |
| [x] Symptom estimates | [Scanner](www/js/scanner.js) _segmentDiseases | Confirm the color-based fallback is identified in the result. |
| [ ] Trained disease segmentation | [Registry](www/js/model-registry.js) yolov8n-disease-seg is unavailable with no model path or checksum. | If explicitly required, evaluate a trained export against reviewed masks before enabling it. |
| [x] Stored history and review | [History](www/js/history.js) and [storage](www/js/storage.js) | Save a test scan, edit notes and review, reopen, filter and verify persistence. |
| [x] Analytics | [Dashboard](www/js/dashboard.js) renderAnalytics | Compare totals and trends with known test records. |
| [x] Reports | [Reports](www/js/reports.js) generateReport, exportCSV, exportRejectionCSV, printReport | Compare date-filtered rows, rejected images and print preview with test records. |
| [x] Notifications | [Notifications](www/js/notifications.js) generateScanAlert, markAllRead | Trigger an alert and confirm unread counts update. |

Record the PDF page and exact objective, build ID, device, observed result and evidence for each applicable test. Use disposable test records. Do not treat this inventory as a final compliance decision.
