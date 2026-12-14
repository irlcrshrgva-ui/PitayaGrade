# PitayaGrade

## Development team

College of Information Technology · Bachelor of Science in Information Technology · AY 2025–2026

| Member | Role | Responsibilities |
| --- | --- | --- |
| Irl Crishreg Pena | Web and cloud services | Maintain the account portal, Supabase integration, notifications and activity logs. |
| Daniel Castrodes III | Android and device testing | Maintain the mobile scanner, camera controls and offline records. Test installation and report exports. |
| Takashi Tsukagoshi | Model evaluation and documentation | Review grading results, document model limitations and maintain the user manual and demonstration. |

## Capstone evaluation branch · 14 December 2026

Open the [hosted scanner](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/app/index.html) for a browser-only guest assessment. For shared records, first sign in at the [cloud portal](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/site/cloud.html) and select **Open my dashboard** in the same tab. Guest history remains on the original browser. Use separate profiles on shared computers. The first scan downloads model weights from the public project and checks their SHA-256 hashes. Keep the browser online during setup.

The portal uses [a restricted audit reader](accounts/cloud-review.sql) and [account lifecycle migration](accounts/cloud-invitations.sql) after the base schema. Authorized reviewers can search up to 100 matches, including verified accounts, new sign-ins, recovery requests, password changes, invitations and cloud scan changes. Only an operator can assign a verified user UUID in the private reviewer table. No role is inferred from editable account metadata. Read status is local to the browser.

See the [feature evidence and evaluator scope guide](accounts/RELEASE-COVERAGE.md) for test coverage, remaining public checks and platform applicability.

### Requirements and module guide

Use Android 7 (API 24) or higher for installation and a current Android System WebView for inference. The tested Android 15 emulator with WebView 124 graded an imported photo. WebView 83 on Android 11 failed model loading. Plan for 1 GB free including the 229.5 MB APK, installed files and initial records. A camera is optional for imported photos. Web clients need JavaScript, WebAssembly, browser storage and network access for initial model loading. Cloud sync and email require connectivity.

| Area | Who uses it | Workflow |
| --- | --- | --- |
| Website and portal | Visitor | Check requirements, watch the walkthrough, download the PDF or APK, register, verify email, sign in or request recovery. |
| Scanner | Guest or grower | Import a photo or capture fruit, frame it, check object verification, inspect the suggested grade and review symptoms. |
| History and feedback | Grower | Reopen saved results, correct notes, review predictions and manage records. Guest data stays local. |
| Dashboard and analytics | Grower | Compare grade distributions, readiness, quality and visible symptoms by time period. |
| Reports | Grower | Export farm records or a separate rejection testing CSV. |
| Settings and notifications | App user | Choose language, configure scan alerts, inspect model availability and thresholds, and connect a verified account for synchronization. |
| Disease label lab | Research tester | Compare experimental labels separately from fruit quality. |
| Hosted audit and invitations | Authorized reviewer | Search account and scan events, change local read status and invite a grower to set a password. |
| Local evaluation gateway | Local administrator and user | Exercise temporary passwords, forced changes, verification and recovery in isolation. See [gateway instructions](accounts/README.md). |
| Dataset review and training | Research team | Review labels, resolve disagreements and evaluate model candidates using the research tools below. |

### Reproduce the review build

Use a fresh checkout of this branch with Node 24, npm 11 and Python 3.11. Run these commands from the repository root in PowerShell. The account tests use temporary databases. The web suite checks the retained model evaluations, storage failures, reports, marketing pages and Android build configuration as well as the scanner. Keep the tracked research and training evidence folders available for those checks.

```powershell
npm ci
npm run build
npm test
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r accounts/requirements.txt
Push-Location accounts
../.venv/Scripts/python.exe -m unittest -v
Pop-Location
```

For the signed Android package use the Android development section below. The checked-in application code has no signing key. For public deployment follow the cloud setup in [accounts](accounts/README.md) and [email configuration](supabase/templates/README.md). A local test pass does not prove inbox delivery.

### Rebuild the published site from public files

After npm run build, run the following command with Python 3.11 or newer from the checkout root. Choose an empty output directory. Allow 300 MB of temporary disk space and an internet connection. The script downloads the signed Android release, manual, captions, video and example screenshots, checks their SHA-256 digests and runs the site packager. No private account files or signing key are required. A changed public release stops the build until the corresponding manifest has been reviewed.

    python scripts/rebuild-capstone.py ../capstone-dist

### Hosted invitations

