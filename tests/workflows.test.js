const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');

function app() {
  const data = new Map(), elements = new Map(), messages = [], events = [];
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', innerHTML: '', style: {},
      classList: { add() {}, remove() {} }, addEventListener() {} });
    return elements.get(id);
  };
  const context = { console, Date, URL, performance, setTimeout, clearTimeout, Event,
    localStorage: { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) },
    window: { dispatchEvent: event => events.push(event.type), open: () => null },
    document: { getElementById: element, querySelector: () => null },
    ToastManager: { show: message => messages.push(message) },
    PitayaApp: { settings: { offlineMode: false } },
    confirm: () => true,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}
  };
  vm.createContext(context);
  for (const [file, name] of [['storage', 'ScanStore'], ['reports', 'ReportsManager'], ['history', 'HistoryManager'], ['dashboard', 'DashboardManager'], ['scanner', 'Scanner'], ['live-scanner', 'LiveScanner']]) {
    vm.runInContext(fs.readFileSync(path.join(root, 'js', file + '.js'), 'utf8') + `\nthis.${name} = ${name};`, context);
  }
  return { ...context, data, elements, messages, events, element, context };
}
function scan(id = 1, timestamp = new Date().toISOString()) {
  return { id, timestamp, grade: { label: 'Grade A', confidence: .9, class: 'grade-a' },
    disease: { name: 'Healthy', confidence: .8, isHealthy: true },
    details: { size: 'Medium', surfaceCondition: 'Smooth' }, maturity: { value: 20 }, notes: '' };
}
function fruitPixels() {
  const width = 128, height = 128;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    let color = [30, 30, 30];
    if (x >= 32 && x < 96 && y >= 32 && y < 96) {
      color = x >= 80 ? [30, 160, 50] : [220, 20, 100];
    }
    data[offset] = color[0]; data[offset + 1] = color[1]; data[offset + 2] = color[2]; data[offset + 3] = 255;
  }
  return { width, height, data };
}
function faceLikePixels() {
  const data = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < data.length; i += 4) {
    const shade = (i / 4) % 2 ? 15 : 0;
    data[i] = 210 - shade; data[i + 1] = 160 - shade; data[i + 2] = 130 - shade; data[i + 3] = 255;
  }
  return { width:128, height:128, data };
}
function partialDarkFacePixels() {
  const width = 128, height = 128;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    // About 38% darker skin surrounded by varied indoor/background pixels,
    // matching the harder false-positive case without retaining a user image.
    const isSkin = x >= 32 && x < 96 && y >= 15 && y < 115;
    const color = isSkin ? [150, 100, 78]
      : ((x + y) % 2 ? [35, 48, 62] : [185, 200, 210]);
    data[offset] = color[0]; data[offset + 1] = color[1]; data[offset + 2] = color[2]; data[offset + 3] = 255;
  }
  return { width, height, data };
}
function backgroundHeavyFacePixels() {
  const width = 128, height = 128;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    const isSkin = x >= 20 && x < 66 && y >= 15 && y < 115;
    const isRedReflection = x >= 66 && x < 82 && y >= 15 && y < 115;
    const color = isSkin ? [150, 100, 78]
      : isRedReflection ? [180, 30, 70]
      : ((x + y) % 2 ? [35, 48, 62] : [185, 200, 210]);
    data[offset] = color[0]; data[offset + 1] = color[1]; data[offset + 2] = color[2]; data[offset + 3] = 255;
  }
  return { width, height, data };
}
function ripeFruitWithoutGreenPixels() {
  const width = 128, height = 128;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const offset = (y * width + x) * 4;
    const fruit = x >= 24 && x < 104 && y >= 20 && y < 108;
    const stripe = (x + y) % 11 < 4;
    const color = fruit ? (stripe ? [180, 20, 90] : [230, 28, 112]) : [32, 35, 40];
    data[offset] = color[0]; data[offset + 1] = color[1]; data[offset + 2] = color[2]; data[offset + 3] = 255;
  }
  return { width, height, data };
}

