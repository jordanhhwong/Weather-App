'use strict';
/* Long-range section: 16-day multi-model view, ensemble spread, weeks & months outlook. Loads lazily when scrolled into view. */
(function () {
  const panel = document.getElementById('longPanel');
  if (!panel) return;
  const body = document.getElementById('lrBody');
  const S = {
    tab: LS.get('wx.lr.tab', 'daily'), key: '', tok: 0, visible: false,
    dvar: 'tmax', hidden: new Set(), daily: null,
    ens: {}, ensModel: LS.get('wx.lr.ens', 'ecmwf'), ensMetric: 'temp',
    season: null
  };
  if (!['daily', 'ens', 'season'].includes(S.tab)) S.tab = 'daily';
  if (!ENS_MODELS.some(m => m.id === S.ensModel)) S.ensModel = 'ecmwf';

  const locKey = () => `${state.loc.lat},${state.loc.lon}`;
  const accent = () => (getComputedStyle(document.documentElement).getPropertyValue('--blue') || '#2d6cdf').trim();
  const fmtDay = (s, long) => dateOf(s).toLocaleDateString('en-GB', long ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric' });
  const note = t => `<p class="lrnote">${t}</p>`;
  const sayLoading = t => { body.innerHTML = `<p class="muted">${t}</p>`; };
  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const fresh = ts => Date.now() - ts < 30 * 60 * 1000;

  /* ============ tab 1: 16-day, several models ============ */
  async function loadDaily() {
    const k = locKey();
    if (S.daily && S.daily.key === k && fresh(S.daily.ts)) return S.daily;
    const vars = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max';
    const res = {};
    await Promise.all(LONG_MODELS.map(m =>
      withModel(m.id, id => getJSON(`https://api.open-meteo.com/v1/forecast?${base()}&models=${id}&forecast_days=16&daily=${vars}`))
        .then(d => { if (d.daily && d.daily.temperature_2m_max && d.daily.temperature_2m_max.some(v => v != null)) res[m.id] = d.daily; }, () => { /* skip */ })));
    S.daily = { key: k, ts: Date.now(), res };
    return S.daily;
  }
  const DV = {
    tmax: { key: 'temperature_2m_max', label: 'High', unit: '°C', fmt: v => Math.round(v) + '°C', ax: v => v + '°', zero: false },
    tmin: { key: 'temperature_2m_min', label: 'Low', unit: '°C', fmt: v => Math.round(v) + '°C', ax: v => v + '°', zero: false },
    rain: { key: 'precipitation_sum', label: 'Rain', unit: 'mm', fmt: v => v.toFixed(1) + ' mm', ax: v => v, zero: true },
    wind: { key: 'wind_speed_10m_max', label: 'Wind', unit: 'mph', fmt: v => Math.round(v) + ' mph', ax: v => v, zero: true }
  };
  function renderDaily(d) {
    const ids = LONG_MODELS.filter(m => d.res[m.id]);
    if (!ids.length) { body.innerHTML = '<p class="muted">Long-range model data isn’t available right now.</p>'; return; }
    const first = d.res[ids[0].id], n = first.time.length, dates = first.time;
    const dv = DV[S.dvar];
    const horizon = m => { const a = d.res[m.id].temperature_2m_max; let h = 0; a.forEach((v, i) => { if (v != null) h = i + 1; }); return h; };
    const shown = ids.filter(m => !S.hidden.has(m.id));
    const valsOf = m => d.res[m.id][dv.key].slice(0, n);
    const lo = [], hi = [], avg = [];
    for (let i = 0; i < n; i++) {
      const v = shown.map(m => valsOf(m)[i]).filter(x => x != null);
      const fv = famVals(shown, m => valsOf(m)[i]);        // one value per model family, so IFS + AIFS count once
      lo.push(v.length > 1 ? Math.min(...v) : null); hi.push(v.length > 1 ? Math.max(...v) : null); avg.push(v.length > 1 && fv.length ? mean(fv) : null);
    }
    const tabs = Object.keys(DV).map(k => `<button data-v="${k}" class="${k === S.dvar ? 'on' : ''}">${DV[k].label}</button>`).join('');
    const legend = ids.map(m => `<button data-m="${m.id}" class="${S.hidden.has(m.id) ? 'off' : ''}"><i style="background:${m.color}"></i>${esc(m.name)} <span class="muted">· ${horizon(m)} d</span></button>`).join('');
    // summary table (mean of all models that cover the day)
    const rows = dates.map((t, i) => {
      const get = key => famVals(ids, m => d.res[m.id][key][i]);   // per model family
      const hiV = get('temperature_2m_max'), loV = get('temperature_2m_min'), rn = get('precipitation_sum'), wd = get('wind_speed_10m_max');
      if (!hiV.length) return '';
      const codeM = ids.find(m => d.res[m.id].weather_code && d.res[m.id].weather_code[i] != null);
      const code = codeM ? d.res[codeM.id].weather_code[i] : null;
      const spread = hiV.length > 1 ? Math.max(...hiV) - Math.min(...hiV) : null;
      const ag = spread == null ? ['one model family', 'n'] : spread <= 2 ? ['High', 'h'] : spread <= 4 ? ['Medium', 'm'] : ['Low', 'l'];
      return `<tr><th>${fmtDay(t, true)}</th><td>${code == null ? '' : icon(code, true)}</td><td><b>${deg(mean(hiV))}</b> / ${deg(mean(loV))}</td>` +
        `<td>${rn.length ? mean(rn).toFixed(1) + ' mm' : '–'}</td><td>${wd.length ? Math.round(mean(wd)) + ' mph' : '–'}</td>` +
        `<td><span class="agree ${ag[1]}" title="${hiV.length} model famil${hiV.length > 1 ? 'ies' : 'y'}${spread == null ? '' : ', highs span ' + spread.toFixed(1) + '°C'}"></span>${ag[0]}</td></tr>`;
    }).join('');
    body.innerHTML = `
      <div class="tabs2" id="lrVar">${tabs}</div>
      <div id="lrChart" class="chart"></div>
      <div class="legend" id="lrLegend">${legend}</div>
      <div class="lrwrap"><table class="lrtable"><thead><tr><th>Day</th><th></th><th>High / Low</th><th>Rain</th><th>Wind</th><th>Models agree</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${note('Table shows the average of the models that reach each day. Beyond about a week, individual forecasts lose detail — treat the spread between models, and the Ensemble spread tab, as the real message.')}`;
    const series = shown.map(m => ({ name: m.name, color: m.color, vals: valsOf(m), width: 2, opacity: 0.9 }));
    series.push({ name: 'Model average', color: 'currentColor', vals: avg, width: 3.4, dash: '7 5' });
    drawChart(document.getElementById('lrChart'), {
      n, series, bands: [{ lo, hi, color: '#8a94ad', opacity: 0.16 }], zero: dv.zero, aria: `${dv.label} by model, next 16 days`,
      xLabel: i => (i % 2 === 0 ? fmtDay(dates[i]) : null), ax: dv.ax, fmt: dv.fmt,
      tip: i => `<b>${fmtDay(dates[i], true)}</b>` + series.map(s => s.vals[i] == null ? '' : `<div><i style="background:${s.color === 'currentColor' ? '#888' : s.color}"></i>${esc(s.name)}: ${dv.fmt(s.vals[i])}</div>`).join('')
    });
  }

  /* ============ tab 2: ensemble spread ============ */
  async function loadEns(mid) {
    const k = locKey() + '|' + mid;
    if (S.ens[k] && fresh(S.ens[k].ts)) return S.ens[k];
    const m = ENS_MODELS.find(x => x.id === mid);
    const j = await withModel(mid, id => getJSON(`https://ensemble-api.open-meteo.com/v1/ensemble?latitude=${state.loc.lat}&longitude=${state.loc.lon}` +
      `&models=${id}&hourly=temperature_2m,precipitation&forecast_days=${m.days}&timezone=auto`), ENS_MODELS);
    const h = j.hourly || {}, times = h.time || [];
    const pick = pre => {
      const keys = Object.keys(h).filter(x => x !== 'time' && (x === pre || x.startsWith(pre + '_')));
      const mem = keys.filter(x => /member\d+/i.test(x)), ctl = keys.filter(x => !/member\d+/i.test(x));
      return { members: (mem.length ? mem : keys).map(x => h[x]), control: mem.length && ctl.length ? h[ctl[0]] : null };
    };
    const T = pick('temperature_2m'), P = pick('precipitation');
    if (T.members.length < 2) throw new Error('no ensemble members returned for this place');
    const byDay = new Map();
    times.forEach((t, i) => { const dkey = t.slice(0, 10); if (!byDay.has(dkey)) byDay.set(dkey, []); byDay.get(dkey).push(i); });
    const dayAgg = (arr, idx, how) => {
      const v = idx.map(i => arr[i]).filter(x => x != null);
      if (v.length < idx.length * 0.6) return null;
      return how === 'sum' ? v.reduce((a, b) => a + b, 0) : v.reduce((a, b) => a + b, 0) / v.length;
    };
    const days = [];
    byDay.forEach((idx, date) => {
      if (idx.length < 6) return;            // skip stub days at the edges
      const tm = T.members.map(a => dayAgg(a, idx, 'mean')).filter(x => x != null).sort((a, b) => a - b);
      const pm = P.members.map(a => dayAgg(a, idx, 'sum')).filter(x => x != null).sort((a, b) => a - b);
      if (tm.length < 2) return;
      days.push({
        date, t10: pctile(tm, .1), t25: pctile(tm, .25), t50: pctile(tm, .5), t75: pctile(tm, .75), t90: pctile(tm, .9),
        tc: T.control ? dayAgg(T.control, idx, 'mean') : null,
        pr: pm.length ? pm.filter(x => x >= 1).length / pm.length * 100 : null, p50: pm.length ? pctile(pm, .5) : null, p90: pm.length ? pctile(pm, .9) : null
      });
    });
    return (S.ens[k] = { ts: Date.now(), model: m, members: T.members.length, days });
  }
  function renderEns(e) {
    const chips = ENS_MODELS.map(m => `<button data-e="${m.id}" class="${m.id === S.ensModel ? 'on' : ''}">${esc(m.name)}</button>`).join('');
    const days = e.days, n = days.length;
    body.innerHTML = `
      <div class="chips" id="lrEns">${chips}</div>
      <p class="modelnote">${e.members} members · up to ${e.model.days} days. The shaded fan is the range the members spread over (dark: middle 50%, light: middle 80%).</p>
      <div class="tabs2" id="lrMetric"><button data-k="temp" class="${S.ensMetric === 'temp' ? 'on' : ''}">Temperature</button><button data-k="rain" class="${S.ensMetric === 'rain' ? 'on' : ''}">Chance of rain</button></div>
      <div id="lrChart" class="chart"></div>
      ${note('A narrow fan means the members agree and confidence is high; a wide fan means the weather is genuinely uncertain at that range. Values are daily averages for this place.')}`;
    const lab = i => (n > 18 ? (i % 4 === 0 ? fmtDay(days[i].date) : null) : (i % 2 === 0 ? fmtDay(days[i].date) : null));
    const el = document.getElementById('lrChart');
    if (S.ensMetric === 'temp') {
      const ac = accent();
      drawChart(el, {
        n, aria: 'Ensemble temperature fan', xLabel: lab, ax: v => v + '°',
        bands: [{ lo: days.map(d => d.t10), hi: days.map(d => d.t90), color: ac, opacity: 0.16 }, { lo: days.map(d => d.t25), hi: days.map(d => d.t75), color: ac, opacity: 0.3 }],
        series: [{ name: 'Control run', color: '#8a94ad', vals: days.map(d => d.tc), width: 1.6, dash: '4 4' }, { name: 'Median', color: 'currentColor', vals: days.map(d => d.t50), width: 3 }],
        tip: i => { const d = days[i]; return `<b>${fmtDay(d.date, true)}</b><div>Median ${d.t50.toFixed(1)}°C</div><div>Middle 50%: ${d.t25.toFixed(1)}–${d.t75.toFixed(1)}°C</div><div>Middle 80%: ${d.t10.toFixed(1)}–${d.t90.toFixed(1)}°C</div>${d.tc != null ? `<div>Control: ${d.tc.toFixed(1)}°C</div>` : ''}`; }
      });
    } else {
      drawChart(el, {
        n, aria: 'Chance of rain by day', xLabel: lab, min: 0, max: 100, ax: v => v + '%',
        series: [{ name: 'Chance of ≥1 mm', type: 'bar', color: accent(), vals: days.map(d => d.pr), opacity: 0.75 }],
        tip: i => { const d = days[i]; return `<b>${fmtDay(d.date, true)}</b><div>${d.pr == null ? '–' : Math.round(d.pr) + '% of members ≥ 1 mm'}</div>${d.p50 != null ? `<div>Median ${d.p50.toFixed(1)} mm · wet end (90th) ${d.p90.toFixed(1)} mm</div>` : ''}`; }
      });
    }
  }

  /* ============ tab 3: weeks & months (seasonal) ============ */
  const SEASON_IDS = [{ id: 'season', ids: ['ecmwf_seasonal_ensemble_mean_seamless', 'ecmwf_seas5_ensemble_mean', 'ecmwf_seasonal_seamless'] }];
  const noLeap = d => { const m = d.getMonth(), dd = d.getDate(); if (m === 1 && dd === 29) return -1; return Math.floor((Date.UTC(2001, m, dd) - Date.UTC(2001, 0, 1)) / 864e5); };
  async function loadClim() {
    const key = state.loc.lat.toFixed(1) + ',' + state.loc.lon.toFixed(1), c = LS.get('wx.clim', null);
    if (c && c.key === key) return c;
    const j = await getJSON(`https://archive-api.open-meteo.com/v1/archive?latitude=${state.loc.lat}&longitude=${state.loc.lon}` +
      `&start_date=1991-01-01&end_date=2020-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`);
    const D = j.daily, tS = new Array(365).fill(0), pS = new Array(365).fill(0), cT = new Array(365).fill(0), cP = new Array(365).fill(0);
    D.time.forEach((t, i) => {
      const idx = noLeap(dateOf(t)); if (idx < 0) return;
      const hi = D.temperature_2m_max[i], lo = D.temperature_2m_min[i], p = D.precipitation_sum[i];
      if (hi != null && lo != null) { tS[idx] += (hi + lo) / 2; cT[idx]++; }
      if (p != null) { pS[idx] += p; cP[idx]++; }
    });
    const sm = (s, cnt) => {                      // ±7-day circular smoothing of the daily means
      const out = [];
      for (let i = 0; i < 365; i++) { let a = 0, b = 0; for (let k = -7; k <= 7; k++) { const q = (i + k + 365) % 365; a += s[q]; b += cnt[q]; } out.push(b ? a / b : null); }
      return out;
    };
    const res = { key, t: sm(tS, cT), p: sm(pS, cP) };
    LS.set('wx.clim', res);
    return res;
  }
  async function loadSeason() {
    const k = locKey();
    if (S.season && S.season.key === k && fresh(S.season.ts)) return S.season;
    const j = await withModel('season', id => getJSON(`https://seasonal-api.open-meteo.com/v1/seasonal?latitude=${state.loc.lat}&longitude=${state.loc.lon}` +
      `&models=${id}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto`), SEASON_IDS);
    const D = j.daily || {};
    const avgKeys = pre => { const ks = Object.keys(D).filter(x => x === pre || x.startsWith(pre + '_')); return D.time.map((_, i) => mean(ks.map(x => D[x][i]))); };
    const hi = avgKeys('temperature_2m_max'), lo = avgKeys('temperature_2m_min'), pr = avgKeys('precipitation_sum');
    if (!hi.some(v => v != null)) throw new Error('no seasonal data returned');
    const clim = await loadClim();
    const days = D.time.map((t, i) => {
      const idx = noLeap(dateOf(t));
      return { date: t, t: hi[i] != null && lo[i] != null ? (hi[i] + lo[i]) / 2 : null, p: pr[i], nt: idx < 0 ? null : clim.t[idx], np: idx < 0 ? null : clim.p[idx] };
    });
    return (S.season = { key: k, ts: Date.now(), days });
  }
  function groupBy(days, keyFn) {
    const out = [], idx = new Map();
    days.forEach(d => { const k = keyFn(d); if (!idx.has(k)) { idx.set(k, out.length); out.push({ k, days: [] }); } out[idx.get(k)].days.push(d); });
    return out.map(g => {
      const ok = g.days.filter(d => d.t != null && d.nt != null);
      const pk = g.days.filter(d => d.p != null && d.np != null);
      return { k: g.k, n: g.days.length, start: g.days[0].date, t: mean(ok.map(d => d.t)), nt: mean(ok.map(d => d.nt)), p: pk.reduce((a, d) => a + d.p, 0), np: pk.reduce((a, d) => a + d.np, 0), nd: pk.length };
    });
  }
  function renderSeason(s) {
    const weeks = groupBy(s.days, d => Math.floor((dateOf(d.date) - dateOf(s.days[0].date)) / 864e5 / 7)).filter(w => w.n >= 5);
    const months = groupBy(s.days, d => d.date.slice(0, 7));
    const wAnom = weeks.map(w => (w.t != null && w.nt != null ? w.t - w.nt : null));
    const wRain = weeks.map(w => (w.np > 0.5 ? w.p / w.np * 100 - 100 : null));
    const lab = i => (i % 3 === 0 ? dateOf(weeks[i].start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : null);
    const monthRows = months.map(m => {
      const dt = m.t != null && m.nt != null ? m.t - m.nt : null, rp = m.np > 0.5 ? m.p / m.np * 100 : null;
      const mLab = dateOf(m.start).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) + (m.n < 25 ? ' (part)' : '');
      return `<tr><th>${mLab}</th><td>${m.t == null ? '–' : m.t.toFixed(1) + '°C'}</td><td class="${dt == null ? '' : dt > 0.4 ? 'warm' : dt < -0.4 ? 'cool' : ''}">${dt == null ? '–' : (dt > 0 ? '+' : '') + dt.toFixed(1) + '°C'}</td>` +
        `<td>${m.nd ? Math.round(m.p) + ' mm' : '–'}</td><td class="${rp == null ? '' : rp > 115 ? 'wet' : rp < 85 ? 'dry' : ''}">${rp == null ? '–' : Math.round(rp) + '%'}</td></tr>`;
    }).join('');
    body.innerHTML = `
      <p class="modelnote">ECMWF extended-range (first ~6 weeks) and seasonal (to ~6 months) ensemble mean, compared with 1991–2020 average weather at this place.</p>
      <h3 class="lrh">Temperature vs normal, by week</h3><div id="lrChart" class="chart"></div>
      <h3 class="lrh">Rainfall vs normal, by week</h3><div id="lrChart2" class="chart"></div>
      <h3 class="lrh">By month</h3>
      <div class="lrwrap"><table class="lrtable"><thead><tr><th>Month</th><th>Mean temp</th><th>vs normal</th><th>Rain</th><th>% of normal</th></tr></thead><tbody>${monthRows}</tbody></table></div>
      ${note('Treat this as a loose hint about whether a spell is likely to be warmer/cooler or wetter/drier than usual — not a forecast of actual weather. The seasonal model is not bias-corrected and the “normal” comes from a different data set (ERA5), so small differences are not meaningful.')}`;
    const pos = wAnom.map(v => (v != null && v >= 0 ? v : null)), neg = wAnom.map(v => (v != null && v < 0 ? v : null));
    drawChart(document.getElementById('lrChart'), {
      n: weeks.length, height: 220, aria: 'Weekly temperature anomaly', xLabel: lab, ax: v => (v > 0 ? '+' : '') + v + '°', zero: true,
      series: [{ name: 'Warmer', type: 'bar', color: '#e4572e', vals: pos }, { name: 'Cooler', type: 'bar', color: '#2d6cdf', vals: neg }],
      tip: i => `<b>Week of ${dateOf(weeks[i].start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</b><div>${wAnom[i] == null ? '–' : (wAnom[i] > 0 ? '+' : '') + wAnom[i].toFixed(1) + '°C vs normal'}</div>`
    });
    const wet = wRain.map(v => (v != null && v >= 0 ? Math.min(v, 200) : null)), dry = wRain.map(v => (v != null && v < 0 ? v : null));
    drawChart(document.getElementById('lrChart2'), {
      n: weeks.length, height: 220, aria: 'Weekly rainfall versus normal', xLabel: lab, ax: v => (v > 0 ? '+' : '') + v + '%', zero: true, min: -100,
      series: [{ name: 'Wetter', type: 'bar', color: '#2a9d8f', vals: wet }, { name: 'Drier', type: 'bar', color: '#c98b2e', vals: dry }],
      tip: i => `<b>Week of ${dateOf(weeks[i].start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</b><div>${wRain[i] == null ? '–' : Math.round(weeks[i].p) + ' mm (' + Math.round(wRain[i] + 100) + '% of normal)'}</div>`
    });
  }

  /* ============ plumbing ============ */
  async function show() {
    const tok = ++S.tok; S.shown = true;
    document.querySelectorAll('#lrTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === S.tab));
    $('#lrSub').textContent = state.loc.name;
    sayLoading('Loading…');
    try {
      if (S.tab === 'daily') { const d = await loadDaily(); if (tok === S.tok) renderDaily(d); }
      else if (S.tab === 'ens') { const e = await loadEns(S.ensModel); if (tok === S.tok) renderEns(e); }
      else { const s = await loadSeason(); if (tok === S.tok) renderSeason(s); }
    } catch (e) {
      if (tok !== S.tok) return;
      const extra = S.tab === 'ens' ? ' Try another ensemble.' : '';
      body.innerHTML = `<p class="muted">This view isn’t available right now (${esc(e.message || 'error')}).${extra}</p>` +
        (S.tab === 'ens' ? `<div class="chips" id="lrEns">${ENS_MODELS.map(m => `<button data-e="${m.id}" class="${m.id === S.ensModel ? 'on' : ''}">${esc(m.name)}</button>`).join('')}</div>` : '');
    }
  }
  function ensure() {
    if (!S.visible || !state.data) return;
    const k = locKey();
    if (S.key !== k) { S.key = k; S.daily = null; S.ens = {}; S.season = null; show(); }
    else if (!S.shown) show();
  }
  panel.addEventListener('click', e => {
    const t = e.target.closest('#lrTabs [data-t]');
    if (t) { S.tab = t.dataset.t; LS.set('wx.lr.tab', S.tab); show(); return; }
    const v = e.target.closest('#lrVar [data-v]'); if (v) { S.dvar = v.dataset.v; renderDaily(S.daily); return; }
    const m = e.target.closest('#lrLegend [data-m]');
    if (m) { S.hidden.has(m.dataset.m) ? S.hidden.delete(m.dataset.m) : S.hidden.add(m.dataset.m); renderDaily(S.daily); return; }
    const en = e.target.closest('#lrEns [data-e]'); if (en) { S.ensModel = en.dataset.e; LS.set('wx.lr.ens', S.ensModel); show(); return; }
    const mt = e.target.closest('#lrMetric [data-k]');
    if (mt) { S.ensMetric = mt.dataset.k; loadEns(S.ensModel).then(renderEns); return; }
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { if (es[0].isIntersecting) { S.visible = true; ensure(); } }, { rootMargin: '300px' }).observe(panel);
  } else { S.visible = true; }
  window.addEventListener('wx-data', ensure);
})();