1. Apply the SQL in accounts/cloud-schema.sql, accounts/cloud-review.sql, accounts/cloud-invitations.sql and accounts/cloud-reminders.sql in order on a new Supabase project. The live project already has these migrations. Never put privileged credentials in the browser.
2. Deploy [pitaya-invite](supabase/functions/pitaya-invite/index.ts) to the same project. The function validates the bearer token with the Auth user endpoint, checks the restricted reviewer RPC under that identity, and uses the server-side key only for the invitation. Update the permitted origin and callback if the site changes.
3. Configure the sender and templates using [the mail setup guide](supabase/templates/README.md). Sign in as an authorized reviewer, open Administrator activity and choose Invite a grower. Only use a consenting test recipient.
4. Follow the email link and set a password before connecting cloud records. A pending invitation cannot read or write records. Search the reviewer log for the registration and password events. The hosted flow sends a single-use link. The local evaluator demonstrates a separate temporary password workflow. Keep that distinction in the video.
5. At minute 15 of every hour the database checks for accounts still awaiting password setup after 24 hours. The administrator activity feed receives one reminder per pending invitation. This task sends no messages. An operator can disable it with `select cron.unschedule('pitaya-review-invitations');`. The [transactional SQL checks](accounts/test-cloud-review.sql) use temporary fixtures and roll back their changes. Assign a verified reviewer before testing.

To build the separate signed Android edition, export PITAYAGRADE_CAPSTONE_RELEASE=1 and the four signing variables documented in android/app/build.gradle. Run Capacitor sync and Gradle assembleRelease with the Android SDK and Java 21. The resulting app uses the .capstone suffix, so it does not overwrite the original installation.

