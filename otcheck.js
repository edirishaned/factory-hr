/* PulseTime OT Decimal Checker (otcheck.js)
   - Runs ONLY when "5. Settings -> OT ගණන් Check" tab is active (0ms impact on other tabs).
   - Finds broken OT (.25 / .50 / .75), whole (.00), or 0.00h OT across OT Days / Normal Days / All. */
(function () {
  let otcMode = 'broken';

  function ensureOtCheckUI() {
    const subTabs = document.querySelector('#tab-settings .subtabs');
    if (subTabs && !document.getElementById('subtabBtnOtCheck')) {
      subTabs.insertAdjacentHTML('beforeend',
        '<button type="button" id="subtabBtnOtCheck" class="subtab" onclick="switchSubTab(\'otcheck\', this)">⚡ OT ගණන් Check</button>'
      );
    }

    const settingsCard = document.querySelector('#tab-settings .card');
    if (settingsCard && !document.getElementById('sub-otcheck')) {
      settingsCard.insertAdjacentHTML('beforeend', `
        <div id="sub-otcheck" class="subpanel">
          <div class="flex-between" style="margin-bottom:12px;">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="subtab active" id="otcMode-broken" onclick="setOtCheckMode('broken')">⚠️ කැඩිච්ච ගණන් (.25/.50/.75) (<span id="otcBrokenCnt">0</span>)</button>
              <button type="button" class="subtab" id="otcMode-whole" onclick="setOtCheckMode('whole')">✅ පූර්ණ ගණන් (.00) (<span id="otcWholeCnt">0</span>)</button>
              <button type="button" class="subtab" id="otcMode-zero" onclick="setOtCheckMode('zero')">⭕ 0.00h OT (<span id="otcZeroCnt">0</span>)</button>
            </div>
            <button type="button" class="btn btn-emerald btn-sm" onclick="exportOtCheckExcel()">📥 Excel Download</button>
          </div>

          <div class="form-row" style="margin-bottom:12px;">
            <select id="otcDayFilter" onchange="renderOtCheck()">
              <option value="ot">⚡ OT Days පමණක් (සෙන/ඉරි/පෝය)</option>
              <option value="normal">💼 Normal Work Days පමණක්</option>
              <option value="both">📋 සියලුම දවස් (OT + Normal)</option>
            </select>
            <select id="otcChkFilter" onchange="renderOtCheck()">
              <option value="all">සියලුම අය (Checked + Pending)</option>
              <option value="checked">✅ Checked අය පමණක්</option>
              <option value="pending">⏳ Pending අය පමණක්</option>
            </select>
            <input type="text" id="otcSearch" placeholder="🔍 No. / Name..." oninput="renderOtCheck()" />
            <select id="otcSecFilter" onchange="renderOtCheck()"><option value="">All Sections</option></select>
            <select id="otcShiftFilter" onchange="renderOtCheck()"><option value="">All Shifts</option></select>
          </div>

          <div id="otcLimitNote" class="hint" style="margin-bottom:8px; display:none;"></div>

          <div class="scroll-y-box" style="max-height:480px; overflow-x:auto;">
            <table class="std-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Name / Section</th>
                  <th>Date</th>
                  <th>Day Type</th>
                  <th>Shift</th>
                  <th>In → Out</th>
                  <th class="num">OT Hours</th>
                  <th style="text-align:right;"></th>
                </tr>
              </thead>
              <tbody id="otcTableBody"></tbody>
            </table>
          </div>
        </div>
      `);
    }
  }

  function fillOtcDropdowns() {
    const secSel = document.getElementById('otcSecFilter');
    if (secSel) {
      const curSec = secSel.value, secs = getSections();
      secSel.innerHTML = '<option value="">All Sections</option>' + secs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
      if (secs.includes(curSec)) secSel.value = curSec;
    }
    const shSel = document.getElementById('otcShiftFilter');
    if (shSel) {
      const curSh = shSel.value;
      shSel.innerHTML = '<option value="">All Shifts</option><option value="__none__">Unassigned</option>' +
        state.shifts.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      if (curSh) shSel.value = curSh;
    }
  }

  function collectOtCheckRows() {
    const dayMode = (document.getElementById('otcDayFilter') && document.getElementById('otcDayFilter').value) || 'ot';
    const chkMode = (document.getElementById('otcChkFilter') && document.getElementById('otcChkFilter').value) || 'all';
    const q = ((document.getElementById('otcSearch') && document.getElementById('otcSearch').value) || '').trim().toLowerCase();
    const sec = (document.getElementById('otcSecFilter') && document.getElementById('otcSecFilter').value) || '';
    const sh = (document.getElementById('otcShiftFilter') && document.getElementById('otcShiftFilter').value) || '';
    const dates = getDateRange(state.config.startDate, state.config.endDate);

    const broken = [], whole = [], zero = [];

    for (const id of getSortedIds()) {
      const e = state.employees[id];
      const isChk = !!e.checked;
      if (chkMode === 'checked' && !isChk) continue;
      if (chkMode === 'pending' && isChk) continue;
      if (sec && e.section !== sec) continue;
      if (sh === '__none__' && getExistingShift(e.defaultShiftId)) continue;
      if (sh && sh !== '__none__' && e.defaultShiftId !== sh) continue;
      if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) continue;

      for (const d of dates) {
        const r = computeDayRecord(id, d);
        if (!['PR', 'SL', 'HD'].includes(r.effectiveCode)) continue;
        if (!r.effInStr || !r.effOutStr) continue;

        const isOtDay = (r.dayType === 'OT');
        if (dayMode === 'ot' && !isOtDay) continue;
        if (dayMode === 'normal' && isOtDay) continue;

        const otVal = isOtDay ? r.otDayHrs : round2(r.preOT + r.postOT);
        const cents = Math.round(otVal * 100);
        const item = { id, emp: e, r, otVal };

        if (cents === 0) zero.push(item);
        else if (cents % 100 !== 0) broken.push(item);
        else whole.push(item);
      }
    }
    return { broken, whole, zero };
  }

  window.setOtCheckMode = function (mode) {
    otcMode = mode;
    ['broken', 'whole', 'zero'].forEach(m => {
      const b = document.getElementById('otcMode-' + m);
      if (b) b.classList.toggle('active', m === mode);
    });
    renderOtCheck();
  };

  window.renderOtCheck = function () {
    ensureOtCheckUI();
    const tabSet = document.getElementById('tab-settings');
    const sub = document.getElementById('sub-otcheck');
    if (!tabSet || !tabSet.classList.contains('active') || !sub || !sub.classList.contains('active')) return;

    fillOtcDropdowns();
    const { broken, whole, zero } = collectOtCheckRows();

    const bEl = document.getElementById('otcBrokenCnt');
    const wEl = document.getElementById('otcWholeCnt');
    const zEl = document.getElementById('otcZeroCnt');
    if (bEl) bEl.textContent = broken.length;
    if (wEl) wEl.textContent = whole.length;
    if (zEl) zEl.textContent = zero.length;

    const list = otcMode === 'broken' ? broken : (otcMode === 'whole' ? whole : zero);
    const noteEl = document.getElementById('otcLimitNote');
    const MAX_SHOW = 500;
    const shown = list.slice(0, MAX_SHOW);
    if (noteEl) {
      if (list.length > MAX_SHOW) {
        noteEl.style.display = 'block';
        noteEl.textContent = `ℹ️ මුළු පේළි ${list.length}න් පළමු ${MAX_SHOW} පෙන්වයි. අවශ්‍ය නම් Search/Filter කරන්න හෝ Excel Download කරන්න.`;
      } else {
        noteEl.style.display = 'none';
      }
    }

    const tb = document.getElementById('otcTableBody');
    if (!tb) return;
    if (!shown.length) {
      const msg = otcMode === 'broken'
        ? '🎉 කැඩිච්ච OT ගණන් (.25 / .50 / .75) කිසිවක් හමු නොවීය!'
        : 'දත්ත හමු නොවීය.';
      tb.innerHTML = `<tr><td colspan="8" class="hint" style="text-align:center; padding:24px;">${msg}</td></tr>`;
      return;
    }

    tb.innerHTML = shown.map(({ id, emp, r, otVal }) => {
      const dt = DAY_TYPES[r.dayType] || DAY_TYPES.WORK;
      const shCol = SHIFT_COLOR_BADGE[r.shift.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo;
      const chkIco = emp.checked ? '<span title="Checked">✅</span>' : '<span title="Pending">⏳</span>';
      const otPill = otcMode === 'broken'
        ? `<span class="ot-pill" style="background:#fee2e2; color:#991b1b;">⚠ ${otVal.toFixed(2)}h</span>`
        : (otcMode === 'whole'
          ? `<span class="ot-pill ot-wknd">★ ${otVal.toFixed(2)}h</span>`
          : `<span class="pill-btn c-OFF">0.00h</span>`);

      return `<tr style="cursor:pointer;" onclick="openProfileAtDate('${escAttr(id)}','${r.dateStr}')">
        <td><b style="color:var(--primary);">#${esc(id)}</b> ${chkIco}</td>
        <td>${esc(emp.name || '-')} <span class="hint" style="display:inline;">(${esc(emp.section)})</span></td>
        <td style="white-space:nowrap;"><b>${r.shortDate}</b> <span class="hint" style="display:inline;">${r.dayName}</span></td>
        <td><span class="pill-btn ${dt.cls}">${dt.ico} ${dt.label}</span></td>
        <td><span class="pill-btn" style="background:${shCol};">${esc(r.shift.name)}</span></td>
        <td style="font-family:monospace; font-weight:700;">${r.effInStr} → ${r.effOutStr}</td>
        <td class="num">${otPill}</td>
        <td style="text-align:right;"><button type="button" class="btn btn-sm btn-soft" onclick="event.stopPropagation(); openProfileAtDate('${escAttr(id)}','${r.dateStr}')">එම දවසට →</button></td>
      </tr>`;
    }).join('');
  };

  window.exportOtCheckExcel = function () {
    const { broken, whole, zero } = collectOtCheckRows();
    const list = otcMode === 'broken' ? broken : (otcMode === 'whole' ? whole : zero);
    if (!list.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }
    const rows = [['Status', 'No.', 'Name', 'Section', 'Date', 'Day', 'Day Type', 'Shift', 'In Time', 'Out Time', 'OT Hours']];
    for (const { id, emp, r, otVal } of list) {
      rows.push([
        emp.checked ? 'Checked' : 'Pending',
        id, emp.name || '', emp.section || 'General',
        r.dateStr, r.dayName, r.dayType, r.shift.name, r.effInStr, r.effOutStr, otVal
      ]);
    }
    const label = otcMode === 'broken' ? 'Broken_OT' : (otcMode === 'whole' ? 'Whole_00_OT' : 'Zero_OT');
    writeMultiSheetExcel([{ name: label, rows }], `${label}_${state.config.startDate}_to_${state.config.endDate}`);
  };

  const origSwitchTab = window.switchTab;
  window.switchTab = function (name, btn) {
    origSwitchTab(name, btn);
    if (name === 'settings') renderOtCheck();
  };

  const origSwitchSubTab = window.switchSubTab;
  window.switchSubTab = function (name, btn) {
    ensureOtCheckUI();
    origSwitchSubTab(name, btn);
    if (name === 'otcheck') renderOtCheck();
  };

  const origRefreshAll = window.refreshAll;
  window.refreshAll = function () {
    ensureOtCheckUI();
    origRefreshAll();
    renderOtCheck();
  };

  ensureOtCheckUI();
})();
