/* PulseTime OT Decimal Checker - Grouped by Employee + OT OK Highlight + 07:20 Filter (otcheck.js) */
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
              <button type="button" class="subtab" id="otcMode-all" onclick="setOtCheckMode('all')">📋 සියලුම OT (<span id="otcAllCnt">0</span>)</button>
            </div>
            <button type="button" class="btn btn-emerald btn-sm" onclick="exportOtCheckExcel()">📥 Excel Download</button>
          </div>

          <div class="form-row" style="margin-bottom:12px;">
            <select id="otcDayFilter" onchange="renderOtCheck()">
              <option value="ot">⚡ OT Days පමණක් (සෙන/ඉරි/පෝය)</option>
              <option value="normal">💼 Normal Work Days පමණක්</option>
              <option value="both">📋 සියලුම දවස් (OT + Normal)</option>
            </select>
            <select id="otcInFilter" onchange="renderOtCheck()">
              <option value="all">In Time: සියලුම</option>
              <option value="after720">⏰ 07:20 පැනලා ආපු (> 07:20)</option>
              <option value="before720">🌅 07:20 හෝ ඊට කලින් (≤ 07:20)</option>
            </select>
            <select id="otcOtChkFilter" onchange="renderOtCheck()">
              <option value="all">OT Check: සියලුම (Highlight + නැති)</option>
              <option value="pending">⏳ Highlight නොකළ අය පමණක්</option>
              <option value="ok">💚 Highlight කළ (OK) අය පමණක්</option>
            </select>
            <select id="otcChkFilter" onchange="renderOtCheck()">
              <option value="all">Profile Check: සියලුම අය</option>
              <option value="checked">✅ Profile Checked පමණක්</option>
              <option value="pending">⏳ Profile Pending පමණක්</option>
            </select>
            <input type="text" id="otcSearch" placeholder="🔍 No. / Name..." oninput="renderOtCheck()" style="width:140px;" />
            <select id="otcSecFilter" onchange="renderOtCheck()"><option value="">All Sections</option></select>
            <select id="otcShiftFilter" onchange="renderOtCheck()"><option value="">All Shifts</option></select>
          </div>

          <div id="otcLimitNote" class="hint" style="margin-bottom:8px; display:none;"></div>

          <div class="scroll-y-box" style="max-height:500px; overflow-x:auto;">
            <table class="std-table">
              <thead>
                <tr>
                  <th style="width:36px; text-align:center;" title="OT Check OK Highlight">✓</th>
                  <th style="width:160px;">No. / Name</th>
                  <th style="width:165px;">Shift</th>
                  <th>අදාළ දවස් සහ OT (Click කර Profile යන්න)</th>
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
    const inMode = (document.getElementById('otcInFilter') && document.getElementById('otcInFilter').value) || 'all';
    const otChkMode = (document.getElementById('otcOtChkFilter') && document.getElementById('otcOtChkFilter').value) || 'all';
    const chkMode = (document.getElementById('otcChkFilter') && document.getElementById('otcChkFilter').value) || 'all';
    const q = ((document.getElementById('otcSearch') && document.getElementById('otcSearch').value) || '').trim().toLowerCase();
    const sec = (document.getElementById('otcSecFilter') && document.getElementById('otcSecFilter').value) || '';
    const sh = (document.getElementById('otcShiftFilter') && document.getElementById('otcShiftFilter').value) || '';
    const dates = getDateRange(state.config.startDate, state.config.endDate);

    const broken = [], whole = [], zero = [], all = [];

    for (const id of getSortedIds()) {
      const e = state.employees[id];
      const isChk = !!e.checked;
      const isOtOk = !!e.otChecked;
      if (chkMode === 'checked' && !isChk) continue;
      if (chkMode === 'pending' && isChk) continue;
      if (otChkMode === 'ok' && !isOtOk) continue;
      if (otChkMode === 'pending' && isOtOk) continue;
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

        const inMin = hhmmToMin(r.effInStr);
        if (inMode === 'after720' && inMin <= 440) continue;
        if (inMode === 'before720' && inMin > 440) continue;

        const otVal = isOtDay ? r.otDayHrs : round2(r.preOT + r.postOT);
        const cents = Math.round(otVal * 100);
        const kind = cents === 0 ? 'zero' : (cents % 100 !== 0 ? 'broken' : 'whole');
        const item = { id, emp: e, r, otVal, kind };

        all.push(item);
        if (kind === 'zero') zero.push(item);
        else if (kind === 'broken') broken.push(item);
        else whole.push(item);
      }
    }
    return { broken, whole, zero, all };
  }

  function groupByEmp(items) {
    const map = new Map();
    for (const it of items) {
      if (!map.has(it.id)) map.set(it.id, { id: it.id, emp: it.emp, items: [] });
      map.get(it.id).items.push(it);
    }
    return Array.from(map.values());
  }

  window.setOtCheckMode = function (mode) {
    otcMode = mode;
    ['broken', 'whole', 'zero', 'all'].forEach(m => {
      const b = document.getElementById('otcMode-' + m);
      if (b) b.classList.toggle('active', m === mode);
    });
    renderOtCheck();
  };

  window.toggleOtChecked = function (id, isChecked, chkEl) {
    if (!state.employees[id]) return;
    if (isChecked) state.employees[id].otChecked = true;
    else delete state.employees[id].otChecked;
    saveState();
    cloudSyncEmployee(id);

    const otChkMode = (document.getElementById('otcOtChkFilter') && document.getElementById('otcOtChkFilter').value) || 'all';
    const tr = chkEl && chkEl.closest('tr');
    if (tr) {
      if (otChkMode !== 'all') {
        tr.remove();
        const tb = document.getElementById('otcTableBody');
        if (tb && !tb.children.length) renderOtCheck();
      } else {
        tr.style.background = isChecked ? '#dcfce7' : '';
        const td0 = tr.querySelector('td');
        if (td0) td0.style.borderLeft = isChecked ? '4px solid #16a34a' : '';
        const okBadge = tr.querySelector('.otc-ok-badge');
        if (okBadge) okBadge.style.display = isChecked ? 'inline-block' : 'none';
      }
    }
    showToast(isChecked ? `💚 #${id} OT Check Highlight කළා!` : `⏳ #${id} Highlight ඉවත් කළා.`);
  };

  window.renderOtCheck = function () {
    ensureOtCheckUI();
    const tabSet = document.getElementById('tab-settings');
    const sub = document.getElementById('sub-otcheck');
    if (!tabSet || !tabSet.classList.contains('active') || !sub || !sub.classList.contains('active')) return;

    fillOtcDropdowns();
    const { broken, whole, zero, all } = collectOtCheckRows();

    const gBroken = groupByEmp(broken);
    const gWhole = groupByEmp(whole);
    const gZero = groupByEmp(zero);
    const gAll = groupByEmp(all);

    const bEl = document.getElementById('otcBrokenCnt');
    const wEl = document.getElementById('otcWholeCnt');
    const zEl = document.getElementById('otcZeroCnt');
    const aEl = document.getElementById('otcAllCnt');
    if (bEl) bEl.textContent = `${gBroken.length} / ${broken.length}d`;
    if (wEl) wEl.textContent = `${gWhole.length} / ${whole.length}d`;
    if (zEl) zEl.textContent = `${gZero.length} / ${zero.length}d`;
    if (aEl) aEl.textContent = `${gAll.length} / ${all.length}d`;

    const groups = otcMode === 'broken' ? gBroken : (otcMode === 'whole' ? gWhole : (otcMode === 'zero' ? gZero : gAll));
    const noteEl = document.getElementById('otcLimitNote');
    const MAX_EMP = 300;
    const shown = groups.slice(0, MAX_EMP);
    if (noteEl) {
      if (groups.length > MAX_EMP) {
        noteEl.style.display = 'block';
        noteEl.textContent = `ℹ️ මුළු සේවකයින් ${groups.length}න් පළමු ${MAX_EMP} පෙන්වයි. Search/Filter කරන්න හෝ Excel Download කරන්න.`;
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
      tb.innerHTML = `<tr><td colspan="4" class="hint" style="text-align:center; padding:24px;">${msg}</td></tr>`;
      return;
    }

    tb.innerHTML = shown.map(({ id, emp, items }) => {
      const isOk = !!emp.otChecked;
      const shObj = getExistingShift(emp.defaultShiftId);
      const shBadge = shObj
        ? `<span class="pill-btn" style="background:${SHIFT_COLOR_BADGE[shObj.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo};">${esc(shObj.name)}</span>`
        : '<span class="pill-btn c-OFF">Unassigned</span>';
      const chkIco = emp.checked ? '<span title="Profile Checked">✅</span>' : '';

      const chipsHtml = items.map(({ r, otVal, kind }) => {
        const dtTag = r.dayType === 'OT' ? '⚡' : '💼';
        let chipStyle = 'background:#f1f5f9; border:1px solid #cbd5e1; color:#334155;';
        if (kind === 'broken') chipStyle = 'background:#fff1f2; border:1px solid #fda4af; color:#9f1239;';
        else if (kind === 'whole') chipStyle = 'background:#f3e8ff; border:1px solid #d8b4fe; color:#581c87;';
        return `<button type="button" onclick="openProfileAtDate('${escAttr(id)}','${r.dateStr}')"
          style="${chipStyle} padding:4px 9px; border-radius:8px; font-size:12px; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px; font-family:inherit;"
          title="Click කර ${r.dateStr} දවසට යන්න">
          <span>${dtTag} <b>${r.shortDate}</b> ${r.dayName}</span>
          <span style="font-family:monospace; opacity:0.85;">${r.effInStr}→${r.effOutStr}</span>
          <span style="font-weight:800;">${otVal.toFixed(2)}h</span>
        </button>`;
      }).join('');

      return `<tr style="${isOk ? 'background:#dcfce7;' : ''}">
        <td style="text-align:center; vertical-align:top; padding-top:11px; ${isOk ? 'border-left:4px solid #16a34a;' : ''}">
          <input type="checkbox" ${isOk ? 'checked' : ''} style="width:18px; height:18px; cursor:pointer;" onchange="toggleOtChecked('${escAttr(id)}', this.checked, this)" />
        </td>
        <td style="vertical-align:top;">
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
            <a href="#" onclick="openProfileAtDate('${escAttr(id)}','${items[0].r.dateStr}'); return false;" style="font-weight:800; color:var(--primary); text-decoration:none;">#${esc(id)}</a>
            ${chkIco}
            <span class="otc-ok-badge" style="display:${isOk ? 'inline-block' : 'none'}; background:#16a34a; color:#fff; font-size:10px; font-weight:800; padding:1px 6px; border-radius:99px;">✓ OK</span>
          </div>
          <div style="font-size:12px; margin-top:2px;">${esc(emp.name || '-')} <span class="hint" style="display:inline;">(${esc(emp.section)} · <b>දින ${items.length}</b>)</span></div>
        </td>
        <td style="vertical-align:top;">${shBadge}</td>
        <td><div style="display:flex; flex-wrap:wrap; gap:6px;">${chipsHtml}</div></td>
      </tr>`;
    }).join('');
  };

  window.exportOtCheckExcel = function () {
    const { broken, whole, zero, all } = collectOtCheckRows();
    const list = otcMode === 'broken' ? broken : (otcMode === 'whole' ? whole : (otcMode === 'zero' ? zero : all));
    if (!list.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }

    const groups = groupByEmp(list);
    const byEmpRows = [['OT Check', 'Profile Check', 'No.', 'Name', 'Section', 'Default Shift', 'Matching Days', 'Dates & OT']];
    for (const { id, emp, items } of groups) {
      const shObj = getExistingShift(emp.defaultShiftId);
      const summaryTxt = items.map(x => `${x.r.dateStr} (${x.r.effInStr}-${x.r.effOutStr}: ${x.otVal.toFixed(2)}h)`).join(' | ');
      byEmpRows.push([
        emp.otChecked ? 'OK' : 'Pending',
        emp.checked ? 'Checked' : 'Pending',
        id, emp.name || '', emp.section || 'General', shObj ? shObj.name : 'Unassigned',
        items.length, summaryTxt
      ]);
    }

    const detailRows = [['OT Check', 'Profile Check', 'No.', 'Name', 'Section', 'Date', 'Day', 'Day Type', 'Shift', 'In Time', 'Out Time', 'OT Hours']];
    for (const { id, emp, r, otVal } of list) {
      detailRows.push([
        emp.otChecked ? 'OK' : 'Pending',
        emp.checked ? 'Checked' : 'Pending',
        id, emp.name || '', emp.section || 'General',
        r.dateStr, r.dayName, r.dayType, r.shift.name, r.effInStr, r.effOutStr, otVal
      ]);
    }

    const label = otcMode === 'broken' ? 'Broken_OT' : (otcMode === 'whole' ? 'Whole_00_OT' : (otcMode === 'zero' ? 'Zero_OT' : 'All_OT'));
    writeMultiSheetExcel([
      { name: 'By_Employee', rows: byEmpRows },
      { name: 'Daily_Details', rows: detailRows }
    ], `${label}_${state.config.startDate}_to_${state.config.endDate}`);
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