[Public field guide](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/site/index.html?v=2) · [Account portal](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/site/cloud.html?v=2) · [PDF manual](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/PitayaGrade_UserManual.pdf) · [Recorded walkthrough](https://pitayagrade-field-guide.irlcrshrgva.chatgpt.site/PitayaGrade_DemoVideo.mp4)

The public site serves the guide and Supabase account portal. Check registration, sign-in, recovery, recent cloud scans and the activity feed there. Email confirmation was verified for a project mailbox. Public delivery requires a configured SMTP sender and a permitted recovery redirect. Use the portal URL above without the query string in the Supabase redirect allowlist.

The full administrator and grower walkthrough runs on the [Flask account gateway](accounts/README.md). The gateway has an independent SQLite account store. A verified Supabase identity can link to a matching signed-in grower. Administrators use gateway credentials. For cloud table definitions and access rules see [cloud setup](accounts/CLOUD.md) and [SQL](accounts/cloud-schema.sql).

| Evaluation | Implementation | Recording |
|---|---|---|
| Enrollment, confirmation and password recovery | [Forms](accounts/account.html), [handlers and mail](accounts/server.py), [cloud portal](site/cloud.html) | 00:05–00:24, simulated delivery |
| Capture, grade, history, analytics and CSV export | [Scanner](js/scanner.js), [history](js/history.js), [dashboard](js/dashboard.js) | 00:24–00:57 |
| Offline changes, sync and conflict handling | [Client](js/cloud-sync.js), [simulation](tests/cloud-sync.test.js) | 00:57, settings only |
| Invitations, forced changes and audit search | [Gateway](accounts/server.py), [role tests](accounts/test_accounts.py) | 01:05–01:27 |
| Notification delivery, badge and read state | [Activity queue](accounts/bridge.js), [notifications](js/notifications.js) | 01:27 to end |

The 1.0.6 pilot installs separately from the stable 1.0.4 download. Android 15 with WebView 124 passed a photo grading and restart check. WebView 83 failed to parse the model runtime. Update WebView before evaluation. The pilot is a debug build for supervised testing. A physical camera, cloud round trip and public release remain to be validated.

To package the static site, run `python scripts/package-landing.py DELIVERY SCREENSHOTS OUTPUT` with an empty output folder. Supply PitayaGrade_UserManual.pdf, PitayaGrade_DemoVideo.mp4 and Captions.vtt in DELIVERY and the numbered 06, 09 and 10 PNG captures in SCREENSHOTS. For this release include capstone-release.json in DELIVERY to override the legacy download. Confirm its downloadUrl, bytes and sha256 match the signed file. Publish only the output directory. Keep evaluator credentials and database files private.

PitayaGrade is a capstone project for AI-assisted pre-harvest quality grading and disease detection of dragon fruit. The Android application is built with Capacitor and runs its bundled ONNX model through ONNX Runtime Web.

## Intended final pipeline

1. Capture or upload a dragon-fruit image.
2. Use YOLOv8-Nano to detect and crop the fruit.
3. Grade the crop using manuscript EfficientNet-B3.
4. Analyze reviewed disease/defect regions using YOLOv8-Nano segmentation.
5. Display confidence, recommendations, history, analytics, and reports.

> This is the manuscript pipeline awaiting evaluated models and integration. The current deployed application contains the YOLOv8 ONNX model, while portions of disease analysis still use image heuristics.

The Settings quality-model picker supports the bundled YOLOv8-Nano, MobileNetV2,
ResNet50 and EfficientNet-B3 assets. Their contracts and checksums are registered
in `js/model-registry.js`; the build rejects missing or altered selectable assets.
The separate YOLOv8-Nano disease segmentation entry remains disabled until its
evaluated model is available. Disease analysis currently uses the labeled HSV
fallback.

Quality grading and disease segmentation have separate selectors because they are
different inference tasks. The disease selector currently shows its pending
YOLOv8n-Seg entry while the application uses the clearly labeled HSV fallback.
Once an evaluated segmentation asset is registered, the same photo and live-scan
paths load it independently, decode its masks, and report fruit-relative affected
area only when a valid fruit region is available.

## Experimental disease image classification

The two Mendeley datasets are integrated through checksum-verified download,
source-preserving class mapping, cross-source visual deduplication and deterministic
70/15/15 image-group partitions. Settings → **Disease label lab** opens the
separate desktop-browser classifier interface. Its outputs do not affect grades
or disease-area estimates. See `research/MENDELEY_DISEASE_INTEGRATION.md` for
licenses, actual archive labels, commands and limitations. The first archive has
only four broad Good/Bad fruit/leaf folders; its health task stays separate from
the second dataset's eight condition labels. Neither dataset supplies lesion masks.

## Main directories

- `www/` — production web assets packaged by Capacitor
- `android/` — Android Capacitor project
- `js/` and `css/` — editable application source
- `training_results/` and `yolo_results/` — retained experiment outputs
- `assets/diagrams/` — software architecture diagrams
- `pitaya_grade/` — earlier Flutter prototype
- `pitayagrade-apk/` — earlier Cordova-style prototype

## Completion evidence

Run `npm run progress` to calculate the retained-deliverable readiness score.
The current evidence-based estimate is **88/100**; it is a project-management
measure, not model accuracy. Its weights, basis and remaining 12% are documented
in `research/COMPLETION_SCORECARD.md`. The actionable team checklist is in
`research/FINAL_20_PERCENT_CHECKLIST.md`.

Final human-reviewed quality data and exact held-out ONNX evaluations for
MobileNetV2, ResNet50 and EfficientNet-B3 are now retained. See
`research/FINAL_QUALITY_MODEL_EVALUATION_2026-10-27.md`. The three quality candidates
are now bundled and selectable. Their availability does not establish completion
of disease segmentation or physical-device testing.

The editable defense presentation is available at
`deliverables/PitayaGrade_Defense_Deck_v1.pptx`.

The latest autonomous dataset and application checks are recorded in
`research/AUTONOMOUS_VERIFICATION_2026-10-10.md`.

Team members should follow `research/TEAM_HANDOFF_NEXT_STEPS.md` for the remaining
human review, device testing, UAT and release-signing work.
The exact at-home procedure and three-way workload are documented in
`research/THREE_MEMBER_DATASET_REVIEW_GUIDE.md`.
The dependency-ordered fast-track plan from the current 80% state to the final
release is in `research/ROADMAP_TO_100_PERCENT.md`.

Coordinators can validate returned recheck exports without modifying evidence by
running `python scripts/check_recheck_status.py --help`. The report identifies
each member's file, valid human-review count and exact remaining records before
the strict finalization step.

## Run the web application

### Online dataset Review Desk

The review interface is published with GitHub Pages at
`https://irlcrshrgva-ui.github.io/PitayaGrade/review-tool/`. Dataset images are
deliberately excluded from the public repository. On the review page, choose
**Load local dataset folder** and select `dataset/public/prepared` from a local
project copy. Reviews remain in that browser until they are exported.
For the three-member workflow, each person selects their assigned reviewer ID
before loading the extracted package folder. Assignment rows do not overlap.

Public web preview: <https://irlcrshrgva-ui.github.io/PitayaGrade/>

The local disease-polygon workflow is available at
<https://irlcrshrgva-ui.github.io/PitayaGrade/annotation-tool/>. It requires a
coordinator-provided annotation manifest and local fruit-ROI image folder; it
does not publish images or infer human evidence.

The preview is published from `www/` after updates reach the `main` branch. Camera
access requires browser permission. Records and settings remain local to each
browser/device and are not synchronized to a server.

The HTTPS preview is installable as a web app. Its interface shell is cached for
offline reuse, while the large ONNX model and WebAssembly runtime become available
offline after they have been loaded successfully at least once. This does not
replace clean-install/offline-first testing on the target Android hardware.

```bash
npm ci
npm start
```

Open `http://127.0.0.1:4173`. The local server serves only packaged assets,
sets JavaScript-module/WASM content types and disables caching for development.
Use the `PORT` environment variable if that port is occupied.

Serve the repository root or `www/` through a local HTTP server. Opening the HTML directly through `file://` may prevent ONNX Runtime from loading model assets correctly.

## Android development

Requirements:

- Node.js and npm
- Android Studio with an Android SDK
- Java version compatible with the Android Gradle configuration

Install dependencies and synchronize the application:

```bash
npm install
npx cap sync android
```

After editing `index.html`, `js/`, or `css/`, run `npm run build` to update
`www/`, or `npm run sync:android` to also synchronize the Android project.
Run `npm test` for asset wiring and inference regression checks.
Both web entry points use the bundled ONNX runtime and model without a CDN.
Photo and live scans assign no grade if trained recognition is unavailable.
Every accepted detection must pass presence checks on both the full image and
the detected object crop. Disease analysis remains heuristic
until a checksum-verified segmentation asset is registered.
Every grading model is preceded by a bundled MobileNetV3-small binary presence
gate trained on the frozen 1,553-image dragon-fruit manifest and 8,677 Caltech-101
non-fruit images. Its retained 1,476-image test set reached 99.66% accuracy, 99.6%
specificity and 100% dragon-fruit recall at the deployed 0.50 threshold. The app
also keeps its conservative fruit-signature and three-frame live consensus gates.
See `research/DRAGONFRUIT_PRESENCE_GATE_EVALUATION_2026-10-30.json`. These results
do not establish universal or real-world specificity; device and field testing
with locally collected negative objects remains required.
New scans retain their analysis methods and report physical size as not measured.
Existing records are preserved, including earlier framing-based size estimates.
Symptom guidance describes possible signs to inspect, not confirmed findings.
Saved scan details include an optional human field-validation form. It records a
constrained verdict, actual object, observed grade, reviewer identifier, timestamp
and notes, then includes those fields in CSV exports. This is traceable field
feedback; it is not automatically an expert annotation or accuracy result.

The test suite executes the actual shipped detector with its WASM backend as
well as checking application workflows. This is a runtime test, not an accuracy
evaluation. `npm run test:inference` runs that check on its own.

Run `npm run readiness` for the evidence-based release gate. It intentionally
reports BLOCKED until genuine reviewed labels, every evaluated model asset,
completed Week 4 evidence and team-controlled Android release signing exist.

Rejected images can be labeled during testing and exported from Reports as a
separate rejection-testing CSV. They never enter graded scan history or analytics.
Thumbnail retention is opt-in and should remain off for people unless the approved
study protocol permits keeping that image.
The hosted HTTPS version exposes an Install control in Settings when the browser
offers installation and reports when an updated service worker is waiting.

The pinned ONNX Runtime Web 1.19.0 bundle includes its JavaScript loader,
`ort-wasm-simd-threaded.mjs` and matching WASM binary. Builds verify all three
against `www/runtime-assets.json` so missing/mismatched runtime files cannot be
packaged silently. To regenerate it, install `onnxruntime-web@1.19.0` separately
and run `python setup_onnx.py --runtime-dir <installed-package-directory>`.
That command does not replace model weights. Runtime requirements are documented
by [ONNX Runtime](https://onnxruntime.ai/docs/tutorials/web/deploy.html).

GitHub Actions runs app and lightweight research checks, builds the debug APK,
and retains the APK/lint reports as workflow artifacts. ML runtime checks still
run separately in the pinned research environment; CI does not train research models.

Open the Android project:

```bash
npx cap open android
```

On Windows, build and run the regression/lint checks together:

```powershell
./scripts/build-android.ps1 -JavaHome D:/Android/jbr
```

Use your own Java 21 path if Android Studio is installed elsewhere. The script
uses `ANDROID_HOME` or the current user's `AppData/Local/Android/Sdk`; pass
`-SdkRoot` to override. SDK platform 36 must be installed and its licenses
accepted. Output: `android/app/build/outputs/apk/debug/app-debug.apk`.
This is a debug build, not proof of model accuracy or device validation.

## Machine-learning assets

The offline object-presence gate can be reproduced with:

```bash
python -c "from torchvision.datasets import Caltech101; Caltech101('dataset/nonfruit/caltech101', download=True)"
python scripts/train_presence_gate.py
```

The script uses the frozen reviewed quality manifest as positives, deterministic
Caltech-101 partitions as negatives, selects its threshold on validation data,
exports ONNX, checks ONNX Runtime parity, and writes a checksum-bound evaluation
report. The downloaded negative dataset and training output remain Git-ignored;
only the evaluated runtime asset and retained report are published.

The supported quality-training command requires a reviewed manifest and a fresh
run directory. See [the preparation guide](research/PREPARATION_GUIDE.md).
It trains MobileNetV2, ResNet50 and EfficientNet-B3 on the same retained partitions
by default and exports checked ONNX candidates. This does not make a model selectable
until its held-out evidence and bundled asset pass the release gates.

The optional `scripts.suggest_reviews` command uses the bundled model only to
prioritize manual review and propose draft labels. Its outputs live under the
Git-ignored `local-review/` directory, include the model checksum and never modify
the public or reviewed manifest. They are not accuracy evidence or approved labels.

After every quality model has produced predictions for the same frozen test split,
create a CSV using `research/week4/predictions-template.csv` and run
`python -m scripts.summarize_model_evaluation --help`. The tool fails on incomplete,
duplicate or incompatible predictions and generates traceable metrics, confusion
matrices, latency summaries and mistake lists. It does not create missing labels or
replace field evaluation.

`train_models.py` now writes `<Model>_predictions.csv` automatically, with one
manifest-linked row per held-out sample, softmax confidence and measured inference
time. Those files can be supplied directly to the summarizer after final training;
provisional runs remain excluded from final capstone evidence.

For release evidence, evaluate the exported asset itself with
`python -m scripts.evaluate_quality_onnx --help`. This repeats the frozen test set
through ONNX Runtime, records per-image latency and binds the prediction CSV to the
exact model and manifest checksums used by the application.

Before enabling an exported ONNX file, run
`node scripts/verify-model-candidate.js <model-id> <candidate.onnx> --output <verification.json>`.
This exercises
the candidate with the bundled WebAssembly runtime, verifies its declared shape
contract, prints its SHA-256 and saves an immutable report for Week 4 evidence.
It proves compatibility, not accuracy; held-out
evaluation remains mandatory.

YOLO dataset preparation likewise requires reviewed fruit boxes. The Colab entry
point uses the reviewed quality-training workflow. See the preparation guide for
commands and remaining methodology gaps; a new one-class detector cannot directly
replace the app's existing four-grade model.

`train_segmentation.py` prepares reviewed disease-region polygons on fruit crops
and supports YOLOv8n-seg training. See the preparation guide for its separate
manifest contract and Healthy negative samples. The app contains the runtime
integration contract for its evaluated ONNX export, but the selector remains
disabled and HSV remains active until that real asset is registered. Successful
training emits a checked 128×128, six-symptom ONNX candidate and contract record;
Healthy remains a reviewed negative sample rather than a seventh output class.
The training, export and integration code do not establish model accuracy.

The deployed web model is stored under `www/model/`. Large training datasets and framework checkpoints are intentionally excluded from Git because the local project is several gigabytes. Dataset sources, licenses, splitting procedures, preprocessing, and final evaluation results should be documented before the capstone release.

## Research warning

Model performance must be recalculated using a leakage-free, untouched test set. Consecutive video frames and augmented copies from the same source must not appear across training, validation, and test partitions.

## Documentation

See [CONTINUATION_UPDATE.md](CONTINUATION_UPDATE.md) for the latest module-by-module
changes, verification results, storage behavior, and remaining implementation gaps.

Use [the Week 4 evaluation plan](research/WEEK4_EVALUATION_PLAN.md) and its
[evidence templates](research/week4/README.md) for formal model evaluation,
physical-device testing, UAT, manuscript revision and release approval. The blank
templates are not completed evidence and must be filled from actual test runs.

The active Capacitor app stores scans in `localStorage` under `pg_scans` and
settings under `pg_settings`. There is no active backend, authentication service,
or user-role system. The SQLite service in the Flutter prototype is separate.

The capstone manuscript is available in `PitayaGrade_Capstone_Paper.md`. It describes the proposed system and should be revised whenever the implemented architecture or measured results change.

## Private configuration

Use [.env.example](.env.example) as a list of settings for the [account gateway](accounts/README.md), invitation function and Android build. Supply values separately to each process through its environment or a secret manager. The template does not load itself. Keep real settings, signing files and evaluator logins outside the repository, web root and review archive.

The browser and Android clients use a Supabase publishable key. Row-level policies restrict account data. The invitation function reads its privileged key only in the server runtime. Never replace the client key with a privileged key.
