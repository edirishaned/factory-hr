/* PulseTime Attendance — app.js (PART 1 of 2) */

const STORAGE_KEY = 'factory_att_sys_v5';
const LEGACY_KEYS = ['factory_att_sys_v4', 'factory_att_sys_v3', 'factory_att_sys_v2', 'factory_att_sys_v1'];
const CLOUD_CFG_KEY = 'pulsetime_firebase_cfg_v1';

// ලැප්ටොප් 4-5 කටම GitHub එකෙන් කෙලින්ම connect වීමට, firebaseConfig එක මෙතන null වෙනුවට දැමිය හැක:
const BAKED_FIREBASE_CONFIG = {
  apiKey: "AIzaSyASxRiguVfOW5UC_oEo6I1ocfh18qO26_E",
  authDomain: "factory-hr-1b7aa.firebaseapp.com",
  databaseURL: "https://factory-hr-1b7aa-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "factory-hr-1b7aa",
  storageBucket: "factory-hr-1b7aa.firebasestorage.app",
  messagingSenderId: "1047547785261",
  appId: "1:1047547785261:web:4b8cb6d54e7da7698148a4"
};

const DAY_TYPES = {
  WORK: { label: 'Work Day', cls: 'c-WORK', ico: '💼' },
  OFF:  { label: 'Off Day',  cls: 'c-OFF',  ico: '🌙' },
  OT:   { label: 'OT Day',   cls: 'c-OT',   ico: '⚡' },
  COV:  { label: 'Covering', cls: 'c-COV',  ico: '🔄' }
};

const STATUS_META = {
  AUTO:    { label: 'Auto',        cls: 'c-OFF',     ico: '✨' },
  PR:      { label: 'Full Day',    cls: 'c-PR',      ico: '✓' },
  SL:      { label: 'Short Leave', cls: 'c-SL',      ico: '◔' },
  HD:      { label: 'Half Day',    cls: 'c-HD',      ico: '◐' },
  COFF:    { label: 'Day Off',     cls: 'c-COFF',    ico: '🏖️' },
  AL:      { label: 'Annual',      cls: 'c-AL',      ico: '✈' },
  CL:      { label: 'Casual',      cls: 'c-CL',      ico: '☂' },
  ML:      { label: 'Medical',     cls: 'c-ML',      ico: '✚' },
  OFF:     { label: 'OFF',         cls: 'c-OFF',     ico: '—' },
  NP:      { label: 'No Pay',      cls: 'c-NP',      ico: '✕' },
  ABSENT:  { label: 'Absent',      cls: 'c-ABSENT',  ico: '!' },
  MISSING: { label: 'Missing',     cls: 'c-MISSING', ico: '⚠' },
  INVALID: { label: 'Invalid',     cls: 'c-INVALID', ico: '⚠' }
};

const SHIFT_COLOR_BADGE = {
  indigo:  '#eef2ff;color:#3730a3',
  emerald: '#d1fae5;color:#065f46',
  sky:     '#e0f2fe;color:#075985',
  amber:   '#fef3c7;color:#92400e',
  rose:    '#ffe4e6;color:#9f1239',
  violet:  '#f3e8ff;color:#6b21a8',
  teal:    '#ccfbf1;color:#115e59',
  crimson: '#fee2e2;color:#991b1b'
};

const PICKABLE_DAY_TYPES = ['WORK', 'OFF', 'OT', 'COV'];
const PICKABLE_STATUSES = ['AUTO', 'PR', 'SL', 'HD', 'AL', 'CL', 'ML', 'COFF', 'OFF', 'NP'];

function defaultShifts() {
  return [
    {
      id: 'S_720_1700', name: 'General 7:20 - 5:00', color: 'indigo',
      start: '07:20', end: '17:00', breakMins: 0,
      lateAfter: '07:25', hdInFrom: '09:00', hdInMax: '12:00',
      hdOutMin: '12:00', slOutFrom: '15:00', slOutTo: '16:50',
      preOtBefore: '06:50', postOtAfter: '17:30', otStep: 15,
      otBreakAfter: '14:00', otBreakMins: 60,
      satType: 'OT', sunType: 'OT', allowPreOT: true, autoDetect: true
    },
    {
      id: 'S_700_1900', name: 'Day 12H (7:00 - 7:00)', color: 'emerald',
      start: '07:00', end: '19:00', breakMins: 0,
      lateAfter: '07:05', hdInFrom: '09:00', hdInMax: '12:00',
      hdOutMin: '12:00', slOutFrom: '17:00', slOutTo: '18:50',
      preOtBefore: '06:30', postOtAfter: '19:30', otStep: 15,
      otBreakAfter: '14:00', otBreakMins: 60,
      satType: 'OT', sunType: 'OT', allowPreOT: true, autoDetect: true
    },
    {
      id: 'S_1900_0700', name: 'Night 12H (7PM - 7AM)', color: 'violet',
      start: '19:00', end: '07:00', breakMins: 0,
      lateAfter: '19:05', hdInFrom: '21:00', hdInMax: '01:00',
      hdOutMin: '01:00', slOutFrom: '05:00', slOutTo: '06:50',
      preOtBefore: '18:30', postOtAfter: '07:30', otStep: 15,
      otBreakAfter: '14:00', otBreakMins: 60,
      satType: 'OT', sunType: 'OT', allowPreOT: true, autoDetect: true
    }
  ];
}

function upgradeShift(s, idx = 0) {
  const cols = ['indigo', 'emerald', 'violet', 'sky', 'amber', 'rose', 'teal', 'crimson'];
  return {
    color: cols[idx % cols.length],
    breakMins: 0, lateAfter: s.start || '07:25',
    hdInFrom: s.hdInFrom || '09:00', hdInMax: s.hdInMax || '12:00',
    hdOutMin: s.hdOutMin || '12:00', slOutFrom: s.slOutFrom || '15:00', slOutTo: s.slOutTo || '16:50',
    preOtBefore: s.preOtBefore || '06:50', postOtAfter: s.postOtAfter || '17:30',
    otStep: s.otStep || 15, otBreakAfter: s.otBreakAfter || '14:00', otBreakMins: s.otBreakMins ?? 60,
    satType: s.satType || 'OT', sunType: s.sunType || 'OT',
    allowPreOT: s.allowPreOT !== false, autoDetect: s.autoDetect !== false,
    ...s
  };
}

function defaultState() {
  return {
    config: {
      startDate: '2026-11-26', endDate: '2026-12-25',
      holidays: ['2026-12-23', '2026-12-25'],
      holidayNames: { '2026-12-23': 'Unduvap Poya', '2026-12-25': 'Christmas Day' }
    },
    shifts: defaultShifts(),
    employees: {}, punches: {}, overrides: {}
  };
}

function loadState() {
  try {
    let raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const lk of LEGACY_KEYS) {
        const old = localStorage.getItem(lk);
        if (old) {
          const p = JSON.parse(old), d = defaultState();
          return {
            config: { ...d.config, ...(p.config || {}) },
            shifts: (p.shifts && p.shifts.length) ? p.shifts.map((s, i) => upgradeShift(s, i)) : defaultShifts(),
            employees: p.employees || {}, punches: p.punches || {}, overrides: p.overrides || {}
          };
        }
      }
      return defaultState();
    }
    const p = JSON.parse(raw), d = defaultState();
    return {
      config: { ...d.config, ...(p.config || {}) },
      shifts: (p.shifts && p.shifts.length) ? p.shifts.map((s, i) => upgradeShift(s, i)) : d.shifts,
      employees: p.employees || {}, punches: p.punches || {}, overrides: p.overrides || {}
    };
  } catch { return defaultState(); }
}

let state = loadState();
let selectedId = null;
let activeRowIdx = 0;
let currentDates = [];
let activePopDate = null;
let activeShiftDetailId = null;
let coveringModalDate = null;
let lastFocusEl = null;
let sdPickSelected = new Set();
let pendingConflictData = null;

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { showToast('⚠️ Storage full! Backup Save කර තබාගන්න.'); }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.style.display = 'block';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.style.display = 'none', 2800);
}

