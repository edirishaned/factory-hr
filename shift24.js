/* PulseTime Isolated 24-Hour Shift + OT/Full Days + Check Tracker + Safety Lock (shift24.js) */
(function () {
  const origCompute = window.computeDayRecord;
  let checkTrackerMode = 'pending';

  function is24Shift(sh) {
    const nm = String((sh && sh.name) || '').replace(/\s+/g, '').toLowerCase();
    return nm === 'day+night24h';
  }

  function get24Win(empId, dateStr) {
    const emp = state.employees[empId] || { epf: empId, name: '', section: 'General', defaultShiftId: '' };
    const ov = state.overrides[`${empId}|${dateStr}`] || {};
    const isManualRowShift = !!(ov.shiftId && getExistingShift(ov.shiftId));
    const shift = getShiftById(ov.shiftId || emp.defaultShiftId);
    const dayMs = dateStrToMs(dateStr);
    const startMin = hhmmToMin(shift.start);
    const shiftStartMs = dayMs + startMin * 60000;
    const shiftEndMs = shiftStartMs + 1440 * 60000;
    const winStart = shiftStartMs - 5 * 3600000;
    const winEnd = shiftEndMs + 7 * 3600000;
    const winPunches = (state.punches[empId] || []).filter(p => p.ts >= winStart && p.ts <= winEnd);
    return { emp, ov, isManualRowShift, shift, dayMs, startMin, shiftStartMs, shiftEndMs, winPunches };
  }

  function get24RawInOut(w, ignoreFirstTs) {
    const ps = ignoreFirstTs ? w.winPunches.filter(p => p.ts !== ignoreFirstTs) : w.winPunches;
    let rawInMs = null, rawOutMs = null;
    if (ps.length >= 2 && (ps[ps.length - 1].ts - ps[0].ts) >= 10 * 60000) {
      rawInMs = ps[0].ts;
      let best = ps[ps.length - 1], bestDiff = Math.abs(best.ts - w.shiftEndMs);
      for (let i = 1; i < ps.length; i++) {
        if ((ps[i].ts - rawInMs) < 12 * 3600000) continue;
        const d = Math.abs(ps[i].ts - w.shiftEndMs);
        if (d < bestDiff) { best = ps[i]; bestDiff = d; }
      }
      rawOutMs = best.ts;
    } else if (ps.length === 1) {
      const p = ps[0], st = String(p.status || '').trim().toUpperCase();
      if (st === 'O' || st === 'OUT') rawOutMs = p.ts;
      else if (Math.abs(p.ts - w.shiftStartMs) <= Math.abs(p.ts - w.shiftEndMs)) rawInMs = p.ts;
      else rawOutMs = p.ts;
    }
    return { rawInMs, rawOutMs, count: ps.length };
  }

  function didPrev24Claim(empId, dateStr, firstPunchTs) {
    const prevDateStr = msToDateStr(dateStrToMs(dateStr) - 86400000);
    const prev = get24Win(empId, prevDateStr);
    if (!is24Shift(prev.shift)) return { claimed: false, prevWas24: false };
    const { rawInMs, rawOutMs } = get24RawInOut(prev, null);
    const prevManual24 = !!(prev.ov.manualOut && hhmmToMin(prev.ov.manualOut) <= prev.startMin + 360);
    const prevRaw24 = !!(rawInMs && rawOutMs && (rawOutMs - rawInMs) >= 14 * 3600000);
    const prevWorked24 = prevManual24 || (!prev.ov.manualOut && prevRaw24);
    const claimed = !!(firstPunchTs && rawOutMs === firstPunchTs && prevRaw24);
    return { claimed, prevWas24: prevWorked24 };
  }

  window.computeDayRecord = function (empId, dateStr) {
    const emp = state.employees[empId] || { epf: empId, name: '', section: 'General', defaultShiftId: '' };
    const key = `${empId}|${dateStr}`;
    const hadKey = Object.prototype.hasOwnProperty.call(state.overrides, key);
    const prevOvObj = hadKey ? state.overrides[key] : null;
    const ov = prevOvObj || {};
    const shift = getShiftById(ov.shiftId || emp.defaultShiftId);

    if (!is24Shift(shift)) {
      const dayMs = dateStrToMs(dateStr);
      const startMin = hhmmToMin(shift.start);
      const endMinRaw = hhmmToMin(shift.end);
      const isNight = endMinRaw <= startMin;
      const shiftStartMs = dayMs + startMin * 60000;
      const shiftEndMs = dayMs + (isNight ? endMinRaw + 1440 : endMinRaw) * 60000;
      const winPunches = (state.punches[empId] || []).filter(p => p.ts >= shiftStartMs - 5 * 3600000 && p.ts <= shiftEndMs + 7 * 3600000);
      const prevInfo = didPrev24Claim(empId, dateStr, winPunches[0] ? winPunches[0].ts : null);

      if (prevInfo.claimed) {
        const savedPunches = state.punches[empId];
        state.punches[empId] = savedPunches.filter(p => p.ts !== winPunches[0].ts);
        let rec;
        try {
          if (winPunches.length === 1 && !ov.manualIn && !ov.manualOut && !ov.dayType && !ov.status) {
            state.overrides[key] = { ...(prevOvObj || {}), dayType: 'OFF', status: 'COFF' };
            rec = origCompute(empId, dateStr);
          } else {
            rec = origCompute(empId, dateStr);
          }
        } finally {
          state.punches[empId] = savedPunches;
          if (hadKey) state.overrides[key] = prevOvObj;
          else delete state.overrides[key];
          if (rec) rec.ov = prevOvObj || {};
        }
        return rec;
      }

      if (prevInfo.prevWas24 && winPunches.length === 0 && !ov.manualIn && !ov.manualOut && !ov.dayType && !ov.status) {
        state.overrides[key] = { ...(prevOvObj || {}), dayType: 'OFF', status: 'COFF' };
        let rec;
        try { rec = origCompute(empId, dateStr); }
        finally {
          if (hadKey) state.overrides[key] = prevOvObj;
          else delete state.overrides[key];
          if (rec) rec.ov = prevOvObj || {};
        }
        return rec;
      }

      return origCompute(empId, dateStr);
    }

    // === "Day+Night 24H" CALCULATION ONLY ===
    const w = get24Win(empId, dateStr);
    const { isManualRowShift, dayMs, startMin } = w;
    const prevInfo = didPrev24Claim(empId, dateStr, w.winPunches[0] ? w.winPunches[0].ts : null);
    const { rawInMs, rawOutMs, count: activeCount } = get24RawInOut(w, prevInfo.claimed ? w.winPunches[0].ts : null);

    const toRelMin = ms => {
      const d = new Date(ms);
      const diff = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dayMs) / 86400000);
      return diff * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
    };
    const relArrival = t => {
      const m = hhmmToMin(t);
      return m < startMin - 180 ? m + 1440 : m;
    };
    const relOut24 = t => {
      const m = hhmmToMin(t);
      return m <= startMin + 360 ? m + 1440 : m;
    };
    const relPreOt = t => {
      const m = hhmmToMin(t);
      return m > startMin ? m - 1440 : m;
    };

    const effInMin = ov.manualIn ? relArrival(ov.manualIn) : (rawInMs !== null ? toRelMin(rawInMs) : null);
    const effOutMin = ov.manualOut ? relOut24(ov.manualOut) : (rawOutMs !== null ? toRelMin(rawOutMs) : null);

    const dow = new Date(dayMs).getUTCDay();
    const isHoliday = state.config.holidays.includes(dateStr);
    const noOwnData = (activeCount === 0 && !ov.manualIn && !ov.manualOut);
    const defaultDayType = (prevInfo.prevWas24 && noOwnData)
      ? 'OFF'
      : (isHoliday ? 'OT' : (dow === 6 ? (shift.satType || 'OT') : (dow === 0 ? (shift.sunType || 'OT') : 'WORK')));
    const dayType = ov.dayType || defaultDayType;

    const hasIn = effInMin !== null, hasOut = effOutMin !== null;
    const isSingle = hasIn !== hasOut;
    const isInvalid = hasIn && hasOut && effOutMin <= effInMin;
    const hasBothValid = hasIn && hasOut && effOutMin > effInMin;

    const lateAfterMin = relArrival(shift.lateAfter || shift.start);
    const hdInFromMin = relArrival(shift.hdInFrom || '09:00');
    const hdInMaxMin = relArrival(shift.hdInMax || '12:00');
    const hdOutMinMin = hhmmToMin(shift.hdOutMin || '12:00');
    const slOutFromMin = hhmmToMin(shift.slOutFrom || '15:00');
    const slOutToMin = hhmmToMin(shift.slOutTo || '16:35');
    const preOtBeforeMin = relPreOt(shift.preOtBefore || '06:30');
    const otStep = Math.max(1, shift.otStep || 15);

    const chosenStatus = ov.status || (prevInfo.prevWas24 && noOwnData && !ov.dayType ? 'COFF' : 'AUTO');
    let effectiveCode = chosenStatus, lateMins = 0, issueMsg = '';
    const isOffOrOtDay = (dayType === 'OFF' || dayType === 'OT');

    if (chosenStatus === 'AUTO') {
      if (isInvalid) { effectiveCode = 'INVALID'; issueMsg = 'Out Time < In Time'; }
      else if (isSingle) { effectiveCode = 'MISSING'; issueMsg = hasIn ? 'Out Time අඩුයි' : 'In Time අඩුයි'; }
      else if (!hasIn && !hasOut) {
        if (isOffOrOtDay) effectiveCode = 'OFF';
        else { effectiveCode = 'ABSENT'; issueMsg = dayType === 'COV' ? 'Covering දිනේ ආවේ නැත (No Pay)' : 'Punch නැත (Absent)'; }
      } else {
        if (dayType === 'OT') effectiveCode = 'PR';
        else if (dayType === 'OFF') { effectiveCode = 'PR'; issueMsg = 'OFF දිනක Punch ඇත (OT/Cov ද?)'; }
        else {
          if (effInMin > lateAfterMin) lateMins = effInMin - startMin;
          if (shift.autoDetect !== false) {
            if (effInMin > hdInMaxMin) { effectiveCode = 'ABSENT'; issueMsg = `>${shift.hdInMax} පසු පැමිණීම (HD නැත)`; }
            else if (effOutMin < hdOutMinMin) { effectiveCode = 'ABSENT'; issueMsg = `<${shift.hdOutMin} පෙර පිටවීම (HD නැත)`; }
            else if (effInMin >= hdInFromMin && effInMin <= hdInMaxMin) { effectiveCode = 'HD'; issueMsg = `Half Day (In ${minToHHMM(effInMin)})`; }
            else if (effOutMin >= hdOutMinMin && effOutMin < slOutFromMin) { effectiveCode = 'HD'; issueMsg = `Half Day (Out ${minToHHMM(effOutMin)})`; }
            else if (effOutMin >= slOutFromMin && effOutMin <= slOutToMin) { effectiveCode = 'SL'; issueMsg = `Short Leave (Out ${minToHHMM(effOutMin)})`; }
            else { effectiveCode = 'PR'; if (lateMins > 0) issueMsg = `Late ${lateMins}m`; }
          } else {
            effectiveCode = 'PR'; if (lateMins > 0) issueMsg = `Late ${lateMins}m`;
          }
        }
      }
    } else if (['PR', 'SL', 'HD'].includes(chosenStatus) && hasBothValid && !isOffOrOtDay) {
      if (effInMin > lateAfterMin) lateMins = effInMin - startMin;
    }

    let normalMins = 0, preOTMins = 0, postOTMins = 0, otDayMins = 0;
    const nonWork = ['AL', 'CL', 'ML', 'OFF', 'COFF', 'NP', 'ABSENT', 'MISSING', 'INVALID'].includes(effectiveCode);

    if (!nonWork && hasBothValid) {
      const brkDed = shift.otBreakMins ?? 60;
      const nightBrkCut = 22 * 60;
      if (dayType === 'OT') {
        const otStart = Math.ceil(effInMin / otStep) * otStep;
        const otEnd = Math.floor(effOutMin / otStep) * otStep;
        let rawOt = Math.max(0, otEnd - otStart);
        const dayBrkCut = hhmmToMin(shift.otBreakAfter || '14:00');
        if (brkDed > 0 && otStart < dayBrkCut && otEnd > dayBrkCut) rawOt = Math.max(0, rawOt - brkDed);
        if (brkDed > 0 && otStart < nightBrkCut && otEnd > nightBrkCut) rawOt = Math.max(0, rawOt - brkDed);
        if (rawOt >= 30) otDayMins = Math.floor(rawOt / otStep) * otStep;
        lateMins = 0;
      } else {
        const normEnd = hhmmToMin('16:45');
        const otQualify = hhmmToMin('17:15');
        if (shift.allowPreOT && effInMin <= preOtBeforeMin) preOTMins = Math.floor((startMin - effInMin) / otStep) * otStep;
        if (effOutMin >= otQualify) {
          let rawPost = Math.max(0, effOutMin - normEnd);
          if (brkDed > 0 && effOutMin > nightBrkCut) rawPost = Math.max(0, rawPost - brkDed);
          postOTMins = Math.floor(rawPost / otStep) * otStep;
        }
        normalMins = Math.max(0, Math.min(effOutMin, normEnd) - Math.max(effInMin, startMin) - (shift.breakMins || 0));
      }
    }

    const dtObj = new Date(dayMs);
    return {
      id: empId, dateStr, dow, dayName: DAYS[dow], isNight: true, isHoliday,
      shortDate: `${MONTHS[dtObj.getUTCMonth()]} ${dtObj.getUTCDate()}`, dayNum: dtObj.getUTCDate(),
      shift, isManualRowShift, ov, dayType, chosenStatus, effectiveCode,
      rawInStr: rawInMs !== null ? msToHHMM(rawInMs) : '',
      rawOutStr: rawOutMs !== null ? msToHHMM(rawOutMs) : '',
      effInStr: ov.manualIn || (rawInMs !== null ? msToHHMM(rawInMs) : ''),
      effOutStr: ov.manualOut || (rawOutMs !== null ? msToHHMM(rawOutMs) : ''),
      lateMins, issueMsg,
      hasHardIssue: ['MISSING', 'INVALID', 'ABSENT'].includes(effectiveCode) || (dayType === 'OFF' && hasBothValid),
      hasAnyAlert: !!issueMsg,
      normalHrs: round2(normalMins / 60),
      preOT: round2(preOTMins / 60),
      postOT: round2(postOTMins / 60),
      otDayHrs: round2(otDayMins / 60)
    };
  };

  const origUpdateRowInPlace = window.updateRowInPlace;
  window.updateRowInPlace = function (dateStr, skipNext) {
    origUpdateRowInPlace(dateStr);
    if (!skipNext) {
      const nextD = msToDateStr(dateStrToMs(dateStr) + 86400000);
      if (currentDates.includes(nextD)) window.updateRowInPlace(nextD, true);
    }
  };

  // === OT DAYS & TOTAL FULL DAYS (WORK + OT) IN SUMMARY, UI & EXCEL ===
  const origSummary = window.computeEmployeeSummary;
  window.computeEmployeeSummary = function (empId, dates) {
    const s = origSummary(empId, dates);
    let otDays = 0;
    for (const d of dates) {
      const r = computeDayRecord(empId, d);
      if (r.dayType === 'OT' && ['PR', 'SL', 'HD'].includes(r.effectiveCode)) {
        otDays += (r.effectiveCode === 'HD' ? 0.5 : 1);
      }
    }
    s.otDays = round2(otDays);
    s.totalFullDays = round2(s.workDays + s.otDays);
    return s;
  };

  const origRenderProfileInsights = window.renderProfileInsights;
  window.renderProfileInsights = function (records) {
    origRenderProfileInsights(records);
    const topEl = document.getElementById('tsTotalsTop');
    if (!topEl || !selectedId || !records || !records.length) return;
    const s = computeEmployeeSummary(selectedId, records.map(r => r.dateStr));
    const firstBox = topEl.querySelector('.top-metric');
    if (firstBox) {
      firstBox.insertAdjacentHTML('afterend', `
        <div class="top-metric"><span>OT Days</span><strong style="color:#7c3aed">${s.otDays}</strong></div>
        <div class="top-metric"><span>Full Days (W+OT)</span><strong style="color:#0f766e">${s.totalFullDays}</strong></div>
      `);
    }
    const legEl = document.getElementById('donutLegend');
    if (legEl) {
      legEl.insertAdjacentHTML('beforeend', `
        <div class="leg-item" style="background:#e9d5ff; color:#581c87;">
          <span class="leg-dot" style="background:#9333ea;"></span><span>OT Days: ${s.otDays}</span>
        </div>
        <div class="leg-item" style="background:#ccfbf1; color:#115e59;">
          <span class="leg-dot" style="background:#0d9488;"></span><span>Full Days: ${s.totalFullDays}</span>
        </div>
      `);
    }
  };

  function ensureSummaryHeaders() {
    const tr = document.querySelector('#tab-summary thead tr');
    if (!tr || tr.dataset.otColsAdded === '1') return;
    const ths = tr.querySelectorAll('th');
    if (ths.length >= 4) {
      ths[3].insertAdjacentHTML('afterend', '<th class="num c-text-purple">OT Days</th><th class="num" style="color:#0f766e;">Full Days</th>');
      tr.dataset.otColsAdded = '1';
    }
  }

  const origRenderSummary = window.renderSummary;
  window.renderSummary = function () {
    ensureSummaryHeaders();
    origRenderSummary();
    const tb = document.getElementById('summaryBody');
    if (!tb) return;
    const q = (document.getElementById('sumSearch').value || '').trim().toLowerCase();
    const sec = document.getElementById('sumSecFilter').value;
    const dates = getDateRange(state.config.startDate, state.config.endDate);
    const rows = getSortedIds().filter(id => {
      const e = state.employees[id];
      if (sec && e.section !== sec) return false;
      if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
    const trs = tb.querySelectorAll('tr');
    if (!rows.length && trs[0] && trs[0].firstElementChild) {
      trs[0].firstElementChild.setAttribute('colspan', '19');
      return;
    }
    trs.forEach((tr, i) => {
      const id = rows[i];
      if (!id) return;
      const s = computeEmployeeSummary(id, dates);
      const tds = tr.querySelectorAll('td');
      if (tds.length >= 4) {
        tds[3].insertAdjacentHTML('afterend', `<td class="num c-text-purple"><b>${s.otDays}</b></td><td class="num" style="color:#0f766e;"><b>${s.totalFullDays}</b></td>`);
      }
    });
  };

  window.buildSummarySheetRows = function (ids, dates) {
    const rows = [['No.', 'Name', 'Section', 'Default Shift', 'Work Days', 'OT Days', 'Full Days', 'Covering', 'Cov Off', 'AL', 'CL', 'ML', 'Short Leave', 'Half Day', 'Absent/NP', 'Late Count', 'Late Mins', 'Normal Hrs', 'Pre-OT', 'Post-OT', 'Norm OT', 'OT Day Hrs', 'TOTAL OT']];
    for (const id of ids) {
      const emp = state.employees[id], s = computeEmployeeSummary(id, dates);
      const shObj = getExistingShift(emp.defaultShiftId);
      const shName = shObj ? shObj.name : 'Unassigned';
      rows.push([id, emp.name || '', emp.section, shName, s.workDays, s.otDays, s.totalFullDays, s.covering, s.covOff, s.al, s.cl, s.ml, s.sl, s.hd, s.absent, s.lateCount, s.lateMinsTotal, s.normalHrs, s.preOT, s.postOT, s.totalNormOT, s.otDayHrs, s.grandTotalOT]);
    }
    return rows;
  };

  window.exportPerProfileWorkbook = function () {
    const ids = getSortedIds(), dates = getDateRange(state.config.startDate, state.config.endDate);
    if (!ids.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }
    const sheets = [{ name: 'Summary', rows: buildSummarySheetRows(ids, dates) }];
    for (const id of ids) {
      const emp = state.employees[id], s = computeEmployeeSummary(id, dates);
      const shObj = getExistingShift(emp.defaultShiftId);
      const shName = shObj ? shObj.name : 'Unassigned';
      const rows = [
        ['Employee No.', id, 'Name', emp.name || '-', 'Section', emp.section, 'Default Shift', shName],
        ['Period', `${state.config.startDate} to ${state.config.endDate}`, 'Work Days', s.workDays, 'OT Days', s.otDays, 'Full Days', s.totalFullDays, 'Covering / Off', `${s.covering} / ${s.covOff}`, 'TOTAL OT', s.grandTotalOT],
        ['AL / CL / ML', `${s.al} / ${s.cl} / ${s.ml}`, 'SL / HD', `${s.sl} / ${s.hd}`, 'Late', `${s.lateCount}d (${s.lateMinsTotal}m)`, 'Norm OT / OT Day', `${s.totalNormOT} / ${s.otDayHrs}`],
        [],
        ['Date', 'Day', 'Day Type', 'Shift', 'FP In', 'FP Out', 'Manual In', 'Manual Out', 'Final In', 'Final Out', 'Status', 'Late Mins', 'Normal Hrs', 'Pre-OT', 'Post-OT', 'OT Day Hrs', 'Total OT', 'Alert', 'Note']
      ];
      for (const d of dates) {
        const r = computeDayRecord(id, d);
        rows.push([r.dateStr, r.dayName, r.dayType, r.shift.name, r.rawInStr, r.rawOutStr, r.ov.manualIn || '', r.ov.manualOut || '', r.effInStr, r.effOutStr, r.effectiveCode, r.lateMins, r.normalHrs, r.preOT, r.postOT, r.otDayHrs, round2(r.preOT + r.postOT + r.otDayHrs), r.issueMsg || '', r.ov.note || '']);
      }
      rows.push(['TOTAL', '', '', '', '', '', '', '', '', '', '', s.lateMinsTotal, s.normalHrs, s.preOT, s.postOT, s.otDayHrs, s.grandTotalOT, '', '']);
      sheets.push({ name: `ID_${id}`, rows });
    }
    writeMultiSheetExcel(sheets, `All_Profiles_${state.config.startDate}_to_${state.config.endDate}`);
  };

  window.exportSingleProfile = function () {
    if (!selectedId) return;
    const emp = state.employees[selectedId], dates = getDateRange(state.config.startDate, state.config.endDate);
    const s = computeEmployeeSummary(selectedId, dates);
    const rows = [
      ['Employee No.', selectedId, 'Name', emp.name || '-', 'Section', emp.section],
      ['Work Days', s.workDays, 'OT Days', s.otDays, 'Full Days', s.totalFullDays, 'Covering', s.covering, 'Norm OT', s.totalNormOT, 'OT Day', s.otDayHrs, 'TOTAL OT', s.grandTotalOT],
      [],
      ['Date', 'Day', 'Day Type', 'Shift', 'FP In', 'FP Out', 'Manual In', 'Manual Out', 'Final In', 'Final Out', 'Status', 'Late Mins', 'Normal', 'Pre-OT', 'Post-OT', 'OT Day Hrs', 'Total OT', 'Note']
    ];
    for (const d of dates) {
      const r = computeDayRecord(selectedId, d);
      rows.push([r.dateStr, r.dayName, r.dayType, r.shift.name, r.rawInStr, r.rawOutStr, r.ov.manualIn || '', r.ov.manualOut || '', r.effInStr, r.effOutStr, r.effectiveCode, r.lateMins, r.normalHrs, r.preOT, r.postOT, r.otDayHrs, round2(r.preOT + r.postOT + r.otDayHrs), r.ov.note || '']);
    }
    writeMultiSheetExcel([{ name: `ID_${selectedId}`, rows }], `Profile_${selectedId}_${state.config.startDate}`);
  };

  // === CHECK TRACKER (Settings Tab + Profile Checked Button + Excel Export) ===
  function ensureExtraUI() {
    const profBar = document.querySelector('#tab-timesheet .profile-top .no-print');
    if (profBar && !document.getElementById('tsCheckedToggleBtn')) {
      profBar.insertAdjacentHTML('beforeend',
        '<button type="button" id="tsCheckedToggleBtn" class="btn btn-sm" onclick="toggleProfileChecked()">⬜ Checked නැත</button>'
      );
    }

    const subTabs = document.querySelector('#tab-settings .subtabs');
    if (subTabs && !document.getElementById('subtabBtnCheckTracker')) {
      subTabs.insertAdjacentHTML('beforeend',
        '<button type="button" id="subtabBtnCheckTracker" class="subtab" onclick="switchSubTab(\'checktracker\', this)">✅ Check Tracker (බලපු / නොබලපු)</button>'
      );
    }

    const settingsCard = document.querySelector('#tab-settings .card');
    if (settingsCard && !document.getElementById('sub-checktracker')) {
      settingsCard.insertAdjacentHTML('beforeend', `
        <div id="sub-checktracker" class="subpanel">
          <div class="flex-between" style="margin-bottom:12px;">
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="subtab active" id="ctMode-pending" onclick="setCheckTrackerMode('pending')">⏳ බලන්න තියෙන අය (<span id="ctPendingCnt">0</span>)</button>
              <button type="button" class="subtab" id="ctMode-checked" onclick="setCheckTrackerMode('checked')">✅ බලපු අය (<span id="ctCheckedCnt">0</span>)</button>
              <button type="button" class="subtab" id="ctMode-all" onclick="setCheckTrackerMode('all')">📋 සියලුම අය (<span id="ctAllCnt">0</span>)</button>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-emerald btn-sm" onclick="exportCheckTrackerExcel()">📥 Excel Download</button>
              <button type="button" class="btn btn-ghost-danger btn-sm" onclick="resetAllChecked()">↺ Reset All Checks</button>
            </div>
          </div>

          <div class="form-row" style="margin-bottom:12px;">
            <input type="text" id="ctSearch" placeholder="🔍 No. / Name..." oninput="renderCheckTracker()" />
            <select id="ctSecFilter" onchange="renderCheckTracker()"><option value="">All Sections</option></select>
            <select id="ctShiftFilter" onchange="renderCheckTracker()"><option value="">All Shifts</option></select>
          </div>

          <div class="scroll-y-box" style="max-height:480px; overflow-x:auto;">
            <table class="std-table">
              <thead>
                <tr>
                  <th style="width:34px; text-align:center;">✓</th>
                  <th>No.</th>
                  <th>Name</th>
                  <th>Shift</th>
                  <th class="num">Work</th>
                  <th class="num c-text-purple">OT Days</th>
                  <th class="num" style="color:#0f766e;">Full Days</th>
                  <th class="num">Absent</th>
                  <th class="num">SL / HD</th>
                  <th class="num">Norm Hrs</th>
                  <th class="num c-text-indigo">Norm OT</th>
                  <th class="num c-text-purple">OT Day</th>
                  <th class="num sum-tot-head">TOTAL OT</th>
                </tr>
              </thead>
              <tbody id="ctTableBody"></tbody>
            </table>
          </div>
        </div>
      `);
    }
  }

  window.updateProfileCheckedBtn = function () {
    const btn = document.getElementById('tsCheckedToggleBtn');
    if (!btn) return;
    if (!selectedId || !state.employees[selectedId]) {
      btn.style.display = 'none';
      return;
    }
    btn.style.display = 'inline-flex';
    const isChk = !!state.employees[selectedId].checked;
    if (isChk) {
      btn.textContent = '✅ Checked (බලා අවසන්)';
      btn.setAttribute('style', 'background:#059669; color:#fff; border-color:#059669; font-weight:700;');
    } else {
      btn.textContent = '⬜ Check කරන්න';
      btn.setAttribute('style', 'background:#f8fafc; color:#334155; border-color:#cbd5e1;');
    }
  };

  window.toggleProfileChecked = function () {
    if (!selectedId || !state.employees[selectedId]) return;
    const next = !state.employees[selectedId].checked;
    if (next) state.employees[selectedId].checked = true;
    else delete state.employees[selectedId].checked;
    saveState();
    cloudSyncEmployee(selectedId);
    updateProfileCheckedBtn();
    renderEmpSidebar();
    renderCheckTracker();
    showToast(next ? `✅ #${selectedId} Checked ලෙස සටහන් විය!` : `⏳ #${selectedId} Check ඉවත් කරන ලදී.`);
  };

  window.setCheckTrackerMode = function (mode) {
    checkTrackerMode = mode;
    ['pending', 'checked', 'all'].forEach(m => {
      const b = document.getElementById('ctMode-' + m);
      if (b) b.classList.toggle('active', m === mode);
    });
    renderCheckTracker();
  };

  function getCheckTrackerIds() {
    const q = ((document.getElementById('ctSearch') && document.getElementById('ctSearch').value) || '').trim().toLowerCase();
    const sec = (document.getElementById('ctSecFilter') && document.getElementById('ctSecFilter').value) || '';
    const sh = (document.getElementById('ctShiftFilter') && document.getElementById('ctShiftFilter').value) || '';
    return getSortedIds().filter(id => {
      const e = state.employees[id];
      const isChk = !!e.checked;
      if (checkTrackerMode === 'pending' && isChk) return false;
      if (checkTrackerMode === 'checked' && !isChk) return false;
      if (sec && e.section !== sec) return false;
      if (sh === '__none__' && getExistingShift(e.defaultShiftId)) return false;
      if (sh && sh !== '__none__' && e.defaultShiftId !== sh) return false;
      if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }

  window.renderCheckTracker = function () {
    ensureExtraUI();
    const allIds = getSortedIds();
    let chkCnt = 0;
    for (const id of allIds) if (state.employees[id].checked) chkCnt++;
    const pendCnt = allIds.length - chkCnt;

    const pEl = document.getElementById('ctPendingCnt');
    const cEl = document.getElementById('ctCheckedCnt');
    const aEl = document.getElementById('ctAllCnt');
    if (pEl) pEl.textContent = pendCnt;
    if (cEl) cEl.textContent = chkCnt;
    if (aEl) aEl.textContent = allIds.length;

    const sub = document.getElementById('sub-checktracker');
    if (!sub || !sub.classList.contains('active')) return;

    const secSel = document.getElementById('ctSecFilter');
    if (secSel) {
      const curSec = secSel.value, secs = getSections();
      secSel.innerHTML = '<option value="">All Sections</option>' + secs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
      if (secs.includes(curSec)) secSel.value = curSec;
    }

    const shSel = document.getElementById('ctShiftFilter');
    if (shSel) {
      const curSh = shSel.value;
      shSel.innerHTML = '<option value="">All Shifts</option><option value="__none__">Unassigned</option>' +
        state.shifts.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
      if (curSh) shSel.value = curSh;
    }

    const list = getCheckTrackerIds();
    const tb = document.getElementById('ctTableBody');
    if (!tb) return;
    if (!list.length) {
      const msg = checkTrackerMode === 'pending'
        ? '🎉 සියලුම සේවකයින් Check කර අවසන්!'
        : (checkTrackerMode === 'checked' ? 'තවම කිසිවෙකු Check කර නැත.' : 'සේවකයින් නොමැත.');
      tb.innerHTML = `<tr><td colspan="13" class="hint" style="text-align:center; padding:24px;">${msg}</td></tr>`;
      return;
    }

    const dates = getDateRange(state.config.startDate, state.config.endDate);
    tb.innerHTML = list.map(id => {
      const e = state.employees[id];
      const s = computeEmployeeSummary(id, dates);
      const shObj = getExistingShift(e.defaultShiftId);
      const shBadge = shObj
        ? `<span class="pill-btn" style="background:${SHIFT_COLOR_BADGE[shObj.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo};">${esc(shObj.name)}</span>`
        : '<span class="pill-btn c-OFF">Unassigned</span>';
      return `<tr>
        <td style="text-align:center;"><input type="checkbox" ${e.checked ? 'checked' : ''} style="width:17px; height:17px; cursor:pointer;" onchange="toggleCheckTrackerEmp('${escAttr(id)}', this.checked)" /></td>
        <td><a href="#" onclick="openProfileAtDate('${escAttr(id)}',''); return false;" style="font-weight:800; color:var(--primary); text-decoration:none;">#${esc(id)}</a></td>
        <td>${esc(e.name || '-')} <span class="hint" style="display:inline;">(${esc(e.section)})</span></td>
        <td>${shBadge}</td>
        <td class="num">${s.workDays}</td>
        <td class="num c-text-purple"><b>${s.otDays}</b></td>
        <td class="num" style="color:#0f766e;"><b>${s.totalFullDays}</b></td>
        <td class="num" style="color:${s.absent ? '#dc2626;font-weight:700;' : 'inherit'}">${s.absent}</td>
        <td class="num">${s.sl} / ${s.hd}</td>
        <td class="num">${s.normalHrs.toFixed(1)}</td>
        <td class="num c-text-indigo">${s.totalNormOT.toFixed(2)}</td>
        <td class="num c-text-purple">${s.otDayHrs.toFixed(2)}</td>
        <td class="num sum-tot-cell">${s.grandTotalOT.toFixed(2)}</td>
      </tr>`;
    }).join('');
  };

  window.toggleCheckTrackerEmp = function (id, isChecked) {
    if (!state.employees[id]) return;
    if (isChecked) state.employees[id].checked = true;
    else delete state.employees[id].checked;
    saveState();
    cloudSyncEmployee(id);
    updateProfileCheckedBtn();
    renderEmpSidebar();
    renderCheckTracker();
    showToast(isChecked ? `✅ #${id} බලපු අය ගොඩට දැමුවා!` : `⏳ #${id} බලන්න තියෙන අය ගොඩට දැමුවා.`);
  };

  window.exportCheckTrackerExcel = function () {
    const list = getCheckTrackerIds();
    if (!list.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }
    const dates = getDateRange(state.config.startDate, state.config.endDate);
    const rows = [['Status', 'No.', 'Name', 'Section', 'Shift', 'Work Days', 'OT Days', 'Full Days', 'Absent/NP', 'Short Leave', 'Half Day', 'Late Count', 'Normal Hrs', 'Norm OT', 'OT Day Hrs', 'TOTAL OT']];
    for (const id of list) {
      const e = state.employees[id], s = computeEmployeeSummary(id, dates);
      const shObj = getExistingShift(e.defaultShiftId);
      rows.push([
        e.checked ? 'Checked' : 'Pending',
        id, e.name || '', e.section || 'General', shObj ? shObj.name : 'Unassigned',
        s.workDays, s.otDays, s.totalFullDays, s.absent, s.sl, s.hd, s.lateCount,
        s.normalHrs, s.totalNormOT, s.otDayHrs, s.grandTotalOT
      ]);
    }
    const modeLabel = checkTrackerMode === 'checked' ? 'Checked' : (checkTrackerMode === 'pending' ? 'Pending' : 'All');
    writeMultiSheetExcel([{ name: modeLabel, rows }], `Check_List_${modeLabel}_${state.config.startDate}_to_${state.config.endDate}`);
  };

  window.resetAllChecked = function () {
    if (!confirm('සියලුම සේවකයින්ගේ Checked (✅) ලකුණු ඉවත් කර නව මාසයක් ලෙස ආරම්භ කරන්නද?')) return;
    for (const e of Object.values(state.employees)) delete e.checked;
    saveState();
    cloudSyncWhole();
    refreshAll();
    showToast('↺ සියලුම Checked ලකුණු ඉවත් කරන ලදී.');
  };

  const origRenderEmpSidebar = window.renderEmpSidebar;
  window.renderEmpSidebar = function () {
    origRenderEmpSidebar();
    document.querySelectorAll('#empSidebarList .rail-item').forEach(btn => {
      const numEl = btn.querySelector('.rail-num');
      if (!numEl) return;
      const id = numEl.textContent.replace(/^#/, '').trim();
      if (state.employees[id] && state.employees[id].checked) {
        numEl.insertAdjacentHTML('beforeend', ' <span title="Checked" style="font-size:11px;">✅</span>');
      }
    });
  };

  const origRenderTimesheet = window.renderTimesheet;
  window.renderTimesheet = function () {
    origRenderTimesheet();
    updateProfileCheckedBtn();
  };

  const origSwitchTab = window.switchTab;
  window.switchTab = function (name, btn) {
    origSwitchTab(name, btn);
    if (name === 'settings') renderCheckTracker();
    if (name === 'timesheet') updateProfileCheckedBtn();
  };

  const origSwitchSubTab = window.switchSubTab;
  window.switchSubTab = function (name, btn) {
    ensureExtraUI();
    origSwitchSubTab(name, btn);
    if (name === 'checktracker') renderCheckTracker();
  };

  // === DATA SAFETY LOCK ===
  function updateDemoBtnVisibility() {
    const hasData = Object.keys(state.employees || {}).length > 0;
    const demoBtn = document.querySelector('button[onclick="loadDemoData()"]');
    const clearBtn = document.querySelector('button[onclick="clearAllData()"]');
    if (demoBtn) demoBtn.style.display = hasData ? 'none' : '';
    if (clearBtn) clearBtn.style.display = hasData ? 'none' : '';
  }

  const origRefreshAll = window.refreshAll;
  window.refreshAll = function () {
    ensureExtraUI();
    origRefreshAll();
    updateDemoBtnVisibility();
    updateProfileCheckedBtn();
    renderCheckTracker();
  };

  const origLoadDemo = window.loadDemoData;
  window.loadDemoData = function () {
    if (Object.keys(state.employees || {}).length > 0) {
      alert('⛔ දැනට සැබෑ සේවක දත්ත ඇති නිසා Demo Data දැමීම අවහිර කර ඇත!');
      return;
    }
    if (!confirm('Demo Data Load කරන්නද?')) return;
    origLoadDemo();
  };

  window.clearAllData = function () {
    const ans = prompt('⚠️ අවවාදයයි! සියලුම සේවක දත්ත, Punches සහ Manual Edits මැකී යනු ඇත.\n\nඇත්තටම මකන්න අවශ්‍ය නම් DELETE ලෙස type කර OK ඔබන්න:');
    if (!ans || ans.trim().toUpperCase() !== 'DELETE') {
      showToast('🛡️ Clear All අවලංගු කළා — දත්ත ආරක්ෂිතයි.');
      return;
    }
    exportBackup();
    state.employees = {}; state.punches = {}; state.overrides = {}; selectedId = null;
    saveState(); cloudSyncWhole(); refreshAll();
    showToast('🗑 Backup Save වී දත්ත ඉවත් විය.');
  };

  refreshAll();
})();
