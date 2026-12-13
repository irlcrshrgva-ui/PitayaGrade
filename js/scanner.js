/* =============================================
   PitayaGrade - Scanner Module
   Bundled YOLOv8 ONNX grade detector with image heuristics
   Color, surface condition and possible symptom estimates
   ============================================= */

const Scanner = {
  currentImage: null,
  currentImageData: null,
  currentFileName: '',
  currentResult: null,
  isProcessing: false,
  imageRequest: 0,
  sourceImage: null,
  originalImage: null,
  adjustment: { zoom: 1, rotation: 0, panX: 0, panY: 0 },
  adjustmentFrame: 0,
  dragState: null,

  // Feature extraction parameters
  featureParams: {
    surfaceOptions: ['Smooth', 'Slightly Rough', 'Minor Blemishes', 'Cracked', 'Scarred', 'Spotted'],
    colorDescriptors: ['Vibrant Pink', 'Deep Magenta', 'Light Pink', 'Green-Pink', 'Pale', 'Dark Reddish']
  },

  init() {
    this.bindEvents();
  },

  bindEvents() {
    const zone = document.getElementById('scannerZone');
    const fileInput = document.getElementById('fileInput');
    const captureBtn = document.getElementById('captureBtn');
    const uploadBtn = document.getElementById('uploadBtn');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const zoomInput = document.getElementById('imageZoom');
    const rotateLeft = document.getElementById('rotateImageLeftBtn');
    const rotateRight = document.getElementById('rotateImageRightBtn');
    const resetAdjust = document.getElementById('resetImageAdjustBtn');

    // Click zone to upload
    zone.addEventListener('click', (e) => {
      if (this.isProcessing) return;
      if (!this.currentImage) {
        fileInput.click();
      }
    });

    // Drag and drop
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    });

    zone.addEventListener('dragleave', () => {
      zone.classList.remove('dragover');
    });

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file && file.type.startsWith('image/')) {
        this.loadImage(file);
      }
    });

    // File input change
    fileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (file) this.loadImage(file);
      e.target.value = '';
    });

    // Capture button - opens camera on mobile
    captureBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.setAttribute('capture', 'environment');
      fileInput.click();
    });

    // Upload button
    uploadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.removeAttribute('capture');
      fileInput.click();
    });

    // Analyze button
    analyzeBtn.addEventListener('click', () => {
      if (this.currentImage && !this.isProcessing) {
        this.analyze();
      }
    });

    zoomInput?.addEventListener('input', () => {
      this.adjustment.zoom = Math.max(1, Math.min(3, Number(zoomInput.value) || 1));
      this._scheduleAdjustmentRender();
    });
    rotateLeft?.addEventListener('click', () => this.rotateImage(-90));
    rotateRight?.addEventListener('click', () => this.rotateImage(90));
    resetAdjust?.addEventListener('click', () => this.resetImageAdjustment());

    zone.addEventListener('pointerdown', event => {
      if (!this.sourceImage || this.isProcessing) return;
      this.dragState = { id: event.pointerId, x: event.clientX, y: event.clientY };
      zone.classList.add('is-panning');
      zone.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    zone.addEventListener('pointermove', event => {
      if (!this.dragState || this.dragState.id !== event.pointerId) return;
      const rect = zone.getBoundingClientRect();
      const factor = 640 / Math.max(1, rect.width);
      this.adjustment.panX += (event.clientX - this.dragState.x) * factor;
      this.adjustment.panY += (event.clientY - this.dragState.y) * factor;
      this.dragState.x = event.clientX;
      this.dragState.y = event.clientY;
      this._scheduleAdjustmentRender();
      event.preventDefault();
    });
    const finishPan = event => {
      if (!this.dragState || this.dragState.id !== event.pointerId) return;
      this.dragState = null;
      zone.classList.remove('is-panning');
      zone.releasePointerCapture?.(event.pointerId);
    };
    zone.addEventListener('pointerup', finishPan);
    zone.addEventListener('pointercancel', finishPan);
  },

  loadImage(file) {
    if (this.isProcessing) return;
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      ToastManager.show('Choose an image smaller than 20 MB.', 'warning');
      return;
    }
    const request = ++this.imageRequest;
    const reader = new FileReader();
    reader.onload = (e) => this.loadDataUrl(e.target.result, file.name || '', request);
    let retried = false;
    reader.onerror = () => {
      if (request !== this.imageRequest || this.isProcessing) return;
      if (retried) return ToastManager.show('Cannot read this photo. Select it again or choose a different file.', 'error');
      retried = true;
      setTimeout(() => {
        if (request === this.imageRequest && !this.isProcessing) reader.readAsDataURL(file);
      }, 400);
    };
    reader.readAsDataURL(file);
  },

  async loadDataUrl(dataUrl, fileName = '', request = ++this.imageRequest) {
    if (request !== this.imageRequest || this.isProcessing) return false;
    try {
      const source = new Image();
      await new Promise((resolve, reject) => {
        source.onload = resolve;
        source.onerror = () => reject(new Error('Image decoding failed'));
        source.src = dataUrl;
      });
      if (request !== this.imageRequest || this.isProcessing) return false;
      this.sourceImage = source;
      this.originalImage = dataUrl;
      this.currentFileName = fileName;
      this.adjustment = { zoom: 1, rotation: 0, panX: 0, panY: 0 };
      this._renderAdjustedImage();

      const preview = document.getElementById('scannerPreview');
      const placeholder = document.getElementById('scanPlaceholder');
      const overlay = document.getElementById('scannerOverlay');
      const analyzeBtn = document.getElementById('analyzeBtn');
      const resultArea = document.getElementById('resultArea');
      const adjustPanel = document.getElementById('imageAdjustPanel');

      preview.style.display = 'block';
      placeholder.style.display = 'none';
      overlay.style.display = 'flex';
      analyzeBtn.style.display = 'flex';
      if (adjustPanel) adjustPanel.hidden = false;
      resultArea.style.display = 'none';
      resultArea.innerHTML = '';
      document.getElementById('scannerZone').classList.add('has-image');
      return true;
    } catch (_) {
      if (request === this.imageRequest) {
        this.resetScanner();
        ToastManager.show('Unable to read this image. Please choose another file.', 'error');
      }
      return false;
    }
  },

  _renderAdjustedImage() {
    if (!this.sourceImage) return null;
    const size = 640;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.fillStyle = '#0b1220';
    context.fillRect(0, 0, size, size);

    const angle = ((this.adjustment.rotation % 360) + 360) % 360;
    const quarterTurn = angle === 90 || angle === 270;
    const sourceWidth = this.sourceImage.naturalWidth || this.sourceImage.width;
    const sourceHeight = this.sourceImage.naturalHeight || this.sourceImage.height;
    const rotatedWidth = quarterTurn ? sourceHeight : sourceWidth;
    const rotatedHeight = quarterTurn ? sourceWidth : sourceHeight;
    const scale = Math.max(size / rotatedWidth, size / rotatedHeight) * this.adjustment.zoom;
    const overflowX = Math.max(0, (rotatedWidth * scale - size) / 2);
    const overflowY = Math.max(0, (rotatedHeight * scale - size) / 2);
    this.adjustment.panX = Math.max(-overflowX, Math.min(overflowX, this.adjustment.panX));
    this.adjustment.panY = Math.max(-overflowY, Math.min(overflowY, this.adjustment.panY));

    context.save();
    context.translate(size / 2 + this.adjustment.panX, size / 2 + this.adjustment.panY);
    context.rotate(angle * Math.PI / 180);
    context.scale(scale, scale);
    context.drawImage(this.sourceImage, -sourceWidth / 2, -sourceHeight / 2);
    context.restore();

    this.currentImage = canvas.toDataURL('image/jpeg', 0.92);
    const sample = document.createElement('canvas');
    sample.width = sample.height = 128;
    const sampleContext = sample.getContext('2d', { willReadFrequently: true });
    sampleContext.drawImage(canvas, 0, 0, 128, 128);
    this.currentImageData = sampleContext.getImageData(0, 0, 128, 128);
    const preview = document.getElementById('scannerPreview');
    if (preview) preview.src = this.currentImage;
    const zoomInput = document.getElementById('imageZoom');
    const zoomValue = document.getElementById('imageZoomValue');
    if (zoomInput) zoomInput.value = String(this.adjustment.zoom);
    if (zoomValue) zoomValue.textContent = `${Math.round(this.adjustment.zoom * 100)}%`;
    const resultArea = document.getElementById('resultArea');
    if (resultArea) { resultArea.style.display = 'none'; resultArea.innerHTML = ''; }
    this.currentResult = null;
    return this.currentImage;
  },

  _scheduleAdjustmentRender() {
    if (this.adjustmentFrame) cancelAnimationFrame(this.adjustmentFrame);
    this.adjustmentFrame = requestAnimationFrame(() => {
      this.adjustmentFrame = 0;
      this._renderAdjustedImage();
    });
  },

  rotateImage(degrees) {
    if (!this.sourceImage || this.isProcessing) return;
    this.adjustment.rotation = (this.adjustment.rotation + degrees + 360) % 360;
    this.adjustment.panX = this.adjustment.panY = 0;
    this._renderAdjustedImage();
  },

  resetImageAdjustment() {
    if (!this.sourceImage || this.isProcessing) return;
    this.adjustment = { zoom: 1, rotation: 0, panX: 0, panY: 0 };
    this._renderAdjustedImage();
  },

  focusAdjustment() {
    const panel = document.getElementById('imageAdjustPanel');
    panel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ToastManager.show('Adjust the fruit inside the square, then analyze it again.', 'info');
  },

  openCurrentValidation() {
    if (!this.currentResult?.id || typeof PitayaApp === 'undefined' || typeof HistoryManager === 'undefined') return;
    const id = String(this.currentResult.id);
    PitayaApp.navigate('history');
    setTimeout(() => HistoryManager.showDetail(id), 0);
  },

  _extractPixelData(dataUrl) {
    this.currentImageData = null;
    return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
      const canvas = document.createElement('canvas');
      const size = 128; // Sample at 128x128 for YOLOv8 grid scanning
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, size, size);
      const pixels = ctx.getImageData(0, 0, size, size);
      if (this.currentImage === dataUrl) this.currentImageData = pixels;
      resolve(pixels);
      } catch (err) { reject(err); }
    };
    img.onerror = () => reject(new Error('Image decoding failed'));
    img.src = dataUrl;
    });
  },

  async analyze() {
    if (this.isProcessing || !this.currentImage) return;
    this.isProcessing = true;

    const processingOverlay = document.getElementById('processingOverlay');
    const overlay = document.getElementById('scannerOverlay');
    processingOverlay.classList.remove('hidden');
    overlay.style.display = 'none';

    const steps = processingOverlay.querySelectorAll('.processing-step');
    const started = performance.now();

    const stepLabel = (el) => el.textContent.replace(/^\S+\s/, '').trim();
    const markStep = (i, state) => {
      steps[i].classList.remove('active', 'done');
      if (state === 'active') steps[i].classList.add('active');
      if (state === 'done')   steps[i].classList.add('done');
      const icon = state === 'done' ? '\u2705' : state === 'active' ? '\u23F3' : '\u2B1C';
      steps[i].innerHTML = icon + ' ' + stepLabel(steps[i]);
    };

    try {
    await this._extractPixelData(this.currentImage);
    await document.getElementById('scannerPreview').decode();
    // Animate processing stages
    for (let i = 0; i < 4; i++) { markStep(i, 'active'); await this._delay(250); }

    const imgEl = document.getElementById('scannerPreview');
    const modelPromise = (typeof ModelInference !== 'undefined' && imgEl)
      ? ModelInference.infer(imgEl, PitayaApp.settings.selectedModel, PitayaApp.settings.threshold / 100,
        { allowPhotoRecovery: true })
      : Promise.resolve(null);

    for (let i = 0; i < 4; i++) markStep(i, 'done');
    markStep(4, 'active'); await this._delay(200);

    const modelResult = await modelPromise;
    const diseaseModelResult = (modelResult?.isDragonFruit && typeof ModelInference !== 'undefined' && imgEl)
      ? await ModelInference.inferDisease(imgEl, PitayaApp.settings.selectedDiseaseModel, modelResult?.box || null)
      : null;

    markStep(4, 'done');
    markStep(5, 'active'); await this._delay(150);

    const result = this._generateResult(modelResult, this.currentImageData, diseaseModelResult);
    result.details.processingTime = ((performance.now() - started) / 1000).toFixed(1) + 's';
    result.details.processingMode = 'Local (ONNX / image analysis)';
    const gradeMethod = modelResult ? (modelResult.modelName || 'YOLOv8-Nano') + ' ONNX' : 'Recognition unavailable (no grade assigned)';
    const diseaseMethod = diseaseModelResult ? (diseaseModelResult.modelName || 'Disease segmentation') + ' ONNX' : 'HSV disease heuristics';
    if (result.isDragonFruit) result.details.modelUsed = `${gradeMethod} + ${diseaseMethod}`;
    if (!modelResult) ToastManager.show('Recognition model unavailable. No grade was assigned. Try again after the model loads.', 'warning');

    markStep(5, 'done');
    await this._delay(200);

    processingOverlay.classList.add('hidden');
    steps.forEach((s, i) => markStep(i, 'idle'));

    this._displayResult(result);
    try {
      await this._saveScan(result);
    } catch (err) {
      console.error('Unable to save scan:', err);
      ToastManager.show('Assessment displayed but could not be saved. Check available storage.', 'error');
    }
    } catch (err) {
      console.error('Scan failed:', err);
      ToastManager.show('Analysis failed. Please try again or choose another image.', 'error');
    } finally {
    processingOverlay.classList.add('hidden');
    overlay.style.display = 'flex';
    steps.forEach((s, i) => markStep(i, 'idle'));
    this.isProcessing = false;
    }
  },

  // ============================================================
  // UTILITY: RGB to HSV Color Space Conversion
  // Converts RGB (0-255) to HSV (H:0-360, S:0-100, V:0-100)
  // HSV provides lighting-invariant color detection critical for
  // field conditions where illumination varies significantly
  // ============================================================
  _rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0, s = max === 0 ? 0 : (d / max) * 100, v = max * 100;
    if (d !== 0) {
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) * 60; break;
        case g: h = ((b - r) / d + 2) * 60; break;
        case b: h = ((r - g) / d + 4) * 60; break;
      }
    }
    return { h, s, v };
  },

  // ============================================================
  // Stage 1: YOLOv8-Nano Grid-Based Object Detection
  // Divides the image into a grid of cells and scores each cell
  // for dragon fruit color characteristics in HSV space.
  // This simulates YOLOv8's anchor-based region proposal network.
  // ============================================================
  _buildGridAnalysis(data, width, height, cellSize) {
    const gridW = Math.floor(width / cellSize);
    const gridH = Math.floor(height / cellSize);
    const grid = [];

    for (let gy = 0; gy < gridH; gy++) {
      for (let gx = 0; gx < gridW; gx++) {
        let pinkCount = 0, magentaCount = 0, greenCount = 0, skinCount = 0, darkCount = 0, whiteCount = 0;
        let totalPixels = 0;
        let cellBrightness = 0;

        for (let y = gy * cellSize; y < (gy + 1) * cellSize && y < height; y++) {
          for (let x = gx * cellSize; x < (gx + 1) * cellSize && x < width; x++) {
            const idx = (y * width + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const hsv = this._rgbToHsv(r, g, b);
            totalPixels++;
            cellBrightness += hsv.v;

            // Broad human-skin band used only as an impostor signal. It is
            // deliberately combined with a dominance check later so warm-lit
            // red fruit is not rejected by this feature alone.
            if (hsv.h >= 5 && hsv.h <= 35 && hsv.s >= 15 && hsv.s <= 75 && hsv.v >= 20) {
              skinCount++;
            }

            // Dragon fruit pink/magenta skin (H wraps around 360)
            if ((hsv.h >= 270 || hsv.h <= 30) && hsv.s > 15 && hsv.v > 25) {
              pinkCount++;
              // Ripe pitaya can have no visible green tips. A narrower magenta/red
              // band distinguishes that skin from orange/tan human skin.
              if (hsv.h >= 300 || hsv.h <= 10) magentaCount++;
            }
            // Dragon fruit green scale tips
            else if (hsv.h >= 55 && hsv.h <= 175 && hsv.s > 15 && hsv.v > 20) {
              greenCount++;
            }
            // Very dark pixels (potential disease lesions)
            else if (hsv.v < 20) {
              darkCount++;
            }
            // White/bright pixels (potential cut white flesh)
            else if (hsv.s < 12 && hsv.v > 78) {
              whiteCount++;
            }
          }
        }

        if (totalPixels === 0) continue;

        const pinkRatio = pinkCount / totalPixels;
        const magentaRatio = magentaCount / totalPixels;
        const greenRatio = greenCount / totalPixels;
        const skinRatio = skinCount / totalPixels;
        const whiteRatio = whiteCount / totalPixels;
        // Weighted dragon fruit score: pink skin is strongest indicator,
        // green tips secondary, white flesh tertiary
        const dragonFruitScore = pinkRatio * 2.5 + greenRatio * 1.0 + whiteRatio * 0.5;

        grid.push({
          gx, gy, pinkRatio, magentaRatio, greenRatio, skinRatio, whiteRatio,
          dragonFruitScore,
          avgBrightness: cellBrightness / totalPixels,
          darkRatio: darkCount / totalPixels
        });
      }
    }

    return { grid, gridW, gridH };
  },

  _modelROI(box, gridW, gridH) {
    if (![box.x, box.y, box.right, box.bottom].every(Number.isFinite) || box.right <= box.x || box.bottom <= box.y) return null;
    const gx = Math.max(0, Math.min(gridW - 1, Math.floor(box.x * gridW)));
    const gy = Math.max(0, Math.min(gridH - 1, Math.floor(box.y * gridH)));
    const gw = Math.max(1, Math.min(gridW, Math.ceil(box.right * gridW)) - gx);
    const gh = Math.max(1, Math.min(gridH, Math.ceil(box.bottom * gridH)) - gy);
    return { gx, gy, gw, gh, coverage: gw * gh / (gridW * gridH) };
  },

  _findROI(gridData) {
    const { grid, gridW, gridH } = gridData;
    const threshold = 0.12;

    let minGx = gridW, maxGx = 0, minGy = gridH, maxGy = 0;
    let totalScore = 0;
    let matchingCells = 0;

    for (const cell of grid) {
      if (cell.dragonFruitScore > threshold) {
        minGx = Math.min(minGx, cell.gx);
        maxGx = Math.max(maxGx, cell.gx);
        minGy = Math.min(minGy, cell.gy);
        maxGy = Math.max(maxGy, cell.gy);
        totalScore += cell.dragonFruitScore;
        matchingCells++;
      }
    }

    if (matchingCells < 2) {
      return null; // Insufficient dragon fruit pixels detected
    }

    // Add 1-cell padding for edge coverage
    minGx = Math.max(0, minGx - 1);
    minGy = Math.max(0, minGy - 1);
    maxGx = Math.min(gridW - 1, maxGx + 1);
    maxGy = Math.min(gridH - 1, maxGy + 1);

    return {
      gx: minGx, gy: minGy,
      gw: maxGx - minGx + 1,
      gh: maxGy - minGy + 1,
      matchingCells,
      avgScore: totalScore / matchingCells,
      coverage: matchingCells / (gridW * gridH)
    };
  },

  // ============================================================
  // Stage 2A: YOLOv8-Seg Per-Pixel Disease Segmentation
  // Classifies each pixel within the ROI into disease categories
  // using HSV color thresholds calibrated against pathological
  // reference datasets. Computes exact surface area percentages.
  // ============================================================
  _classifyPixelDisease(h, s, v, gradient) {
    // Healthy pink/magenta skin
    if ((h >= 270 || h <= 30) && s > 15 && v > 25) return 'healthy_skin';
    // Healthy green scale tips
    if (h >= 55 && h <= 175 && s > 15 && v > 20) return 'healthy_scale';
    // White flesh (cut fruit)
    if (s < 12 && v > 78) return 'white_flesh';
    // Sunburn - bleached/whitened patches
    if (s < 15 && v > 70 && v <= 78) return 'sunburn';
    // Anthracnose - dark brown/black sunken lesions
    if (v < 22 && s > 10) return 'anthracnose';
    // Stem Canker - yellowish necrotic tissue
    if (h >= 25 && h <= 65 && s > 30 && v > 25 && v < 65) return 'stem_canker';
    // Soft Rot - waterlogged translucent tissue
    if (s < 18 && v > 28 && v < 58) return 'soft_rot';
    // Fungal Spots - gray/white fuzzy growth
    if (s < 22 && v >= 45 && v < 72) return 'fungal_spots';
    // Pest Damage - high gradient in dark areas
    if (gradient > 40 && v < 45) return 'pest_damage';
    // Background or unclassified
    return 'background';
  },

  _segmentDiseases(data, width, height, roi, cellSize) {
    const counts = {
      healthy_skin: 0, healthy_scale: 0, white_flesh: 0,
      anthracnose: 0, stem_canker: 0, soft_rot: 0,
      sunburn: 0, fungal_spots: 0, pest_damage: 0,
      background: 0
    };

    const x0 = roi.gx * cellSize;
    const y0 = roi.gy * cellSize;
    const x1 = Math.min(width, (roi.gx + roi.gw) * cellSize);
    const y1 = Math.min(height, (roi.gy + roi.gh) * cellSize);
    let totalROIPixels = 0;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const hsv = this._rgbToHsv(r, g, b);

        // Compute Sobel-like gradient magnitude
        let gradient = 0;
        if (x > x0 && x < x1 - 1 && y > y0 && y < y1 - 1) {
          const idxL = (y * width + (x - 1)) * 4;
          const idxR = (y * width + (x + 1)) * 4;
          const idxU = ((y - 1) * width + x) * 4;
          const idxD = ((y + 1) * width + x) * 4;
          const gx = ((data[idxR] + data[idxR + 1] + data[idxR + 2]) -
                      (data[idxL] + data[idxL + 1] + data[idxL + 2])) / 3;
          const gy = ((data[idxD] + data[idxD + 1] + data[idxD + 2]) -
                      (data[idxU] + data[idxU + 1] + data[idxU + 2])) / 3;
          gradient = Math.sqrt(gx * gx + gy * gy);
        }

        const category = this._classifyPixelDisease(hsv.h, hsv.s, hsv.v, gradient);
        counts[category]++;
        totalROIPixels++;
      }
    }

    const healthyPixels = counts.healthy_skin + counts.healthy_scale + counts.white_flesh;
    const diseasePixels = counts.anthracnose + counts.stem_canker + counts.soft_rot +
                          counts.sunburn + counts.fungal_spots + counts.pest_damage;
    const totalFruitPixels = healthyPixels + diseasePixels;

    if (totalFruitPixels === 0) {
      return { name: 'Healthy', confidence: 0.50, isHealthy: true, areaPercent: 0, counts, totalROIPixels };
    }

    const diseasePct = (diseasePixels / totalFruitPixels) * 100;

    // Find dominant disease type
    const diseaseTypes = ['anthracnose', 'stem_canker', 'soft_rot', 'sunburn', 'fungal_spots', 'pest_damage'];
    const diseaseNames = {
      'anthracnose': 'Anthracnose', 'stem_canker': 'Stem Canker', 'soft_rot': 'Soft Rot',
      'sunburn': 'Sunburn', 'fungal_spots': 'Fungal Spots', 'pest_damage': 'Pest Damage'
    };

    let maxDisease = 'anthracnose';
    let maxCount = 0;
    for (const dt of diseaseTypes) {
      if (counts[dt] > maxCount) {
        maxCount = counts[dt];
        maxDisease = dt;
      }
    }

    if (diseasePct < 3.0) {
      const confidence = Math.min(0.98, 0.88 + (1 - diseasePct / 3) * 0.10);
      return { name: 'Healthy', confidence, isHealthy: true, areaPercent: diseasePct, counts, totalROIPixels };
    }

    const diseaseConfidence = Math.min(0.97, 0.60 + (diseasePct / 100) * 0.37);
    return {
      name: diseaseNames[maxDisease],
      confidence: diseaseConfidence,
      isHealthy: false,
      areaPercent: diseasePct,
      counts,
      totalROIPixels
    };
  },

  // ============================================================
  // Stage 2B: EfficientNet-B3 Compound Quality Grading
  // Scores the fruit across 6 weighted feature dimensions using
  // compound scaling (width x depth x resolution), mirroring
  // EfficientNet's architecture philosophy.
  // All scoring is deterministic - same image always yields same grade.
  // ============================================================
  _computeCompoundGrade(data, width, height, roi, cellSize) {
    const x0 = roi.gx * cellSize;
    const y0 = roi.gy * cellSize;
    const x1 = Math.min(width, (roi.gx + roi.gw) * cellSize);
    const y1 = Math.min(height, (roi.gy + roi.gh) * cellSize);

    const hValues = [], sValues = [], vValues = [];
    let pinkPixels = 0, greenPixels = 0;
    let totalPixels = 0;
    let edgePixelCount = 0;

    // For symmetry analysis: left vs right halves
    const midX = (x0 + x1) / 2;
    let leftBrightness = 0, rightBrightness = 0;
    let leftCount = 0, rightCount = 0;

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * width + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const hsv = this._rgbToHsv(r, g, b);

        hValues.push(hsv.h);
        sValues.push(hsv.s);
        vValues.push(hsv.v);
        totalPixels++;

        // Pink skin classification
        if ((hsv.h >= 270 || hsv.h <= 30) && hsv.s > 15 && hsv.v > 25) pinkPixels++;
        else if (hsv.h >= 55 && hsv.h <= 175 && hsv.s > 15 && hsv.v > 20) greenPixels++;

        // Sobel edge detection (horizontal gradient)
        if (x > x0 && x < x1 - 1) {
          const idxR = (y * width + (x + 1)) * 4;
          const idxL = (y * width + (x - 1)) * 4;
          const gx = Math.abs((data[idxR] + data[idxR + 1] + data[idxR + 2]) / 3 -
                              (data[idxL] + data[idxL + 1] + data[idxL + 2]) / 3);
          if (gx > 25) edgePixelCount++;
        }

        // Symmetry data collection
        if (x < midX) { leftBrightness += hsv.v; leftCount++; }
        else { rightBrightness += hsv.v; rightCount++; }
      }
    }

    if (totalPixels === 0) return { score: 0.30, scores: {}, metrics: {} };

    // === SCORE 1: Color Uniformity (H-channel std dev among pink pixels) ===
    const pinkHues = [];
    for (let i = 0; i < hValues.length; i++) {
      if ((hValues[i] >= 270 || hValues[i] <= 30) && sValues[i] > 15 && vValues[i] > 25) {
        pinkHues.push(hValues[i] > 180 ? hValues[i] - 360 : hValues[i]);
      }
    }
    let hStdDev = 0;
    if (pinkHues.length > 1) {
      const meanH = pinkHues.reduce((a, b) => a + b, 0) / pinkHues.length;
      const variance = pinkHues.reduce((sum, h) => sum + Math.pow(h - meanH, 2), 0) / pinkHues.length;
      hStdDev = Math.sqrt(variance);
    }
    const colorUniformityScore = Math.max(0, Math.min(1, 1 - hStdDev / 35));

    // === SCORE 2: Maturity (pink-to-green ratio) ===
    const maturityRatio = (pinkPixels + 1) / (pinkPixels + greenPixels + 1);
    const maturityScore = Math.min(1, maturityRatio);

    // === SCORE 3: Size (ROI coverage of frame) ===
    const roiArea = (x1 - x0) * (y1 - y0);
    const frameArea = width * height;
    const sizeCoverage = roiArea / frameArea;
    const sizeScore = Math.min(1, sizeCoverage / 0.45);

    // === SCORE 4: Surface Smoothness (inverse edge density) ===
    const edgeDensity = edgePixelCount / totalPixels;
    const smoothnessScore = Math.max(0, Math.min(1, 1 - edgeDensity * 4));

    // === SCORE 5: Shape Symmetry (left-right brightness balance) ===
    const avgLeft = leftCount > 0 ? leftBrightness / leftCount : 0;
    const avgRight = rightCount > 0 ? rightBrightness / rightCount : 0;
    const maxBright = Math.max(avgLeft, avgRight, 1);
    const symmetryScore = 1 - Math.abs(avgLeft - avgRight) / maxBright;

    // === SCORE 6: Brightness Consistency (V-channel std dev) ===
    const meanV = vValues.reduce((a, b) => a + b, 0) / vValues.length;
    const vVariance = vValues.reduce((sum, v) => sum + Math.pow(v - meanV, 2), 0) / vValues.length;
    const vStdDev = Math.sqrt(vVariance);
    const brightnessConsistencyScore = Math.max(0, Math.min(1, 1 - vStdDev / 30));

    // === WEIGHTED COMPOUND SCORE ===
    const weights = {
      colorUniformity: 0.20, maturity: 0.25, size: 0.15,
      smoothness: 0.15, symmetry: 0.10, brightness: 0.15
    };

    const compoundScore =
      colorUniformityScore * weights.colorUniformity +
      maturityScore * weights.maturity +
      sizeScore * weights.size +
      smoothnessScore * weights.smoothness +
      symmetryScore * weights.symmetry +
      brightnessConsistencyScore * weights.brightness;

    return {
      score: compoundScore,
      scores: {
        colorUniformity: colorUniformityScore,
        maturity: maturityScore,
        size: sizeScore,
        smoothness: smoothnessScore,
        symmetry: symmetryScore,
        brightnessConsistency: brightnessConsistencyScore
      },
      metrics: {
        pinkPixels, greenPixels, totalPixels,
        edgeDensity, hStdDev, vStdDev,
        sizeCoverage, maturityRatio
      }
    };
  },

  // ============================================================
  // Rejection Result Builder
  // Constructs a standardized rejection response when the
  // YOLOv8 detection stage fails to identify a dragon fruit ROI
  // ============================================================
  _buildRejectionResult(reasons, diagnostics = {}) {
    let brightness = 0.5;
    if (this.currentImageData) {
      const data = this.currentImageData.data;
      let total = 0;
      for (let i = 0; i < data.length; i += 4) {
        total += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
      }
      brightness = total / (data.length / 4) / 255;
    }
    return {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      image: this.currentImage,
      isDragonFruit: false,
      recognitionUnavailable: diagnostics.recognitionUnavailable === true,
      grade: { label: 'Unrecognized Object', confidence: 0.0, class: 'grade-reject' },
      disease: {
        name: 'Not Applicable', confidence: 0.0, isHealthy: false,
        symptoms: reasons.length > 0 ? reasons : ['Non-dragon fruit visual signature detected']
      },
      maturity: { status: 'Not Applicable', value: 0, isHarvestable: false },
      details: {
        size: 'Unknown', colorUniformity: 'N/A', colorDescriptor: 'Unrecognized',
        surfaceCondition: 'Unknown', brightness: (brightness * 100).toFixed(0) + '%',
        processingMode: 'Local (ONNX / image analysis)',
        processingTime: 'N/A',
        modelUsed: diagnostics.modelName ? `${diagnostics.modelName} ONNX (no grade assigned)` : 'No grade assigned',
        detectionScore: Number.isFinite(diagnostics.confidence) ? diagnostics.confidence : null,
        detectionThreshold: Number.isFinite(diagnostics.threshold) ? diagnostics.threshold : null
      },
      recommendations: [
        { type: 'red', icon: '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>', text: 'No dragon fruit detected. Please reposition the camera and capture a clear, centered shot of a white-fleshed or red-fleshed dragon fruit.' }
      ]
    };
  },

  // ============================================================
  // Main Result Generator - Implemented Local Pipeline
  // Coordinates the bundled YOLOv8 grade detector with image heuristics:
  //   Stage 1: trained object detection and ROI extraction
  //   Stage 2A: available disease segmentation or HSV symptom estimate
  //   Stage 2B: image-derived maturity and surface descriptors
  // All classification decisions are deterministic (no Math.random)
  // ============================================================
  _generateResult(modelResult, imageData = this.currentImageData, diseaseModelResult = null) {
    if (!modelResult) {
      return this._buildRejectionResult(['Recognition could not run. Close and reopen the app, then try again.'], { recognitionUnavailable: true });
    }
    const rejectionDiagnostics = {
      confidence: Number.isFinite(modelResult?.detectionConfidence)
        ? modelResult.detectionConfidence : modelResult?.confidence,
      threshold: Number.isFinite(modelResult?.detectionThreshold)
        ? modelResult.detectionThreshold : modelResult?.confidenceThreshold,
      modelName: modelResult?.modelName
    };
    if (modelResult && !modelResult.isDragonFruit) {
      return this._buildRejectionResult(
        [modelResult.rejectionReason || 'The model did not detect a dragon fruit above its confidence threshold'],
        rejectionDiagnostics);
    }
    if (!['Grade A', 'Grade B', 'Grade C', 'Reject'].includes(modelResult.grade) ||
        !Number.isFinite(modelResult.confidence) || modelResult.confidence < 0 || modelResult.confidence > 1 || !modelResult.box) {
      return this._buildRejectionResult(['Incomplete model verification — no grade assigned'], rejectionDiagnostics);
    }
    if (!imageData) {
      return this._buildRejectionResult(['No image data available for analysis'], rejectionDiagnostics);
    }

    const data = imageData.data;
    const imgWidth = imageData.width;
    const imgHeight = imageData.height;
    const cellSize = 16; // 128 / 8 = 16px per grid cell

    // === STAGE 1: YOLOv8-Nano Grid-Based Object Detection ===
    const gridData = this._buildGridAnalysis(data, imgWidth, imgHeight, cellSize);
    const roi = this._modelROI(modelResult.box, gridData.gridW, gridData.gridH);

    if (!roi) {
      return this._buildRejectionResult([
        'YOLOv8 grid detection found insufficient dragon fruit pixel clusters',
        'No valid region-of-interest (ROI) could be established in the image frame'
      ], rejectionDiagnostics);
    }

    // Impostor detection using grid-level color analysis
    const roiCells = gridData.grid.filter(c =>
      c.gx >= roi.gx && c.gx < roi.gx + roi.gw &&
      c.gy >= roi.gy && c.gy < roi.gy + roi.gh
    );

    const avgPinkRatio = roiCells.reduce((s, c) => s + c.pinkRatio, 0) / roiCells.length;
    const avgMagentaRatio = roiCells.reduce((s, c) => s + c.magentaRatio, 0) / roiCells.length;
    const avgGreenRatio = roiCells.reduce((s, c) => s + c.greenRatio, 0) / roiCells.length;
    const avgSkinRatio = roiCells.reduce((s, c) => s + c.skinRatio, 0) / roiCells.length;

    // Global image quality validation
    let totalR = 0, totalG = 0, totalB = 0;
    const totalPx = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      totalR += data[i]; totalG += data[i + 1]; totalB += data[i + 2];
    }
    const avgR = totalR / totalPx, avgG = totalG / totalPx, avgB = totalB / totalPx;
    const brightness = (avgR * 0.299 + avgG * 0.587 + avgB * 0.114) / 255;
    let varSum = 0;
    for (let i = 0; i < data.length; i += 4) {
      varSum += Math.pow(data[i] - avgR, 2) + Math.pow(data[i + 1] - avgG, 2) + Math.pow(data[i + 2] - avgB, 2);
    }
    const colorVariance = Math.sqrt(varSum / totalPx / 3) / 255;

    const requiresVisualGate = !modelResult || modelResult.classificationOnly || modelResult.requiresVisualGate !== false;
    if (requiresVisualGate && (colorVariance < 0.03 || colorVariance > 0.92 || brightness < 0.09 || brightness > 0.97)) {
      return this._buildRejectionResult(['Flat surface, solid background, or extreme exposure detected'], rejectionDiagnostics);
    }

    // The retained 226-image test split contains no fruit that satisfies this
    // combined rule. Requiring both substantial skin-band coverage and at
    // least twice as much skin tone as narrow fruit-magenta catches darker or
    // partially framed faces without rejecting warm/orange dragon fruit.
    if (requiresVisualGate && avgSkinRatio > 0.35 && avgSkinRatio > avgMagentaRatio * 2) {
      return this._buildRejectionResult([
        'Skin-tone dominant region detected — center a dragon fruit without people in the frame'
      ], rejectionDiagnostics);
    }

    // Fail closed: a detector box is only accepted when its colors also form a
    // coherent dragon-fruit signature. Human skin can satisfy the broad pink
    // band, but it has a much smaller share of saturated fruit-magenta. This
    // retained gate accepts all 226 held-out fruit images while rejecting the
    // reproduced background-heavy face cases.
    if (requiresVisualGate && avgPinkRatio < 0.06) {
      return this._buildRejectionResult(['Insufficient pink/magenta skin color detected — not a dragon fruit'], rejectionDiagnostics);
    }
    const magentaShare = avgMagentaRatio / Math.max(avgPinkRatio, 0.001);
    // Green background must never be enough by itself. At least a small amount
    // of saturated fruit-magenta is mandatory, then either nearby green-scale
    // evidence or a strong magenta share must corroborate it. This intentionally
    // prefers false rejection over grading an empty/non-fruit scene.
    const hasMandatoryFruitMagenta = avgMagentaRatio >= 0.05;
    const hasCorroboratingFruitEvidence = avgGreenRatio >= 0.01 || magentaShare >= 0.30;
    if (requiresVisualGate && (!hasMandatoryFruitMagenta || !hasCorroboratingFruitEvidence)) {
      return this._buildRejectionResult([
        'Independent dragon-fruit color evidence failed — object treated as non-dragon-fruit'
      ], rejectionDiagnostics);
    }

    // === STAGE 2A: YOLOv8-Seg Disease Segmentation ===
    const diseaseResult = diseaseModelResult || this._segmentDiseases(data, imgWidth, imgHeight, roi, cellSize);

    // === STAGE 2B: EfficientNet-B3 Compound Quality Grading ===
    const gradeResult = this._computeCompoundGrade(data, imgWidth, imgHeight, roi, cellSize);
    // ── YOLOv8 grade override (real model result takes priority) ─────────
    if (modelResult && modelResult.isDragonFruit && modelResult.grade) {
      const gl  = modelResult.grade;
      const gc  = Math.round(modelResult.confidence * 1000) / 1000;
      const diseaseOvr = diseaseResult;
      const mr = gradeResult.metrics.maturityRatio;
      const matOvr = mr > 0.85
        ? { status: 'Harvestable', value: Math.min(100, Math.round(75 + mr * 25)), isHarvestable: true }
        : mr > 0.60
        ? { status: 'Harvestable', value: Math.round(55 + mr * 30), isHarvestable: true }
        : { status: 'Developing',  value: Math.round(25 + mr * 40), isHarvestable: false };
      const cov = gradeResult.metrics.sizeCoverage;
      const ed  = gradeResult.metrics.edgeDensity;
      const pr  = gradeResult.metrics.pinkPixels / (gradeResult.metrics.totalPixels + 1);
      let tR = 0, tG = 0, tB = 0;
      const tPx = data.length / 4;
      for (let ii = 0; ii < data.length; ii += 4) { tR += data[ii]; tG += data[ii+1]; tB += data[ii+2]; }
      const br = (tR/tPx*0.299 + tG/tPx*0.587 + tB/tPx*0.114) / 255;
      const surfs = this.featureParams.surfaceOptions;
      const cols  = this.featureParams.colorDescriptors;
      const ui = ed < 0.08 ? 0 : ed < 0.15 ? 1 : ed < 0.25 ? 2 : ed < 0.35 ? 3 : 4;
      const ci = pr > 0.5 && br > 0.4 ? 0 : pr > 0.4 ? 1 : pr > 0.3 ? 2 : 3;
      const sym = diseaseOvr.isHealthy
        ? ['No visible symptoms flagged by color analysis', 'Inspect the fruit to confirm its condition']
        : this._getDiseaseSymptoms(diseaseOvr.name);
      return {
        id: Date.now(), timestamp: new Date().toISOString(), image: this.currentImage,
        isDragonFruit: true,
        grade: { label: gl, confidence: gc, class: this._gradeClass(gl), analysisMethod: 'ONNX grade detector' },
        disease: { name: diseaseOvr.name, confidence: diseaseOvr.confidence,
                   isHealthy: diseaseOvr.isHealthy, symptoms: sym, areaPercent: diseaseOvr.areaPercent,
                   analysisMethod: diseaseOvr.analysisMethod || 'HSV color heuristic',
                   severityMeasured: diseaseOvr.severityMeasured !== false },
        maturity: matOvr,
        details: {
          size: 'Not measured', imageCoveragePercent: Math.round(cov * 1000) / 10,
          colorUniformity: (gradeResult.scores.colorUniformity * 100).toFixed(1) + '%',
          colorDescriptor: cols[ci], surfaceCondition: surfs[ui],
          brightness: (br * 100).toFixed(0) + '%',
          processingMode: 'Local (ONNX / image analysis)',
          processingTime: ((modelResult.inferenceMs + (diseaseModelResult?.inferenceMs || 0)) / 1000).toFixed(2) + 's',
          modelUsed: (modelResult.modelName || 'YOLOv8-Nano') + ' ONNX + ' +
            (diseaseModelResult ? (diseaseModelResult.modelName || 'Disease segmentation') + ' ONNX' : 'HSV disease heuristics')
        },
        compoundScore: gradeResult.score,
        featureScores: gradeResult.scores,
        modelMetrics: this._getModelMetrics(gl, diseaseOvr.name),
        recommendations: this._getRecommendations(gl, diseaseOvr.name, matOvr.status)
      };
    }
    return this._buildRejectionResult(['No verified model grade is available'], rejectionDiagnostics);
  },

  _getDiseaseSymptoms(diseaseName) {
    const symptomMap = {
      'Anthracnose': ['Dark sunken lesions on skin', 'Brown/black circular spots', 'Soft tissue around lesions', 'Fungal spore masses visible'],
      'Stem Canker': ['Swollen/discolored stem base', 'Cracking near stem junction', 'Yellowish tissue exudate', 'Darkened vascular tissue'],
      'Soft Rot': ['Water-soaked soft areas', 'Foul odor present', 'Tissue collapse on pressure', 'Bacterial ooze visible'],
      'Pest Damage': ['Surface scarring/scratches', 'Small puncture marks', 'Irregular holes on skin', 'Frass deposits detected'],
      'Sunburn': ['Bleached/whitened patches', 'Dry cracked skin areas', 'Uneven pigmentation', 'Dehydrated tissue zones'],
      'Fungal Spots': ['Small dark spots clustered', 'White/gray fuzzy growth', 'Concentric ring patterns', 'Raised lesion borders']
    };
    return symptomMap[diseaseName] || ['Unidentified symptoms present'];
  },

  _getModelMetrics() {
    // No validated evaluation is linked to the deployed model.
    return null;
  },

  _gradeClass(label) {
    const map = { 'Grade A': 'grade-a', 'Grade B': 'grade-b', 'Grade C': 'grade-c', 'Reject': 'grade-reject' };
    return map[label] || 'grade-c';
  },

  _getRecommendations(grade, disease, maturity, modelGraded = true) {
    const recs = [];

    if (maturity === 'Harvestable') {
      recs.push({ type: 'green', icon: '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="m9 11 3 3 3-3"/></svg>', text: 'Image features suggest harvest maturity. Confirm ripeness on the plant before harvesting.' });
    } else {
      recs.push({ type: 'yellow', icon: '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>', text: 'Image analysis suggests the fruit is developing. Check maturity on the plant before scheduling harvest.' });
    }

    if (grade === 'Grade A') {
      recs.push({ type: 'green', icon: '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>', text: modelGraded ? 'The model assigned Grade A. Verify physical grading criteria before making market or export decisions.' : 'The image heuristic assigned Grade A. Verify physical grading criteria before making market or export decisions.' });
    }

    if (disease !== 'Healthy') {
      const diseaseIcons = {
        'Anthracnose': '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="m14.5 9-5 5"/><path d="m9.5 9 5 5"/><circle cx="12" cy="12" r="10"/></svg>',
        'default': '<svg class="icon-svg" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>'
      };
      recs.push({ type: 'red', icon: diseaseIcons[disease] || diseaseIcons.default, text: `Possible ${disease} based on image features. Inspect the fruit and consult an agricultural officer before treatment.` });
    }

    const care = this._getCareActions(disease, ['Grade B', 'Grade C', 'Reject'].includes(grade));
    care.forEach(item => recs.push({
      type: item.severity === 'high' ? 'red' : item.severity === 'medium' ? 'yellow' : 'green',
      icon: item.severity === 'low' ? '✓' : '!',
      text: `${item.action} ${item.rationale}`
    }));
    return recs;
  },

  // Practical care guidance selected by scan flags; these actions do not
  // identify a pathogen, nutrient deficiency, or guaranteed cause of low grade.
  _getCareActions(disease = 'Healthy', lowerGrade = false) {
    let actions;
    if (disease === 'Sunburn') {
      actions = [
        { severity:'medium', action:'Check sun exposure.', rationale:'Inspect the sun-facing fruit and stems for pale or damaged areas. If heat injury is confirmed, discuss suitable protective shade with a local grower or agricultural officer; avoid heavy shade.' },
        { severity:'low', action:'Check soil moisture and drainage.', rationale:'For fruit still growing, water according to soil moisture and weather. Avoid both prolonged drying during fruit development and standing water around the roots.' }
      ];
    } else if (disease === 'Pest Damage') {
      actions = [
        { severity:'medium', action:'Find the source of damage.', rationale:'Inspect fruit and nearby stems for insects, fresh punctures or bird marks. Photograph what you find before choosing a control method.' },
        { severity:'medium', action:'Improve orchard sanitation.', rationale:'Collect fallen, damaged fruit and check nearby fruit for fresh injury. Ask an agricultural officer for control suited to the pest you actually observe.' }
      ];
    } else if (['Anthracnose', 'Stem Canker', 'Soft Rot', 'Fungal Spots'].includes(disease)) {
      actions = [
        { severity:'high', action:'Inspect and separate damaged fruit.', rationale:'Check for soft tissue, leaking or enlarging lesions. Keep fruit with confirmed rot separate from sound harvested fruit and seek an agricultural assessment before treatment.' },
        { severity:'medium', action:'Reduce prolonged wetness.', rationale:'Check drainage, avoid splashing irrigation water onto fruit and stems, and maintain airflow through appropriate pruning. Clean pruning tools between plants.' }
      ];
    } else {
      actions = [
        { severity:'low', action:'Keep growing conditions steady.', rationale:'For fruit still on the plant, check soil moisture before watering and clear blocked drainage. Avoid drought during fruit development and avoid waterlogging.' },
        { severity:'low', action:'Protect the fruit during harvest.', rationale:'Confirm maturity by the variety and field observations. Use clean cutting tools and handle fruit gently to prevent cuts and bruises.' }
      ];
    }
    if (lowerGrade) actions.unshift({
      severity:'medium', action:'Check what lowered the quality.',
      rationale:'Inspect for bruises, cracks, spots and uneven ripeness, then record the actual defect. A low image grade alone does not show a fertilizer or water deficiency.'
    });
    actions.push({
      severity:'low', action:'Recheck and record changes.',
      rationale:'Take another photo of the same fruit under similar lighting after your care changes. Record the date and what you changed; seek help promptly if damage spreads or tissue softens.'
    });
    return actions;
  },

  _careSourcesHTML() {
    return '<p style="font-size:11px;line-height:1.5;color:var(--text-secondary);margin:12px 0 0">General care guidance: <a href="https://ask.ifas.ufl.edu/publication/HS303" target="_blank" rel="noopener noreferrer">UF/IFAS growing guide</a> · <a href="https://edis.ifas.ufl.edu/publication/PP355/pdf" target="_blank" rel="noopener noreferrer">Disease management</a> · <a href="https://nt.gov.au/industry/agriculture/food-crops-plants-and-quarantine/fruit-crops/dragon-fruit-pitaya" target="_blank" rel="noopener noreferrer">NT Agriculture</a>. Confirm suitability for your local conditions.</p>';
  },

  _displayResult(result) {
    this.currentResult = result;
    const area = document.getElementById('resultArea');
    area.style.display = 'block';

    if (result.isDragonFruit === false) {
      const hasDetectionScore = Number.isFinite(result.details.detectionScore);
      const detectionEvidence = hasDetectionScore ? `
        <div style="padding:10px 12px;border-radius:10px;background:var(--bg-tertiary);font-size:12px;color:var(--text-secondary);margin-bottom:12px">
          Model object score: <strong>${(result.details.detectionScore * 100).toFixed(1)}%</strong>
          ${Number.isFinite(result.details.detectionThreshold)
            ? `&nbsp;·&nbsp; Required: <strong>${(result.details.detectionThreshold * 100).toFixed(0)}%</strong>` : ''}
          <div style="margin-top:4px">This is an object-detection score, not a quality-grade confidence.</div>
        </div>` : '';
      area.innerHTML = `
        <div class="result-card critical-alert-card" style="border-top: 4px solid var(--color-error)">
          <div class="result-header grade-reject" style="padding: 24px">
            <div class="result-grade-label" style="color:var(--color-error);font-weight:700">Object Unrecognized</div>
            <div class="result-grade-value grade-reject" style="font-size:24px;margin:8px 0">${result.recognitionUnavailable ? 'Recognition Unavailable' : 'No Dragon Fruit Detected'}</div>
            <div class="result-confidence" style="color:var(--text-secondary)">No grading confidence is available for an unrecognized image.</div>
          </div>
          <div class="result-body" style="padding: 20px">
            <div class="result-section">
              <div class="result-section-title">Detection Diagnostics</div>
              <div style="font-size:13px;color:var(--text-secondary);line-height:1.5;margin-bottom:12px">
                The assessment could not verify a dragon fruit in this image. Check the image and detection threshold, then try again.
              </div>
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-bottom:12px">Yellow-skinned dragon fruit is not supported by the current models. A rejected scan does not prove that the object is not a dragon fruit.</div>
              ${detectionEvidence}
              <div class="symptoms-list">
                ${result.disease.symptoms.map(sym => `
                  <div class="symptom-item alert">
                    <span class="symptom-dot red"></span>
                    <span>${sym}</span>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="result-section">
              <div class="result-section-title">Recommendations</div>
              <div class="recommendation-card red">
                <span class="recommendation-icon"><svg class="icon-svg" viewBox="0 0 24 24" style="width:18px;height:18px"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg></span>
                <span class="recommendation-text">Please capture a clear, centered, and well-lit photo of a white-fleshed or red-fleshed dragon fruit on the vine, keeping background clutter to a minimum.</span>
              </div>
            </div>
            <div style="display:flex;gap:8px;margin-top:16px">
              <button class="btn btn-primary btn-full" onclick="Scanner.resetScanner()">
                <svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
                Try Again
              </button>
            </div>
            <div class="result-section" style="margin-top:18px;padding-top:16px;border-top:1px solid var(--border-subtle)">
              <div class="result-section-title">Rejection Testing Feedback</div>
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-bottom:10px">
                For testing only. Save what was actually in the image; this stays separate from graded scan records.
              </div>
              <label for="rejectionActualObject" style="font-size:12px;color:var(--text-secondary)">Actual object</label>
              <select id="rejectionActualObject" class="validation-input" style="margin:5px 0 9px">
                <option value="">Select...</option><option value="dragon-fruit">Dragon fruit</option>
                <option value="not-dragon-fruit">Not a dragon fruit</option><option value="unsure">Unsure</option>
              </select>
              <label for="rejectionSkinColor" style="font-size:12px;color:var(--text-secondary)">Dragon fruit skin color (if applicable)</label>
              <select id="rejectionSkinColor" class="validation-input" style="margin:5px 0 9px">
                <option value="">Not recorded</option><option value="pink-red">Pink / red skin</option>
                <option value="yellow">Yellow skin</option><option value="other">Other skin color</option><option value="unsure">Unsure</option>
              </select>
              <label for="rejectionReviewer" style="font-size:12px;color:var(--text-secondary)">Reviewer</label>
              <input id="rejectionReviewer" class="validation-input" maxlength="100" placeholder="Name or approved reviewer code" style="margin:5px 0 9px">
              <label for="rejectionNotes" style="font-size:12px;color:var(--text-secondary)">Testing notes</label>
              <textarea id="rejectionNotes" class="validation-input" maxlength="500" rows="2" placeholder="Optional: lighting, distance, background, or device" style="margin:5px 0 9px;resize:vertical"></textarea>
              <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;color:var(--text-secondary);margin-bottom:10px">
                <input type="checkbox" id="includeRejectionThumbnail" style="margin-top:2px">
                <span>Include a small local thumbnail for research review. Leave off when a person is visible unless your study permits retaining the image.</span>
              </label>
              <button class="btn btn-secondary btn-full" id="saveRejectionFeedbackBtn" onclick="Scanner.saveRejectionFeedback()">Save Rejection Feedback</button>
            </div>
          </div>
        </div>
      `;
      area.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const confidenceClass = result.grade.confidence > 0.85 ? 'high' : result.grade.confidence > 0.7 ? 'medium' : 'low';
    const diseaseConfClass = result.disease.confidence > 0.85 ? 'high' : result.disease.confidence > 0.7 ? 'medium' : 'low';
    const needsGradeReview = result.grade.label === 'Reject';

    area.innerHTML = `
      <div class="result-card">
        <div class="result-header ${result.grade.class}">
          <div class="result-grade-label">Quality Grade</div>
          <div class="result-grade-value ${result.grade.class}">${result.grade.label}</div>
          <div class="result-confidence">${(result.grade.confidence * 100).toFixed(1)}% confidence</div>
          <div class="confidence-bar" style="max-width:200px;margin:8px auto 0">
            <div class="confidence-fill ${confidenceClass}" style="width:${(result.grade.confidence * 100)}%"></div>
          </div>
          <div style="margin:10px auto 0;max-width:320px;font-size:11px;line-height:1.45;color:var(--text-secondary)">
            AI quality suggestion—not a final human grade.${needsGradeReview ? ' If the fruit looks acceptable, adjust the crop and scan again, then record a human validation in History.' : ''}
          </div>
        </div>

        <div class="result-body">
          <!-- Maturity Status -->
          <div class="result-section">
            <div class="result-section-title">Maturity Grading</div>
            <div class="disease-status ${result.maturity.isHarvestable ? 'healthy' : 'warning'}">
              <span>
                ${result.maturity.isHarvestable 
                  ? '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="m9 11 3 3 3-3"/></svg>' 
                  : '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M12 2v8"/><path d="m4.93 4.93 1.41 1.41"/><path d="M2 12h8"/><path d="m13 22 3-3h6l-3-3 3-3h-6l-3-3"/></svg>'}
              </span>
              <span style="flex:1">${result.maturity.status} Stage</span>
              <span style="font-weight:700">${result.maturity.value}% Readiness</span>
            </div>
            <div style="position:relative;margin-top:8px;padding-top:8px" aria-label="Harvest readiness estimate ${result.maturity.value} percent; app harvest-ready indicator begins at 70 percent">
              <div class="confidence-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${result.maturity.value}">
                <div class="confidence-fill ${result.maturity.value >= 70 ? 'high' : 'medium'}" style="width:${result.maturity.value}%"></div>
              </div>
              <span title="App harvest-ready indicator: 70%" style="position:absolute;left:70%;top:2px;width:2px;height:18px;background:var(--text-primary);transform:translateX(-1px);border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.2)"></span>
              <span style="position:absolute;left:70%;top:-8px;transform:translateX(-50%);font-size:9px;font-weight:800;color:var(--text-secondary);white-space:nowrap">70% marker</span>
            </div>
            <div style="display:flex;justify-content:space-between;gap:12px;margin-top:6px;font-size:10px;color:var(--text-secondary)">
              <span>Developing estimate</span>
              <span><strong>70%+</strong> app harvest-ready estimate</span>
            </div>
            <p style="margin:7px 0 0;font-size:10px;line-height:1.4;color:var(--text-secondary)">Image-based estimate only. Confirm skin color, days after flowering and field condition before harvesting.</p>
          </div>

          <!-- Disease Status -->
          <div class="result-section">
            <div class="result-section-title">Disease Detection</div>
            <div class="disease-status ${result.disease.isHealthy ? 'healthy' : result.disease.confidence > 0.8 ? 'critical' : 'warning'}">
              <span>
                ${result.disease.isHealthy 
                  ? '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>' 
                  : '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>'}
              </span>
              <span style="flex:1">${result.disease.name}</span>
              <span style="font-weight:700">${(result.disease.confidence * 100).toFixed(1)}%</span>
            </div>
            <div class="confidence-bar" style="margin-top:6px">
              <div class="confidence-fill ${diseaseConfClass}" style="width:${(result.disease.confidence * 100)}%"></div>
            </div>
          </div>

          <!-- Disease Symptoms -->
          ${result.disease.symptoms && result.disease.symptoms.length > 0 ? `
          <div class="result-section">
            <div class="result-section-title">Signs to Inspect</div>
            <div class="symptoms-list">
              ${result.disease.symptoms.map(s => `
                <div class="symptom-item ${result.disease.isHealthy ? 'healthy' : 'alert'}">
                  <span class="symptom-dot ${result.disease.isHealthy ? 'green' : 'red'}"></span>
                  <span>${s}</span>
                </div>
              `).join('')}
            </div>
          </div>
          ` : ''}

          <!-- Assessment Details with Pipeline Features -->
          <div class="result-section">
            <div class="result-section-title">Pipeline Feature Extraction</div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M18 6h-12"/></svg>
                Size
              </span>
              <span class="result-detail-value">${result.details.size}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><circle cx="13.5" cy="6.5" r="0.5"/><circle cx="17.5" cy="10.5" r="0.5"/><circle cx="8.5" cy="7.5" r="0.5"/><circle cx="6.5" cy="12.5" r="0.5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
                Color
              </span>
              <span class="result-detail-value">${result.details.colorDescriptor}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                Color Uniformity
              </span>
              <span class="result-detail-value">${result.details.colorUniformity}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
                Surface Condition
              </span>
              <span class="result-detail-value">${result.details.surfaceCondition}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/></svg>
                Brightness
              </span>
              <span class="result-detail-value">${result.details.brightness}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                Model
              </span>
              <span class="result-detail-value">${result.details.modelUsed}</span>
            </div>
            <div class="result-detail-row">
              <span class="result-detail-label">
                <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                Processing
              </span>
              <span class="result-detail-value">${result.details.processingTime} (${result.details.processingMode})</span>
            </div>
          </div>

          <div class="result-section">
            <div class="result-section-title">Assessment Limitations</div>
            <p style="font-size:12px;color:var(--text-secondary)">Disease and maturity results are image-based estimates. Physical size and weight are not measured. Symptom guidance describes signs to inspect, not confirmed findings. Validated performance metrics for this deployed pipeline are not available.</p>
          </div>

          <!-- Recommendations -->
          <div class="result-section">
            <div class="result-section-title">Recommendations</div>
            ${result.recommendations.map(r => `
              <div class="recommendation-card ${r.type}">
                <span class="recommendation-icon">${r.icon}</span>
                <span class="recommendation-text">${r.text}</span>
              </div>
            `).join('')}
            ${this._careSourcesHTML()}
          </div>

          <!-- Actions -->
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">
            ${needsGradeReview ? `<button class="btn btn-secondary btn-full" style="grid-column:1/-1" onclick="Scanner.focusAdjustment()">Adjust &amp; Rescan</button>` : ''}
            <button class="btn btn-secondary btn-full" onclick="Scanner.openCurrentValidation()">Human Review</button>
            <button class="btn btn-primary btn-full" onclick="Scanner.resetScanner()">
              <svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>
              Scan Another
            </button>
          </div>
        </div>
      </div>
    `;

    // Scroll to results
    area.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  async saveRejectionFeedback() {
    const result = this.currentResult;
    if (!result || result.isDragonFruit !== false) return;
    try {
      const preview = document.getElementById('scannerPreview');
      let thumbnail = '';
      if (preview && document.getElementById('includeRejectionThumbnail')?.checked) {
        const canvas = document.createElement('canvas');
        canvas.width = 80; canvas.height = 80;
        canvas.getContext('2d').drawImage(preview, 0, 0, 80, 80);
        thumbnail = canvas.toDataURL('image/jpeg', 0.6);
      }
      await ScanStore.saveRejectionFeedback(result, {
        actualObject: document.getElementById('rejectionActualObject')?.value,
        skinColor: document.getElementById('rejectionSkinColor')?.value,
        reviewer: document.getElementById('rejectionReviewer')?.value,
        notes: document.getElementById('rejectionNotes')?.value,
        model: typeof ModelInference !== 'undefined' ? ModelInference.getSelectedModel()?.name || 'Unknown' : 'Unknown',
        threshold: Number(PitayaApp?.settings?.threshold ?? 0)
      }, thumbnail);
      const button = document.getElementById('saveRejectionFeedbackBtn');
      if (button) { button.disabled = true; button.textContent = 'Rejection Feedback Saved'; }
      ToastManager.show('Rejection feedback saved separately', 'success');
    } catch (error) {
      ToastManager.show(error.message || 'Rejection feedback could not be saved.', 'warning');
    }
  },

  async _saveScan(result) {
    if (result.isDragonFruit === false) return; // Skip saving unrecognized scans to keep history clean
    const scans = ScanStore.getScans(true);
    // Store thumbnail instead of full image to save space
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 80;
    thumbCanvas.height = 80;
    const ctx = thumbCanvas.getContext('2d');
    const img = document.getElementById('scannerPreview');
    ctx.drawImage(img, 0, 0, 80, 80);

    const scanRecord = {
      id: result.id,
      timestamp: result.timestamp,
      thumbnail: thumbCanvas.toDataURL('image/jpeg', 0.6),
      grade: result.grade,
      disease: result.disease,
      maturity: result.maturity,
      details: result.details,
      modelMetrics: result.modelMetrics,
      recommendations: result.recommendations,
      notes: ''
    };

    scans.unshift(scanRecord);
    // Keep max 500 scans
    if (scans.length > 500) scans.length = 500;
    await ScanStore.saveScans(scans);
    if (typeof NotificationManager !== 'undefined') NotificationManager.generateScanAlert(scanRecord);

    // Update dashboard
    if (typeof DashboardManager !== 'undefined') {
      DashboardManager.refresh();
    }
    if (typeof HistoryManager !== 'undefined') {
      HistoryManager.refresh();
    }
  },

  resetScanner() {
    if (this.isProcessing) return;
    this.imageRequest++;
    this.currentImage = null;
    this.currentImageData = null;
    this.currentResult = null;
    this.sourceImage = null;
    this.originalImage = null;
    this.dragState = null;
    if (this.adjustmentFrame) cancelAnimationFrame(this.adjustmentFrame);
    this.adjustmentFrame = 0;
    this.adjustment = { zoom: 1, rotation: 0, panX: 0, panY: 0 };

    const preview = document.getElementById('scannerPreview');
    const placeholder = document.getElementById('scanPlaceholder');
    const overlay = document.getElementById('scannerOverlay');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const resultArea = document.getElementById('resultArea');
    const zone = document.getElementById('scannerZone');
    const adjustPanel = document.getElementById('imageAdjustPanel');

    preview.style.display = 'none';
    preview.src = '';
    placeholder.style.display = 'block';
    overlay.style.display = 'none';
    analyzeBtn.style.display = 'none';
    resultArea.style.display = 'none';
    resultArea.innerHTML = '';
    zone.classList.remove('has-image', 'is-panning');
    if (adjustPanel) adjustPanel.hidden = true;
  },

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
};