function ensureConflictModal() {
  if (document.getElementById('shiftConflictModal')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <div id="shiftConflictModal" class="modal-backdrop">
      <div class="modal-box" style="max-width:540px;">
        <div class="modal-head" style="background:#fff1f2; border-bottom-color:#fecdd3;">
          <div>
            <h3 style="margin:0; font-size:16px; color:#9f1239;">⛔ වෙනත් Shift එකක දැනටමත් සිටී!</h3>
            <div class="hint" style="color:#be123c;">කලින් Shift එකෙන් ඉවත් කර අලුත් එකට දාන්නද?</div>
          </div>
          <button type="button" class="btn btn-sm" onclick="closeConflictModal()">✕</button>
        </div>
        <div class="modal-body">
          <p class="hint" style="margin:0 0 10px; font-size:13px; color:var(--text);">
            පහත සේවකයින් දැනටමත් වෙනත් Shift Tile වල සිටී. කලින් Shift එකෙන් ඉවත් කරන්නේ නැතිව අලුත් Shift එකට Add කළ නොහැක:
          </p>
          <div id="conflictListBox" style="max-height:210px; overflow-y:auto; border:1px solid #fecdd3; border-radius:10px; background:#fffafa; margin-bottom:14px;"></div>
          <div id="conflictActionsBox" style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;"></div>
        </div>
      </div>
    </div>
  `);
}

// ==================== TIME & DATE HELPERS ====================
function dateStrToMs(s) { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }
function msToDateStr(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
function msToHHMM(ms) {
  const d = new Date(ms);
  return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
}
function hhmmToMin(s) {
  if (!s || !s.includes(':')) return 0;
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}
function minToHHMM(m) {
  const x = ((m % 1440) + 1440) % 1440;
  return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0');
}
function getDateRange(a, b) {
  const res = []; if (!a || !b) return res;
  let cur = dateStrToMs(a), end = dateStrToMs(b), guard = 0;
  while (cur <= end && guard++ < 65) { res.push(msToDateStr(cur)); cur += 86400000; }
  return res;
}
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseSmartTime(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let h = -1, m = -1;
  const clean = s.replace(/[.\s]/g, ':');
  if (/^\d{1,2}:\d{1,2}$/.test(clean)) { const p = clean.split(':'); h = +p[0]; m = +p[1]; }
  else if (/^\d{3,4}$/.test(s)) {
    if (s.length === 3) { h = +s[0]; m = +s.slice(1); } else { h = +s.slice(0, 2); m = +s.slice(2); }
  } else if (/^\d{1,2}$/.test(s)) { h = +s; m = 0; }
  if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  return null;
}

function parseWallDateTime(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return (val < 20000 || val > 80000) ? null : Math.round((val - 25569) * 86400000);
  if (val instanceof Date && !isNaN(val)) return Date.UTC(val.getFullYear(), val.getMonth(), val.getDate(), val.getHours(), val.getMinutes(), val.getSeconds());
  const s = String(val).trim();
  let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(?:\s*(AM|PM))?)?/i);
  if (m) {
    let [, y, mo, d, h = 0, mi = 0, se = 0, ap] = m; h = +h; mi = +mi; se = +se;
    if (ap) { if (ap.toUpperCase() === 'PM' && h < 12) h += 12; if (ap.toUpperCase() === 'AM' && h === 12) h = 0; }
    return Date.UTC(+y, +mo - 1, +d, h, mi, se);
  }
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})(?:[\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?(?:\s*(AM|PM))?)?/i);
  if (m) {
    let [, p1, p2, y, h = 0, mi = 0, se = 0, ap] = m; p1 = +p1; p2 = +p2; h = +h; mi = +mi; se = +se;
    let d, mo; if (p1 > 12) { d = p1; mo = p2; } else if (p2 > 12) { mo = p1; d = p2; } else { d = p1; mo = p2; }
    if (ap) { if (ap.toUpperCase() === 'PM' && h < 12) h += 12; if (ap.toUpperCase() === 'AM' && h === 12) h = 0; }
    return Date.UTC(+y, mo - 1, d, h, mi, se);
  }
  return null;
}

function getExistingShift(id) { return id ? state.shifts.find(s => s.id === id) || null : null; }
function getShiftById(id) { return getExistingShift(id) || state.shifts[0]; }
function round2(n) { return Math.round(n * 100) / 100; }

// ==================== CORE ATTENDANCE & OT ENGINE ====================
function computeDayRecord(empId, dateStr) {
  const emp = state.employees[empId] || { epf: empId, name: '', section: 'General', defaultShiftId: '' };
  const ov = state.overrides[`${empId}|${dateStr}`] || {};
  const isManualRowShift = !!(ov.shiftId && getExistingShift(ov.shiftId));
  const shift = getShiftById(ov.shiftId || emp.defaultShiftId);

  const startMin = hhmmToMin(shift.start);
  const endMinRaw = hhmmToMin(shift.end);
  const isNight = endMinRaw <= startMin;
  const endMinAbs = isNight ? endMinRaw + 1440 : endMinRaw;

  const relArrival = t => {
    const m = hhmmToMin(t);
    return (isNight && m < startMin - 180) ? m + 1440 : m;
  };
  const relDepart = t => {
    const m = hhmmToMin(t);
    if (isNight && m < startMin) return m + 1440;
    if (!isNight && m < startMin - 180) return m + 1440;
    return m;
  };
  const relPreOt = t => {
    const m = hhmmToMin(t);
    return (m > startMin) ? m - 1440 : m;
  };

  const lateAfterMin = relArrival(shift.lateAfter || shift.start);
  const hdInFromMin = relArrival(shift.hdInFrom || '09:00');
  const hdInMaxMin = relArrival(shift.hdInMax || '12:00');
  const hdOutMinMin = relDepart(shift.hdOutMin || '12:00');
  const slOutFromMin = relDepart(shift.slOutFrom || '15:00');
  const slOutToMin = relDepart(shift.slOutTo || '16:50');
  const preOtBeforeMin = relPreOt(shift.preOtBefore || shift.start);
  const postOtAfterMin = relDepart(shift.postOtAfter || shift.end);
  const otStep = Math.max(1, shift.otStep || 15);

  const dayMs = dateStrToMs(dateStr);
  const dow = new Date(dayMs).getUTCDay();
  const isHoliday = state.config.holidays.includes(dateStr);
  const defaultDayType = isHoliday ? 'OT' : (dow === 6 ? (shift.satType || 'OT') : (dow === 0 ? (shift.sunType || 'OT') : 'WORK'));
  const dayType = ov.dayType || defaultDayType;

  const shiftStartMs = dayMs + startMin * 60000;
  const shiftEndMs = dayMs + endMinAbs * 60000;
  const empPunches = state.punches[empId] || [];
  const winPunches = empPunches.filter(p => p.ts >= shiftStartMs - 5 * 3600000 && p.ts <= shiftEndMs + 7 * 3600000);

  let rawInMs = null, rawOutMs = null;
  if (winPunches.length >= 2 && (winPunches[winPunches.length - 1].ts - winPunches[0].ts) >= 10 * 60000) {
    rawInMs = winPunches[0].ts;
    rawOutMs = winPunches[winPunches.length - 1].ts;
  } else if (winPunches.length >= 1) {
    const p = winPunches[0], st = String(p.status || '').trim().toUpperCase();
    if (st === 'O' || st === 'OUT') rawOutMs = p.ts;
    else if (Math.abs(p.ts - shiftStartMs) <= Math.abs(p.ts - shiftEndMs)) rawInMs = p.ts;
    else rawOutMs = p.ts;
  }

  const toRelMin = ms => {
    const d = new Date(ms);
    const diff = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - dayMs) / 86400000);
    return diff * 1440 + d.getUTCHours() * 60 + d.getUTCMinutes();
  };

  const effInMin = ov.manualIn ? relArrival(ov.manualIn) : (rawInMs !== null ? toRelMin(rawInMs) : null);
  const effOutMin = ov.manualOut ? relDepart(ov.manualOut) : (rawOutMs !== null ? toRelMin(rawOutMs) : null);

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
      if (effOutMin >= postOtAfterMin) postOTMins = Math.floor((effOutMin - endMinAbs) / otStep) * otStep;
      normalMins = Math.max(0, Math.min(effOutMin, endMinAbs) - Math.max(effInMin, startMin) - (shift.breakMins || 0));
    }
  }

  const dtObj = new Date(dayMs);
  return {
    id: empId, dateStr, dow, dayName: DAYS[dow], isNight, isHoliday,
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
}

function computeEmployeeSummary(empId, dates) {
  let workDays = 0, fullDays = 0, covering = 0, covOff = 0, al = 0, cl = 0, ml = 0, sl = 0, hd = 0, absent = 0, offDays = 0;
  let lateCount = 0, lateMinsTotal = 0, normalHrs = 0, preOT = 0, postOT = 0, otDayHrs = 0, hardIssues = 0;

  for (const d of dates) {
    const r = computeDayRecord(empId, d);
    if (r.hasHardIssue) hardIssues++;
    if (r.lateMins > 0 && r.effectiveCode === 'PR') { lateCount++; lateMinsTotal += r.lateMins; }

    if (r.effectiveCode === 'COFF') covOff++;
    else if (r.effectiveCode === 'AL') al++;
    else if (r.effectiveCode === 'CL') cl++;
    else if (r.effectiveCode === 'ML') ml++;
    else if (r.effectiveCode === 'OFF') offDays++;
    else if (['NP', 'ABSENT', 'MISSING', 'INVALID'].includes(r.effectiveCode)) absent++;
    else if (r.dayType === 'COV') { covering++; workDays += (r.effectiveCode === 'HD' ? 0.5 : 1); }
    else if (r.effectiveCode === 'SL') { sl++; workDays += 1; }
    else if (r.effectiveCode === 'HD') { hd++; workDays += 0.5; }
    else if (r.effectiveCode === 'PR' && r.dayType !== 'OT') { fullDays++; workDays += 1; }

    normalHrs += r.normalHrs; preOT += r.preOT; postOT += r.postOT; otDayHrs += r.otDayHrs;
  }
  const totalNormOT = round2(preOT + postOT);
  const grandTotalOT = round2(totalNormOT + otDayHrs);

  return {
    id: empId, workDays: round2(workDays), fullDays, covering, covOff,
    al, cl, ml, leavesTotal: al + cl + ml, sl, hd, absent, offDays, hardIssues,
    lateCount, lateMinsTotal,
    normalHrs: round2(normalHrs), preOT: round2(preOT), postOT: round2(postOT),
    totalNormOT, otDayHrs: round2(otDayHrs), grandTotalOT
  };
}

// ==================== FILE UPLOAD & PARSING ====================
function parseCSVText(text) {
  const rows = []; let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') inQ = false; else cell += c; }
    else { if (c === '"') inQ = true; else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\r') {} else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function handleFile(file) {
  if (!file) return;
  const ext = file.name.split('.').pop().toLowerCase();
  if (ext === 'csv') {
    const r = new FileReader(); r.onload = e => processRawRows(parseCSVText(e.target.result)); r.readAsText(file);
  } else {
    if (typeof XLSX === 'undefined') { alert('Offline නිසා .CSV ලෙස upload කරන්න.'); return; }
    const r = new FileReader();
    r.onload = e => {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: false });
      processRawRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }));
    };
    r.readAsArrayBuffer(file);
  }
}

function processRawRows(rows) {
  if (!rows || rows.length < 2) { alert('දත්ත හමු නොවීය!'); return; }
  const h = rows[0].map(x => String(x || '').trim().toLowerCase());
  let idC = h.findIndex(x => x.includes('employee id') || x === 'epf' || x.includes('epf'));
  if (idC === -1) idC = h.findIndex(x => x.includes('employee code') || x === 'id');
  if (idC === -1) idC = 0;
  let dtC = h.findIndex(x => x.includes('date & time') || x.includes('datetime') || x.includes('time'));
  if (dtC === -1) dtC = h.findIndex(x => x.includes('date'));
  if (dtC === -1) dtC = 1;
  let stC = h.findIndex(x => x === 'status' || x.includes('in/out'));
  if (stC === -1) stC = 5;

  if (document.getElementById('chkReplacePunches').checked) state.punches = {};
  let added = 0;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i]; if (!r || r.length < 2) continue;
    const id = String(r[idC] ?? '').trim(); if (!id) continue;
    const ts = parseWallDateTime(r[dtC]); if (!ts) continue;
    if (!state.employees[id]) state.employees[id] = { epf: id, name: '', section: 'General', defaultShiftId: '' };
    if (!state.punches[id]) state.punches[id] = [];
    state.punches[id].push({ ts, status: String(r[stC] ?? '').trim() });
    added++;
  }
  for (const id of Object.keys(state.punches)) {
    state.punches[id].sort((a, b) => a.ts - b.ts);
    const dd = []; for (const p of state.punches[id]) if (!dd.length || dd[dd.length - 1].ts !== p.ts) dd.push(p);
    state.punches[id] = dd;
  }
  const ids = getSortedIds();
  if (ids.length && (!selectedId || !state.employees[selectedId])) selectedId = ids[0];
  saveState(); cloudSyncWhole(); refreshAll();
  showToast(`✅ Punches ${added} ක් සහ අංක ${ids.length} ක් Upload විය!`);
}

const dz = document.getElementById('dropzone');
dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('drag'); });
dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('drag'); if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]); });

// ==================== NAVIGATION & REFRESH ====================
function switchTab(name, btn) {
  closePopovers();
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById('tab-' + name).classList.add('active');
  document.querySelectorAll('.nav-pill').forEach(b => b.classList.remove('active'));
  const targetBtn = btn || document.querySelector(`.nav-pill[data-tab="${name}"]`);
  if (targetBtn) targetBtn.classList.add('active');
  if (name === 'timesheet') { renderEmpSidebar(); renderTimesheet(); }
  if (name === 'shifts') { renderShiftsGrid(); if (activeShiftDetailId) renderShiftDetail(); }
  if (name === 'summary') renderSummary();
  if (name === 'settings') { renderEmployeeManager(); renderHolidays(); }
}

function switchSubTab(name, btn) {
  document.querySelectorAll('.subpanel').forEach(p => p.classList.remove('active'));
  document.getElementById('sub-' + name).classList.add('active');
  document.querySelectorAll('.subtab').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function getSortedIds() { return Object.keys(state.employees).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); }
function getSections() { return Array.from(new Set(Object.values(state.employees).map(e => e.section || 'General'))).sort(); }

const AV_COLORS = [['#eef2ff', '#4f46e5'], ['#dcfce7', '#15803d'], ['#fef3c7', '#b45309'], ['#fce7f3', '#be185d'], ['#cffafe', '#0e7490'], ['#ede9fe', '#6d28d9']];
function avStyle(id) { let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % AV_COLORS.length; return `background:${AV_COLORS[h][0]};color:${AV_COLORS[h][1]};`; }
function empInit(emp) { return emp.name ? emp.name.trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('') : String(emp.epf).slice(-2); }

function refreshAll() {
  document.getElementById('cfgStartDate').value = state.config.startDate;
  document.getElementById('cfgEndDate').value = state.config.endDate;
  document.getElementById('headerPeriod').textContent = `${state.config.startDate} → ${state.config.endDate}`;
  populateDropdowns();
  renderDashboard();
  renderEmpSidebar();
  renderTimesheet();
  renderShiftsGrid();
  if (activeShiftDetailId) renderShiftDetail();
  renderSummary();
  renderEmployeeManager();
  renderHolidays();
}

function populateDropdowns() {
  const secs = getSections();
  ['tsSecFilter', 'sumSecFilter', 'empMgrSecFilter', 'sdPickSecFilter'].forEach(id => {
    const sel = document.getElementById(id); if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = `<option value="">All Sections</option>` + secs.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    if (secs.includes(cur)) sel.value = cur;
  });
}

function renderDashboard() {
  const ids = getSortedIds(), dates = getDateRange(state.config.startDate, state.config.endDate);
  let punches = 0, issues = 0, ot = 0; const issueList = [];
  for (const id of ids) {
    punches += (state.punches[id] || []).length;
    for (const d of dates) {
      const r = computeDayRecord(id, d);
      if (r.hasHardIssue) { issues++; if (issueList.length < 150) issueList.push(r); }
      ot += r.preOT + r.postOT + r.otDayHrs;
    }
  }
  document.getElementById('kpiEmp').textContent = ids.length;
  document.getElementById('kpiPunches').textContent = punches.toLocaleString();
  document.getElementById('kpiIssues').textContent = issues;
  document.getElementById('kpiOT').textContent = round2(ot).toFixed(1);

  const card = document.getElementById('issuesPreviewCard');
  if (issueList.length) {
    card.style.display = 'block';
    document.getElementById('issuesPreviewBody').innerHTML = issueList.map(r => {
      const emp = state.employees[r.id];
      const meta = STATUS_META[r.effectiveCode] || STATUS_META.MISSING;
      return `<tr>
        <td><b>#${esc(r.id)}</b></td>
        <td>${esc(emp.name || '-')} <span class="hint">(${esc(emp.section)})</span></td>
        <td>${r.shortDate} (${r.dayName})</td>
        <td><span class="pill-btn ${meta.cls}">${meta.ico} ${esc(r.issueMsg || meta.label)}</span></td>
        <td><button type="button" class="btn btn-sm btn-soft" onclick="openProfileAtDate('${escAttr(r.id)}','${r.dateStr}')">එම දවසට යන්න →</button></td>
      </tr>`;
    }).join('');
  } else card.style.display = 'none';
}

function jumpToIssues() {
  document.getElementById('tsIssueFilter').value = 'issues';
  switchTab('timesheet');
}

function openProfileAtDate(id, dateStr) {
  selectedId = id;
  switchTab('timesheet');
  if (dateStr && currentDates.length) {
    const idx = currentDates.indexOf(dateStr);
    if (idx >= 0) {
      selectRow(idx, true);
      const inBox = document.querySelector(`#tsrow-${dateStr} input[data-role="in"]`);
      if (inBox) setTimeout(() => inBox.focus(), 80);
    }
  }
}

// ==================== PROFILE TIMESHEET ====================
function getFilteredIds() {
  const q = (document.getElementById('tsSearch').value || '').trim().toLowerCase();
  const sec = document.getElementById('tsSecFilter').value;
  const issue = document.getElementById('tsIssueFilter').value;
  const dates = getDateRange(state.config.startDate, state.config.endDate);
  return getSortedIds().filter(id => {
    const e = state.employees[id];
    if (sec && e.section !== sec) return false;
    if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
    if (issue === 'issues') return dates.some(d => computeDayRecord(id, d).hasHardIssue);
    return true;
  });
}