test('unrecognized results do not invent classifier confidence or save a grade', () => {
  const a = app();
  a.element('resultArea').scrollIntoView = () => {};
  const result = a.Scanner._buildRejectionResult(['No detection above the threshold']);
  a.Scanner._displayResult(result);
  a.Scanner._saveScan(result);
  assert.match(a.element('resultArea').innerHTML, /No grading confidence is available/);
  assert.doesNotMatch(a.element('resultArea').innerHTML, /99\.4%/);
  assert.equal(a.ScanStore.getScans().length, 0);

  const scored = a.Scanner._generateResult({ isDragonFruit:false, confidence:.42,
    confidenceThreshold:.5, modelName:'YOLOv8-Nano' });
  a.Scanner._displayResult(scored);
  assert.equal(scored.grade.confidence, 0);
  assert.equal(scored.details.detectionScore, .42);
  assert.equal(scored.details.detectionThreshold, .5);
  assert.match(a.element('resultArea').innerHTML, /Model object score:[\s\S]*42\.0%/);
  assert.match(a.element('resultArea').innerHTML, /Required:[\s\S]*50%/);
  assert.match(a.element('resultArea').innerHTML, /not a quality-grade confidence/);
});

test('magenta appearance cannot produce a grade when model inference is missing or incomplete', () => {
  const a = app();
  const pixels = fruitPixels();
  for (const model of [null, undefined, { isDragonFruit:true, confidence:.99 },
    { isDragonFruit:true, grade:'Grade A', confidence:.99 },
    { isDragonFruit:true, grade:'Grade A', confidence:NaN, box:{x:0,y:0,right:1,bottom:1} }]) {
    const result = a.Scanner._generateResult(model, pixels);
    assert.equal(result.isDragonFruit, false);
    assert.equal(result.grade.confidence, 0);
    assert.notEqual(result.grade.label, 'Grade A');
  }
  assert.equal(a.LiveScanner._analyzePixels(pixels).isDragonFruit, false);
  assert.equal(a.ScanStore.getScans().length, 0);
});

