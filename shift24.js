/* PulseTime Isolated 24-Hour Shift Support + Data Safety Lock (shift24.js)
   - 24H logic applies ONLY to the Shift named "Day+Night 24H".
   - Protects live data from accidental "Demo" or "Clear All" clicks. */
(function () {
  const origCompute = window.computeDayRecord;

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
      const nightBrkCut = 22 * 60; // 10:00 PM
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

  // === DATA SAFETY LOCK (Protects live data from accidental Demo / Clear All clicks) ===
  function updateDemoBtnVisibility() {
    const demoBtn = document.querySelector('button[onclick="loadDemoData()"]');
    if (demoBtn) demoBtn.style.display = Object.keys(state.employees || {}).length > 0 ? 'none' : '';
  }

  const origRefreshAll = window.refreshAll;
  window.refreshAll = function () {
    origRefreshAll();
    updateDemoBtnVisibility();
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