function renderEmpSidebar() {
  const list = getFilteredIds(), dates = getDateRange(state.config.startDate, state.config.endDate);
  const el = document.getElementById('empSidebarList');
  if (!list.length) { el.innerHTML = '<div style="padding:20px; text-align:center;" class="hint">සේවකයින් නොමැත</div>'; return; }
  if (!selectedId || !state.employees[selectedId]) selectedId = list[0];

  el.innerHTML = list.map(id => {
    const e = state.employees[id];
    let iss = 0; for (const d of dates) if (computeDayRecord(id, d).hasHardIssue) iss++;
    return `<button type="button" class="rail-item ${id === selectedId ? 'active' : ''}" onclick="selectProfile('${escAttr(id)}')">
      <div class="avatar" style="${avStyle(id)}">${esc(empInit(e))}</div>
      <div class="rail-info">
        <div class="rail-num">#${esc(id)}</div>
        <div class="rail-sub">${esc(e.name || e.section)}</div>
      </div>
      ${iss ? `<span class="pill-btn c-MISSING" style="padding:2px 7px; font-size:11px;">${iss}</span>` : ''}
    </button>`;
  }).join('');
}

function selectProfile(id) { selectedId = id; activeRowIdx = 0; closePopovers(); renderEmpSidebar(); renderTimesheet(); }
function stepEmployee(dir) {
  const list = getFilteredIds(); if (!list.length) return;
  selectProfile(list[(list.indexOf(selectedId) + dir + list.length) % list.length]);
}

function renderTimesheet() {
  const tbody = document.getElementById('tsTableBody');
  const topTotals = document.getElementById('tsTotalsTop');
  const insPanel = document.getElementById('profileInsights');

  if (!selectedId || !state.employees[selectedId]) {
    document.getElementById('tsEmpTitle').textContent = 'දත්ත Upload කර අංකයක් තෝරන්න';
    document.getElementById('tsEmpMeta').textContent = '-';
    tbody.innerHTML = ''; topTotals.innerHTML = ''; insPanel.style.display = 'none'; return;
  }

  const emp = state.employees[selectedId];
  const defSh = getExistingShift(emp.defaultShiftId);
  const av = document.getElementById('tsAvatar');
  av.style = avStyle(selectedId); av.textContent = empInit(emp);
  document.getElementById('tsEmpTitle').textContent = `#${emp.epf}${emp.name ? ' — ' + emp.name : ''}`;
  document.getElementById('tsEmpMeta').textContent = defSh
    ? `${emp.section} · ${hhmmToMin(defSh.end) <= hhmmToMin(defSh.start) ? '🌙' : '☀️'} ${defSh.name} (${defSh.start}–${defSh.end})`
    : `${emp.section} · ⚠️ Shift Unassigned (Default: ${state.shifts[0].name})`;

  currentDates = getDateRange(state.config.startDate, state.config.endDate);
  if (activeRowIdx >= currentDates.length) activeRowIdx = 0;
  const records = currentDates.map(d => computeDayRecord(selectedId, d));

  insPanel.style.display = 'grid';
  renderProfileInsights(records);
  tbody.innerHTML = records.map((r, idx) => renderRowHtml(r, idx)).join('');
  updateActiveRowHighlight();
}

function renderProfileInsights(records) {
  const s = computeEmployeeSummary(selectedId, records.map(r => r.dateStr));
  document.getElementById('tsTotalsTop').innerHTML = `
    <div class="top-metric"><span>Work Days</span><strong style="color:#15803d">${s.workDays}</strong></div>
    <div class="top-metric"><span>Covering / Off</span><strong style="color:#1d4ed8">${s.covering} / ${s.covOff}</strong></div>
    <div class="top-metric"><span>Leaves (AL/CL/ML)</span><strong style="color:#4338ca">${s.al}/${s.cl}/${s.ml}</strong></div>
    <div class="top-metric"><span>SL / Half Day</span><strong style="color:#a16207">${s.sl} SL · ${s.hd} HD</strong></div>
    <div class="top-metric"><span>Late</span><strong style="color:${s.lateCount ? '#dc2626' : 'inherit'}">${s.lateCount}d (${s.lateMinsTotal}m)</strong></div>
    <div class="top-metric"><span>Normal OT</span><strong style="color:#4f46e5">${s.totalNormOT.toFixed(2)}h</strong></div>
    <div class="top-metric"><span>OT Day Hrs</span><strong style="color:#7c3aed">${s.otDayHrs.toFixed(2)}h</strong></div>
    <div class="top-metric hero-tot-ot"><span>⚡ TOTAL OT</span><strong>${s.grandTotalOT.toFixed(2)}h</strong></div>
  `;

  const total = Math.max(1, records.length);
  const segs = [
    { label: 'Full Day', val: s.fullDays, color: '#22c55e', bg: '#bbf7d0', tc: '#14532d' },
    { label: 'Covering', val: s.covering, color: '#3b82f6', bg: '#93c5fd', tc: '#1e3a8a' },
    { label: 'SL / HD',  val: s.sl + s.hd, color: '#f59e0b', bg: '#fde047', tc: '#713f12' },
    { label: 'Leaves',   val: s.leavesTotal + s.covOff, color: '#06b6d4', bg: '#67e8f9', tc: '#164e63' },
    { label: 'Issues',   val: s.absent, color: '#ef4444', bg: '#fca5a5', tc: '#7f1d1d' },
    { label: 'OFF',      val: s.offDays, color: '#94a3b8', bg: '#e2e8f0', tc: '#334155' }
  ];
  const R = 36, C = 2 * Math.PI * R; let offset = 0;
  const circles = segs.filter(x => x.val > 0).map(x => {
    const len = (x.val / total) * C;
    const svg = `<circle cx="50" cy="50" r="${R}" fill="transparent" stroke="${x.color}" stroke-width="12" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" />`;
    offset += len; return svg;
  }).join('');

  document.getElementById('donutChartBox').innerHTML = `
    <svg width="102" height="102" viewBox="0 0 100 100" style="transform:rotate(-90deg);">
      <circle cx="50" cy="50" r="${R}" fill="transparent" stroke="#f1f5f9" stroke-width="12"/>
      ${circles}
      <g transform="rotate(90 50 50)">
        <text x="50" y="48" text-anchor="middle" font-size="16" font-weight="800" fill="#0f172a">${s.workDays}</text>
        <text x="50" y="61" text-anchor="middle" font-size="8.5" font-weight="600" fill="#64748b">WORK</text>
      </g>
    </svg>`;

  document.getElementById('donutLegend').innerHTML = segs.map(x => `
    <div class="leg-item" style="background:${x.bg}; color:${x.tc};">
      <span class="leg-dot" style="background:${x.color};"></span><span>${x.label}: ${x.val}</span>
    </div>`).join('');

  document.getElementById('calStrip').innerHTML = records.map((r, i) => {
    let cls = (STATUS_META[r.effectiveCode] || STATUS_META.OFF).cls;
    if (r.dayType === 'COV' && r.effectiveCode === 'PR') cls = 'c-COV';
    if (r.dayType === 'OT' && r.effectiveCode === 'PR') cls = 'c-OT';
    const act = i === activeRowIdx ? 'cal-active' : '';
    return `<button type="button" id="cdot-${r.dateStr}" class="cal-dot ${cls} ${act}" title="${r.dateStr}" onclick="selectRow(${i}, true)">${r.dayNum}<span>${r.dayName.slice(0, 2)}</span></button>`;
  }).join('');

  const alerts = records.filter(r => r.hasAnyAlert);
  const attEl = document.getElementById('attentionPanel');
  if (alerts.length) {
    attEl.innerHTML = `<div class="alert-chip-list">${alerts.map(r => {
      const m = STATUS_META[r.effectiveCode] || STATUS_META.MISSING;
      const idx = records.findIndex(x => x.dateStr === r.dateStr);
      return `<button type="button" class="alert-chip ${m.cls}" onclick="selectRow(${idx}, true)">${m.ico} ${r.shortDate} · ${esc(r.issueMsg)}</button>`;
    }).join('')}</div>`;
  } else {
    attEl.innerHTML = `<div style="display:flex; align-items:center; gap:12px; padding:14px; background:#dcfce7; border-radius:12px; color:#14532d;">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.4"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
      <div><b>සියලුම දින සම්පූර්ණයි!</b><div class="hint" style="color:#166534;">අවුල් හෝ අඩු Punches නොමැත.</div></div>
    </div>`;
  }
}

function getRowClasses(r, idx) {
  const alertCls = r.hasHardIssue ? 'row-error' : (r.hasAnyAlert ? 'row-warn' : '');
  return `dt-${r.dayType} ${alertCls} ${idx === activeRowIdx ? 'kbd-active' : ''}`.trim();
}

function getHoursCellHtml(r) {
  const normOT = round2(r.preOT + r.postOT);
  let h = '';
  if (r.normalHrs > 0) h += `<span style="font-weight:700;">${r.normalHrs.toFixed(1)}h</span> `;
  if (r.lateMins > 0 && r.effectiveCode === 'PR') h += `<span class="late-pill">Late ${r.lateMins}m</span> `;
  if (normOT > 0) h += `<span class="ot-pill">⚡ +${normOT.toFixed(2)}h</span> `;
  if (r.otDayHrs > 0) h += `<span class="ot-pill ot-wknd">★ ${r.otDayHrs.toFixed(2)}h OT</span>`;
  return h || `<span style="color:#cbd5e1;">—</span>`;
}

function renderRowHtml(r, idx) {
  const dt = DAY_TYPES[r.dayType] || DAY_TYPES.WORK;
  const st = STATUS_META[r.effectiveCode] || STATUS_META.OFF;
  const shColStyle = SHIFT_COLOR_BADGE[r.shift.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo;
  const shIco = hhmmToMin(r.shift.end) <= hhmmToMin(r.shift.start) ? '🌙' : '☀️';
  const shLabel = `${shIco} ${r.shift.name}${r.isManualRowShift ? ' *' : ''}`;
  const inEd = !!r.ov.manualIn, outEd = !!r.ov.manualOut;
  const inW = r.effectiveCode === 'MISSING' && !r.effInStr;
  const outW = r.effectiveCode === 'MISSING' && !r.effOutStr;
  const hasNote = !!(r.ov.note && r.ov.note.trim());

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
      </div>
    </td>
    <td class="td-status"><button type="button" class="pill-btn ${st.cls}" onclick="event.stopPropagation(); selectRow(${idx},false); onStatusPillClick(event,'${r.dateStr}')">${st.ico} ${st.label}</button></td>
    <td class="num td-hrs">${getHoursCellHtml(r)}</td>
    <td class="td-note" style="text-align:center;">
      <button type="button" class="btn btn-sm" style="padding:4px 8px; ${hasNote ? 'background:#eef2ff;color:#4f46e5;border-color:#c7d2fe;' : 'color:#94a3b8;'}"
        title="${esc(r.ov.note || 'Add Note')}" onclick="event.stopPropagation(); selectRow(${idx},false); openNotePop(event,'${r.dateStr}')">${hasNote ? '📝' : '+'}</button>
    </td>
  </tr>`;
}

function selectRow(idx, scrollInto) {
  if (!currentDates.length) return;
  activeRowIdx = Math.max(0, Math.min(currentDates.length - 1, idx));
  updateActiveRowHighlight();
  if (scrollInto) {
    const tr = document.getElementById('tsrow-' + currentDates[activeRowIdx]);
    if (tr) tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function updateActiveRowHighlight() {
  document.querySelectorAll('#tsTableBody tr').forEach((tr, i) => tr.classList.toggle('kbd-active', i === activeRowIdx));
  document.querySelectorAll('.cal-dot').forEach((dot, i) => dot.classList.toggle('cal-active', i === activeRowIdx));
  const d = currentDates[activeRowIdx];
  if (d) document.getElementById('activeRowHint').innerHTML = `Active: <b>${d}</b> · <kbd>Tab</kbd> Next Box | <kbd>W</kbd> Work <kbd>O</kbd> Off <kbd>T</kbd> OT <kbd>C</kbd> Covering`;
}

function onTimeKey(e, idx, dateStr, field) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const ok = commitTimeBox(e.target, dateStr, field);
    if (!ok) return;
    if (field === 'manualIn') {
      const outBox = document.querySelector(`#tsrow-${dateStr} input[data-role="out"]`);
      if (outBox) outBox.focus();
    } else {
      e.target.blur();
      selectRow(idx + 1, true);
    }
  } else if (e.key === 'Escape') {
    e.target.blur();
  }
}

function commitTimeBox(input, dateStr, field) {
  const recBefore = computeDayRecord(selectedId, dateStr);
  const rawVal = field === 'manualIn' ? recBefore.rawInStr : recBefore.rawOutStr;
  const val = input.value.trim();
  if (val === '') {
    if ((state.overrides[`${selectedId}|${dateStr}`] || {})[field]) updateField(dateStr, field, '');
    return true;
  }
  const parsed = parseSmartTime(val);
  if (parsed === null) {
    showToast('⚠️ වැරදි වේලාවක්! (උදා: 0730 හෝ 17:30)');
    input.value = field === 'manualIn' ? recBefore.effInStr : recBefore.effOutStr;
    return false;
  }
  input.value = parsed;
  updateField(dateStr, field, parsed === rawVal ? '' : parsed);
  return true;
}