test('history treats saved fields as text and never renders stored recommendation markup', async () => {
  const a = app();
  const record = scan();
  record.disease.name = '<img src=x onerror=alert(1)>';
  record.disease.isHealthy = false;
  record.details.size = '<script>bad</script>';
  record.grade.class = 'grade-a" onmouseover="bad';
  record.thumbnail = 'x" onerror="bad';
  record.recommendations = [{text: '<b>advice</b>', type: 'red" onclick="bad', icon: '<svg onload="bad"></svg>'}];
  record.notes = 'Keep <my> notes';
  record.details.processingTime = '<img src=x onerror=alert(1)>';
  await a.ScanStore.saveScans([record]);
  const before = a.data.get('pg_scans');
  a.HistoryManager.refresh();
  a.HistoryManager.showDetail(record.id);
  a.DashboardManager._renderRecentScans(a.ScanStore.getScans());
  for (const id of ['historyList', 'modalBody', 'dashRecentScans']) {
    const html = a.element(id).innerHTML;
    assert.doesNotMatch(html, /<script>|<img src=x|onerror="bad|onmouseover="bad|<svg onload/);
  }
  assert.match(a.element('modalBody').innerHTML, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.match(a.element('dashRecentScans').innerHTML, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(a.element('modalBody').innerHTML, /&lt;b&gt;advice&lt;\/b&gt;/);
  assert.match(a.element('modalBody').innerHTML, /Keep &lt;my&gt; notes/);
  assert.equal(a.data.get('pg_scans'), before);
});
test('malformed storage cannot crash reads or be overwritten during an edit', async () => {
  const a = app(); a.data.set('pg_scans', '{broken');
  assert.equal(a.ScanStore.getScans().length, 0);
  await assert.rejects(() => a.ScanStore.updateNotes(1, 'test'), /preserved/);
  assert.equal(a.data.get('pg_scans'), '{broken');
});
test('invalid rows are skipped for display but preserved on attempted mutation', () => {
  const a = app(); const raw = JSON.stringify([scan(), { id: 2 }]); a.data.set('pg_scans', raw);
  assert.equal(a.ScanStore.getScans().length, 1);
  assert.throws(() => a.ScanStore.getScans(true), /preserved/);
  assert.equal(a.data.get('pg_scans'), raw);
});
test('notes persist, participate in search, and notify related views', async () => {
  const a = app(); await a.ScanStore.saveScans([scan()]);
  await a.ScanStore.updateNotes(1, 'North plot, inspect tomorrow');
  a.HistoryManager.searchQuery = 'north plot';
  assert.equal(a.HistoryManager._getFilteredScans().length, 1);
  assert.equal(a.ScanStore.getScans()[0].notes, 'North plot, inspect tomorrow');
  assert.equal(a.events.length, 2);
  await assert.rejects(() => a.ScanStore.updateNotes(1, 'a'.repeat(2001)), /2,000/);
});
test('human field validation is explicit, constrained, timestamped and exportable', async () => {
  const a = app(); await a.ScanStore.saveScans([scan()]);
  await assert.rejects(() => a.ScanStore.updateReview(1, {
    verdict: 'correct', actualObject: 'dragon-fruit', actualGrade: 'Grade A', reviewer: '', notes: ''
  }), /Reviewer is required/);
  const review = await a.ScanStore.updateReview(1, {
    verdict: 'incorrect', actualObject: 'not-dragon-fruit', actualGrade: 'Grade B',
    reviewer: 'Tester 01', notes: 'Person in frame'
  });
  assert.equal(review.actualGrade, 'Not Applicable');
  assert.ok(Number.isFinite(Date.parse(review.reviewedAt)));
  const saved = a.ScanStore.getScans()[0];
  assert.equal(saved.review.reviewer, 'Tester 01');
  assert.equal(saved.review.verdict, 'incorrect');
  assert.equal(a.events.length, 2);

  let exported;
  await nativeReports(a, { saveCsv: async options => { exported = options.data; return { cancelled: false }; } });
  const record = a.ScanStore.getScans()[0];
  record.review = review;
  await a.ScanStore.saveScans([record]);
  await a.ReportsManager.exportCSV();
  assert.match(exported, /Human Verdict.*Actual Object.*Observed Grade.*Reviewer/s);
  assert.match(exported, /"incorrect","not-dragon-fruit","Not Applicable","Tester 01"/);
});
test('rejection feedback is validated and kept separate from graded scan analytics', async () => {
  const a = app();
  const rejected = a.Scanner._buildRejectionResult(['No green scale tips detected']);
  await assert.rejects(() => a.ScanStore.saveRejectionFeedback(rejected, {
    actualObject: '', reviewer: '', notes: '', model: 'YOLOv8-Nano', threshold: 65
  }), /actual object.*reviewer/i);
  const saved = await a.ScanStore.saveRejectionFeedback(rejected, {
    actualObject: 'not-dragon-fruit', reviewer: 'Tester 02', notes: 'Face in frame',
    model: 'YOLOv8-Nano', threshold: 65
  }, 'data:image/jpeg;base64,test');
  assert.equal(saved.actualObject, 'not-dragon-fruit');
  assert.equal(a.ScanStore.getScans().length, 0);
  assert.equal(a.ScanStore.getRejections().length, 1);
  assert.equal(a.ScanStore.getRejections()[0].notes, 'Face in frame');
  assert.ok(a.events.includes('pg:rejections-changed'));
});
test('rejection testing feedback exports as its own CSV and clear removes both stores', async () => {
  const a = app(); let exported;
  const rejected = a.Scanner._buildRejectionResult(['Threshold not met']);
  await a.ScanStore.saveRejectionFeedback(rejected, {
    actualObject: 'dragon-fruit', skinColor: 'yellow', reviewer: 'Tester 03', notes: 'False rejection',
    model: 'YOLOv8-Nano', threshold: 70
  });
  await nativeReports(a, { saveCsv: async options => { exported = options; return { cancelled: false }; } });
  await a.ReportsManager.exportRejectionCSV();
  assert.match(exported.filename, /^PitayaGrade_Rejection_Testing_/);
  assert.match(exported.data, /Actual Object.*Detection Reasons.*Reviewer/s);
  assert.match(exported.data, /"dragon-fruit".*"False rejection"/s);
  assert.match(exported.data, /Testing Notes,Observed Skin Color/);
  assert.match(exported.data, /"False rejection","yellow"/);
  await a.ScanStore.clear();
  assert.equal(a.ScanStore.getScans().length, 0);
  assert.equal(a.ScanStore.getRejections().length, 0);
});

test('yellow-fruit feedback preserves legacy rows and cannot introduce invalid varieties or grades', async () => {
  const a = app();
  const rejected = a.Scanner._buildRejectionResult(['Threshold not met']);
  const values = { actualObject: 'dragon-fruit', skinColor: 'yellow', reviewer: 'Tester',
    notes: '', model: 'YOLOv8-Nano', threshold: 50 };
  const yellow = await a.ScanStore.saveRejectionFeedback(rejected, values);
  assert.equal(yellow.skinColor, 'yellow');
  assert.equal(a.ScanStore.getScans().length, 0);
  const previous = a.data.get('pg_rejections');
  await assert.rejects(() => a.ScanStore.saveRejectionFeedback(rejected, { ...values, skinColor: 'lemon' }));
  assert.equal(a.data.get('pg_rejections'), previous);
  const legacy = { ...yellow }; delete legacy.skinColor;
  a.data.set('pg_rejections', JSON.stringify([legacy]));
  assert.equal(a.ScanStore.getRejections(true).length, 1);
  const negative = await a.ScanStore.saveRejectionFeedback(rejected, { ...values, actualObject: 'not-dragon-fruit' });
  assert.equal(negative.skinColor, '');
  assert.equal(a.ScanStore.validRejection({ ...negative, skinColor: 'yellow' }), false);
});

test('rejected-scan interface records an explicitly selected yellow skin color', () => {
  const a = app();
  a.element('resultArea').scrollIntoView = () => {};
  a.Scanner._displayResult(a.Scanner._buildRejectionResult(['Threshold not met']));
  assert.match(a.element('resultArea').innerHTML, /Yellow-skinned dragon fruit is not supported/);
  assert.match(a.element('resultArea').innerHTML, /id="rejectionSkinColor"/);
  a.element('rejectionActualObject').value = 'dragon-fruit';
  a.element('rejectionSkinColor').value = 'yellow';
  a.element('rejectionReviewer').value = 'Tester';
  a.Scanner.saveRejectionFeedback();
  assert.equal(a.ScanStore.getRejections(true)[0].skinColor, 'yellow');
  assert.equal(a.ScanStore.getScans().length, 0);
});
test('quota failure preserves records and does not broadcast success', async () => {
  const a = app(); a.data.set('pg_scans', JSON.stringify([scan()]));
  a.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  await assert.rejects(() => a.ScanStore.updateNotes(1, 'unsaved'), /Quota/);
  assert.equal(a.ScanStore.getScans()[0].notes, '');
  assert.equal(a.events.length, 0);
});
test('report date range includes the full last local day and excludes the next', async () => {
  const a = app(); a.element('reportFrom').value = a.element('reportTo').value = '2026-09-14';
  await a.ScanStore.saveScans([scan(1, new Date(2026, 8, 14, 23, 59, 59, 999).toISOString()), scan(2, new Date(2026, 8, 15).toISOString())]);
  assert.equal(a.ReportsManager._getFilteredScans().length, 1);
  assert.equal(a.ReportsManager._getFilteredScans()[0].id, 1);
});
test('invalid report dates clear stale preview and show validation', () => {
  const a = app(); a.element('reportPreviewArea').innerHTML = 'stale';
  a.element('reportFrom').value = '2026-09-15'; a.element('reportTo').value = '2026-09-14';
  assert.equal(a.ReportsManager._getFilteredScans(), null);
  assert.equal(a.element('reportPreviewArea').innerHTML, '');
  assert.match(a.messages[0], /valid date range/);
});
test('CSV preserves quotes and multiline notes and neutralizes formulas', () => {
  const a = app();
  assert.equal(a.ReportsManager._csvCell('A,"B"\nC'), '"A,""B""\nC"');
  assert.equal(a.ReportsManager._csvCell('=1+1'), '"\'=1+1"');
  assert.equal(a.ReportsManager._csvCell(null), '""');
});
test('blocked print is reported without a crash', () => {
  const a = app(); a.ReportsManager.printReport();
  assert.match(a.messages[0], /Printing is unavailable/);
});
test('report notes render as text, not executable markup', async () => {
  const a = app(); a.element('reportFrom').value = a.element('reportTo').value = a.ScanStore.localDate();
  const record = scan(); record.notes = '<img src=x onerror=alert(1)>';
  record.details.modelUsed = 'YOLOv8-Nano ONNX + HSV image heuristics';
  await a.ScanStore.saveScans([record]); a.ReportsManager.generateReport();
  assert.match(a.element('reportPreviewArea').innerHTML, /&lt;img/);
  assert.match(a.element('reportPreviewArea').innerHTML, /YOLOv8-Nano ONNX \+ HSV image heuristics/);
  assert.ok(!a.element('reportPreviewArea').innerHTML.includes('<img src=x'));
});
test('report disease names and size fields cannot introduce markup', async () => {
  const a = app(); a.element('reportFrom').value = a.element('reportTo').value = a.ScanStore.localDate();
  const record = scan();
  record.disease = {name: '<img src=x onerror=alert(1)>', confidence: .8, isHealthy: false};
  record.details.size = '<script>bad()</script>';
  await a.ScanStore.saveScans([record]); a.ReportsManager.generateReport();
  const html = a.element('reportPreviewArea').innerHTML;
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
test('recommendations distinguish estimates from confirmed findings', () => {
  const a = app(); const recs = a.Scanner._getRecommendations('Grade A', 'Anthracnose', 'Harvestable');
  const text = recs.map(r => r.text).join(' ');
  assert.match(text, /Possible Anthracnose/);
  assert.match(text, /Confirm ripeness/);
  assert.ok(!text.includes('Ideal for export'));
});

test('care suggestions give practical next steps for each flag and finish with a follow-up', () => {
  const a = app();
  const expected = { Sunburn:/sun exposure/i, 'Pest Damage':/source of damage/i,
    Anthracnose:/prolonged wetness/i, 'Soft Rot':/separate damaged fruit/i,
    Healthy:/growing conditions steady/i };
  for (const [disease, action] of Object.entries(expected)) {
    const recs = a.Scanner._getRecommendations('Grade C', disease, 'Developing');
    const text = recs.map(item => item.text).join(' ');
    assert.match(text, action);
    assert.match(text, /record the actual defect/i);
    assert.match(recs.at(-1).text, /Recheck and record changes/);
    assert.doesNotMatch(text, /apply.*(?:pesticide|fungicide|fertilizer)|guaranteed|will cure/i);
  }
});

test('farm insights prioritize the most frequent symptom flag and provide care steps with no disease flags', () => {
  const a = app(); let insights;
  a.DashboardManager._renderAIWidget = value => { insights = value; };
  const status = {style:{}};
  a.DashboardManager._renderOfflineInsights(10, 40, {Sunburn:4, 'Soft Rot':1}, {}, status);
  assert.ok(insights.recommendations.some(item => /sun exposure/i.test(item.action)));
  assert.ok(insights.recommendations.some(item => /lowered the quality/i.test(item.action)));
  assert.match(insights.recommendations.at(-1).action, /Recheck/);
  a.DashboardManager._renderOfflineInsights(10, 90, {}, {}, status);
  assert.ok(insights.recommendations.some(item => /growing conditions steady/i.test(item.action)));
  assert.ok(insights.recommendations.some(item => /harvest/i.test(item.action)));
});
test('empty analytics reset totals and gauge uses saved maturity, not grade', () => {
  const a = app(); a.element('analyticsPremium').textContent = '90%';
  a.DashboardManager._updateStats([]);
  assert.equal(a.element('analyticsPremium').textContent, '0%');
  a.DashboardManager._updateGauge([scan()]);
  assert.equal(a.element('gaugeValue').textContent, '20%');
  a.DashboardManager._updateGauge([]);
  assert.equal(a.element('gaugeValue').textContent, '--%');
});
test('trained detection requires a plausible fruit signature and rejects face-like pixels', () => {
  const a = app(); const pixels = fruitPixels();
  a.Scanner.currentFileName = 'apple-orchard-dragon-fruit.jpg';
  const rejectedFace = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade B', confidence: .8,
    requiresVisualGate:true, box: { x: .25, y: .25, right: .75, bottom: .75 }, inferenceMs: 20 },
  faceLikePixels());
  assert.equal(rejectedFace.isDragonFruit, false);
  assert.equal(rejectedFace.grade.label, 'Unrecognized Object');
  assert.match(rejectedFace.disease.symptoms.join(' '), /Skin-tone dominant|green scale|Flat surface/);
  const rejectedPartialFace = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade C', confidence: .915,
    requiresVisualGate:true, box: { x: 0, y: 0, right: 1, bottom: 1 }, inferenceMs: 20 },
  partialDarkFacePixels());
  assert.equal(rejectedPartialFace.isDragonFruit, false);
  assert.match(rejectedPartialFace.disease.symptoms.join(' '), /Skin-tone dominant/);
  const rejectedBackgroundHeavyFace = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade C', confidence: .805,
    requiresVisualGate:true, box: { x: 0, y: 0, right: 1, bottom: 1 }, inferenceMs: 20 },
  backgroundHeavyFacePixels());
  assert.equal(rejectedBackgroundHeavyFace.isDragonFruit, false);
  assert.match(rejectedBackgroundHeavyFace.disease.symptoms.join(' '), /Independent dragon-fruit color evidence failed/);
  const result = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade B', confidence: .8,
    requiresVisualGate:true, box: { x: .25, y: .25, right: .75, bottom: .75 }, inferenceMs: 20 }, pixels);
  assert.equal(result.grade.label, 'Grade B');
  assert.equal(result.isDragonFruit, true);
  assert.equal(result.modelMetrics, null);
  assert.equal(result.details.size, 'Not measured');
  assert.equal(result.details.imageCoveragePercent, 25);
  assert.equal(result.grade.analysisMethod, 'ONNX grade detector');
  assert.equal(result.disease.analysisMethod, 'HSV color heuristic');
  assert.match(result.details.processingMode, /^Local/);
  assert.doesNotMatch(result.details.modelUsed, /EfficientNet|TFLite|Cloud/);
  assert.ok(result.disease.symptoms.every(text => !/confirmed|verified/.test(text)));
  const ripeFruit = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade C', confidence: .8,
    requiresVisualGate:true, box: { x: .2, y: .15, right: .82, bottom: .85 }, inferenceMs: 20 },
  ripeFruitWithoutGreenPixels());
  assert.equal(ripeFruit.isDragonFruit, true);
  assert.equal(ripeFruit.grade.label, 'Grade C');
  const segmented = a.Scanner._generateResult({ isDragonFruit: true, grade: 'Grade B', confidence: .8,
    requiresVisualGate:true, box: { x: .25, y: .25, right: .75, bottom: .75 },
    inferenceMs: 20, modelName:'YOLOv8-Nano' }, pixels,
    { name:'Anthracnose', confidence:.9, isHealthy:false, areaPercent:null,
      severityMeasured:false, analysisMethod:'YOLOv8 disease segmentation ONNX',
      inferenceMs:30, modelName:'YOLOv8-Nano Disease Segmentation' });
  assert.equal(segmented.grade.label, 'Grade B');
  assert.equal(segmented.disease.analysisMethod, 'YOLOv8 disease segmentation ONNX');
  assert.equal(segmented.disease.severityMeasured, false);
  assert.match(segmented.details.modelUsed, /Disease Segmentation.*ONNX/);
  assert.equal(a.Scanner._modelROI({ x: 0, y: 0, right: 0, bottom: 0 }, 8, 8), null);
});
test('scan metadata stays local regardless of the offline preference', () => {
  const a = app();
  const pixels = fruitPixels();
  const detection = { isDragonFruit: true, grade: 'Grade A', confidence: .9,
    requiresVisualGate:true, box: { x: .25, y: .25, right: .75, bottom: .75 },
    inferenceMs: 20, modelName: 'YOLOv8-Nano' };
  for (const offlineMode of [false, true]) {
    a.PitayaApp.settings.offlineMode = offlineMode;
    const result = a.Scanner._generateResult(detection, pixels);
    assert.match(result.details.processingMode, /^Local/);
    assert.equal(result.details.size, 'Not measured');
    const rejected = a.Scanner._buildRejectionResult([]);
    assert.match(rejected.details.processingMode, /^Local/);
    assert.equal(rejected.details.modelUsed, 'No grade assigned');
  }
  const advice = a.Scanner._getRecommendations('Grade A', 'Healthy', 'Developing', false);
  assert.ok(advice.some(item => item.text.startsWith('The image heuristic assigned')));
});
test('camera stream arriving after navigation is immediately released', async () => {
  const a = app(); let resolve, stopped = false;
  a.context.navigator = { mediaDevices: { getUserMedia: () => new Promise(r => { resolve = r; }) } };
  a.LiveScanner._resetHud = () => {};
  const start = a.LiveScanner.startCamera(); a.LiveScanner.stopCamera();
  resolve({ getTracks: () => [{ stop: () => { stopped = true; } }] });
  await start;
  assert.equal(stopped, true); assert.equal(a.LiveScanner.isActive, false);
});
test('live scanner requires three consecutive fruit frames and resets on an empty frame', () => {
  const a = app();
  const fruit = { isDragonFruit:true, grade:{label:'Grade A',confidence:.9,class:'grade-a'},
    disease:{name:'Healthy',confidence:.8,isHealthy:true}, maturity:{status:'Harvestable',value:90} };
  const empty = { isDragonFruit:false, grade:{label:'Unrecognized',confidence:0,class:'grade-reject'},
    disease:{name:'N/A',confidence:0,isHealthy:true}, maturity:{status:'N/A',value:0} };
  const first = a.LiveScanner._requireStableDetection(fruit);
  const second = a.LiveScanner._requireStableDetection(fruit);
  const third = a.LiveScanner._requireStableDetection(fruit);
  assert.equal(first.isDragonFruit, false);
  assert.equal(first.verificationFrame, 1);
  assert.equal(second.isDragonFruit, false);
  assert.equal(second.verificationFrame, 2);
  assert.equal(third.isDragonFruit, true);
  assert.equal(a.LiveScanner._requireStableDetection(empty).isDragonFruit, false);
  assert.equal(a.LiveScanner._requireStableDetection(fruit).verificationFrame, 1);
});

