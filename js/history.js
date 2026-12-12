/* =============================================
   PitayaGrade - History Module
   Scan records, filtering, search, detail view
   ============================================= */

const HistoryManager = {
  currentFilter: 'all',
  searchQuery: '',

  // Escape a presentation copy; keep raw records available for editing/export.
  _forDisplay(scan) {
    const escapeValues = value => {
      if (typeof value === 'string') return ScanStore.escape(value);
      if (Array.isArray(value)) return value.map(escapeValues);
      if (value && typeof value === 'object') return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, escapeValues(item)]));
      return value;
    };
    const display = escapeValues(scan);
    display.notes = scan.notes; // Escaped at the textarea boundary below.
    display.grade.class = { 'Grade A': 'grade-a', 'Grade B': 'grade-b', 'Grade C': 'grade-c', Reject: 'grade-reject' }[scan.grade.label];
    display.recommendations = scan.recommendations?.map(recommendation => ({
      text: ScanStore.escape(recommendation.text),
      type: ['green', 'yellow', 'red'].includes(recommendation.type) ? recommendation.type : 'yellow',
      icon: recommendation.type === 'green' ? '✓' : '!'
    }));
    return display;
  },

  init() {
    this.bindEvents();
    this.refresh();
  },

  bindEvents() {
    // Filter chips
    const filterBar = document.getElementById('historyFilters');
    if (filterBar) {
      filterBar.addEventListener('click', (e) => {
        const chip = e.target.closest('.filter-chip');
        if (!chip) return;
        filterBar.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.currentFilter = chip.dataset.filter;
        this.refresh();
      });
    }

    // Search
    const searchInput = document.getElementById('historySearch');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = e.target.value.toLowerCase();
        this.refresh();
      });
    }
  },

  refresh() {
    const scans = this._getFilteredScans();
    this._renderList(scans);
  },

  _getFilteredScans() {
    let scans = ScanStore.getScans();

    // Apply filter
    switch (this.currentFilter) {
      case 'grade-a':
        scans = scans.filter(s => s.grade.label === 'Grade A');
        break;
      case 'grade-b':
        scans = scans.filter(s => s.grade.label === 'Grade B');
        break;
      case 'grade-c':
        scans = scans.filter(s => s.grade.label === 'Grade C');
        break;
      case 'reject':
        scans = scans.filter(s => s.grade.label === 'Reject');
        break;
      case 'diseased':
        scans = scans.filter(s => !s.disease.isHealthy);
        break;
    }

    // Apply search
    if (this.searchQuery) {
      scans = scans.filter(s => {
        const searchable = `${s.grade.label} ${s.disease.name} ${s.notes || ''} ${s.details.surfaceCondition}`.toLowerCase();
        return searchable.includes(this.searchQuery);
      });
    }

    return scans;
  },

  _renderList(scans) {
    const container = document.getElementById('historyList');
    if (!container) return;

    if (scans.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">
            <svg class="icon-svg" viewBox="0 0 24 24"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>
          </div>
          <div class="empty-state-title">${this.currentFilter !== 'all' || this.searchQuery ? 'No matching records' : 'No records yet'}</div>
          <div class="empty-state-text">${this.currentFilter !== 'all' || this.searchQuery ? 'Try adjusting your filters or search.' : 'Scanned dragon fruit assessments will appear here.'}</div>
        </div>
      `;
      return;
    }

    // Group by date
    const grouped = {};
    scans.forEach(s => {
      const dateKey = new Date(s.timestamp).toLocaleDateString('en-PH', { 
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' 
      });
      if (!grouped[dateKey]) grouped[dateKey] = [];
      grouped[dateKey].push(s);
    });

    let html = '';
    Object.entries(grouped).forEach(([date, items]) => {
      html += `<div style="font-size:12px;font-weight:600;color:var(--text-tertiary);padding:12px 0 8px;text-transform:uppercase;letter-spacing:0.5px">${date}</div>`;
      items.forEach(record => {
        const s = this._forDisplay(record);
        const time = new Date(s.timestamp).toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
        html += `
          <div class="scan-item" onclick="HistoryManager.showDetail('${s.id}')">
            <img class="scan-thumb" src="${s.thumbnail}" alt="Scan">
            <div class="scan-info">
              <div class="scan-info-title"><span>${s.grade.label}</span>${!s.disease.isHealthy ? ' - <span>' + s.disease.name + '</span>' : ''}</div>
              <div class="scan-info-meta">
                <span>${time}</span>
                <span>|</span>
                <span>${s.details.size}</span>
              </div>
            </div>
            <div class="scan-grade">
              <span class="grade-badge ${s.grade.class}">${s.grade.label.replace('Grade ', '')}</span>
            </div>
          </div>
        `;
      });
    });

    container.innerHTML = html;
  },

  showDetail(id) {
    const scans = ScanStore.getScans();
    const record = scans.find(s => String(s.id) === String(id));
    if (!record) return;
    const scan = this._forDisplay(record);

    const modal = document.getElementById('detailModal');
    const backdrop = document.getElementById('modalBackdrop');
    const body = document.getElementById('modalBody');
    const title = document.getElementById('modalTitle');

    title.textContent = `${scan.grade.label} Assessment`;

    const date = new Date(scan.timestamp);
    const dateStr = date.toLocaleDateString('en-PH', { 
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });

    const confClass = scan.grade.confidence > 0.85 ? 'high' : scan.grade.confidence > 0.7 ? 'medium' : 'low';
    const review = record.review || {
      verdict: 'unsure', actualObject: 'unsure', actualGrade: 'Unsure', reviewer: '', notes: ''
    };
    const selected = (actual, expected) => actual === expected ? ' selected' : '';

    body.innerHTML = `
      <div style="text-align:center;margin-bottom:16px">
        <img src="${scan.thumbnail}" style="width:120px;height:120px;border-radius:16px;object-fit:cover;margin:0 auto 12px;display:block;border:2px solid var(--border-light)">
        <div class="grade-badge grade-badge-lg ${scan.grade.class}">${scan.grade.label}</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-top:8px">${(scan.grade.confidence * 100).toFixed(1)}% confidence</div>
        <div class="confidence-bar" style="max-width:200px;margin:6px auto 0">
          <div class="confidence-fill ${confClass}" style="width:${(scan.grade.confidence * 100)}%"></div>
        </div>
      </div>

      <div style="font-size:11px;color:var(--text-tertiary);text-align:center;margin-bottom:16px">${dateStr}</div>

      <!-- Maturity Status (New Feature) -->
      ${scan.maturity ? `
      <div class="disease-status ${scan.maturity.isHarvestable ? 'healthy' : 'warning'}" style="margin-bottom:8px">
        <span>
          ${scan.maturity.isHarvestable 
            ? '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="m9 11 3 3 3-3"/></svg>' 
            : '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M12 2v8"/><path d="m4.93 4.93 1.41 1.41"/><path d="M2 12h8"/><path d="m13 22 3-3h6l-3-3 3-3h-6l-3-3"/></svg>'}
        </span>
        <span style="flex:1">${scan.maturity.status} Stage</span>
        <span style="font-weight:700">${scan.maturity.value}% Maturity</span>
      </div>
      ` : ''}

      <div class="disease-status ${scan.disease.isHealthy ? 'healthy' : scan.disease.confidence > 0.8 ? 'critical' : 'warning'}" style="margin-bottom:16px">
        <span>
          ${scan.disease.isHealthy 
            ? '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>' 
            : '<svg class="icon-svg" style="width:16px;height:16px" viewBox="0 0 24 24"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>'}
        </span>
        <span style="flex:1">${scan.disease.name}</span>
        <span style="font-weight:700">${(scan.disease.confidence * 100).toFixed(1)}%</span>
      </div>

      ${scan.disease.symptoms && scan.disease.symptoms.length > 0 ? `
      <div class="result-section" style="margin-bottom:16px">
        <div class="result-section-title">Signs to Inspect</div>
        <div class="symptoms-list">
          ${scan.disease.symptoms.map(s => `
            <div class="symptom-item ${scan.disease.isHealthy ? 'healthy' : 'alert'}">
              <span class="symptom-dot ${scan.disease.isHealthy ? 'green' : 'red'}"></span>
              <span>${s}</span>
            </div>
          `).join('')}
        </div>
      </div>
      ` : ''}

      <div class="result-section">
        <div class="result-section-title">Details</div>
        <div class="result-detail-row">
          <span class="result-detail-label">
            <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M18 6h-12"/></svg>
            Size
          </span>
          <span class="result-detail-value">${scan.details.size}</span>
        </div>
        ${scan.details.colorDescriptor ? `
        <div class="result-detail-row">
          <span class="result-detail-label">
            <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><circle cx="13.5" cy="6.5" r="0.5"/><circle cx="17.5" cy="10.5" r="0.5"/><circle cx="8.5" cy="7.5" r="0.5"/><circle cx="6.5" cy="12.5" r="0.5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
            Color
          </span>
          <span class="result-detail-value">${scan.details.colorDescriptor}</span>
        </div>
        ` : ''}
        <div class="result-detail-row">
          <span class="result-detail-label">
            <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            Color Uniformity
          </span>
          <span class="result-detail-value">${scan.details.colorUniformity}</span>
        </div>
        <div class="result-detail-row">
          <span class="result-detail-label">
            <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
            Surface
          </span>
          <span class="result-detail-value">${scan.details.surfaceCondition}</span>
        </div>
        ${scan.details.modelUsed ? `
        <div class="result-detail-row">
          <span class="result-detail-label">
            <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px" viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
            Model
          </span>
          <span class="result-detail-value">${scan.details.modelUsed}</span>
        </div>
        ` : ''}
      </div>

      ${scan.modelMetrics?.validated === true ? `
      <div class="result-section" style="margin-top:16px">
        <div class="result-section-title">Model Performance</div>
        <div class="metrics-card">
          <div class="metrics-subtitle">Grade: ${scan.grade.label}</div>
          <div class="metrics-grid">
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.grade.accuracy}%</div>
              <div class="metric-label">Accuracy</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.grade.precision}%</div>
              <div class="metric-label">Precision</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.grade.recall}%</div>
              <div class="metric-label">Recall</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.grade.f1Score}%</div>
              <div class="metric-label">F1-Score</div>
            </div>
          </div>
        </div>
        <div class="metrics-card" style="margin-top:8px">
          <div class="metrics-subtitle">Disease: ${scan.disease.name}</div>
          <div class="metrics-grid">
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.disease.accuracy}%</div>
              <div class="metric-label">Accuracy</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.disease.precision}%</div>
              <div class="metric-label">Precision</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.disease.recall}%</div>
              <div class="metric-label">Recall</div>
            </div>
            <div class="metric-item">
              <div class="metric-value">${scan.modelMetrics.disease.f1Score}%</div>
              <div class="metric-label">F1-Score</div>
            </div>
          </div>
        </div>
      </div>
      ` : ''}

      ${scan.recommendations ? `
        <div class="result-section" style="margin-top:16px">
          <div class="result-section-title">Recommendations</div>
          ${scan.recommendations.map(r => `
            <div class="recommendation-card ${r.type}">
              <span class="recommendation-icon">${r.icon}</span>
              <span class="recommendation-text">${r.text}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="result-section" style="margin-top:16px">
        <div class="result-section-title">Human Field Validation</div>
        <p style="font-size:12px;color:var(--text-secondary);margin:0 0 10px">
          Enter a real observer's assessment. This feedback supports field testing but is not automatically expert ground truth.
        </p>
        <label for="reviewVerdict" style="font-size:12px;color:var(--text-secondary)">Prediction verdict</label>
        <select id="reviewVerdict" class="search-input" style="width:100%;margin:4px 0 8px">
          <option value="correct"${selected(review.verdict, 'correct')}>Correct</option>
          <option value="incorrect"${selected(review.verdict, 'incorrect')}>Incorrect</option>
          <option value="unsure"${selected(review.verdict, 'unsure')}>Unsure</option>
        </select>
        <label for="reviewObject" style="font-size:12px;color:var(--text-secondary)">Actual object</label>
        <select id="reviewObject" class="search-input" style="width:100%;margin:4px 0 8px">
          <option value="dragon-fruit"${selected(review.actualObject, 'dragon-fruit')}>Dragon fruit</option>
          <option value="not-dragon-fruit"${selected(review.actualObject, 'not-dragon-fruit')}>Not a dragon fruit</option>
          <option value="unsure"${selected(review.actualObject, 'unsure')}>Unsure</option>
        </select>
        <label for="reviewGrade" style="font-size:12px;color:var(--text-secondary)">Observed grade</label>
        <select id="reviewGrade" class="search-input" style="width:100%;margin:4px 0 8px">
          ${['Grade A', 'Grade B', 'Grade C', 'Reject', 'Not Applicable', 'Unsure'].map(value =>
            `<option value="${value}"${selected(review.actualGrade, value)}>${value}</option>`).join('')}
        </select>
        <label for="reviewerName" style="font-size:12px;color:var(--text-secondary)">Reviewer</label>
        <input id="reviewerName" class="search-input" maxlength="100" value="${ScanStore.escape(review.reviewer)}" style="width:100%;margin:4px 0 8px" placeholder="Name or approved reviewer code">
        <label for="reviewNotes" style="font-size:12px;color:var(--text-secondary)">Validation notes</label>
        <textarea id="reviewNotes" class="search-input" rows="2" maxlength="500" style="width:100%;margin-top:4px">${ScanStore.escape(review.notes)}</textarea>
        ${record.review ? `<div style="font-size:11px;color:var(--text-tertiary);margin-top:6px">Last saved: ${new Date(record.review.reviewedAt).toLocaleString('en-PH')}</div>` : ''}
        <button class="btn btn-secondary btn-full" id="saveReviewBtn" style="margin-top:8px">Save Human Validation</button>
      </div>

      <div class="result-section" style="margin-top:16px">
        <label class="result-section-title" for="scanNotes">Notes</label>
        <textarea id="scanNotes" class="search-input" rows="3" maxlength="2000" style="width:100%;padding:12px">${ScanStore.escape(scan.notes)}</textarea>
        <button class="btn btn-primary btn-full" id="saveNotesBtn" style="margin-top:8px">Save Notes</button>
      </div>
      <button class="btn btn-outline btn-full" style="margin-top:16px;color:var(--color-error);border-color:var(--color-error)" onclick="HistoryManager.deleteScan('${scan.id}')">
        <svg class="icon-svg" style="width:14px;height:14px;margin-right:6px;color:var(--color-error)" viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
        Delete This Record
      </button>
    `;

    modal.classList.add('open');
    backdrop.classList.add('open');
    document.getElementById('saveNotesBtn').addEventListener('click', async () => {
      try {
        await ScanStore.updateNotes(id, document.getElementById('scanNotes').value);
        ToastManager.show('Notes saved', 'success');
      } catch (error) { ToastManager.show(error.message, 'error'); }
    });
    document.getElementById('reviewObject').addEventListener('change', event => {
      if (event.target.value === 'not-dragon-fruit') document.getElementById('reviewGrade').value = 'Not Applicable';
    });
    document.getElementById('saveReviewBtn').addEventListener('click', async () => {
      try {
        await ScanStore.updateReview(id, {
          verdict: document.getElementById('reviewVerdict').value,
          actualObject: document.getElementById('reviewObject').value,
          actualGrade: document.getElementById('reviewGrade').value,
          reviewer: document.getElementById('reviewerName').value,
          notes: document.getElementById('reviewNotes').value
        });
        ToastManager.show('Human validation saved', 'success');
        this.showDetail(id);
      } catch (error) { ToastManager.show(error.message, 'error'); }
    });
  },

  async deleteScan(id) {
    const message = 'Delete this scan record, including the synced copy if connected?';
    if (!(typeof LanguageManager !== 'undefined' ? LanguageManager.confirm(message) : confirm(message))) return;
    
    try {
    let scans = ScanStore.getScans(true);
    scans = scans.filter(s => String(s.id) !== String(id));
    await ScanStore.saveScans(scans);
    if (typeof CloudSync !== 'undefined') CloudSync.deleted(id);
    } catch (error) {
      ToastManager.show('Unable to delete record. ' + error.message, 'error');
      return;
    }

    // Close modal
    document.getElementById('detailModal').classList.remove('open');
    document.getElementById('modalBackdrop').classList.remove('open');

    this.refresh();
    DashboardManager.refresh();
    ToastManager.show('Record deleted', 'info');
  }
};