function resetManualTime(dateStr, field) {
  updateField(dateStr, field, '');
  const r = computeDayRecord(selectedId, dateStr);
  const role = field === 'manualIn' ? 'in' : 'out';
  const box = document.querySelector(`#tsrow-${dateStr} input[data-role="${role}"]`);
  if (box) box.value = field === 'manualIn' ? r.effInStr : r.effOutStr;
}

function updateField(dateStr, field, val) {
  const key = `${selectedId}|${dateStr}`;
  if (!state.overrides[key]) state.overrides[key] = {};
  if (!val || (field === 'status' && val === 'AUTO')) delete state.overrides[key][field];
  else state.overrides[key][field] = val;
  if (!Object.keys(state.overrides[key]).length) delete state.overrides[key];
  saveState();
  cloudSyncOverride(key, state.overrides[key] || null);
  updateRowInPlace(dateStr);
}

function updateRowInPlace(dateStr) {
  const records = currentDates.map(d => computeDayRecord(selectedId, d));
  const idx = records.findIndex(x => x.dateStr === dateStr);
  const tr = document.getElementById('tsrow-' + dateStr);
  if (tr && idx >= 0) {
    const r = records[idx];
    tr.className = getRowClasses(r, idx);

    const dt = DAY_TYPES[r.dayType] || DAY_TYPES.WORK;
    const dtBtn = tr.querySelector('.td-daytype button');
    if (dtBtn) { dtBtn.className = `pill-btn ${dt.cls}`; dtBtn.textContent = `${dt.ico} ${dt.label}`; }

    const shBtn = tr.querySelector('.td-shift button');
    if (shBtn) {
      const shCol = SHIFT_COLOR_BADGE[r.shift.color || 'indigo'] || SHIFT_COLOR_BADGE.indigo;
      const shIco = hhmmToMin(r.shift.end) <= hhmmToMin(r.shift.start) ? '🌙' : '☀️';
      const borderSt = r.isManualRowShift ? 'border:1.5px dashed #4f46e5;' : '';
      shBtn.setAttribute('style', `background:${shCol}; max-width:170px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ${borderSt}`);
      shBtn.textContent = `${shIco} ${r.shift.name}${r.isManualRowShift ? ' *' : ''}`;
    }

    const inBox = tr.querySelector('input[data-role="in"]');
    const outBox = tr.querySelector('input[data-role="out"]');
    const rstIn = tr.querySelector('button[data-reset="in"]');
    const rstOut = tr.querySelector('button[data-reset="out"]');
    const inEd = !!r.ov.manualIn, outEd = !!r.ov.manualOut;
    const inW = r.effectiveCode === 'MISSING' && !r.effInStr;
    const outW = r.effectiveCode === 'MISSING' && !r.effOutStr;

    if (inBox) {
      inBox.className = `t-box ${inEd ? 'edited' : ''} ${inW ? 'warn-empty' : ''}`;
      if (document.activeElement !== inBox) inBox.value = r.effInStr;
    }
    if (outBox) {
      outBox.className = `t-box ${outEd ? 'edited' : ''} ${outW ? 'warn-empty' : ''}`;
      if (document.activeElement !== outBox) outBox.value = r.effOutStr;
    }
    if (rstIn) rstIn.style.display = inEd ? 'grid' : 'none';
    if (rstOut) rstOut.style.display = outEd ? 'grid' : 'none';

    const st = STATUS_META[r.effectiveCode] || STATUS_META.OFF;
    const stBtn = tr.querySelector('.td-status button');
    if (stBtn) { stBtn.className = `pill-btn ${st.cls}`; stBtn.textContent = `${st.ico} ${st.label}`; }

    const hrsTd = tr.querySelector('.td-hrs');
    if (hrsTd) hrsTd.innerHTML = getHoursCellHtml(r);

    const noteBtn = tr.querySelector('.td-note button');
    const hasNote = !!(r.ov.note && r.ov.note.trim());
    if (noteBtn) {
      noteBtn.textContent = hasNote ? '📝' : '+';
      noteBtn.setAttribute('style', `padding:4px 8px; ${hasNote ? 'background:#eef2ff;color:#4f46e5;border-color:#c7d2fe;' : 'color:#94a3b8;'}`);
    }
  }
  renderProfileInsights(records);
  renderDashboard();
}

function jumpNextRowIssue() {
  if (!selectedId || !currentDates.length) return;
  for (let step = 1; step <= currentDates.length; step++) {
    const idx = (activeRowIdx + step) % currentDates.length;
    if (computeDayRecord(selectedId, currentDates[idx]).hasAnyAlert) { selectRow(idx, true); return; }
  }
  showToast('✅ මෙම සේවකයාට අවුල් දින කිසිවක් නැත!');
}
/* PulseTime Attendance — app.js (PART 2 of 2) */

// ==================== COVERING & DAY OFF PAIR ====================
function openCoveringModal(dateStr) {
  closePopovers(); coveringModalDate = dateStr;
  const r = computeDayRecord(selectedId, dateStr);
  const isWkndOrHol = (r.dow === 0 || r.dow === 6 || r.isHoliday);
  document.getElementById('covWorkDate').value = isWkndOrHol ? dateStr : '';
  document.getElementById('covOffDate').value = isWkndOrHol ? '' : dateStr;
  document.getElementById('covModalSub').textContent = `තෝරාගත් දිනය: ${dateStr} (${r.dayName})`;
  document.getElementById('coveringModal').classList.add('open');
  setTimeout(() => document.getElementById(isWkndOrHol ? 'covOffDate' : 'covWorkDate').focus(), 40);
}
function closeCoveringModal() { document.getElementById('coveringModal').classList.remove('open'); }

function saveCoveringPair(mode) {
  if (mode === 'onlyOffHere') {
    const k = `${selectedId}|${coveringModalDate}`;
    state.overrides[k] = { ...(state.overrides[k] || {}), dayType: 'OFF', status: 'COFF' };
    saveState(); cloudSyncOverride(k, state.overrides[k]);
    closeCoveringModal(); renderTimesheet(); renderDashboard();
    showToast('🏖️ Day Off (Covering Off) සැකසුණි!');
    return;
  }
  const workD = document.getElementById('covWorkDate').value;
  const offD = document.getElementById('covOffDate').value;
  if (!workD && !offD) { alert('අවම වශයෙන් එක් දිනයක්වත් තෝරන්න!'); return; }

  if (workD) {
    const kw = `${selectedId}|${workD}`, cur = state.overrides[kw] || {};
    state.overrides[kw] = { ...cur, dayType: 'COV', note: cur.note || (offD ? `Cov ↔ ${offD.slice(5)}` : 'Covering Day') };
    if (state.overrides[kw].status === 'COFF') delete state.overrides[kw].status;
    cloudSyncOverride(kw, state.overrides[kw]);
  }
  if (offD) {
    const ko = `${selectedId}|${offD}`, cur = state.overrides[ko] || {};
    state.overrides[ko] = { ...cur, dayType: 'OFF', status: 'COFF', note: cur.note || (workD ? `DayOff ↔ ${workD.slice(5)}` : 'Covering Day Off') };
    cloudSyncOverride(ko, state.overrides[ko]);
  }
  saveState(); closeCoveringModal(); renderTimesheet(); renderDashboard();
  showToast('✅ Covering & Day Off Save විය!');
}

// ==================== POPOVERS (Manual Day Shift NEVER alters Shift Tile!) ====================
function onDayTypeClick(e, dateStr) {
  e.stopPropagation(); closePopovers(); activePopDate = dateStr; lastFocusEl = e.currentTarget;
  document.getElementById('dayTypePopGrid').innerHTML = PICKABLE_DAY_TYPES.map(c =>
    `<button type="button" class="pop-opt ${DAY_TYPES[c].cls}" onclick="pickDayType('${c}')">${DAY_TYPES[c].ico} ${DAY_TYPES[c].label}</button>`
  ).join('');
  const pop = document.getElementById('dayTypePopover');
  positionPopover(pop, e.currentTarget);
  pop.querySelector('button').focus();
}
function pickDayType(c) {
  const d = activePopDate; closePopovers();
  if (c === 'COV') { openCoveringModal(d); return; }
  if (d) {
    const k = `${selectedId}|${d}`;
    if (state.overrides[k] && state.overrides[k].status === 'COFF' && c !== 'OFF') delete state.overrides[k].status;
    updateField(d, 'dayType', c);
  }
}

function onStatusPillClick(e, dateStr) {
  e.stopPropagation(); closePopovers(); activePopDate = dateStr; lastFocusEl = e.currentTarget;
  document.getElementById('statusPopGrid').innerHTML = PICKABLE_STATUSES.map(c =>
    `<button type="button" class="pop-opt ${STATUS_META[c].cls}" onclick="pickStatus('${c}')">${STATUS_META[c].ico} ${STATUS_META[c].label}</button>`
  ).join('');
  const pop = document.getElementById('statusPopover');
  positionPopover(pop, e.currentTarget);
  pop.querySelector('button').focus();
}
function pickStatus(c) { if (activePopDate) updateField(activePopDate, 'status', c); closePopovers(); }

function openShiftPicker(e, dateStr) {
  e.stopPropagation(); closePopovers(); activePopDate = dateStr; lastFocusEl = e.currentTarget;
  const pop = document.getElementById('shiftPickerPopover');
  const inp = document.getElementById('shiftPickerSearch');
  inp.value = '';
  renderShiftPickerList();
  positionPopover(pop, e.currentTarget);
  inp.focus();
}
function renderShiftPickerList() {
  const q = (document.getElementById('shiftPickerSearch').value || '').trim().toLowerCase();
  const r = computeDayRecord(selectedId, activePopDate);
  const emp = state.employees[selectedId];
  const defSh = getShiftById(emp.defaultShiftId);
  const filtered = state.shifts.filter(s => !q || s.name.toLowerCase().includes(q) || s.start.includes(q) || s.end.includes(q));
  let html = '';
  if (r.isManualRowShift && !q) {
    html += `<button type="button" class="sh-pick-opt" style="background:#f0fdf4; border-color:#86efac; color:#166534;" onclick="pickRowShift('')">
      <span>↺ Reset to Tile Default (${esc(defSh.name)})</span><small>Auto</small>
    </button>`;
  }
  html += filtered.length ? filtered.map(s => {
    const ico = hhmmToMin(s.end) <= hhmmToMin(s.start) ? '🌙' : '☀️';
    return `<button type="button" class="sh-pick-opt ${s.id === r.shift.id ? 'cur' : ''}" onclick="pickRowShift('${escAttr(s.id)}')">
      <span>${ico} ${esc(s.name)}</span><small style="color:#64748b">${s.start}–${s.end}</small>
    </button>`;
  }).join('') : '<div class="hint" style="padding:8px;">හමු නොවීය</div>';
  document.getElementById('shiftPickerList').innerHTML = html;
}
function pickRowShift(shId) {
  if (activePopDate) updateField(activePopDate, 'shiftId', shId);
  closePopovers();
}
document.getElementById('shiftPickerSearch').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); const f = document.querySelector('#shiftPickerList .sh-pick-opt'); if (f) f.click(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); const f = document.querySelector('#shiftPickerList .sh-pick-opt'); if (f) f.focus(); }
  else if (e.key === 'Escape') { closePopovers(); if (lastFocusEl) lastFocusEl.focus(); }
});

function openNotePop(e, dateStr) {
  e.stopPropagation(); closePopovers(); activePopDate = dateStr; lastFocusEl = e.currentTarget;
  const inp = document.getElementById('notePopInput');
  inp.value = (state.overrides[`${selectedId}|${dateStr}`] || {}).note || '';
  positionPopover(document.getElementById('notePopover'), e.currentTarget || document.getElementById('tsrow-' + dateStr));
  inp.focus();
}
function saveNotePop() { if (activePopDate) updateField(activePopDate, 'note', document.getElementById('notePopInput').value.trim()); closePopovers(); }
function positionPopover(pop, anchor) {
  pop.style.display = 'block';
  const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = Math.min(window.innerWidth - pw - 14, Math.max(10, r.left)) + 'px';
  pop.style.top = Math.max(10, (r.bottom + ph + 10 < window.innerHeight) ? r.bottom + 6 : r.top - ph - 6) + 'px';
}
function closePopovers() {
  ['dayTypePopover', 'statusPopover', 'shiftPickerPopover', 'notePopover'].forEach(id => document.getElementById(id).style.display = 'none');
}
document.addEventListener('click', e => { if (!e.target.closest('.popover')) closePopovers(); });

// ==================== KEYBOARD NAVIGATION ====================
document.getElementById('notePopInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); saveNotePop(); }
  if (e.key === 'Escape') closePopovers();
});
document.getElementById('tsSearch').addEventListener('keydown', e => {
  if (e.key === 'Enter') { const list = getFilteredIds(); if (list.length) { selectProfile(list[0]); e.target.blur(); } }
  if (e.key === 'Escape') e.target.blur();
});