test('live scanner explains that the HUD updates without taking a photo', () => {
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(page, /Live estimates update automatically/);
  assert.match(page, /Tap the center button only when you want to save a full result/);
});
test('photo failure always releases processing state', async () => {
  const a = app(); a.Scanner.currentImage = 'broken';
  a.element('processingOverlay').querySelectorAll = () => [];
  a.Scanner._extractPixelData = async () => { throw new Error('decode failed'); };
  await a.Scanner.analyze();
  assert.equal(a.Scanner.isProcessing, false);
  assert.match(a.messages[0], /Analysis failed/);
});

async function nativeReports(a, plugin) {
  a.window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android',
    isPluginAvailable: name => name === 'ReportExport', registerPlugin: () => plugin };
  a.element('reportFrom').value = a.element('reportTo').value = a.ScanStore.localDate();
  const record = scan(); record.notes = '=SUM(1,2)\nPreserve this note';
  record.details.processingMode = 'Local (ONNX / image analysis)';
  record.details.modelUsed = 'YOLOv8-Nano ONNX + HSV image heuristics';
  await a.ScanStore.saveScans([record]);
}

test('Android CSV uses the save dialog and preserves CSV escaping', async () => {
  const a = app(); let saved;
  await nativeReports(a, { saveCsv: async options => { saved = options; return { cancelled: false }; } });
  const original = a.data.get('pg_scans');
  await a.ReportsManager.exportCSV();
  assert.match(saved.filename, /^PitayaGrade_Report_\d{4}-\d{2}-\d{2}\.csv$/);
  assert.match(saved.data, /Processing Mode,Model \/ Method,Processing Time/);
  assert.match(saved.data, /"YOLOv8-Nano ONNX \+ HSV image heuristics"/);
  assert.ok(saved.data.startsWith('\uFEFF'));
  assert.ok(saved.data.includes('"\'=SUM(1,2)\nPreserve this note"'));
  assert.equal(a.messages.at(-1), 'CSV exported successfully');
  assert.equal(a.element('exportCSVBtn').disabled, false);
  assert.equal(a.data.get('pg_scans'), original);
});

