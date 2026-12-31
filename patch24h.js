/* PulseTime 24-Hour, Overnight, Custom OT Start & Night Meal Break (patch24h.js) */
(function () {
  function fmtHM(hrs) {
    const mins = Math.round(hrs * 60);
    return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`;
  }

  function ensureExtraShiftInputs() {
    if (!document.getElementById('shPostOtFrom')) {
      const postEl = document.getElementById('shPostOtAfter');
      const postField = postEl && postEl.closest('.field');
      if (postField) {
        postField.insertAdjacentHTML('afterend', `
          <div class="field"><label>⚡ OT ගණන් හදන්නේ සිට</label><input type="time" id="shPostOtFrom" value="17:00" oninput="renderShiftPreview()" /></div>
        `);
      }
    }
    if (!document.getElementById('shNightOtBreakAfter')) {
      const refInput = document.getElementById('shOtBreakMins');
      const fieldDiv = refInput && refInput.closest('.field');
      if (fieldDiv) {
        fieldDiv.insertAdjacentHTML('afterend', `
          <div class="field"><label>🍽️ රෑ OT කෑම Cutoff (&gt;)</label><input type="time" id="shNightOtBreakAfter" value="21:00" oninput="renderShiftPreview()" /></div>
          <div class="field"><label>රෑ අඩු කරන Mins</label><input type="number" id="shNightOtBreakMins" value="0" min="0" style="width:76px;" oninput="renderShiftPreview()" /></div>
        `);
      }
    }
  }

  function getShiftWin(empId, dateStr) {
    const emp = state.employees[empId] || { epf: empId, name: '', section: 'General', defaultShiftId: '' };
    const ov = state.overrides[`${empId}|${dateStr}`] || {};
    const isManualRowShift = !!(ov.shiftId && getExistingShift(ov.shiftId));
    const shift = getShiftById(ov.shiftId || emp.defaultShiftId);

    const startMin = hhmmToMin(shift.start);
    const endMinRaw = hhmmToMin(shift.end);
    const is24hShift = (endMinRaw === startMin);
    const isNight = (endMinRaw <= startMin);
    const endMinAbs = isNight ? endMinRaw + 1440 : endMinRaw;

    const dayMs = dateStrToMs(dateStr);
    const shiftStartMs = dayMs + startMin * 60000;
    const shiftEndMs = dayMs + endMinAbs * 60000;
    const winStart = shiftStartMs - 5 * 3600000;
    const winEnd = shiftEndMs + 7 * 3600000;

    const empPunches = state.punches[empId] || [];
    const winPunches = empPunches.filter(p => p.ts >= winStart && p.ts <= winEnd);
    return {
      emp, ov, isManualRowShift, shift, dayMs,
      startMin, endMinRaw, is24hShift, isNight, endMinAbs,
      shiftStartMs, shiftEndMs, winStart, winEnd, winPunches
    };
  }

  function isNextDayMorningClaimed(prev, cur, cand) {
    if (!cand || prev.ov.outNextDay === 'N') return false;
    if (prev.is24hShift) {
      if (prev.winPunches.length < 2) return false;
      const first = prev.winPunches[0], last = prev.winPunches[prev.winPunches.length - 1];
      return last.ts === cand.ts && (last.ts - first.ts) >= 14 * 3600000;
    }
    if (prev.isNight) return false;
    if (prev.winPunches.length !== 1) return false;
    const inP = prev.winPunches[0];
    if (Math.abs(inP.ts - prev.shiftStartMs) > Math.abs(inP.ts - prev.shiftEndMs)) return false;
    if (cand.ts <= prev.winEnd || cand.ts > prev.shiftStartMs + 27 * 3600000) return false;
    if ((cand.ts - inP.ts) < 15 * 3600000) return false;
    if (prev.ov.outNextDay === 'Y') return true;
    if (cur.winPunches.length === 1) return true;
    if (cur.winPunches.length >= 2) {
      const gap01 = cur.winPunches[1].ts - cur.winPunches[0].ts;
      const gapWork = cur.winPunches[cur.winPunches.length - 1].ts - cur.winPunches[1].ts;
      if (gap01 <= 60 * 60000 && gapWork >= 2 * 3600000) return true;
    }
    return false;
  }

  function prevHadOvernightDuty(empId, prevDateStr, cur) {
    const prev = getShiftWin(empId, prevDateStr);
    if (prev.ov.outNextDay === 'Y') return true;
    if (prev.is24hShift && prev.ov.manualOut && hhmmToMin(prev.ov.manualOut) <= prev.startMin + 300) return true;
    if (prev.is24hShift && prev.winPunches.length >= 2) {
      const span = prev.winPunches[prev.winPunches.length - 1].ts - prev.winPunches[0].ts;
      if (span >= 14 * 3600000) return true;
    }
    if (!prev.isNight && prev.winPunches.length === 1 && prev.ov.outNextDay !== 'N') {
      const empPunches = state.punches[empId] || [];
      const ext = empPunches.filter(p => p.ts > prev.winEnd && p.ts <= prev.shiftStartMs + 27 * 3600000);
      if (ext.length && isNextDayMorningClaimed(prev, cur, ext[0])) return true;
    }
    return false;
  }

  window.computeDayRecord = function (empId, dateStr) {
    const cur = getShiftWin(empId, dateStr);
    const { emp, ov, isManualRowShift, shift, dayMs, startMin, is24hShift, isNight, endMinAbs, shiftStartMs, shiftEndMs, winEnd } = cur;

    const prevDateStr = msToDateStr(dayMs - 86400000);
    const prev = getShiftWin(empId, prevDateStr);
    let activePunches = cur.winPunches.slice();
    let claimedByPrev = false;

    if (activePunches.length > 0 && isNextDayMorningClaimed(prev, cur, activePunches[0])) {
      activePunches.shift();
      claimedByPrev = true;
    }
    const after24hPrev = claimedByPrev || prevHadOvernightDuty(empId, prevDateStr, cur);

    let rawInMs = null, rawOutMs = null;
    if (activePunches.length >= 2 && (activePunches[activePunches.length - 1].ts - activePunches[0].ts) >= 10 * 60000) {
      rawInMs = activePunches[0].ts;
      rawOutMs = activePunches[activePunches.length - 1].ts;
    } else if (activePunches.length === 1) {
      const p = activePunches[0], st = String(p.status || '').trim().toUpperCase();
      let matchedNextMorning = false;
      if (!isNight && ov.outNextDay !== 'N' && st !== 'O' && st !== 'OUT') {
        const nextDateStr = msToDateStr(dayMs + 86400000);
        const next = getShiftWin(empId, nextDateStr);
        const empPunches = state.punches[empId] || [];
        const ext = empPunches.filter(x => x.ts > winEnd && x.ts <= shiftStartMs + 27 * 3600000);
        if (ext.length && isNextDayMorningClaimed(cur, next, ext[0])) {
          rawInMs = p.ts;
          rawOutMs = ext[0].ts;
          matchedNextMorning = true;
        }
      }
      if (!matchedNextMorning) {
        if (st === 'O' || st === 'OUT') rawOutMs = p.ts;
        else if (Math.abs(p.ts - shiftStartMs) <= Math.abs(p.ts - shiftEndMs)) rawInMs = p.ts;
        else rawOutMs = p.ts;
      }
    }

    const relArrival = t => {
      const m = hhmmToMin(t);
      return (isNight && m < startMin - 180) ? m + 1440 : m;
    };
    const relRuleDepart = (t, isPostOt) => {
      const m = hhmmToMin(t);
      if (is24hShift) {
        if (isPostOt) return m < startMin + 360 ? m + 1440 : m;
        return m <= startMin ? m + 1440 : m;
      }
      if (isNight && m < startMin) return m + 1440;
      if (!isNight && m < startMin - 180) return m + 1440;
      return m;
    };
    const relPreOt = t => {
      const m = hhmmToMin(t);
      return (m > startMin) ? m - 1440 : m;
    };
    const toRelMin = ms => {
      const d = new Date(ms);
      const diff = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dayMs) / 86400000);
      return diff * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
    };

    const rawOutRel = rawOutMs !== null ? toRelMin(rawOutMs) : null;
    const rawOutNextDay = rawOutRel !== null && rawOutRel >= 1440;

    let outIsNextDay = false;
    if (ov.outNextDay === 'Y') outIsNextDay = true;
    else if (ov.outNextDay === 'N') outIsNextDay = false;
    else if (!ov.manualOut) outIsNextDay = rawOutNextDay;
    else {
      const mOut = hhmmToMin(ov.manualOut);
      if (is24hShift) outIsNextDay = (mOut <= startMin + 240);
      else if (isNight) outIsNextDay = (mOut < startMin);
      else outIsNextDay = (mOut < startMin - 180) || (rawOutNextDay && mOut <= startMin + 300);
    }

    const effInMin = ov.manualIn ? relArrival(ov.manualIn) : (rawInMs !== null ? toRelMin(rawInMs) : null);
    let effOutMin = null;
    if (ov.manualOut) {
      const mOut = hhmmToMin(ov.manualOut);
      effOutMin = outIsNextDay ? mOut + 1440 : mOut;
    } else if (rawOutRel !== null) {
      effOutMin = ov.outNextDay === 'Y' && rawOutRel < 1440
        ? rawOutRel + 1440
        : (ov.outNextDay === 'N' && rawOutRel >= 1440 ? rawOutRel - 1440 : rawOutRel);
      outIsNextDay = effOutMin >= 1440;
    }

    const lateAfterMin = relArrival(shift.lateAfter || shift.start);
    const hdInFromMin = relArrival(shift.hdInFrom || '09:00');
    const hdInMaxMin = relArrival(shift.hdInMax || '12:00');
    const hdOutMinMin = relRuleDepart(shift.hdOutMin || '12:00', false);
    const slOutFromMin = relRuleDepart(shift.slOutFrom || '15:00', false);
    const slOutToMin = relRuleDepart(shift.slOutTo || '16:50', false);
    const preOtBeforeMin = relPreOt(shift.preOtBefore || shift.start);
    const postOtAfterMin = relRuleDepart(shift.postOtAfter || shift.end, true);
    const postOtFromMin = relRuleDepart(shift.postOtFrom || shift.end, true);
    const otStep = Math.max(1, shift.otStep || 15);

    const dow = new Date(dayMs).getUTCDay();
    const isHoliday = state.config.holidays.includes(dateStr);
    const noOwnData = (activePunches.length === 0 && !ov.manualIn && !ov.manualOut);
    const defaultDayType = (after24hPrev && noOwnData)
      ? 'OFF'
      : (isHoliday ? 'OT' : (dow === 6 ? (shift.satType || 'OT') : (dow === 0 ? (shift.sunType || 'OT') : 'WORK')));
    const dayType = ov.dayType || defaultDayType;

    const hasIn = effInMin !== null, hasOut = effOutMin !== null;
    const isSingle = hasIn !== hasOut;
    const isInvalid = hasIn && hasOut && effOutMin <= effInMin;
    const hasBothValid = hasIn && hasOut && effOutMin > effInMin;

    const chosenStatus = ov.status || 'AUTO';
    let effectiveCode = chosenStatus;
    let lateMins = 0, issueMsg = '';
    const isOffOrOtDay = (dayType === 'OFF' || dayType === 'OT');

    if (chosenStatus === 'AUTO') {
      if (isInvalid) {
        effectiveCode = 'INVALID';
        issueMsg = 'Out Time < In Time';
      } else if (isSingle) {
        effectiveCode = 'MISSING';
        issueMsg = hasIn ? 'Out Time අඩුයි' : 'In Time අඩුයි';
      } else if (!hasIn && !hasOut) {
        if (isOffOrOtDay) effectiveCode = 'OFF';
        else {
          effectiveCode = 'ABSENT';
          issueMsg = dayType === 'COV' ? 'Covering දිනේ ආවේ නැත (No Pay)' : 'Punch නැත (Absent)';
        }
      } else {
        if (dayType === 'OT') {
          effectiveCode = 'PR';
        } else if (dayType === 'OFF') {
          effectiveCode = 'PR';
          issueMsg = 'OFF දිනක Punch ඇත (OT/Cov ද?)';
        } else {
          if (effInMin > lateAfterMin) lateMins = effInMin - startMin;
          if (shift.autoDetect !== false) {
            if (effInMin > hdInMaxMin) {
              effectiveCode = 'ABSENT';
              issueMsg = `>${shift.hdInMax} පසු පැමිණීම (HD නැත)`;
            } else if (effOutMin < hdOutMinMin) {
              effectiveCode = 'ABSENT';
              issueMsg = `<${shift.hdOutMin} පෙර පිටවීම (HD නැත)`;
            } else if (effInMin >= hdInFromMin && effInMin <= hdInMaxMin) {
              effectiveCode = 'HD';
              issueMsg = `Half Day (In ${minToHHMM(effInMin)})`;
            } else if (effOutMin >= hdOutMinMin && effOutMin < slOutFromMin) {
              effectiveCode = 'HD';
              issueMsg = `Half Day (Out ${minToHHMM(effOutMin)})`;
            } else if (effOutMin >= slOutFromMin && effOutMin <= slOutToMin) {
              effectiveCode = 'SL';
              issueMsg = `Short Leave (Out ${minToHHMM(effOutMin)})`;
            } else {
              effectiveCode = 'PR';
              if (lateMins > 0) issueMsg = `Late ${lateMins}m`;
            }
          } else {
            effectiveCode = 'PR';
            if (lateMins > 0) issueMsg = `Late ${lateMins}m`;
          }
        }
      }
    } else {
      if (['PR', 'SL', 'HD'].includes(chosenStatus) && hasBothValid && !isOffOrOtDay) {
        if (effInMin > lateAfterMin) lateMins = effInMin - startMin;
      }
    }

    let normalMins = 0, preOTMins = 0, postOTMins = 0, otDayMins = 0;
    const nonWork = ['AL', 'CL', 'ML', 'OFF', 'COFF', 'NP', 'ABSENT', 'MISSING', 'INVALID'].includes(effectiveCode);

    if (!nonWork && hasBothValid) {
      if (dayType === 'OT') {
        const otStart = Math.ceil(effInMin / otStep) * otStep;
        const otEnd = Math.floor(effOutMin / otStep) * otStep;
        let rawOt = Math.max(0, otEnd - otStart);
        const brkCutMin = hhmmToMin(shift.otBreakAfter || '14:00');
        const brkDed = shift.otBreakMins ?? 60;
        if (brkDed > 0 && otStart < brkCutMin && otEnd > brkCutMin) rawOt = Math.max(0, rawOt - brkDed);
        if (rawOt >= 30) otDayMins = Math.floor(rawOt / otStep) * otStep;
        lateMins = 0;
      } else {
        if (shift.allowPreOT && effInMin <= preOtBeforeMin) preOTMins = Math.floor((startMin - effInMin) / otStep) * otStep;
        if (effOutMin >= postOtAfterMin) {
          let rawPostOt = Math.max(0, effOutMin - postOtFromMin);
          const nBrkMins = shift.nightOtBreakMins ?? 0;
          if (nBrkMins > 0) {
            const nBrkCut = relRuleDepart(shift.nightOtBreakAfter || '21:00', false);
            if (effOutMin > nBrkCut && postOtFromMin < nBrkCut) rawPostOt = Math.max(0, rawPostOt - nBrkMins);
          }
          postOTMins = Math.floor(rawPostOt / otStep) * otStep;
        }
        normalMins = Math.max(0, Math.min(effOutMin, endMinAbs) - Math.max(effInMin, startMin) - (shift.breakMins || 0));
      }
    }

    const dtObj = new Date(dayMs);
    return {
      id: empId, dateStr, dow, dayName: DAYS[dow], isNight, is24hShift, isHoliday,
      shortDate: `${MONTHS[dtObj.getUTCMonth()]} ${dtObj.getUTCDate()}`, dayNum: dtObj.getUTCDate(),
      shift, isManualRowShift, ov, dayType, chosenStatus, effectiveCode,
      rawInStr: rawInMs !== null ? msToHHMM(rawInMs) : '',
      rawOutStr: rawOutMs !== null ? msToHHMM(rawOutMs) : '',
      effInStr: ov.manualIn || (rawInMs !== null ? msToHHMM(rawInMs) : ''),
      effOutStr: ov.manualOut || (rawOutMs !== null ? msToHHMM(rawOutMs) : ''),
      outIsNextDay, after24hPrev,
      lateMins, issueMsg,
      hasHardIssue: ['MISSING', 'INVALID', 'ABSENT'].includes(effectiveCode) || (dayType === 'OFF' && hasBothValid),
      hasAnyAlert: !!issueMsg,
      normalHrs: round2(normalMins / 60),
      preOT: round2(preOTMins / 60),
      postOT: round2(postOTMins / 60),
      otDayHrs: round2(otDayMins / 60)
    };
  };

  window.getHoursCellHtml = function (r) {
    const normOT = round2(r.preOT + r.postOT);
    let h = '';
    if (r.normalHrs > 0) h += `<span style="font-weight:700;">${r.normalHrs.toFixed(1)}h</span> `;
    if (r.lateMins > 0 && r.effectiveCode === 'PR') h += `<span class="late-pill">Late ${r.lateMins}m</span> `;
    if (normOT > 0) h += `<span class="ot-pill">⚡ +${normOT.toFixed(2)}h (${fmtHM(normOT)})</span> `;
    if (r.otDayHrs > 0) h += `<span class="ot-pill ot-wknd">★ ${r.otDayHrs.toFixed(2)}h (${fmtHM(r.otDayHrs)}) OT</span>`;
    return h || `<span style="color:#cbd5e1;">—</span>`;
  };

  window.renderRowHtml = function (r, idx) {
    const dt = DAY_TYPES[r.dayType] || DAY_TYPES.WORK;
    const st = STATUS_META[r.effectiveCode] || STATUS_META.OFF;
    const shColStyle = SHIFT_COLOR_BADGE[r.shift.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo;
    const shIco = hhmmToMin(r.shift.end) <= hhmmToMin(r.shift.start) ? '🌙' : '☀️';
    const shLabel = `${shIco} ${r.shift.name}${r.isManualRowShift ? ' *' : ''}`;
    const inEd = !!r.ov.manualIn, outEd = !!r.ov.manualOut;
    const inW = r.effectiveCode === 'MISSING' && !r.effInStr;
    const outW = r.effectiveCode === 'MISSING' && !r.effOutStr;
    const hasNote = !!(r.ov.note && r.ov.note.trim());
    const ndStyle = r.outIsNextDay
      ? 'background:#7c3aed;color:#fff;border-color:#7c3aed;padding:4px 7px;font-size:11px;'
      : 'background:#f8fafc;color:#64748b;border-color:#cbd5e1;padding:4px 7px;font-size:11px;';

    return `<tr id="tsrow-${r.dateStr}" data-idx="${idx}" class="${getRowClasses(r, idx)}" onclick="selectRow(${idx}, false)">
      <td style="white-space:nowrap;">
        <div style="font-weight:700;">${r.shortDate} <span class="hint" style="display:inline;">${r.dayName}</span></div>
        ${r.isHoliday ? `<span style="font-size:10px; color:#a21caf; font-weight:700;">🎌 ${esc(state.config.holidayNames[r.dateStr] || 'Holiday')}</span>` : ''}
      </td>
      <td class="td-daytype"><button type="button" class="pill-btn ${dt.cls}" onclick="event.stopPropagation(); selectRow(${idx},false); onDayTypeClick(event,'${r.dateStr}')">${dt.ico} ${dt.label}</button></td>
      <td class="td-shift">
        <button type="button" class="pill-btn" style="background:${shColStyle}; max-width:170px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${r.isManualRowShift ? 'border:1.5px dashed #4f46e5;' : ''}"
          title="${r.isManualRowShift ? 'Manual Day Shift (Shift Tile වෙනස් නොවේ)' : 'Shift Tile Default'}"
          onclick="event.stopPropagation(); selectRow(${idx},false); openShiftPicker(event,'${r.dateStr}')">${esc(shLabel)}</button>
      </td>
      <td class="td-time">
        <div class="time-pair">
          <input type="text" maxlength="5" placeholder="--:--" data-role="in" class="t-box ${inEd ? 'edited' : ''} ${inW ? 'warn-empty' : ''}"
            value="${r.effInStr}" onfocus="selectRow(${idx},false); this.select()" onkeydown="onTimeKey(event, ${idx}, '${r.dateStr}', 'manualIn')"
            onblur="commitTimeBox(this, '${r.dateStr}', 'manualIn')" />
          <button type="button" tabindex="-1" data-reset="in" class="reset-mini" style="display:${inEd ? 'grid' : 'none'}" title="Reset" onclick="event.stopPropagation(); resetManualTime('${r.dateStr}','manualIn')">↺</button>
          <span style="color:#94a3b8;">→</span>
          <input type="text" maxlength="5" placeholder="--:--" data-role="out" class="t-box ${outEd ? 'edited' : ''} ${outW ? 'warn-empty' : ''}"
            value="${r.effOutStr}" onfocus="selectRow(${idx},false); this.select()" onkeydown="onTimeKey(event, ${idx}, '${r.dateStr}', 'manualOut')"
            onblur="commitTimeBox(this, '${r.dateStr}', 'manualOut')" />
          <button type="button" tabindex="-1" data-reset="out" class="reset-mini" style="display:${outEd ? 'grid' : 'none'}" title="Reset" onclick="event.stopPropagation(); resetManualTime('${r.dateStr}','manualOut')">↺</button>
          <button type="button" tabindex="-1" data-nextday="1" class="btn btn-sm" style="${ndStyle}" title="පහුවෙනිදා Out (24H / Next Day)" onclick="event.stopPropagation(); selectRow(${idx},false); toggleOutNextDay('${r.dateStr}')">${r.outIsNextDay ? '🌙 +1d' : '+1d'}</button>
        </div>
      </td>
      <td class="td-status"><button type="button" class="pill-btn ${st.cls}" onclick="event.stopPropagation(); selectRow(${idx},false); onStatusPillClick(event,'${r.dateStr}')">${st.ico} ${st.label}</button></td>
      <td class="num td-hrs">${getHoursCellHtml(r)}</td>
      <td class="td-note" style="text-align:center;">
        <button type="button" class="btn btn-sm" style="padding:4px 8px; ${hasNote ? 'background:#eef2ff;color:#4f46e5;border-color:#c7d2fe;' : 'color:#94a3b8;'}"
          title="${esc(r.ov.note || 'Add Note')}" onclick="event.stopPropagation(); selectRow(${idx},false); openNotePop(event,'${r.dateStr}')">${hasNote ? '📝' : '+'}</button>
      </td>
    </tr>`;
  };

  const origUpdateRowInPlace = window.updateRowInPlace;
  window.updateRowInPlace = function (dateStr, skipNext) {
    origUpdateRowInPlace(dateStr);
    const records = currentDates.map(d => computeDayRecord(selectedId, d));
    const r = records.find(x => x.dateStr === dateStr);
    const tr = document.getElementById('tsrow-' + dateStr);
    if (tr && r) {
      const ndBtn = tr.querySelector('button[data-nextday="1"]');
      if (ndBtn) {
        ndBtn.textContent = r.outIsNextDay ? '🌙 +1d' : '+1d';
        ndBtn.setAttribute('style', r.outIsNextDay
          ? 'background:#7c3aed;color:#fff;border-color:#7c3aed;padding:4px 7px;font-size:11px;'
          : 'background:#f8fafc;color:#64748b;border-color:#cbd5e1;padding:4px 7px;font-size:11px;');
      }
    }
    if (!skipNext) {
      const nextD = msToDateStr(dateStrToMs(dateStr) + 86400000);
      if (currentDates.includes(nextD)) window.updateRowInPlace(nextD, true);
    }
  };

  window.toggleOutNextDay = function (dateStr) {
    const r = computeDayRecord(selectedId, dateStr);
    const newNext = !r.outIsNextDay;
    const nextVal = newNext ? 'Y' : (r.rawOutStr ? 'N' : '');
    updateField(dateStr, 'outNextDay', nextVal);
  };

  const origResetManualTime = window.resetManualTime;
  window.resetManualTime = function (dateStr, field) {
    if (field === 'manualOut') {
      const k = `${selectedId}|${dateStr}`;
      if (state.overrides[k] && state.overrides[k].outNextDay) delete state.overrides[k].outNextDay;
    }
    origResetManualTime(dateStr, field);
  };

  const origOnShiftStartEndChange = window.onShiftStartEndChange;
  window.onShiftStartEndChange = function () {
    ensureExtraShiftInputs();
    origOnShiftStartEndChange();
    if (!document.getElementById('editShiftId').value) {
      const fEl = document.getElementById('shPostOtFrom');
      if (fEl) fEl.value = document.getElementById('shEnd').value || '17:00';
      renderShiftPreview();
    }
  };

  const origOpenShiftEditor = window.openShiftEditor;
  window.openShiftEditor = function (shiftId) {
    ensureExtraShiftInputs();
    origOpenShiftEditor(shiftId);
    const s = shiftId ? getShiftById(shiftId) : null;
    document.getElementById('shPostOtFrom').value = (s && s.postOtFrom) || (s && s.end) || '17:00';
    document.getElementById('shNightOtBreakAfter').value = (s && s.nightOtBreakAfter) || '21:00';
    document.getElementById('shNightOtBreakMins').value = (s && s.nightOtBreakMins !== undefined) ? s.nightOtBreakMins : 0;
    renderShiftPreview();
  };

  const origRenderShiftPreview = window.renderShiftPreview;
  window.renderShiftPreview = function () {
    origRenderShiftPreview();
    const pfEl = document.getElementById('shPostOtFrom');
    const nbEl = document.getElementById('shNightOtBreakMins');
    const naEl = document.getElementById('shNightOtBreakAfter');
    const prevEl = document.getElementById('shiftTimelinePreview');
    if (pfEl && prevEl) {
      prevEl.insertAdjacentHTML('beforeend', `<span class="rtag c-OT">⏱️ OT Count From ${pfEl.value}</span>`);
    }
    if (nbEl && naEl && prevEl && Number(nbEl.value) > 0) {
      prevEl.insertAdjacentHTML('beforeend', `<span class="rtag c-HD">🍽️ Night &gt;${naEl.value} (-${nbEl.value}m)</span>`);
    }
  };

  window.saveShift = function () {
    const id = document.getElementById('editShiftId').value || ('SH_' + Date.now());
    const name = document.getElementById('shName').value.trim();
    const start = document.getElementById('shStart').value, end = document.getElementById('shEnd').value;
    if (!name || !start || !end) { alert('Shift නම සහ Start/End වෙලාවන් දෙන්න!'); return; }
    const pfEl = document.getElementById('shPostOtFrom');
    const nbAfterEl = document.getElementById('shNightOtBreakAfter');
    const nbMinsEl = document.getElementById('shNightOtBreakMins');
    const obj = {
      id, name, start, end,
      color: document.getElementById('shColor').value || 'indigo',
      breakMins: parseInt(document.getElementById('shBreak').value) || 0,
      lateAfter: document.getElementById('shLateAfter').value || start,
      hdInFrom: document.getElementById('shHdInFrom').value || '09:00',
      hdInMax: document.getElementById('shHdInMax').value || '12:00',
      hdOutMin: document.getElementById('shHdOutMin').value || '12:00',
      slOutFrom: document.getElementById('shSlOutFrom').value || '15:00',
      slOutTo: document.getElementById('shSlOutTo').value || end,
      preOtBefore: document.getElementById('shPreOtBefore').value || start,
      postOtAfter: document.getElementById('shPostOtAfter').value || end,
      postOtFrom: (pfEl && pfEl.value) || end,
      otStep: Math.max(1, parseInt(document.getElementById('shOtStep').value) || 15),
      otBreakAfter: document.getElementById('shOtBreakAfter').value || '14:00',
      otBreakMins: parseInt(document.getElementById('shOtBreakMins').value) || 0,
      nightOtBreakAfter: (nbAfterEl && nbAfterEl.value) || '21:00',
      nightOtBreakMins: (nbMinsEl && parseInt(nbMinsEl.value)) || 0,
      satType: document.getElementById('shSatType').value,
      sunType: document.getElementById('shSunType').value,
      allowPreOT: document.getElementById('shAllowPreOT').checked,
      autoDetect: document.getElementById('shAutoDetect').checked
    };
    const idx = state.shifts.findIndex(s => s.id === id);
    if (idx >= 0) state.shifts[idx] = obj; else state.shifts.push(obj);
    closeShiftEditor(); saveState(); cloudSyncShifts(); refreshAll(); showToast('✅ Shift Save විය!');
  };

  ensureExtraShiftInputs();
  refreshAll();
})();