document.addEventListener('keydown', e => {
  if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
    e.preventDefault(); switchTab(['upload', 'timesheet', 'shifts', 'summary', 'settings'][Number(e.key) - 1]); return;
  }
  if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); stepEmployee(e.key === 'ArrowRight' ? 1 : -1); return;
  }
  if (e.altKey && e.key.toLowerCase() === 'm') {
    e.preventDefault();
    const dates = getDateRange(state.config.startDate, state.config.endDate), ids = getSortedIds();
    const sIdx = Math.max(0, ids.indexOf(selectedId));
    for (let s = 1; s <= ids.length; s++) {
      const id = ids[(sIdx + s) % ids.length];
      const badD = dates.find(d => computeDayRecord(id, d).hasHardIssue);
      if (badD) { openProfileAtDate(id, badD); return; }
    }
    showToast('✅ අවුල් ඇති කිසිවෙකු නැත!');
    return;
  }
  if (e.key === 'Escape') { closePopovers(); closeCoveringModal(); closeCloudModal(); closeConflictModal(); return; }

  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
  if (!document.getElementById('tab-timesheet').classList.contains('active')) return;
  if (!selectedId || !currentDates.length) return;
  if (tag === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return;

  const k = e.key.toLowerCase(), d = currentDates[activeRowIdx];
  if (e.key === 'ArrowDown') { e.preventDefault(); selectRow(activeRowIdx + 1, true); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); selectRow(activeRowIdx - 1, true); }
  else if (e.key === 'Enter' || k === 'i') {
    e.preventDefault();
    const inBox = document.querySelector(`#tsrow-${d} input[data-role="in"]`);
    if (inBox) inBox.focus();
  }
  else if (k === '/') { e.preventDefault(); document.getElementById('tsSearch').focus(); document.getElementById('tsSearch').select(); }
  else if (k === ']') { e.preventDefault(); stepEmployee(1); }
  else if (k === '[') { e.preventDefault(); stepEmployee(-1); }
  else if (k === 'j') { e.preventDefault(); jumpNextRowIssue(); }
  else if (k === 'n') { e.preventDefault(); openNotePop({ stopPropagation: () => {} }, d); }
  else if (k === 'w') { updateField(d, 'dayType', 'WORK'); showToast('💼 Work Day'); }
  else if (k === 'o') { updateField(d, 'dayType', 'OFF'); showToast('🌙 Off Day'); }
  else if (k === 't') { updateField(d, 'dayType', 'OT'); showToast('⚡ OT Day'); }
  else if (k === 'c') { openCoveringModal(d); }
  else if (k === 'f') { updateField(d, 'status', 'PR'); showToast('✓ Full Day'); }
  else if (k === 's') { updateField(d, 'status', 'SL'); showToast('◔ Short Leave'); }
  else if (k === 'h') { updateField(d, 'status', 'HD'); showToast('◐ Half Day'); }
  else if (k === 'a') { updateField(d, 'status', 'AL'); showToast('✈ Annual Leave'); }
  else if (k === 'l') { updateField(d, 'status', 'CL'); showToast('☂ Casual Leave'); }
  else if (k === 'm') { updateField(d, 'status', 'ML'); showToast('✚ Medical Leave'); }
  else if (k === 'k') { updateField(d, 'status', 'COFF'); showToast('🏖️ Day Off'); }
  else if (k === 'p') { updateField(d, 'status', 'NP'); showToast('✕ No Pay'); }
  else if (k === 'x' || k === '0') { updateField(d, 'dayType', ''); updateField(d, 'status', 'AUTO'); showToast('↺ Auto'); }
});

// ==================== SHIFTS TILES & CONFLICT MOVE POPUP ====================
function renderShiftsGrid() {
  const counts = {};
  for (const e of Object.values(state.employees)) if (e.defaultShiftId) counts[e.defaultShiftId] = (counts[e.defaultShiftId] || 0) + 1;

  document.getElementById('shiftsGrid').innerHTML = state.shifts.map(s => {
    const night = hhmmToMin(s.end) <= hhmmToMin(s.start);
    const cnt = counts[s.id] || 0;
    const col = s.color || 'indigo';
    return `<button type="button" class="shift-tile sh-${col}" onclick="openShiftDetail('${escAttr(s.id)}')">
      <div class="shift-tile-top">
        <div class="shift-ico">${night ? '🌙' : '☀️'}</div>
        <span class="shift-tile-staff">👥 ${cnt} Staff</span>
      </div>
      <div>
        <div class="shift-tile-title">${esc(s.name)}</div>
        <div class="shift-tile-time">${s.start} → ${s.end}</div>
      </div>
      <div class="shift-rule-tags">
        <span class="rtag">Late > ${s.lateAfter}</span>
        <span class="rtag">HD: &lt;${s.hdInMax} / &gt;${s.hdOutMin}</span>
        <span class="rtag">SL: ${s.slOutFrom}</span>
        <span class="rtag">OT > ${s.postOtAfter}</span>
      </div>
      <div style="font-size:12px; font-weight:700; opacity:0.92; margin-top:auto;">Click කර Staff Add / Remove කරන්න →</div>
    </button>`;
  }).join('');
}

function openShiftEditor(shiftId) {
  document.getElementById('shiftEditorCard').style.display = 'block';
  if (shiftId) {
    const s = getShiftById(shiftId);
    document.getElementById('shiftEditorTitle').textContent = `✏️ ${s.name} වෙනස් කරන්න`;
    document.getElementById('editShiftId').value = s.id;
    document.getElementById('shName').value = s.name;
    document.getElementById('shStart').value = s.start;
    document.getElementById('shEnd').value = s.end;
    document.getElementById('shBreak').value = s.breakMins || 0;
    document.getElementById('shColor').value = s.color || 'indigo';
    document.getElementById('shLateAfter').value = s.lateAfter || s.start;
    document.getElementById('shHdInFrom').value = s.hdInFrom || '09:00';
    document.getElementById('shHdInMax').value = s.hdInMax || '12:00';
    document.getElementById('shHdOutMin').value = s.hdOutMin || '12:00';
    document.getElementById('shSlOutFrom').value = s.slOutFrom || '15:00';
    document.getElementById('shSlOutTo').value = s.slOutTo || '16:50';
    document.getElementById('shPreOtBefore').value = s.preOtBefore || '06:50';
    document.getElementById('shPostOtAfter').value = s.postOtAfter || '17:30';
    document.getElementById('shOtStep').value = s.otStep || 15;
    document.getElementById('shOtBreakAfter').value = s.otBreakAfter || '14:00';
    document.getElementById('shOtBreakMins').value = s.otBreakMins ?? 60;
    document.getElementById('shSatType').value = s.satType || 'OT';
    document.getElementById('shSunType').value = s.sunType || 'OT';
    document.getElementById('shAllowPreOT').checked = !!s.allowPreOT;
    document.getElementById('shAutoDetect').checked = s.autoDetect !== false;
  } else {
    document.getElementById('shiftEditorTitle').textContent = '➕ නව Shift එකක් (වෙලාවන් දී හදන්න)';
    document.getElementById('editShiftId').value = '';
    document.getElementById('shName').value = '';
    document.getElementById('shStart').value = '07:20';
    document.getElementById('shEnd').value = '17:00';
    document.getElementById('shBreak').value = '0';
    document.getElementById('shColor').value = 'indigo';
    document.getElementById('shOtStep').value = '15';
    document.getElementById('shOtBreakAfter').value = '14:00';
    document.getElementById('shOtBreakMins').value = '60';
    onShiftStartEndChange();
  }
  renderShiftPreview();
}
function closeShiftEditor() { document.getElementById('shiftEditorCard').style.display = 'none'; }

function onShiftStartEndChange() {
  if (document.getElementById('editShiftId').value) { renderShiftPreview(); return; }
  const st = hhmmToMin(document.getElementById('shStart').value || '07:20');
  const en = hhmmToMin(document.getElementById('shEnd').value || '17:00');
  const isN = en <= st;
  document.getElementById('shLateAfter').value = minToHHMM(st + 5);
  document.getElementById('shHdInFrom').value = minToHHMM(st + 100);
  document.getElementById('shHdInMax').value = isN ? minToHHMM(st + 360) : '12:00';
  document.getElementById('shHdOutMin').value = isN ? minToHHMM(st + 360) : '12:00';
  document.getElementById('shSlOutFrom').value = minToHHMM(en - 120);
  document.getElementById('shSlOutTo').value = minToHHMM(en - 10);
  document.getElementById('shPreOtBefore').value = minToHHMM(st - 30);
  document.getElementById('shPostOtAfter').value = minToHHMM(en + 30);
  renderShiftPreview();
}

function renderShiftPreview() {
  const st = document.getElementById('shStart').value, en = document.getElementById('shEnd').value;
  const late = document.getElementById('shLateAfter').value;
  const hdMax = document.getElementById('shHdInMax').value;
  const hdOut = document.getElementById('shHdOutMin').value;
  const slF = document.getElementById('shSlOutFrom').value;
  const ot = document.getElementById('shPostOtAfter').value;
  const brk = document.getElementById('shOtBreakAfter').value;
  const brkM = document.getElementById('shOtBreakMins').value;
  document.getElementById('shiftTimelinePreview').innerHTML = `
    <b>⏱️ Preview:</b>
    <span class="rtag c-PR">Start ${st}</span>
    <span class="rtag c-NP">Late &gt; ${late}</span>
    <span class="rtag c-HD">Morning HD &lt; ${hdMax} | Eve HD &gt; ${hdOut}</span>
    <span class="rtag c-SL">Eve SL: ${slF}–${en}</span>
    <span class="rtag c-OT">OT &gt; ${ot} · Sat/Sun &gt;${brk} (-${brkM}m)</span>
  `;
}

function saveShift() {
  const id = document.getElementById('editShiftId').value || ('SH_' + Date.now());
  const name = document.getElementById('shName').value.trim();
  const start = document.getElementById('shStart').value, end = document.getElementById('shEnd').value;
  if (!name || !start || !end) { alert('Shift නම සහ Start/End වෙලාවන් දෙන්න!'); return; }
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
    otStep: Math.max(1, parseInt(document.getElementById('shOtStep').value) || 15),
    otBreakAfter: document.getElementById('shOtBreakAfter').value || '14:00',
    otBreakMins: parseInt(document.getElementById('shOtBreakMins').value) || 0,
    satType: document.getElementById('shSatType').value,
    sunType: document.getElementById('shSunType').value,
    allowPreOT: document.getElementById('shAllowPreOT').checked,
    autoDetect: document.getElementById('shAutoDetect').checked
  };
  const idx = state.shifts.findIndex(s => s.id === id);
  if (idx >= 0) state.shifts[idx] = obj; else state.shifts.push(obj);
  closeShiftEditor(); saveState(); cloudSyncShifts(); refreshAll(); showToast('✅ Shift Save විය!');
}

function openShiftDetail(shiftId) {
  activeShiftDetailId = shiftId;
  sdPickSelected.clear();
  document.getElementById('shiftsGridView').style.display = 'none';
  document.getElementById('shiftDetailView').style.display = 'block';
  renderShiftDetail();
}
function closeShiftDetail() {
  activeShiftDetailId = null;
  document.getElementById('shiftDetailView').style.display = 'none';
  document.getElementById('shiftsGridView').style.display = 'block';
  renderShiftsGrid();
}
function editCurrentShift() { const id = activeShiftDetailId; closeShiftDetail(); openShiftEditor(id); }
function deleteCurrentShift() {
  if (state.shifts.length <= 1) { alert('අවම Shift 1ක්වත් තිබිය යුතුය!'); return; }
  if (!confirm('මෙම Shift එක Delete කරන්නද?')) return;
  const delId = activeShiftDetailId;
  state.shifts = state.shifts.filter(s => s.id !== delId);
  for (const e of Object.values(state.employees)) if (e.defaultShiftId === delId) e.defaultShiftId = '';
  closeShiftDetail(); saveState(); cloudSyncWhole(); refreshAll();
}

function renderShiftDetail() {
  const s = getShiftById(activeShiftDetailId);
  document.getElementById('sdTitle').textContent = `${hhmmToMin(s.end) <= hhmmToMin(s.start) ? '🌙' : '☀️'} ${s.name}`;
  document.getElementById('sdMeta').textContent = `${s.start} → ${s.end} · Sat: ${s.satType} · Sun: ${s.sunType}`;
  document.getElementById('sdRulesBar').innerHTML = `
    <span class="rtag">Late > ${s.lateAfter}</span>
    <span class="rtag">HD In: ${s.hdInFrom}–${s.hdInMax}</span>
    <span class="rtag">HD Out ≥ ${s.hdOutMin}</span>
    <span class="rtag">Eve SL: ${s.slOutFrom}–${s.slOutTo}</span>
    <span class="rtag">Pre-OT ≤ ${s.preOtBefore} · Post-OT ≥ ${s.postOtAfter}</span>
    <span class="rtag">Sat/Sun >${s.otBreakAfter} (-${s.otBreakMins}m)</span>
  `;

  const members = getSortedIds().filter(id => state.employees[id].defaultShiftId === s.id);
  document.getElementById('sdMemberCount').textContent = `📋 මෙම Shift එකේ සිටින අය (${members.length})`;
  document.getElementById('sdMembersBody').innerHTML = members.length ? members.map(id => {
    const e = state.employees[id];
    return `<tr>
      <td><input type="checkbox" class="sdmem-chk" value="${esc(id)}" /></td>
      <td><b>#${esc(id)}</b></td>
      <td>${esc(e.name || '-')}</td>
      <td>${esc(e.section)}</td>
      <td style="text-align:right;"><button type="button" class="btn btn-sm btn-ghost-danger" onclick="removeMemberFromShift('${escAttr(id)}')">✕ Remove</button></td>
    </tr>`;
  }).join('') : '<tr><td colspan="5" class="hint" style="text-align:center; padding:18px;">තවම කිසිවෙක් නැත. වම් පැත්තෙන් Add කරන්න!</td></tr>';

  renderSdPickList();
}

