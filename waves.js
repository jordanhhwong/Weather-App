'use strict';
/* Sea & waves section (Open-Meteo marine API): ECMWF WAM, GFS Wave, ICON-EU WAM (EWAM), ICON GWAM, Météo-France MFWAM. */
(function () {
  const panel = document.getElementById('wavePanel');
  if (!panel) return;
  const body = document.getElementById('wvBody');
  const S = { model: normWave(LS.get('wx.wave', 'best_match')), used: {}, key: '', ts: 0, data: {}, errs: {}, visible: false, shown: false, tok: 0 };
  if (!WAVE_MODELS.some(m => m.id === S.model)) S.model = 'best_match';

  const HOURLY = 'wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,' +
    'wind_wave_height,wind_wave_direction,wind_wave_period,sea_surface_temperature';
  const locKey = () => `${state.loc.lat},${state.loc.lon}`;
  const has = h => !!(h && h.wave_height && h.wave_height.some(v => v != null));
  const m1 = v => (v == null ? '–' : v.toFixed(1));
  const COAST = [
    { name: 'Falmouth', admin: 'England, United Kingdom', lat: 50.153, lon: -5.066 },
    { name: 'Brighton', admin: 'England, United Kingdom', lat: 50.8225, lon: -0.1372 },
    { name: 'Scarborough', admin: 'England, United Kingdom', lat: 54.2797, lon: -0.4044 },
    { name: 'Aberdeen', admin: 'Scotland, United Kingdom', lat: 57.1497, lon: -2.0943 },
    { name: 'Dublin', admin: 'Ireland', lat: 53.3498, lon: -6.2603 }
  ];

  async function loadAll() {
    const k = locKey();
    if (S.key === k && Date.now() - S.ts < 30 * 60 * 1000) return;
    const data = {}, errs = {};
    const one = (pid, list) => withModel(pid, id => getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${state.loc.lat}&longitude=${state.loc.lon}` +
      `${id === 'best_match' ? '' : '&models=' + id}&hourly=${HOURLY}&forecast_days=8&timezone=auto`), list);
    const used = {};
    await Promise.all(WAVE_MODELS.map(async m => {
      try {
        if (m.parts) {                                   // DWD ICON waves: EWAM where it covers, otherwise GWAM
          for (const pid of m.parts) {
            const d = await one(pid, WAVE_PARTS).catch(() => null);
            if (d && has(d.hourly)) { data[m.id] = d.hourly; used[m.id] = pid; return; }
          }
          errs[m.id] = 'no data here';
        } else {
          const d = await one(m.id, WAVE_MODELS);
          if (has(d.hourly)) data[m.id] = d.hourly; else errs[m.id] = 'no data here';
        }
      } catch (e) { errs[m.id] = e.message || 'error'; }
    }));
    S.used = used;
    S.data = data; S.errs = errs; S.key = k; S.ts = Date.now();
  }

  function nowIdx(times) {
    const key = state.data && state.data.current ? state.data.current.time.slice(0, 13) + ':00' : null;
    const i = key ? times.indexOf(key) : -1;
    return i < 0 ? 0 : i;
  }

  function chips() {
    return `<div class="chips" id="wvChips">` + WAVE_MODELS.map(m => {
      const ok = !!S.data[m.id], off = !ok;
      return `<button data-w="${m.id}" class="${m.id === S.model ? 'on' : ''}${off ? ' off' : ''}"${off ? ` title="No data from this model for this location"` : ''}>${esc(m.name)}</button>`;
    }).join('') + '</div>';
  }

  function render() {
    const ids = WAVE_MODELS.filter(m => S.data[m.id]);
    $('#wvSub').textContent = state.loc.name;
    if (!ids.length) {
      body.innerHTML = `<p class="muted">No wave data for <b>${esc(state.loc.name)}</b> — wave models only cover the sea, so this works best for coastal places and at sea.</p>` +
        `<div class="coast">${COAST.map((c, i) => `<button data-c="${i}">${esc(c.name)}</button>`).join('')}</div>` +
        `<p class="lrnote">Tap a coastal place to switch the whole app to it, or use the search box above.</p>`;
      return;
    }
    if (!S.data[S.model]) S.model = ids[0].id;
    const m = waveById(S.model), h = S.data[S.model], times = h.time, n0 = nowIdx(times);
    const cur = i => ({ h: h.wave_height[i], d: h.wave_direction[i], p: h.wave_period[i], sh: h.swell_wave_height[i], sp: h.swell_wave_period[i], sd: h.swell_wave_direction[i], wh: h.wind_wave_height[i], sst: h.sea_surface_temperature ? h.sea_surface_temperature[i] : null });
    const c = cur(n0);
    const stat = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const horizon = (() => { let last = 0; h.wave_height.forEach((v, i) => { if (v != null) last = i; }); return Math.max(1, Math.round((last - n0) / 24)); })();
    // 3-hourly table for the next 48 h
    const idx = []; for (let i = n0; i < Math.min(times.length, n0 + 48); i += 3) idx.push(i);
    const row = (label, fn) => `<tr><th class="lab">${label}</th>${idx.map(i => `<td>${fn(i)}</td>`).join('')}</tr>`;
    const dirCell = i => h.wave_direction[i] == null ? '–' : `${arrow(h.wave_direction[i])}${compass(h.wave_direction[i])}`;
    const table = `<div class="grid-scroll"><table class="grid"><thead><tr><th class="lab"></th>${idx.map(i => `<th>${times[i].slice(11, 16)}</th>`).join('')}</tr></thead><tbody>` +
      row('Wave height (m)', i => `<span class="t">${m1(h.wave_height[i])}</span>`) +
      row('Period (s)', i => m1(h.wave_period[i])) +
      row('Waves from', dirCell) +
      row('Swell (m)', i => m1(h.swell_wave_height[i])) +
      row('Swell period (s)', i => m1(h.swell_wave_period[i])) +
      row('Wind waves (m)', i => m1(h.wind_wave_height[i])) +
      `</tbody></table></div>`;
    body.innerHTML = `
      ${chips()}
      <p class="modelnote">${esc(m.note)}${S.used[m.id] ? ` <b>Showing ${S.used[m.id] === 'ewam' ? 'EWAM (European, about 5 km)' : 'GWAM (global, about 25 km)'} for this place.</b>` : ''}</p>
      <div class="wvnow">
        ${stat('Wave height', m1(c.h) + ' m')}${stat('Wave period', m1(c.p) + ' s')}${stat('Waves from', c.d == null ? '–' : arrow(c.d) + compass(c.d))}
        ${stat('Swell', c.sh == null ? '–' : m1(c.sh) + ' m · ' + m1(c.sp) + ' s')}${stat('Wind waves', m1(c.wh) + ' m')}${c.sst != null ? stat('Sea temperature', m1(c.sst) + '°C') : ''}
      </div>
      ${table}
      <h3 class="lrh">${esc(m.name)} — next ${horizon} day${horizon > 1 ? 's' : ''}</h3>
      <div id="wvChart" class="wvchart chart"></div>
      <h3 class="lrh">Compare wave models <span class="muted">(wave height)</span></h3>
      <div id="wvCmp" class="wvchart chart"></div>
      <div class="legend" id="wvLegend">${ids.map(x => `<button data-lw="${x.id}"><i style="background:${x.color}"></i>${esc(x.name)}</button>`).join('')}</div>
      <p class="lrnote">Wave heights are significant wave height (the average of the highest third of waves). Swell is energy from distant storms; wind waves are being raised by the local wind. Coastal values are model estimates for the nearest sea point and can differ from conditions at the shore.</p>`;

    // detail chart for the selected model
    const end = Math.min(times.length, n0 + 24 * 8), xs = times.slice(n0, end), sl = a => (a || []).slice(n0, end);
    drawChart(document.getElementById('wvChart'), {
      n: xs.length, zero: true, aria: `${m.name} wave height`, ax: v => v + ' m',
      xLabel: i => (xs[i].slice(11, 13) === '00' ? dateOf(xs[i]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) : null),
      xGrid: i => xs[i].slice(11, 13) === '00',
      series: [
        { name: 'Wave height', color: m.color, vals: sl(h.wave_height), width: 3 },
        { name: 'Swell', color: '#5a6b8c', vals: sl(h.swell_wave_height), width: 1.8, dash: '6 4' },
        { name: 'Wind waves', color: '#e0a31b', vals: sl(h.wind_wave_height), width: 1.8, dash: '2 4' }
      ],
      tip: i => `<b>${dateOf(xs[i]).toLocaleDateString('en-GB', { weekday: 'short' })} ${xs[i].slice(11, 16)}</b><div>Waves ${m1(sl(h.wave_height)[i])} m · ${m1(sl(h.wave_period)[i])} s</div><div>Swell ${m1(sl(h.swell_wave_height)[i])} m</div><div>Wind waves ${m1(sl(h.wind_wave_height)[i])} m</div>`
    });
    // model comparison
    const cmp = ids.map(x => ({ x, v: (S.data[x.id].wave_height || []).slice(n0, end) }));
    drawChart(document.getElementById('wvCmp'), {
      n: xs.length, zero: true, aria: 'Wave height by model', ax: v => v + ' m',
      xLabel: i => (xs[i].slice(11, 13) === '00' ? dateOf(xs[i]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' }) : null),
      xGrid: i => xs[i].slice(11, 13) === '00',
      series: cmp.map(s => ({ name: s.x.name, color: s.x.color, vals: s.v, width: s.x.id === S.model ? 3.4 : 2, opacity: s.x.id === S.model ? 1 : 0.85 })),
      fmt: v => v.toFixed(1) + ' m',
      tip: i => `<b>${dateOf(xs[i]).toLocaleDateString('en-GB', { weekday: 'short' })} ${xs[i].slice(11, 16)}</b>` + cmp.map(s => s.v[i] == null ? '' : `<div><i style="background:${s.x.color}"></i>${esc(s.x.name)}: ${s.v[i].toFixed(1)} m</div>`).join('')
    });
  }

  async function show() {
    const tok = ++S.tok; S.shown = true;
    body.innerHTML = '<p class="muted">Loading wave models…</p>';
    try { await loadAll(); } catch (e) { /* per-model errors handled inside */ }
    if (tok !== S.tok) return;
    render();
  }
  function ensure() {
    if (!S.visible || !state.data) return;
    if (S.key !== locKey() || !S.shown) show();
  }
  panel.addEventListener('click', e => {
    const w = e.target.closest('[data-w]');
    if (w) { if (!S.data[w.dataset.w]) return; S.model = w.dataset.w; LS.set('wx.wave', S.model); render(); return; }
    const c = e.target.closest('[data-c]');
    if (c) { setLocation(COAST[+c.dataset.c]); return; }
    const l = e.target.closest('[data-lw]');
    if (l) { S.model = l.dataset.lw; LS.set('wx.wave', S.model); render(); }
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { if (es[0].isIntersecting) { S.visible = true; ensure(); } }, { rootMargin: '300px' }).observe(panel);
  } else { S.visible = true; }
  window.addEventListener('wx-data', ensure);
})();
