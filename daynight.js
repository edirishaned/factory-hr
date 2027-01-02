/* PulseTime Day / Night / Day & Night Counter in Vibrant Calendar (daynight.js) */
(function () {
  function classifyShiftKind(sh) {
    if (!sh) return 'day';
    const st = hhmmToMin(sh.start), en = hhmmToMin(sh.end);
    const nm = String(sh.name || '');
    if (st === en || /day\s*[+&]\s*night|24\s*h/i.test(nm)) return 'dn';
    if (en < st) return 'night';
    return 'day';
  }

  const origRenderProfileInsights = window.renderProfileInsights;
  window.renderProfileInsights = function (records) {
    origRenderProfileInsights(records);
    const calStrip = document.getElementById('calStrip');
    if (!calStrip || !records || !records.length) return;

    const old = document.getElementById('dnSummaryStrip');
    if (old) old.remove();

    let dayCnt = 0, nightCnt = 0, dnCnt = 0;
    for (const r of records) {
      if (r.dayType === 'OFF') continue;
      if (!['PR', 'SL', 'HD'].includes(r.effectiveCode)) continue;
      const wt = r.effectiveCode === 'HD' ? 0.5 : 1;
      const kind = classifyShiftKind(r.shift);
      if (kind === 'dn') dnCnt += wt;
      else if (kind === 'night') nightCnt += wt;
      else dayCnt += wt;
    }

    calStrip.insertAdjacentHTML('beforebegin', `
      <div id="dnSummaryStrip" style="display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; padding-top:10px; border-top:1px dashed var(--border);">
        <div class="leg-item" style="background:#fef3c7; color:#92400e; flex:1; min-width:90px; justify-content:center; padding:7px 10px;">
          ☀️ Day: <b style="margin-left:5px; font-size:13px;">${round2(dayCnt)}</b>
        </div>
        <div class="leg-item" style="background:#e0e7ff; color:#312e81; flex:1; min-width:90px; justify-content:center; padding:7px 10px;">
          🌙 Night: <b style="margin-left:5px; font-size:13px;">${round2(nightCnt)}</b>
        </div>
        <div class="leg-item" style="background:#fce7f3; color:#9d174d; flex:1; min-width:115px; justify-content:center; padding:7px 10px;">
          🔄 Day &amp; Night: <b style="margin-left:5px; font-size:13px;">${round2(dnCnt)}</b>
        </div>
      </div>
    `);
  };

  if (typeof renderTimesheet === 'function' && selectedId) renderTimesheet();
})();