function clearEmpShiftOverrides(empId) {
  const prefix = `${empId}|`;
  for (const key of Object.keys(state.overrides)) {
    if (key.startsWith(prefix) && state.overrides[key].shiftId) {
      delete state.overrides[key].shiftId;
      if (!Object.keys(state.overrides[key]).length) delete state.overrides[key];
      cloudSyncOverride(key, state.overrides[key] || null);
    }
  }
}

function commitIdsToShift(ids, targetShiftId, optName = '', optSec = '') {
  for (const id of ids) {
    const existing = state.employees[id];
    const prevSh = existing ? existing.defaultShiftId : '';
    if (!existing) {
      state.employees[id] = { epf: id, name: optName, section: optSec || 'General', defaultShiftId: targetShiftId };
    } else {
      existing.defaultShiftId = targetShiftId;
      if (optName) existing.name = optName;
      if (optSec) existing.section = optSec;
    }
    if (prevSh !== targetShiftId) clearEmpShiftOverrides(id);
    cloudSyncEmployee(id);
  }
  if (!selectedId && ids.length) selectedId = ids[0];
  saveState(); refreshAll();
}

function tryAssignIdsToShift(ids, targetShiftId, optName = '', optSec = '', onDone) {
  const freeIds = [], conflicts = [];
  for (const id of ids) {
    const e = state.employees[id];
    const curSh = e && e.defaultShiftId ? getExistingShift(e.defaultShiftId) : null;
    if (curSh && curSh.id !== targetShiftId) {
      conflicts.push({ id, name: e.name || '', shiftId: curSh.id, shiftName: curSh.name });
    } else {
      freeIds.push(id);
    }
  }
  if (conflicts.length) {
    showShiftConflictModal(conflicts, freeIds, targetShiftId, optName, optSec, onDone);
    return false;
  }
  commitIdsToShift(freeIds, targetShiftId, optName, optSec);
  if (onDone) onDone();
  showToast(`✅ අංක ${freeIds.length} ක් Shift එකට Add විය! Timesheet Update විය.`);
  return true;
}

function showShiftConflictModal(conflicts, freeIds, targetShiftId, optName = '', optSec = '', onDone = null) {
  ensureConflictModal();
  pendingConflictData = { conflicts, freeIds, targetShiftId, optName, optSec, onDone };
  const targetSh = getShiftById(targetShiftId);

  document.getElementById('conflictListBox').innerHTML = conflicts.map(c => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-bottom:1px solid #ffe4e6; gap:8px;">
      <div>
        <b>#${esc(c.id)}</b> ${c.name ? esc(c.name) : ''}
        <div class="hint" style="color:#be123c;">දැනට සිටින්නේ: <b>${esc(c.shiftName)}</b></div>
      </div>
      <button type="button" class="btn btn-sm btn-soft" onclick="jumpToConflictShift('${escAttr(c.shiftId)}')">🔍 ${esc(c.shiftName)} වෙත යන්න</button>
    </div>
  `).join('');

  const act = document.getElementById('conflictActionsBox');
  let btns = `<button type="button" class="btn btn-primary btn-sm" onclick="moveConflictsToNewShift()">🔄 කලින් Shift එකෙන් ඉවත් කර "${esc(targetSh.name)}" වෙත දාන්න</button>`;
  if (freeIds.length > 0) {
    btns += `<button type="button" class="btn btn-emerald btn-sm" onclick="commitPendingFreeIds()">✅ නිදහස් (${freeIds.length}) පමණක් Add කරන්න</button>`;
  }
  btns += `<button type="button" class="btn btn-sm" onclick="closeConflictModal()">✕ අවලංගු කරන්න</button>`;
  act.innerHTML = btns;
  document.getElementById('shiftConflictModal').classList.add('open');
}

function closeConflictModal() {
  const m = document.getElementById('shiftConflictModal');
  if (m) m.classList.remove('open');
  pendingConflictData = null;
}

function jumpToConflictShift(shiftId) {
  closeConflictModal();
  switchTab('shifts');
  openShiftDetail(shiftId);
}

function moveConflictsToNewShift() {
  if (!pendingConflictData) return;
  const { conflicts, freeIds, targetShiftId, optName, optSec, onDone } = pendingConflictData;
  const allIds = [...freeIds, ...conflicts.map(c => c.id)];
  commitIdsToShift(allIds, targetShiftId, optName, optSec);
  if (onDone) onDone();
  const targetSh = getShiftById(targetShiftId);
  closeConflictModal();
  showToast(`🔄 ${conflicts.length} දෙනා කලින් Shift එකෙන් ඉවත් කර "${targetSh.name}" වෙත දැමුවා!`);
}

function commitPendingFreeIds() {
  if (!pendingConflictData) return;
  const { freeIds, targetShiftId, optName, optSec, onDone } = pendingConflictData;
  commitIdsToShift(freeIds, targetShiftId, optName, optSec);
  if (onDone) onDone();
  closeConflictModal();
  showToast(`✅ නිදහස් අංක ${freeIds.length} පමණක් Add විය!`);
}

function addSingleToShift() {
  const idEl = document.getElementById('sdQuickId');
  const id = idEl.value.trim();
  if (!id) { alert('සේවක අංකය ඇතුළත් කරන්න!'); idEl.focus(); return; }
  const name = document.getElementById('sdQuickName').value.trim();
  const sec = document.getElementById('sdQuickSec').value.trim();
  tryAssignIdsToShift([id], activeShiftDetailId, name, sec, () => {
    idEl.value = ''; document.getElementById('sdQuickName').value = '';
    idEl.focus();
  });
}

function expandPastedIds(raw) {
  const tokens = raw.split(/[\s,;\n\r\t]+/).map(x => x.trim()).filter(Boolean);
  const out = [];
  for (const tok of tokens) {
    const rng = tok.match(/^(\d+)-(\d+)$/);
    if (rng) {
      const a = parseInt(rng[1], 10), b = parseInt(rng[2], 10);
      if (b >= a && (b - a) <= 1000) {
        const pad = rng[1].length;
        for (let n = a; n <= b; n++) out.push(String(n).padStart(pad, '0').replace(/^0+(?=\d)/, x => rng[1].startsWith('0') ? x : ''));
        continue;
      }
    }
    out.push(tok);
  }
  return Array.from(new Set(out));
}

function applyShiftPaste() {
  const ids = expandPastedIds(document.getElementById('sdPasteIds').value);
  if (!ids.length) { alert('අංක Paste කරන්න!'); return; }
  const sec = document.getElementById('sdPasteSec').value.trim();
  tryAssignIdsToShift(ids, activeShiftDetailId, '', sec, () => {
    document.getElementById('sdPasteIds').value = '';
  });
}

function switchSdBulk(m) {
  document.getElementById('sdp-paste').style.display = m === 'paste' ? 'block' : 'none';
  document.getElementById('sdp-pick').style.display = m === 'pick' ? 'block' : 'none';
  document.getElementById('sdb-paste').classList.toggle('active', m === 'paste');
  document.getElementById('sdb-pick').classList.toggle('active', m === 'pick');
  if (m === 'pick') renderSdPickList();
}

function getSdPickFilteredIds() {
  const q = (document.getElementById('sdPickSearch').value || '').trim().toLowerCase();
  const sec = document.getElementById('sdPickSecFilter').value;
  const onlyOther = document.getElementById('sdPickOnlyOther').checked;
  return getSortedIds().filter(id => {
    const e = state.employees[id];
    if (onlyOther && e.defaultShiftId === activeShiftDetailId) return false;
    if (sec && e.section !== sec) return false;
    if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
    return true;
  });
}

function renderSdPickList() {
  const ids = getSdPickFilteredIds();
  const box = document.getElementById('sdPickList');
  if (!ids.length) {
    const msg = getSortedIds().length === 0
      ? 'තවම සේවකයින් නොමැත. "අලුත් අංක / Paste" වෙතින් හෝ Home වෙතින් Excel Upload කරන්න.'
      : 'තේරීමට සේවකයින් නොමැත.';
    box.innerHTML = `<div class="hint" style="padding:14px; text-align:center;">${msg}</div>`;
  } else {
    box.innerHTML = ids.map(id => {
      const e = state.employees[id];
      const otherSh = e.defaultShiftId && e.defaultShiftId !== activeShiftDetailId ? getExistingShift(e.defaultShiftId) : null;
      const isSame = e.defaultShiftId === activeShiftDetailId;
      if (otherSh) {
        return `<div style="display:flex; align-items:center; gap:8px; padding:7px 9px; border-bottom:1px solid #f1f5f9; background:#fff8f8; opacity:0.86; cursor:pointer;"
          onclick="showShiftConflictModal([{id:'${escAttr(id)}', name:'${escAttr(e.name || '')}', shiftId:'${escAttr(otherSh.id)}', shiftName:'${escAttr(otherSh.name)}'}], [], '${escAttr(activeShiftDetailId)}')">
          <input type="checkbox" disabled />
          <b>#${esc(id)}</b>
          <span style="flex:1;">${esc(e.name || '-')}</span>
          <span class="pill-btn c-NP" style="padding:2px 8px; font-size:10.5px;">🔒 ${esc(otherSh.name)}</span>
        </div>`;
      }
      const checked = sdPickSelected.has(id) ? 'checked' : '';
      return `<label style="display:flex; align-items:center; gap:8px; padding:7px 9px; border-bottom:1px solid #f1f5f9; cursor:pointer;">
        <input type="checkbox" ${checked} onchange="toggleSdPickId('${escAttr(id)}', this.checked)" />
        <b>#${esc(id)}</b>
        <span style="flex:1;">${esc(e.name || '-')} <small class="hint">(${esc(e.section)})</small></span>
        <span class="pill-btn ${isSame ? 'c-COV' : 'c-PR'}" style="padding:2px 8px; font-size:10.5px;">${isSame ? 'Already Here' : '🆓 Free'}</span>
      </label>`;
    }).join('');
  }
  updateSdPickBtn();
}

function toggleSdPickId(id, isChecked) {
  if (isChecked) sdPickSelected.add(id); else sdPickSelected.delete(id);
  updateSdPickBtn();
}
function toggleAllSdPick(selectAll) {
  const ids = getSdPickFilteredIds().filter(id => {
    const e = state.employees[id];
    const otherSh = e.defaultShiftId && e.defaultShiftId !== activeShiftDetailId ? getExistingShift(e.defaultShiftId) : null;
    return !otherSh;
  });
  if (selectAll) ids.forEach(id => sdPickSelected.add(id));
  else ids.forEach(id => sdPickSelected.delete(id));
  renderSdPickList();
}
function updateSdPickBtn() {
  const btn = document.getElementById('sdPickAddBtn');
  if (btn) btn.textContent = `✅ Add Selected (${sdPickSelected.size})`;
}

function applyShiftPick() {
  if (!sdPickSelected.size) { alert('පළමුව List එකෙන් Tick දමා තෝරන්න!'); return; }
  const sec = document.getElementById('sdPickSec').value.trim();
  const list = Array.from(sdPickSelected);
  tryAssignIdsToShift(list, activeShiftDetailId, '', sec, () => {
    sdPickSelected.clear();
  });
}

function removeMemberFromShift(id) {
  if (!state.employees[id]) return;
  state.employees[id].defaultShiftId = '';
  saveState(); cloudSyncEmployee(id); refreshAll();
  showToast(`🗑 #${id} මෙම Shift එකෙන් ඉවත් කරන ලදී.`);
}
function toggleAllSdMembers(c) { document.querySelectorAll('.sdmem-chk').forEach(x => x.checked = c); }
function removeSelectedMembers() {
  const picked = Array.from(document.querySelectorAll('.sdmem-chk:checked')).map(x => x.value);
  if (!picked.length) { alert('ඉවත් කිරීමට Tick දමන්න!'); return; }
  for (const id of picked) { state.employees[id].defaultShiftId = ''; cloudSyncEmployee(id); }
  saveState(); refreshAll();
  showToast(`🗑 ${picked.length} දෙනෙකු Shift එකෙන් ඉවත් විය.`);
}

// ==================== SUMMARY & SETTINGS ====================
function renderSummary() {
  const q = (document.getElementById('sumSearch').value || '').trim().toLowerCase();
  const sec = document.getElementById('sumSecFilter').value;
  const dates = getDateRange(state.config.startDate, state.config.endDate);
  const rows = getSortedIds().filter(id => {
    const e = state.employees[id];
    if (sec && e.section !== sec) return false;
    if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
    return true;
  });
  const tb = document.getElementById('summaryBody');
  if (!rows.length) { tb.innerHTML = '<tr><td colspan="17" class="hint" style="text-align:center; padding:24px;">දත්ත නොමැත</td></tr>'; return; }

  tb.innerHTML = rows.map(id => {
    const emp = state.employees[id], s = computeEmployeeSummary(id, dates);
    return `<tr>
      <td><a href="#" onclick="openProfileAtDate('${escAttr(id)}',''); return false;" style="font-weight:800; color:var(--primary); text-decoration:none;">#${esc(id)}</a></td>
      <td>${esc(emp.name || '-')}</td>
      <td><span class="pill-btn c-OFF">${esc(emp.section)}</span></td>
      <td class="num">${s.workDays}</td><td class="num">${s.covering}</td><td class="num">${s.covOff}</td>
      <td class="num">${s.al}</td><td class="num">${s.cl}</td><td class="num">${s.ml}</td>
      <td class="num">${s.sl}</td><td class="num">${s.hd}</td>
      <td class="num" style="color:${s.absent ? '#dc2626' : 'inherit'}">${s.absent}</td>
      <td class="num" style="color:${s.lateCount ? '#dc2626' : 'inherit'}">${s.lateCount ? `${s.lateCount}d (${s.lateMinsTotal}m)` : '—'}</td>
      <td class="num">${s.normalHrs.toFixed(1)}</td>
      <td class="num c-text-indigo">${s.totalNormOT.toFixed(2)}</td>
      <td class="num c-text-purple">${s.otDayHrs.toFixed(2)}</td>
      <td class="num sum-tot-cell">${s.grandTotalOT.toFixed(2)}</td>
    </tr>`;
  }).join('');
}

function renderEmployeeManager() {
  const q = (document.getElementById('empMgrSearch').value || '').trim().toLowerCase();
  const sec = document.getElementById('empMgrSecFilter').value;
  const ids = getSortedIds().filter(id => {
    const e = state.employees[id];
    if (sec && e.section !== sec) return false;
    if (q && !id.toLowerCase().includes(q) && !(e.name || '').toLowerCase().includes(q)) return false;
    return true;
  });
  const tb = document.getElementById('empMgrBody');
  if (!ids.length) { tb.innerHTML = '<tr><td colspan="4" class="hint" style="text-align:center; padding:20px;">සේවකයින් නොමැත</td></tr>'; return; }
  tb.innerHTML = ids.map(id => {
    const e = state.employees[id];
    const opts = `<option value="">-- Unassigned --</option>` + state.shifts.map(s => `<option value="${esc(s.id)}" ${s.id === e.defaultShiftId ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    return `<tr>
      <td><b>#${esc(id)}</b></td>
      <td><input type="text" value="${esc(e.name || '')}" placeholder="Name..." onchange="updateEmp('${escAttr(id)}','name',this.value)" /></td>
      <td><input type="text" value="${esc(e.section || 'General')}" onchange="updateEmp('${escAttr(id)}','section',this.value)" /></td>
      <td><select onchange="updateEmp('${escAttr(id)}','defaultShiftId',this.value, this)">${opts}</select></td>
    </tr>`;
  }).join('');
}

function updateEmp(id, f, v, selEl) {
  if (!state.employees[id]) return;
  if (f === 'defaultShiftId' && v) {
    const curSh = getExistingShift(state.employees[id].defaultShiftId);
    if (curSh && curSh.id !== v) {
      if (selEl) selEl.value = curSh.id;
      showShiftConflictModal([{ id, name: state.employees[id].name || '', shiftId: curSh.id, shiftName: curSh.name }], [], v);
      return;
    }
    clearEmpShiftOverrides(id);
  }
  state.employees[id][f] = v.trim ? v.trim() : v;
  saveState(); cloudSyncEmployee(id); refreshAll();
}

function importEmployeeList(file) {
  if (!file) return;
  const run = rows => {
    if (!rows || rows.length < 2) return;
    const h = rows[0].map(x => String(x || '').trim().toLowerCase());
    const idC = Math.max(0, h.findIndex(x => x.includes('epf') || x.includes('id') || x.includes('no')));
    const nameC = h.findIndex(x => x.includes('name')), secC = h.findIndex(x => x.includes('sec')), shC = h.findIndex(x => x.includes('shift'));
    let cnt = 0;
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i], id = String(r[idC] ?? '').trim(); if (!id) continue;
      if (!state.employees[id]) state.employees[id] = { epf: id, name: '', section: 'General', defaultShiftId: '' };
      if (nameC >= 0 && r[nameC]) state.employees[id].name = String(r[nameC]).trim();
      if (secC >= 0 && r[secC]) state.employees[id].section = String(r[secC]).trim();
      if (shC >= 0 && r[shC]) {
        const sn = String(r[shC]).trim().toLowerCase();
        const found = state.shifts.find(s => s.name.toLowerCase().includes(sn) || s.id.toLowerCase() === sn);
        if (found) state.employees[id].defaultShiftId = found.id;
      }
      cnt++;
    }
    saveState(); cloudSyncWhole(); refreshAll(); showToast(`✅ ${cnt} දෙනෙකුගේ විස්තර Load විය!`);
  };
  if (file.name.toLowerCase().endsWith('.csv')) { const r = new FileReader(); r.onload = e => run(parseCSVText(e.target.result)); r.readAsText(file); }
  else if (typeof XLSX !== 'undefined') { const r = new FileReader(); r.onload = e => { const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' }); run(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })); }; r.readAsArrayBuffer(file); }
}

function updatePeriod() { state.config.startDate = document.getElementById('cfgStartDate').value; state.config.endDate = document.getElementById('cfgEndDate').value; saveState(); cloudSyncConfig(); refreshAll(); }
function addHoliday() {
  const d = document.getElementById('holDate').value, n = document.getElementById('holName').value.trim() || 'Holiday';
  if (!d) return; if (!state.config.holidays.includes(d)) state.config.holidays.push(d);
  state.config.holidays.sort(); state.config.holidayNames[d] = n; document.getElementById('holName').value = '';
  saveState(); cloudSyncConfig(); refreshAll();
}
function removeHoliday(d) { state.config.holidays = state.config.holidays.filter(x => x !== d); delete state.config.holidayNames[d]; saveState(); cloudSyncConfig(); refreshAll(); }
function renderHolidays() {
  document.getElementById('holidayList').innerHTML = state.config.holidays.map(d => `<span class="hol-pill">${d} · ${esc(state.config.holidayNames[d] || 'Holiday')} <button type="button" onclick="removeHoliday('${d}')">✕</button></span>`).join('');
}

// ==================== MANDATORY COMPLETE EXCEL EXPORTS ====================
function safeSheetName(name, used) {
  let clean = String(name || 'Sheet').replace(/[:\\/?*\[\]]/g, '_').slice(0, 31) || 'Sheet';
  let out = clean, n = 2;
  while (used.has(out)) {
    const suf = '_' + (n++);
    out = clean.slice(0, 31 - suf.length) + suf;
  }
  used.add(out);
  return out;
}

function writeMultiSheetExcel(sheets, filenameBase) {
  if (typeof XLSX !== 'undefined') {
    const wb = XLSX.utils.book_new(), used = new Set();
    for (const sh of sheets) {
      const ws = XLSX.utils.aoa_to_sheet(sh.rows);
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName(sh.name, used));
    }
    XLSX.writeFile(wb, filenameBase + '.xlsx');
    showToast(`📥 ${filenameBase}.xlsx Download විය!`);
    return;
  }
  const escXml = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const used = new Set();
  const wsXml = sheets.map(sh => {
    const nm = escXml(safeSheetName(sh.name, used));
    const rXml = sh.rows.map(row => '<Row>' + row.map(c => {
      const isNum = typeof c === 'number' && !isNaN(c);
      return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escXml(c)}</Data></Cell>`;
    }).join('') + '</Row>').join('');
    return `<Worksheet ss:Name="${nm}"><Table>${rXml}</Table></Worksheet>`;
  }).join('');
  const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${wsXml}</Workbook>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.ms-excel' }));
  a.download = filenameBase + '.xls';
  a.click();
  showToast(`📥 ${filenameBase}.xls Download විය!`);
}