test('plain-script Android bridge uses its injected plugin without an npm JS bundle', async () => {
  const a = app(); let called = false;
  await nativeReports(a, {});
  delete a.window.Capacitor.registerPlugin;
  a.window.Capacitor.Plugins = { ReportExport: { saveCsv: async () => {
    called = true; return { cancelled: false };
  } } };
  await a.ReportsManager.exportCSV();
  assert.equal(called, true);
});

test('Android cancellation is quiet and failed exports can be retried', async () => {
  const a = app();
  await nativeReports(a, { saveCsv: async () => ({ cancelled: true }) });
  await a.ReportsManager.exportCSV();
  assert.equal(a.messages.length, 0);
  await nativeReports(a, { saveCsv: async () => { throw new Error('disk full'); } });
  await a.ReportsManager.exportCSV();
  assert.match(a.messages.at(-1), /could not be exported/);
  assert.equal(a.ReportsManager.exporting, false);
  assert.equal(a.element('exportCSVBtn').disabled, false);
});

test('repeated export taps open only one Android destination picker', async () => {
  const a = app(); let calls = 0, finish;
  await nativeReports(a, { saveCsv: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  const first = a.ReportsManager.exportCSV();
  await a.ReportsManager.exportCSV();
  assert.equal(calls, 1);
  assert.equal(a.element('exportCSVBtn').disabled, true);
  finish({ cancelled: true });
  await first;
});

test('Android print receives the report only and does not claim job completion', async () => {
  const a = app(); let printed;
  await nativeReports(a, { printHtml: async options => { printed = options.html; } });
  a.element('printableReport').innerHTML = '<h2>Test report</h2>';
  a.window.open = () => { throw new Error('Android must not open a browser popup'); };
  await a.ReportsManager.printReport();
  assert.match(printed, /<h2>Test report<\/h2>/);
  assert.equal(a.messages.length, 0);
});

test('missing native plugin and print failures produce actionable messages', async () => {
  const a = app();
  await nativeReports(a, { printHtml: async () => { throw new Error('no print service'); } });
  await a.ReportsManager.printReport();
  assert.match(a.messages.at(-1), /Printing is unavailable/);
  a.window.Capacitor.isPluginAvailable = () => false;
  await a.ReportsManager.exportCSV();
  assert.match(a.messages.at(-1), /could not be exported/);
});
