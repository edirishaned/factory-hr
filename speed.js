/* PulseTime Speed Booster (speed.js) — Independent optional performance file */
(function () {
  function updateSidebarBadgeOne(id) {
    document.querySelectorAll('#empSidebarList .rail-item').forEach(btn => {
      const numEl = btn.querySelector('.rail-num');
      if (!numEl) return;
      const itemId = numEl.textContent.replace('✅', '').replace(/^#/, '').trim();
      if (id && itemId !== String(id)) return;
      numEl.innerHTML = `#${esc(itemId)}` + (state.employees[itemId] && state.employees[itemId].checked
        ? ' <span class="chk-mark" title="Checked" style="font-size:11px;">✅</span>' : '');
    });
  }

  function updateCtCountsFast() {
    const allIds = getSortedIds();
    let chk = 0;
    for (const id of allIds) if (state.employees[id].checked) chk++;
    const pEl = document.getElementById('ctPendingCnt');
    const cEl = document.getElementById('ctCheckedCnt');
    const aEl = document.getElementById('ctAllCnt');
    if (pEl) pEl.textContent = allIds.length - chk;
    if (cEl) cEl.textContent = chk;
    if (aEl) aEl.textContent = allIds.length;
  }

  // 1) Skip rendering hidden tabs until you click on them
  const origRenderDashboard = window.renderDashboard;
  window.renderDashboard = function () {
    const el = document.getElementById('tab-upload');
    if (!el || !el.classList.contains('active')) return;
    origRenderDashboard();
  };

  const origRenderSummary = window.renderSummary;
  window.renderSummary = function () {
    const el = document.getElementById('tab-summary');
    if (!el || !el.classList.contains('active')) return;
    origRenderSummary();
  };

  const origRenderEmpMgr = window.renderEmployeeManager;
  window.renderEmployeeManager = function () {
    const t = document.getElementById('tab-settings'), s = document.getElementById('sub-employees');
    if (!t || !t.classList.contains('active') || !s || !s.classList.contains('active')) return;
    origRenderEmpMgr();
  };

  // 2) Instant employee switching in Profile Timesheet
  window.selectProfile = function (id) {
    selectedId = id;
    activeRowIdx = 0;
    closePopovers();
    const el = document.getElementById('empSidebarList');
    const items = el ? Array.from(el.querySelectorAll('.rail-item')) : [];
    const target = items.find(btn => {
      const n = btn.querySelector('.rail-num');
      return n && n.textContent.replace('✅', '').replace(/^#/, '').trim() === String(id);
    });
    if (target) {
      items.forEach(b => b.classList.remove('active'));
      target.classList.add('active');
      target.scrollIntoView({ block: 'nearest' });
    } else {
      renderEmpSidebar();
    }
    renderTimesheet();
  };

  // 3) Single-pass Summary (2x faster)
  window.computeEmployeeSummary = function (empId, dates) {
    let workDays = 0, fullDays = 0, covering = 0, covOff = 0, al = 0, cl = 0, ml = 0, sl = 0, hd = 0, absent = 0, offDays = 0;
    let lateCount = 0, lateMinsTotal = 0, normalHrs = 0, preOT = 0, postOT = 0, otDayHrs = 0, hardIssues = 0;
    let otDays = 0, npOnly = 0, absOnly = 0;

    for (const d of dates) {
      const r = computeDayRecord(empId, d);
      if (r.hasHardIssue) hardIssues++;
      if (r.lateMins > 0 && r.effectiveCode === 'PR') { lateCount++; lateMinsTotal += r.lateMins; }

      if (r.effectiveCode === 'COFF') covOff++;
      else if (r.effectiveCode === 'AL') al++;
      else if (r.effectiveCode === 'CL') cl++;
      else if (r.effectiveCode === 'ML') ml++;
      else if (r.effectiveCode === 'OFF') offDays++;
      else if (['NP', 'ABSENT', 'MISSING', 'INVALID'].includes(r.effectiveCode)) {
        absent++;
        if (r.effectiveCode === 'NP') npOnly++;
        else if (r.effectiveCode === 'ABSENT') absOnly++;
      }
      else if (r.dayType === 'COV') { covering++; workDays += (r.effectiveCode === 'HD' ? 0.5 : 1); }
      else if (r.effectiveCode === 'SL') { sl++; workDays += 1; }
      else if (r.effectiveCode === 'HD') { hd++; workDays += 0.5; }
      else if (r.effectiveCode === 'PR' && r.dayType !== 'OT') {
        const wAdd = r.secDoubleWork ? 2 : 1;
        fullDays += wAdd; workDays += wAdd;
      }

      if (r.dayType === 'OT' && ['PR', 'SL', 'HD'].includes(r.effectiveCode)) {
        otDays += (r.effectiveCode === 'HD' ? 0.5 : 1);
      }

      normalHrs += r.normalHrs; preOT += r.preOT; postOT += r.postOT; otDayHrs += r.otDayHrs;
    }
    const totalNormOT = round2(preOT + postOT);
    const grandTotalOT = round2(totalNormOT + otDayHrs);
    const workDaysR = round2(workDays), otDaysR = round2(otDays);

    return {
      id: empId, workDays: workDaysR, fullDays, otDays: otDaysR, totalFullDays: round2(workDaysR + otDaysR),
      covering, covOff, al, cl, ml, leavesTotal: al + cl + ml, sl, hd, absent, offDays, hardIssues,
      npOnly, absOnly, npAbsTotal: npOnly + absOnly,
      lateCount, lateMinsTotal,
      normalHrs: round2(normalHrs), preOT: round2(preOT), postOT: round2(postOT),
      totalNormOT, otDayHrs: round2(otDayHrs), grandTotalOT
    };
  };

  // 4) Instant Checked button & Check Tracker row ticks
  if (window.toggleProfileChecked) {
    window.toggleProfileChecked = function () {
      if (!selectedId || !state.employees[selectedId]) return;
      const next = !state.employees[selectedId].checked;
      if (next) state.employees[selectedId].checked = true;
      else delete state.employees[selectedId].checked;
      saveState(); cloudSyncEmployee(selectedId);
      updateProfileCheckedBtn();
      updateSidebarBadgeOne(selectedId);
      updateCtCountsFast();
      showToast(next ? `✅ #${selectedId} Checked ලෙස සටහන් විය!` : `⏳ #${selectedId} Check ඉවත් කරන ලදී.`);
    };
  }

  if (window.toggleCheckTrackerEmp) {
    window.toggleCheckTrackerEmp = function (id, isChecked) {
      if (!state.employees[id]) return;
      if (isChecked) state.employees[id].checked = true;
      else delete state.employees[id].checked;
      saveState(); cloudSyncEmployee(id);
      updateProfileCheckedBtn();
      updateSidebarBadgeOne(id);
      updateCtCountsFast();
      const isAll = document.getElementById('ctMode-all') && document.getElementById('ctMode-all').classList.contains('active');
      if (!isAll) {
        const tb = document.getElementById('ctTableBody');
        const row = tb && Array.from(tb.querySelectorAll('tr')).find(tr => {
          const b = tr.querySelector('a');
          return b && b.textContent.replace('#', '').trim() === String(id);
        });
        if (row) row.remove();
        if (tb && !tb.children.length) renderCheckTracker();
      }
      showToast(isChecked ? `✅ #${id} බලපු අය ගොඩට දැමුවා!` : `⏳ #${id} බලන්න තියෙන අය ගොඩට දැමුවා.`);
    };
  }

  // 5) Refresh Home / Employees tab when opened
  const origSwitchTab = window.switchTab;
  window.switchTab = function (name, btn) {
    origSwitchTab(name, btn);
    if (name === 'upload') renderDashboard();
    if (name === 'settings') renderEmployeeManager();
  };

  const origSwitchSubTab = window.switchSubTab;
  window.switchSubTab = function (name, btn) {
    origSwitchSubTab(name, btn);
    if (name === 'employees') renderEmployeeManager();
  };
})();