function buildSummarySheetRows(ids, dates) {
  const rows = [['No.', 'Name', 'Section', 'Default Shift', 'Work Days', 'Covering', 'Cov Off', 'AL', 'CL', 'ML', 'Short Leave', 'Half Day', 'Absent/NP', 'Late Count', 'Late Mins', 'Normal Hrs', 'Pre-OT', 'Post-OT', 'Norm OT', 'OT Day Hrs', 'TOTAL OT']];
  for (const id of ids) {
    const emp = state.employees[id], s = computeEmployeeSummary(id, dates);
    const shObj = getExistingShift(emp.defaultShiftId);
    const shName = shObj ? shObj.name : 'Unassigned';
    rows.push([id, emp.name || '', emp.section, shName, s.workDays, s.covering, s.covOff, s.al, s.cl, s.ml, s.sl, s.hd, s.absent, s.lateCount, s.lateMinsTotal, s.normalHrs, s.preOT, s.postOT, s.totalNormOT, s.otDayHrs, s.grandTotalOT]);
  }
  return rows;
}

function exportFullWorkbook() {
  const ids = getSortedIds(), dates = getDateRange(state.config.startDate, state.config.endDate);
  if (!ids.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }

  const sumR = buildSummarySheetRows(ids, dates);
  const detR = [['No.', 'Name', 'Section', 'Date', 'Day', 'Day Type', 'Shift', 'FP In', 'FP Out', 'Manual In', 'Manual Out', 'Final In', 'Final Out', 'Status', 'Late Mins', 'Normal Hrs', 'Pre-OT', 'Post-OT', 'OT Day Hrs', 'Total Day OT', 'Issue / Alert', 'Note']];
  const issR = [['No.', 'Name', 'Section', 'Date', 'Day', 'Day Type', 'Final In', 'Final Out', 'Status', 'Issue / Alert', 'Note']];

  for (const id of ids) {
    const emp = state.employees[id];
    for (const d of dates) {
      const r = computeDayRecord(id, d);
      const totDayOt = round2(r.preOT + r.postOT + r.otDayHrs);
      detR.push([id, emp.name || '', emp.section, r.dateStr, r.dayName, r.dayType, r.shift.name, r.rawInStr, r.rawOutStr, r.ov.manualIn || '', r.ov.manualOut || '', r.effInStr, r.effOutStr, r.effectiveCode, r.lateMins, r.normalHrs, r.preOT, r.postOT, r.otDayHrs, totDayOt, r.issueMsg || '', r.ov.note || '']);
      if (r.hasAnyAlert) issR.push([id, emp.name || '', emp.section, r.dateStr, r.dayName, r.dayType, r.effInStr, r.effOutStr, r.effectiveCode, r.issueMsg, r.ov.note || '']);
    }
  }

  const shR = [['Shift ID', 'Name', 'Start', 'End', 'Late After', 'Morning HD Range', 'Eve HD Min Out', 'Eve SL Start', 'Pre-OT Before', 'Post-OT After', 'OT Step', 'Sat/Sun Break', 'Deduct Mins', 'Sat Type', 'Sun Type']];
  for (const s of state.shifts) {
    shR.push([s.id, s.name, s.start, s.end, s.lateAfter, `${s.hdInFrom}-${s.hdInMax}`, s.hdOutMin, `${s.slOutFrom}-${s.slOutTo}`, s.preOtBefore, s.postOtAfter, s.otStep, s.otBreakAfter, s.otBreakMins, s.satType, s.sunType]);
  }

  writeMultiSheetExcel([
    { name: 'Summary', rows: sumR },
    { name: 'All_Daily_Details', rows: detR },
    { name: 'Issues_Alerts', rows: issR },
    { name: 'Shifts_Rules', rows: shR }
  ], `Attendance_Full_${state.config.startDate}_to_${state.config.endDate}`);
}

function exportPerProfileWorkbook() {
  const ids = getSortedIds(), dates = getDateRange(state.config.startDate, state.config.endDate);
  if (!ids.length) { alert('Export කිරීමට දත්ත නොමැත!'); return; }
  const sheets = [{ name: 'Summary', rows: buildSummarySheetRows(ids, dates) }];

  for (const id of ids) {
    const emp = state.employees[id], s = computeEmployeeSummary(id, dates);
    const shObj = getExistingShift(emp.defaultShiftId);
    const shName = shObj ? shObj.name : 'Unassigned';
    const rows = [
      ['Employee No.', id, 'Name', emp.name || '-', 'Section', emp.section, 'Default Shift', shName],
      ['Period', `${state.config.startDate} to ${state.config.endDate}`, 'Work Days', s.workDays, 'Covering / Off', `${s.covering} / ${s.covOff}`, 'TOTAL OT', s.grandTotalOT],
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
}

function exportSingleProfile() {
  if (!selectedId) return;
  const emp = state.employees[selectedId], dates = getDateRange(state.config.startDate, state.config.endDate);
  const s = computeEmployeeSummary(selectedId, dates);
  const rows = [
    ['Employee No.', selectedId, 'Name', emp.name || '-', 'Section', emp.section],
    ['Work Days', s.workDays, 'Covering', s.covering, 'Norm OT', s.totalNormOT, 'OT Day', s.otDayHrs, 'TOTAL OT', s.grandTotalOT],
    [],
    ['Date', 'Day', 'Day Type', 'Shift', 'FP In', 'FP Out', 'Manual In', 'Manual Out', 'Final In', 'Final Out', 'Status', 'Late Mins', 'Normal', 'Pre-OT', 'Post-OT', 'OT Day Hrs', 'Total OT', 'Note']
  ];
  for (const d of dates) {
    const r = computeDayRecord(selectedId, d);
    rows.push([r.dateStr, r.dayName, r.dayType, r.shift.name, r.rawInStr, r.rawOutStr, r.ov.manualIn || '', r.ov.manualOut || '', r.effInStr, r.effOutStr, r.effectiveCode, r.lateMins, r.normalHrs, r.preOT, r.postOT, r.otDayHrs, round2(r.preOT + r.postOT + r.otDayHrs), r.ov.note || '']);
  }
  writeMultiSheetExcel([{ name: `ID_${selectedId}`, rows }], `Profile_${selectedId}_${state.config.startDate}`);
}

function exportBackup() {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
  a.download = `pulsetime_backup_${state.config.startDate}.json`; a.click();
}
function importBackup(file) {
  if (!file) return;
  const r = new FileReader();
  r.onload = e => { try { const d = JSON.parse(e.target.result); if (d.shifts && d.employees) { state = d; state.shifts = state.shifts.map((s, i) => upgradeShift(s, i)); saveState(); cloudSyncWhole(); selectedId = getSortedIds()[0] || null; refreshAll(); showToast('✅ Backup Load විය!'); } } catch { alert('වැරදි Backup file එකකි!'); } };
  r.readAsText(file);
}
function clearAllData() {
  if (!confirm('සියලුම Punches, Manual Entries සහ Employees ඉවත් කරන්නද?')) return;
  state.employees = {}; state.punches = {}; state.overrides = {}; selectedId = null; saveState(); cloudSyncWhole(); refreshAll(); showToast('🗑 දත්ත ඉවත් විය.');
}

// ==================== MULTI-LAPTOP CLOUD SYNC & LOGIN ====================
let fbApp = null, fbAuth = null, fbDb = null, fbUser = null, fbListening = false;
const localEchoSuppress = new Map();

function toHexKey(str) { return Array.from(new TextEncoder().encode(String(str))).map(b => b.toString(16).padStart(2, '0')).join(''); }
function fromHexKey(hex) {
  try { return new TextDecoder().decode(new Uint8Array(hex.match(/.{1,2}/g).map(h => parseInt(h, 16)))); }
  catch { return hex; }
}
function markLocalWrite(branch) { localEchoSuppress.set(branch, Date.now()); }
function isSelfEcho(branch) { return (Date.now() - (localEchoSuppress.get(branch) || 0)) < 1200; }

function getCloudConfig() {
  if (BAKED_FIREBASE_CONFIG) return BAKED_FIREBASE_CONFIG;
  try { const r = localStorage.getItem(CLOUD_CFG_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
}

function parseFirebaseConfigInput(raw) {
  const keys = ['apiKey', 'authDomain', 'databaseURL', 'projectId', 'storageBucket', 'messagingSenderId', 'appId'];
  try { const j = JSON.parse(raw); if (j && j.apiKey) return j; } catch {}
  const cfg = {};
  for (const k of keys) {
    const m = raw.match(new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`));
    if (m) cfg[k] = m[1].trim();
  }
  return cfg.apiKey ? cfg : null;
}

function initCloud() {
  const cfg = getCloudConfig();
  updateCloudBadge();
  if (!cfg || typeof firebase === 'undefined') return;
  try {
    fbApp = firebase.apps.length ? firebase.app() : firebase.initializeApp(cfg);
    fbAuth = firebase.auth();
    fbDb = firebase.database();
    fbAuth.onAuthStateChanged(user => {
      fbUser = user;
      updateCloudBadge();
      updateCloudModalUI();
      if (user) startCloudListeners();
      else stopCloudListeners();
    });
  } catch (err) {
    console.error(err);
    showToast('⚠️ Firebase Config දෝෂයකි.');
  }
}

function updateCloudBadge() {
  const dot = document.getElementById('cloudDot'), txt = document.getElementById('cloudBadgeText');
  if (!dot || !txt) return;
  const cfg = getCloudConfig();
  if (fbUser) { dot.className = 'cloud-dot on'; txt.textContent = `🟢 ${fbUser.email.split('@')[0]}`; }
  else if (cfg) { dot.className = 'cloud-dot wait'; txt.textContent = '🔐 Login Required'; }
  else { dot.className = 'cloud-dot'; txt.textContent = '☁️ Cloud Login'; }
}

function openCloudModal() {
  const cfg = getCloudConfig();
  document.getElementById('clConfigInput').value = cfg ? JSON.stringify(cfg, null, 2) : '';
  updateCloudModalUI();
  document.getElementById('cloudModal').classList.add('open');
}
function closeCloudModal() { document.getElementById('cloudModal').classList.remove('open'); }
function toggleCloudConfigEdit() {
  const box = document.getElementById('cloudSetupBox');
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

function updateCloudModalUI() {
  const cfg = getCloudConfig();
  const loginBox = document.getElementById('cloudLoginBox');
  const connBox = document.getElementById('cloudConnectedBox');
  const setupBox = document.getElementById('cloudSetupBox');
  if (fbUser) {
    loginBox.style.display = 'none'; connBox.style.display = 'block'; setupBox.style.display = 'none';
    document.getElementById('clUserEmail').textContent = `Logged in as: ${fbUser.email} — වෙනස්කම් සියලුම Laptops අතර Real-Time Sync වේ.`;
  } else if (cfg) {
    loginBox.style.display = 'block'; connBox.style.display = 'none'; setupBox.style.display = 'none';
  } else {
    loginBox.style.display = 'none'; connBox.style.display = 'none'; setupBox.style.display = 'block';
  }
}

function saveCloudConfig() {
  const raw = document.getElementById('clConfigInput').value.trim();
  const cfg = parseFirebaseConfigInput(raw);
  if (!cfg || !cfg.apiKey || !cfg.databaseURL) {
    alert('කරුණාකර apiKey සහ databaseURL ඇතුළත් නිවැරදි Firebase Config එක දමන්න!');
    return;
  }
  localStorage.setItem(CLOUD_CFG_KEY, JSON.stringify(cfg));
  location.reload();
}
function clearCloudConfig() { localStorage.removeItem(CLOUD_CFG_KEY); location.reload(); }

function cloudSignIn() {
  const email = document.getElementById('clEmail').value.trim();
  const pass = document.getElementById('clPass').value;
  if (!email || !pass || !fbAuth) return;
  fbAuth.signInWithEmailAndPassword(email, pass)
    .then(() => { showToast('🟢 Cloud වෙත Log විය!'); pullFromCloud(true); })
    .catch(err => alert('Login Error: ' + err.message));
}
function cloudSignOut() { if (fbAuth) fbAuth.signOut().then(() => showToast('🚪 Logged out')); }

function startCloudListeners() {
  if (!fbDb || fbListening) return;
  fbListening = true;
  fbDb.ref('factoryData').on('child_changed', snap => applyRemoteBranch(snap.key, snap.val()));
  fbDb.ref('factoryData').on('child_added', snap => applyRemoteBranch(snap.key, snap.val()));
}
function stopCloudListeners() { if (fbDb) fbDb.ref('factoryData').off(); fbListening = false; }

function applyRemoteBranch(key, val) {
  if (isSelfEcho(key) || isSelfEcho('ALL')) return;
  if (key === 'config' && val) state.config = { ...defaultState().config, ...val };
  else if (key === 'shifts' && Array.isArray(val)) state.shifts = val.map((s, i) => upgradeShift(s, i));
  else if (key === 'employees') {
    const emps = {};
    if (val) for (const [, obj] of Object.entries(val)) if (obj && obj.epf) emps[obj.epf] = obj;
    state.employees = emps;
  } else if (key === 'punches') {
    const pMap = {};
    if (val) for (const [, obj] of Object.entries(val)) if (obj && obj.id) pMap[obj.id] = obj.list || [];
    state.punches = pMap;
  } else if (key === 'overrides') {
    const ovs = {};
    if (val) for (const [hk, obj] of Object.entries(val)) if (obj) ovs[fromHexKey(hk)] = obj;
    state.overrides = ovs;
  }
  saveState(); refreshAll();
}

function pushAllToCloud() {
  if (!fbDb || !fbUser) return;
  markLocalWrite('ALL');
  const fbEmps = {}, fbPunches = {}, fbOvs = {};
  for (const [id, e] of Object.entries(state.employees)) fbEmps[toHexKey(id)] = e;
  for (const [id, list] of Object.entries(state.punches)) fbPunches[toHexKey(id)] = { id, list };
  for (const [k, ov] of Object.entries(state.overrides)) fbOvs[toHexKey(k)] = ov;

  fbDb.ref('factoryData').set({
    config: state.config, shifts: state.shifts,
    employees: fbEmps, punches: fbPunches, overrides: fbOvs
  }).then(() => showToast('☁️ සියලුම දත්ත Cloud වෙත යවන ලදී!'))
    .catch(err => alert('Cloud Sync Error: ' + err.message));
}

function pullFromCloud(autoPushIfEmpty = false) {
  if (!fbDb || !fbUser) return;
  fbDb.ref('factoryData').once('value').then(snap => {
    const d = snap.val();
    if (!d) { if (autoPushIfEmpty && Object.keys(state.employees).length) pushAllToCloud(); return; }
    if (d.config) applyRemoteBranch('config', d.config);
    if (d.shifts) applyRemoteBranch('shifts', d.shifts);
    applyRemoteBranch('employees', d.employees || {});
    applyRemoteBranch('punches', d.punches || {});
    applyRemoteBranch('overrides', d.overrides || {});
    if (!selectedId || !state.employees[selectedId]) selectedId = getSortedIds()[0] || null;
    refreshAll(); showToast('⬇️ Cloud දත්ත ලබාගන්නා ලදී!');
  });
}

function cloudSyncWhole() { if (fbDb && fbUser) pushAllToCloud(); }
function cloudSyncConfig() { if (fbDb && fbUser) { markLocalWrite('config'); fbDb.ref('factoryData/config').set(state.config); } }
function cloudSyncShifts() { if (fbDb && fbUser) { markLocalWrite('shifts'); fbDb.ref('factoryData/shifts').set(state.shifts); } }
function cloudSyncEmployee(id) {
  if (!fbDb || !fbUser || !state.employees[id]) return;
  markLocalWrite('employees'); fbDb.ref(`factoryData/employees/${toHexKey(id)}`).set(state.employees[id]);
}
function cloudSyncOverride(key, ovVal) {
  if (!fbDb || !fbUser) return;
  markLocalWrite('overrides');
  const ref = fbDb.ref(`factoryData/overrides/${toHexKey(key)}`);
  if (ovVal && Object.keys(ovVal).length) ref.set(ovVal); else ref.remove();
}

// ==================== DEMO & INIT ====================
function loadDemoData() {
  state.employees = {
    '5383': { epf: '5383', name: 'Kasun Perera', section: 'Finishing', defaultShiftId: 'S_720_1700' },
    '5635': { epf: '5635', name: 'Nimali Silva', section: 'Spinning', defaultShiftId: 'S_700_1900' },
    '4802': { epf: '4802', name: 'Ruwan Kumara', section: 'Spinning', defaultShiftId: 'S_1900_0700' },
    '5607': { epf: '5607', name: 'Amila Bandara', section: 'Packing', defaultShiftId: '' }
  };
  state.punches = {
    '5383': [
      { ts: parseWallDateTime('2026-11-26 06:50:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-26 17:30:04'), status: 'I' },
      { ts: parseWallDateTime('2026-11-27 07:18:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-28 07:20:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-28 17:00:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-29 08:50:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-29 15:00:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-03 07:38:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-03 17:00:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-04 07:20:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-04 15:30:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-07 10:15:00'), status: 'I' },
      { ts: parseWallDateTime('2026-12-07 17:00:00'), status: 'I' }
    ],
    '5635': [
      { ts: parseWallDateTime('2026-11-26 06:31:28'), status: 'I' },
      { ts: parseWallDateTime('2026-11-26 19:35:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-29 09:00:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-29 17:00:00'), status: 'I' }
    ],
    '4802': [
      { ts: parseWallDateTime('2026-11-26 18:30:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-27 07:30:00'), status: 'I' }
    ],
    '5607': [
      { ts: parseWallDateTime('2026-11-26 07:15:00'), status: 'I' },
      { ts: parseWallDateTime('2026-11-26 17:45:00'), status: 'I' }
    ]
  };
  state.overrides = {
    '5383|2026-11-28': { dayType: 'COV', note: 'Cov ↔ 11-30' },
    '5383|2026-11-30': { dayType: 'OFF', status: 'COFF', note: 'DayOff ↔ 11-28' },
    '5383|2026-12-01': { status: 'AL', note: 'Personal' }
  };
  selectedId = '5383'; activeRowIdx = 0; saveState(); cloudSyncWhole(); refreshAll();
  showToast('✨ Demo Data Load විය! (#5607 Unassigned ලෙස ඇත)');
}

function esc(s) { return String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
function escAttr(s) { return String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;'); }

(function init() {
  ensureConflictModal();
  const ids = getSortedIds();
  if (ids.length) selectedId = ids[0];
  refreshAll();
  initCloud();
})();
