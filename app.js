'use strict';
/* Personal weather PWA — Open-Meteo data, switchable forecast models. */

const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- config ---------- */
const DEFAULT_LOC = { name: 'Manchester', admin: 'England, United Kingdom', lat: 53.4809, lon: -2.2374 };
const REFRESH_MS = 15 * 60 * 1000;
const STALE_MS = 10 * 60 * 1000;

const HOURLY = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'precipitation', 'weather_code',
  'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'relative_humidity_2m', 'visibility', 'uv_index', 'is_day'];
const DAILY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'sunrise', 'sunset', 'precipitation_probability_max',
  'precipitation_sum', 'wind_speed_10m_max'];
const CURRENT = ['temperature_2m', 'apparent_temperature', 'weather_code', 'is_day', 'wind_speed_10m', 'wind_direction_10m',
  'wind_gusts_10m', 'relative_humidity_2m'];

const state = {
  loc: LS.get('wx.loc', DEFAULT_LOC),
  model: LS.get('wx.model', 'best_match'),
  day: 0,
  data: null,
  fetchedAt: 0,
  offline: false,
  cmpVar: 'temperature_2m',
  bestUsed: null,
  cmpMore: LS.get('wx.cmpmore', false) === true,
  cmp: null,
  hidden: new Set()
};
if (!MODELS.some(m => m.id === state.model)) state.model = 'best_match';

/* ---------- weather codes & icons ---------- */
const DESC = {
  0: 'Clear', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Light showers', 81: 'Showers', 82: 'Heavy showers', 85: 'Light snow showers', 86: 'Heavy snow showers',
  95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail'
};
const describe = (code, day) => code === 0 ? (day ? 'Sunny' : 'Clear night') : (DESC[code] || '—');

function kind(code) {
  if (code === 0 || code === 1) return { base: 'clear' };
  if (code === 2) return { base: 'partly' };
  if (code === 3) return { base: 'cloud' };
  if (code === 45 || code === 48) return { base: 'cloud', p: 'fog' };
  if (code >= 51 && code <= 57) return { base: 'cloud', p: 'drizzle' };
  if (code >= 61 && code <= 67) return { base: 'cloud', p: 'rain', dark: true };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { base: 'cloud', p: 'snow' };
  if (code >= 80 && code <= 82) return { base: 'partly', p: 'rain' };
  if (code >= 95) return { base: 'cloud', p: 'thunder', dark: true };
  return { base: 'cloud' };
}

const SUN = '<g stroke="#f5a623" stroke-width="2.6" stroke-linecap="round"><circle cx="24" cy="24" r="8" fill="#ffc83d" stroke="none"/>' +
  [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="24" y1="12" x2="24" y2="8" transform="rotate(${a} 24 24)"/>`).join('') + '</g>';
const MOON = '<path d="M32 6a18 18 0 1 0 10 30A14 14 0 0 1 32 6z" fill="#cfd8ea" stroke="#9aa7c4" stroke-width="1.5"/>';
const cloudShape = fill => `<path d="M14 36h21a8.5 8.5 0 0 0 1.2-16.9A11.5 11.5 0 0 0 14.3 22 7 7 0 0 0 14 36z" fill="${fill}" stroke="#8c97ad" stroke-width="1.6" stroke-linejoin="round"/>`;

function iconColour(code, day) {
  const k = kind(code);
  let g = '';
  const celestial = day ? SUN : MOON;
  if (k.base === 'clear') g += code === 1 ? `<g transform="translate(0 -2)">${celestial}</g>` : celestial;
  else if (k.base === 'partly') g += `<g transform="translate(-7 -9) scale(.78)">${celestial}</g><g transform="translate(5 5) scale(.82)">${cloudShape('#fff')}</g>`;
  else g += cloudShape(k.dark ? '#b9c2d3' : '#e3e8f1');
  const y = k.base === 'partly' ? 4 : 0;
  if (k.p === 'rain' || k.p === 'drizzle') {
    const w = k.p === 'rain' ? 2.6 : 1.8;
    g += `<g stroke="#2d6cdf" stroke-width="${w}" stroke-linecap="round" transform="translate(0 ${y})"><path d="M17 39l-2.5 6M25 39l-2.5 6M33 39l-2.5 6"/></g>`;
  } else if (k.p === 'snow') {
    g += '<g fill="#7aa7e6"><circle cx="17" cy="41" r="2"/><circle cx="25" cy="44" r="2"/><circle cx="33" cy="41" r="2"/></g>';
  } else if (k.p === 'thunder') {
    g += '<path d="M26 30l-6 10h5l-2 8 9-12h-5l3-6z" fill="#ffc83d" stroke="#d9971b" stroke-width="1" stroke-linejoin="round"/>';
  } else if (k.p === 'fog') {
    g += '<g stroke="#8c97ad" stroke-width="2.4" stroke-linecap="round"><path d="M10 41h28M14 45h22"/></g>';
  }
  return `<svg viewBox="0 0 48 48" role="img" aria-label="${esc(describe(code, day))}">${g}</svg>`;
}

/* ---------- icon packs (chosen in Customise → Weather icons) ---------- */
let iconId = 0;
const ICON_LABEL = (code, day) => esc(describe(code, day));
const CLOUD_D = 'M14 36h21a8.5 8.5 0 0 0 1.2-16.9A11.5 11.5 0 0 0 14.3 22 7 7 0 0 0 14 36z';

// Line / Solid: single colour (inherits the text colour of wherever the icon sits)
function iconMono(code, day, solid) {
  const k = kind(code), f = solid ? 'currentColor' : 'none';
  const S = 'stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"';
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="24" y1="12" x2="24" y2="8" transform="rotate(${a} 24 24)"/>`).join('');
  const sun = `<g ${S} stroke-width="2.6" fill="${f}"><circle cx="24" cy="24" r="8"/>${rays}</g>`;
  const moon = `<path d="M32 6a18 18 0 1 0 10 30A14 14 0 0 1 32 6z" ${S} stroke-width="2.4" fill="${f}"/>`;
  const cloud = tr => `<path d="${CLOUD_D}" ${S} stroke-width="2.4" fill="${f}"${tr ? ` transform="${tr}"` : ''}/>`;
  const celestial = day ? sun : moon;
  let g = '';
  if (k.base === 'clear') g = celestial;
  else if (k.base === 'partly') {
    const id = 'ic' + (++iconId), tr = 'translate(5 5) scale(.82)';
    g = `<mask id="${id}"><rect width="48" height="48" fill="#fff"/><path d="${CLOUD_D}" transform="${tr}" fill="#000" stroke="#000" stroke-width="6"/></mask>` +
      `<g mask="url(#${id})"><g transform="translate(-7 -9) scale(.78)">${celestial}</g></g>${cloud(tr)}`;
  } else g = cloud();
  const y = k.base === 'partly' ? 2 : 0;
  if (k.p === 'rain' || k.p === 'drizzle') g += `<g ${S} stroke-width="${k.p === 'rain' ? 2.6 : 1.8}" transform="translate(0 ${y})"><path d="M17 39l-2.5 6M25 39l-2.5 6M33 39l-2.5 6"/></g>`;
  else if (k.p === 'snow') g += '<g fill="currentColor"><circle cx="17" cy="41" r="2"/><circle cx="25" cy="44" r="2"/><circle cx="33" cy="41" r="2"/></g>';
  else if (k.p === 'thunder') g += `<path d="M26 30l-6 10h5l-2 8 9-12h-5l3-6z" transform="translate(5 9) scale(.8)" ${S} stroke-width="2.2" fill="${f}"/>`;
  else if (k.p === 'fog') g += `<g ${S} stroke-width="2.4"><path d="M10 41h28M14 45h22"/></g>`;
  return `<svg viewBox="0 0 48 48" role="img" aria-label="${ICON_LABEL(code, day)}">${g}</svg>`;
}

// Emoji: whatever your device draws
function iconEmoji(code, day) {
  const k = kind(code);
  let e;
  if (k.p === 'thunder') e = '⛈️';
  else if (k.p === 'snow') e = '🌨️';
  else if (k.p === 'fog') e = '🌫️';
  else if (k.p === 'rain' || k.p === 'drizzle') e = k.base === 'partly' && day ? '🌦️' : '🌧️';
  else if (k.base === 'clear') e = day ? '☀️' : '🌙';
  else if (k.base === 'partly') e = day ? '⛅' : '☁️';
  else e = '☁️';
  return `<svg viewBox="0 0 48 48" role="img" aria-label="${ICON_LABEL(code, day)}"><text x="24" y="38" font-size="36" text-anchor="middle">${e}</text></svg>`;
}

// Custom: your own files in the icons/ folder (icons/rain.svg, icons/clear-day.svg ...). Missing files fall back to Colour.
const MISSING_ICONS = new Set();
function iconName(code, day) {
  const k = kind(code);
  if (k.p === 'thunder') return 'thunder';
  if (k.p === 'snow') return 'snow';
  if (k.p === 'fog') return 'fog';
  if (k.p === 'rain' || k.p === 'drizzle') return k.base === 'partly' ? (day ? 'showers-day' : 'showers-night') : (k.p === 'drizzle' ? 'drizzle' : 'rain');
  if (k.base === 'clear') return day ? 'clear-day' : 'clear-night';
  if (k.base === 'partly') return day ? 'partly-day' : 'partly-night';
  return 'cloud';
}
function iconCustom(code, day) {
  const n = iconName(code, day);
  if (MISSING_ICONS.has(n)) return iconColour(code, day);
  return `<img src="icons/${n}.svg" alt="${ICON_LABEL(code, day)}" data-c="${code}" data-d="${day ? 1 : 0}" data-n="${n}" onerror="wxIconFallback(this)">`;
}
window.wxIconFallback = img => {
  MISSING_ICONS.add(img.dataset.n);
  img.outerHTML = iconColour(+img.dataset.c, img.dataset.d === '1');
};

const ICON_PACKS = {
  colour: iconColour,
  line: (c, d) => iconMono(c, d, false),
  solid: (c, d) => iconMono(c, d, true),
  emoji: iconEmoji,
  custom: iconCustom
};
function icon(code, day) {
  return (ICON_PACKS[document.documentElement.dataset.iconpack] || iconColour)(code, day);
}
window.addEventListener('wx-iconpack', () => { MISSING_ICONS.clear(); if (state.data) render(); });

/* ---------- formatting ---------- */
const rnd = v => v == null ? '–' : Math.round(v);
const deg = v => v == null ? '–' : Math.round(v) + '°';
const pct = v => v == null ? '–' : Math.round(v) + '%';
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass = d => d == null ? '' : COMPASS[Math.round(d / 22.5) % 16];
const arrow = d => d == null ? '' : `<svg class="arr" viewBox="0 0 16 16" style="transform:rotate(${(d + 180) % 360}deg)" aria-hidden="true"><path d="M8 1l5 13-5-3-5 3z"/></svg>`;
function visText(m) {
  if (m == null) return '–';
  if (m >= 40000) return 'Excellent';
  if (m >= 20000) return 'Very good';
  if (m >= 10000) return 'Good';
  if (m >= 4000) return 'Moderate';
  if (m >= 1000) return 'Poor';
  return 'Very poor';
}
const uvText = v => v == null ? '–' : (v < 0.5 ? '0' : Math.round(v));
const hhmm = s => s ? s.slice(11, 16) : '–';
const dateOf = s => new Date(s.slice(0, 10) + 'T12:00:00');
function agoText(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
const modelInfo = id => MODELS.find(m => m.id === id) || MODELS[0];

/* ---------- data ---------- */
/* Open-Meteo's free tier allows ~600 weighted calls a minute, and a request counts once per location
   (the map grid is 117 locations). Every request goes through this budget so bursts wait instead of failing. */
const API_BUDGET = 420, apiLog = [], sleep = ms => new Promise(r => setTimeout(r, ms));
function estCost(url) {
  try {
    const q = new URL(url).searchParams, locs = (q.get('latitude') || '0').split(',').length;
    const n = k => (q.get(k) ? q.get(k).split(',').length : 0);
    let days = +q.get('forecast_days') || 7;
    if (q.get('start_date') && q.get('end_date')) days = Math.max(1, Math.round((Date.parse(q.get('end_date')) - Date.parse(q.get('start_date'))) / 864e5) + 1);
    return locs * Math.max(1, (n('hourly') + n('daily') + n('current')) / 10, days / 14);
  } catch { return 1; }
}
async function throttle(cost, urgent) {
  for (;;) {
    const now = Date.now();
    while (apiLog.length && now - apiLog[0].t > 60000) apiLog.shift();
    const used = apiLog.reduce((s, x) => s + x.c, 0);
    if (urgent || used + cost <= API_BUDGET || !apiLog.length) { apiLog.push({ t: now, c: cost }); return; }
    window.dispatchEvent(new CustomEvent('wx-throttle', { detail: true }));
    await sleep(Math.min(60000 - (now - apiLog[0].t) + 50, 5000));
  }
}
async function getJSON(url, opts) {
  const cost = estCost(url);
  await throttle(cost, opts && opts.urgent);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    let msg = 'HTTP ' + r.status;
    try { const j = await r.json(); if (j.reason) msg = j.reason; } catch { /* ignore */ }
    if ((r.status === 429 || /limit exceeded|too many requests/i.test(msg)) && attempt < 2) {
      apiLog.push({ t: Date.now(), c: API_BUDGET });          // we're over: make everything else wait for the window to clear
      window.dispatchEvent(new CustomEvent('wx-throttle', { detail: true }));
      await sleep(attempt ? 30000 : 15000); continue;
    }
    throw new Error(r.status === 429 || /limit exceeded/i.test(msg) ? 'Open-Meteo rate limit reached — wait a minute and try again' : msg);
  }
}
const base = () => `latitude=${state.loc.lat}&longitude=${state.loc.lon}&timezone=auto&wind_speed_unit=mph`;
const cacheKey = () => `${state.loc.lat},${state.loc.lon},${state.model}`;
let inflight = 0;

const hasData = d => !!(d && d.hourly && d.hourly.temperature_2m && d.hourly.temperature_2m.some(v => v != null));
async function refresh() {
  const my = ++inflight;
  setStatus('Updating…');
  const get = id => getJSON(`https://api.open-meteo.com/v1/forecast?${base()}&models=${id}&forecast_days=8` +
    `&hourly=${HOURLY.join(',')}&daily=${DAILY.join(',')}&current=${CURRENT.join(',')}`, { urgent: true });
  try {
    let data, warn = '';
    const pick = state.model === 'best_match' ? bestFor(state.loc.lat, state.loc.lon) : null;
    state.bestUsed = null;
    try {
      data = await withModel(pick ? pick.id : state.model, get);
      if (!hasData(data)) throw new NoData();
      if (pick) state.bestUsed = pick.id;
    } catch (e) {
      if (!(e.noData || isModelErr(e))) throw e;
      if (pick) { state.bestUsed = 'auto'; data = await withModel('best_match', get); }      // picked model unavailable: let Open-Meteo choose
      else {
        const m = modelById(state.model);
        warn = e.noData
          ? `${m.name} has no data for this location${m.regionName ? ' (it covers ' + m.regionName + ')' : ''} — showing Best match instead.`
          : `${m.name} isn’t available right now — showing Best match instead.`;
        data = await withModel('best_match', get);
        state.bestUsed = bestFor(state.loc.lat, state.loc.lon).id;
      }
    }
    if (my !== inflight) return;
    state.modelWarn = warn;
    state.data = data; state.fetchedAt = Date.now(); state.offline = false;
    LS.set('wx.cache', { key: cacheKey(), ts: state.fetchedAt, data, warn });
    if (state.day >= data.daily.time.length) state.day = 0;
    render();
    loadCompare();
    loadGrid();
    window.dispatchEvent(new Event('wx-data'));
  } catch (e) {
    if (my !== inflight) return;
    const c = LS.get('wx.cache', null);
    if (c && c.key === cacheKey()) {
      state.data = c.data; state.fetchedAt = c.ts; state.offline = true; state.modelWarn = c.warn || '';
      render();
    } else {
      $('#now').innerHTML = `<div class="err">Couldn’t load the forecast (${esc(e.message)}). <button id="retry">Retry</button></div>`;
      $('#retry').onclick = refresh;
      setStatus('Update failed');
    }
  }
}

const compareList = () => (state.cmpMore ? COMPARE.concat(COMPARE_MORE) : COMPARE).filter(m => inRegion(m, state.loc.lat, state.loc.lon));
async function loadCompare(onlyMissing) {
  const key = cacheKey(), loc = `${state.loc.lat},${state.loc.lon}`;
  // The comparison doesn't depend on which model is selected, so keep it for the same place (14 min) and only fetch what's missing.
  const out = state.cmp && state.cmpLoc === loc && Date.now() - state.cmpTs < 14 * 60e3 ? Object.assign({}, state.cmp) : {};
  const list = compareList().filter(m => !out[m.id]);
  if (!list.length && Object.keys(out).length) { state.cmp = out; renderCompare(); return; }
  await Promise.all(list.map(m =>
    withModel(m.id, id => getJSON(`https://api.open-meteo.com/v1/forecast?${base()}&models=${id}&forecast_days=4&hourly=temperature_2m,precipitation,wind_speed_10m`))
      .then(d => { if (hasData(d)) out[m.id] = d.hourly; }, () => { /* skip models that fail */ })));
  if (loc !== `${state.loc.lat},${state.loc.lon}`) return;
  if (!Object.keys(out).length) { $('#cmpChart').innerHTML = '<p class="muted">Model comparison unavailable right now.</p>'; return; }
  if (state.cmpLoc !== loc || list.length === compareList().length) state.cmpTs = Date.now();
  state.cmpLoc = loc; state.cmp = out;
  renderCompare();
}

/* ---------- rendering ---------- */
function setStatus(txt) {
  $('#updated').textContent = (state.loc.admin ? state.loc.admin + ' · ' : '') + txt;
}
function tickStatus() {
  if (!state.fetchedAt) return;
  setStatus((state.offline ? 'Offline — showing data from ' : 'Updated ') + agoText(state.fetchedAt));
}

function render() {
  renderHero();
  renderModels();
  renderDays();
  renderDay();
  tickStatus();
}

function nowIndex() {
  const d = state.data;
  const i = d.hourly.time.indexOf(d.current.time.slice(0, 13) + ':00');
  return i < 0 ? 0 : i;
}

function renderHero() {
  const d = state.data, c = d.current, day0 = d.daily;
  $('#place').textContent = state.loc.name;
  const isDay = c.is_day === 1;
  $('#now').innerHTML = `
    <div class="now-main">
      ${icon(c.weather_code, isDay)}
      <div>
        <div class="now-temp">${deg(c.temperature_2m)}</div>
        <div class="now-desc">${esc(describe(c.weather_code, isDay))}</div>
        <div class="now-feels">Feels like ${deg(c.apparent_temperature)}</div>
      </div>
    </div>
    <div class="now-facts">
      <div class="fact"><span>High / Low today</span><b>${deg(day0.temperature_2m_max[0])} / ${deg(day0.temperature_2m_min[0])}</b></div>
      <div class="fact"><span>Wind</span><b>${arrow(c.wind_direction_10m)}${rnd(c.wind_speed_10m)} mph ${compass(c.wind_direction_10m)}</b></div>
      <div class="fact"><span>Gusts</span><b>${rnd(c.wind_gusts_10m)} mph</b></div>
      <div class="fact"><span>Humidity</span><b>${pct(c.relative_humidity_2m)}</b></div>
      <div class="fact"><span>Chance of rain today</span><b>${pct(day0.precipitation_probability_max[0])}</b></div>
      <div class="fact"><span>Sunrise / Sunset</span><b>${hhmm(day0.sunrise[0])} / ${hhmm(day0.sunset[0])}</b></div>
    </div>`;
  renderSaved();
}

function renderSaved() {
  const saved = LS.get('wx.saved', []);
  const isSaved = saved.some(p => p.lat === state.loc.lat && p.lon === state.loc.lon);
  $('#saved').innerHTML =
    saved.filter(p => !(p.lat === state.loc.lat && p.lon === state.loc.lon))
      .map((p, i) => `<button data-go="${saved.indexOf(p)}">${esc(p.name)}</button>`).join('') +
    `<button class="${isSaved ? 'on' : ''}" data-save="1">${isSaved ? '★ Saved' : '☆ Save place'}</button>`;
}

function renderModels() {
  const chip = m => {
    const off = !inRegion(m, state.loc.lat, state.loc.lon);
    return `<button role="tab" aria-selected="${m.id === state.model}" data-model="${m.id}" class="${m.id === state.model ? 'on' : ''}${off ? ' off' : ''}"` +
      `${off ? ` title="Covers ${esc(m.regionName)} only — this place is outside its area"` : ''}>${esc(m.name)}</button>`;
  };
  $('#models').innerHTML = MAIN_MODELS.map(chip).join('') + '<span class="chipsep" role="presentation">High-resolution &amp; regional</span>' + MORE_MODELS.map(chip).join('');
  const note = $('#modelNote');
  if (state.model === 'best_match' && !state.modelWarn) {
    const p = bestFor(state.loc.lat, state.loc.lon), used = state.bestUsed;
    note.innerHTML = used === 'auto'
      ? `<b>Best match here:</b> Open-Meteo’s automatic pick, because ${esc(modelById(p.id).name)} had no data for this place.`
      : `<b>Best match here: ${esc(modelById(p.id).name)}.</b> ${esc(p.why)}`;
  } else note.textContent = state.modelWarn || modelInfo(state.model).note;
}

function renderDays() {
  const d = state.data.daily;
  $('#days').innerHTML = d.time.map((t, i) => {
    const dt = dateOf(t);
    const name = i === 0 ? 'Today' : dt.toLocaleDateString('en-GB', { weekday: 'short' });
    const sub = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return `<button class="day ${i === state.day ? 'on' : ''}" data-day="${i}">
      <div class="dn">${name}</div><div class="dd">${sub}</div>
      ${icon(d.weather_code[i], true)}
      <div><span class="hi">${deg(d.temperature_2m_max[i])}</span><span class="lo">${deg(d.temperature_2m_min[i])}</span></div>
      <div class="rp">${d.precipitation_probability_max[i] == null ? '&nbsp;' : '💧 ' + pct(d.precipitation_probability_max[i])}</div>
    </button>`;
  }).join('');
}

function dayIndexes() {
  const d = state.data, date = d.daily.time[state.day];
  const idx = [];
  d.hourly.time.forEach((t, i) => { if (t.startsWith(date)) idx.push(i); });
  if (state.day === 0) { const n = nowIndex(); return idx.filter(i => i >= n); }
  return idx;
}

function renderDay() {
  const d = state.data, h = d.hourly, dd = d.daily;
  const dt = dateOf(dd.time[state.day]);
  $('#dayTitle').textContent = dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#sun').textContent = `Sunrise ${hhmm(dd.sunrise[state.day])} · Sunset ${hhmm(dd.sunset[state.day])}`;
  renderSun();
  const idx = dayIndexes();
  if (!idx.length) { $('#grid').innerHTML = ''; $('#dayChart').innerHTML = ''; return; }
  const night = i => h.is_day[i] === 0 ? 'night' : '';
  const row = (label, fn) =>
    `<tr><th class="lab">${label}</th>${idx.map(i => `<td class="${night(i)}">${fn(i)}</td>`).join('')}</tr>`;
  const html = [
    `<thead><tr><th class="lab"></th>${idx.map(i => `<th class="${night(i)}">${hhmm(h.time[i])}</th>`).join('')}</tr></thead><tbody>`,
    row('Weather', i => icon(h.weather_code[i], h.is_day[i] === 1)),
    row('Temp °C', i => `<span class="t">${deg(h.temperature_2m[i])}</span>`),
    row('Feels like', i => deg(h.apparent_temperature[i])),
    `<tr><th class="lab">Chance of rain</th>${idx.map(i => `<td class="${night(i)} rain" style="--p:${h.precipitation_probability[i] || 0}">${pct(h.precipitation_probability[i])}</td>`).join('')}</tr>`,
    row('Rain mm', i => h.precipitation[i] == null ? '–' : (h.precipitation[i] === 0 ? '0' : h.precipitation[i].toFixed(1))),
    row('Wind mph', i => `${arrow(h.wind_direction_10m[i])}${rnd(h.wind_speed_10m[i])}`),
    row('Gusts mph', i => rnd(h.wind_gusts_10m[i])),
    row('Humidity', i => pct(h.relative_humidity_2m[i])),
    row('Visibility', i => visText(h.visibility[i])),
    row('UV index', i => uvText(h.uv_index[i])),
    '</tbody>'
  ].join('');
  $('#grid').innerHTML = html;
  renderDayChart(idx);
}

/* ---------- charts ---------- */
function niceScale(min, max, n = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6));
  return { lo, hi, ticks };
}
function pathFrom(vals, x, y) {
  let s = '', pen = false;
  vals.forEach((v, i) => {
    if (v == null) { pen = false; return; }
    s += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
    pen = true;
  });
  return s;
}

function renderDayChart(idx) {
  const h = state.data.hourly;
  const t = idx.map(i => h.temperature_2m[i]);
  const p = idx.map(i => h.precipitation[i] || 0);
  const valid = t.filter(v => v != null);
  if (!valid.length) { $('#dayChart').innerHTML = ''; return; }
  const W = 800, H = 250, L = 38, R = 14, T = 14, B = 30, n = idx.length;
  const x = i => L + (n <= 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1));
  const sc = niceScale(Math.min(...valid), Math.max(...valid));
  const y = v => T + (sc.hi - v) * (H - T - B) / (sc.hi - sc.lo);
  const pmax = Math.max(2, ...p);
  const bw = Math.max(4, (W - L - R) / Math.max(n, 1) * 0.6);
  const step = n > 14 ? 3 : 1;
  let g = '';
  sc.ticks.forEach(v => { g += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}°</text>`; });
  idx.forEach((i, k) => {
    if (p[k] > 0) {
      const bh = (p[k] / pmax) * 55;
      g += `<rect class="bar" x="${x(k) - bw / 2}" y="${H - B - bh}" width="${bw}" height="${bh}" rx="2"><title>${hhmm(h.time[i])} · ${p[k].toFixed(1)} mm</title></rect>`;
    }
    if (k % step === 0) g += `<text x="${x(k)}" y="${H - 10}" text-anchor="middle">${hhmm(h.time[i]).slice(0, 2)}</text>`;
  });
  g += `<path class="tline" d="${pathFrom(t, x, y)}"/>`;
  t.forEach((v, k) => { if (v != null && n <= 26) g += `<circle class="tdot" cx="${x(k)}" cy="${y(v)}" r="3.2"><title>${hhmm(h.time[idx[k]])} · ${Math.round(v)}°C</title></circle>`; });
  $('#dayChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="axis" role="img" aria-label="Temperature and rain through the day">${g}</svg>`;
}

const CMP = {
  temperature_2m: { unit: '°C', fmt: v => Math.round(v) + '°C', ax: v => v + '°' },
  precipitation: { unit: 'mm/h', fmt: v => v.toFixed(1) + ' mm', ax: v => v },
  wind_speed_10m: { unit: 'mph', fmt: v => Math.round(v) + ' mph', ax: v => v }
};

function renderCompare() {
  const c = state.cmp;
  if (!c || !state.data) return;
  const v = state.cmpVar, meta = CMP[v];
  const times = Object.values(c)[0].time;
  const start = Math.max(0, times.indexOf(state.data.current.time.slice(0, 13) + ':00'));
  const N = 72, end = Math.min(times.length, start + N);
  const xs = times.slice(start, end);
  const series = compareList().filter(m => c[m.id]).map(m => ({ m, vals: (c[m.id][v] || []).slice(start, end) }))
    .filter(s => s.vals.some(x => x != null));
  $('#cmpLegend').innerHTML = series.map(s =>
    `<button data-m="${s.m.id}" class="${state.hidden.has(s.m.id) ? 'off' : ''}"><i style="background:${s.m.color}"></i>${esc(s.m.name)}</button>`).join('');
  const shown = series.filter(s => !state.hidden.has(s.m.id));
  const all = shown.flatMap(s => s.vals.filter(x => x != null));
  if (!all.length) { $('#cmpChart').innerHTML = '<p class="muted">Nothing selected.</p>'; return; }
  const W = 800, H = 280, L = 38, R = 14, T = 14, B = 34, n = xs.length;
  const x = i => L + i * (W - L - R) / Math.max(n - 1, 1);
  const lo0 = v === 'temperature_2m' ? Math.min(...all) : 0;
  const sc = niceScale(lo0, Math.max(...all, v === 'temperature_2m' ? -Infinity : 1));
  const y = val => T + (sc.hi - val) * (H - T - B) / (sc.hi - sc.lo);
  let g = '';
  sc.ticks.forEach(t => { g += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${meta.ax(t)}</text>`; });
  xs.forEach((t, i) => {
    const hr = t.slice(11, 13);
    if (hr === '00') {
      g += `<line class="gridline" x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}" stroke-dasharray="3 3"/>` +
        `<text x="${x(i) + 4}" y="${H - 8}">${dateOf(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</text>`;
    } else if (+hr % 6 === 0) g += `<text x="${x(i)}" y="${H - 20}" text-anchor="middle">${hr}</text>`;
  });
  shown.forEach(s => {
    g += `<path d="${pathFrom(s.vals, x, y)}" fill="none" stroke="${s.m.color}" stroke-width="${s.m.id === state.model ? 3.4 : 2}" stroke-linejoin="round" stroke-linecap="round" opacity="${s.m.id === state.model ? 1 : .85}"/>`;
  });
  g += `<line id="cur" y1="${T}" y2="${H - B}" stroke="#1d1d4e" stroke-width="1" visibility="hidden"/>`;
  const box = $('#cmpChart');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="axis" role="img" aria-label="Model comparison chart">${g}</svg><div class="tip" hidden></div>`;
  const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cur = svg.querySelector('#cur');
  const move = e => {
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * W;
    const i = Math.min(n - 1, Math.max(0, Math.round((px - L) / ((W - L - R) / Math.max(n - 1, 1)))));
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('visibility', 'visible');
    const lines = shown.map(s => s.vals[i] == null ? '' : `<div><i style="background:${s.m.color}"></i>${esc(s.m.name)}: ${meta.fmt(s.vals[i])}</div>`).join('');
    const dt = dateOf(xs[i]).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + xs[i].slice(11, 16);
    tip.innerHTML = `<b>${dt}</b>${lines}`;
    tip.hidden = false;
    const left = Math.min(Math.max(x(i) / W * r.width, 70), r.width - 70);
    tip.style.left = left + 'px'; tip.style.top = '8px';
    tip.style.transform = 'translate(-50%,0)';
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); });
}

/* ---------- sun & daylight ---------- */
const mins = s => +s.slice(11, 13) * 60 + +s.slice(14, 16);
const hm = m => `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m`;
function renderSun() {
  const dd = state.data.daily, i = state.day;
  if (!dd.sunrise || !dd.sunrise[i]) { $('#sunPanel').innerHTML = ''; return; }
  const rise = mins(dd.sunrise[i]), set = mins(dd.sunset[i]), len = set - rise;
  const j = i > 0 ? i - 1 : 1;
  const other = dd.sunrise[j] ? mins(dd.sunset[j]) - mins(dd.sunrise[j]) : null;
  let diff = '';
  if (other != null) {
    const d = i > 0 ? len - other : other - len, s = Math.round(Math.abs(d) * 60);
    diff = (d >= 0 ? '+' : '−') + Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's';
  }
  // sun position (only meaningful for today)
  const c = state.data.current.time;
  const now = i === 0 ? mins(c) : null;
  const W = 520, H = 190, x0 = 40, x1 = W - 40, base = 150, ry = 110, cx = W / 2, rx = (x1 - x0) / 2;
  const pt = f => [cx - rx * Math.cos(Math.PI * f), base - ry * Math.sin(Math.PI * f)];
  const f = now == null ? null : Math.min(1, Math.max(0, (now - rise) / len));
  const up = now != null && now >= rise && now <= set;
  const arc = (a, b) => { const [ax, ay] = pt(a), [bx, by] = pt(b); return `M${ax.toFixed(1)} ${ay.toFixed(1)} A${rx} ${ry} 0 0 1 ${bx.toFixed(1)} ${by.toFixed(1)}`; };
  let g = `<path class="sunarc" d="${arc(0, 1)}"/>`;
  if (up) g += `<path class="sunarc-done" d="${arc(0, Math.max(f, .001))}"/>`;
  g += `<line class="horizon" x1="12" x2="${W - 12}" y1="${base}" y2="${base}"/>`;
  if (up) { const [sx, sy] = pt(f); g += `<g transform="translate(${sx - 24} ${sy - 24}) scale(1)">${SUN}</g>`; }
  g += `<text class="sunlbl" x="${x0}" y="${base + 22}" text-anchor="middle">${hhmm(dd.sunrise[i])}</text>` +
    `<text class="sunlbl" x="${x1}" y="${base + 22}" text-anchor="middle">${hhmm(dd.sunset[i])}</text>` +
    `<text class="axis" x="${x0}" y="${base + 38}" text-anchor="middle" fill="#5b6578" font-size="12">Sunrise</text>` +
    `<text class="axis" x="${x1}" y="${base + 38}" text-anchor="middle" fill="#5b6578" font-size="12">Sunset</text>`;
  let status = '';
  if (now != null) status = up ? `Sun sets in ${hm(set - now)}` : (now < rise ? `Sun rises in ${hm(rise - now)}` : `Sun set ${hm(now - set)} ago`);
  $('#sunPanel').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sun path">${g}</svg>
    <div class="sunstats">
      <div><span>Sunrise</span><b>${hhmm(dd.sunrise[i])}</b></div>
      <div><span>Sunset</span><b>${hhmm(dd.sunset[i])}</b></div>
      <div><span>Daylight</span><b>${hm(len)}</b></div>
      <div><span>${i > 0 ? 'vs previous day' : 'vs tomorrow'}</span><b>${diff || '–'}</b></div>
      ${status ? `<div style="grid-column:1/-1"><span>Now</span><b>${status}</b></div>` : ''}
    </div>`;
}

/* ---------- weather map: basemap + colour field + animated wind (Leaflet + Open-Meteo grid) ---------- */
const BASEMAPS = [
  { id: 'osm', name: 'Street (OpenStreetMap)', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    opt: { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
  { id: 'light', name: 'Light (CARTO)', url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
    opt: { subdomains: 'abcd', maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/attributions">CARTO</a>' } },
  { id: 'sat', name: 'Satellite (Esri)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    opt: { maxZoom: 18, attribution: 'Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics' } },
  { id: 'topo', name: 'Terrain (OpenTopoMap)', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    opt: { subdomains: 'abc', maxZoom: 17, attribution: '© OpenStreetMap contributors, SRTM | © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)' } }
];
const STEP = 6;                 // pixel size of one field cell
const WIND_PX = 0.1;            // pixels per frame per mph (particle speed)
const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const GRID_COLS = 13, GRID_ROWS = 9, GRID_TTL = 20 * 60 * 1000;

let map = null, markerLayer = null, baseLayer = null, fieldCv = null, partCv = null, mapGrid = null, mapFields = null;
let mapTimer, mapPlayTimer, tileErrs = 0, tileErrTimer, mapVisible = true;
const gridCache = {}, gridPending = {};
const pad2 = n => String(n).padStart(2, '0');
const isoLocal = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const mapState = { layer: 'temperature_2m', hour: 0, hod: new Date().getHours(), date: isoLocal(new Date()), flow: LS.get('wx.mapflow', reduceMotion ? 'off' : 'light'), anim: false, overlay: true, opacity: LS.get('wx.mapop', 65), locked: LS.get('wx.maplock', null), big: false, values: false, auto: false, range: null, waveModel: normWave(LS.get('wx.wave', 'best_match')) };
mapState.anim = mapState.flow !== 'off';
const P = { parts: [], raf: null, ctx: null, vel: null, vw: 0, vh: 0, W: 0, H: 0 };

const TEMP_STOPS = [[-15, [120, 80, 200]], [-5, [60, 120, 230]], [0, [80, 190, 230]], [8, [120, 200, 120]], [15, [250, 220, 90]], [25, [245, 150, 60]], [35, [220, 60, 50]]];
const WIND_STOPS = [[0, [98, 113, 184]], [5, [61, 160, 220]], [10, [60, 190, 170]], [15, [120, 200, 90]], [20, [220, 210, 70]], [30, [240, 140, 50]], [40, [230, 70, 60]], [60, [180, 40, 120]]];
const RAIN_STOPS = [[0.1, [150, 205, 255]], [0.5, [70, 150, 255]], [1, [40, 100, 230]], [2, [90, 60, 200]], [4, [170, 50, 190]], [8, [230, 50, 120]]];
const CLOUD_STOPS = [[0, [225, 232, 245]], [100, [88, 100, 128]]];
const WAVE_STOPS = [[0, [205, 232, 250]], [1, [95, 180, 232]], [2, [50, 135, 205]], [3, [60, 185, 125]], [4, [240, 210, 70]], [6, [240, 120, 50]], [8, [200, 50, 70]]];
const LAYERS = {
  temperature_2m: { key: 'T', stops: TEMP_STOPS, unit: '°C', alpha: () => 175 },
  precipitation: { key: 'P', stops: RAIN_STOPS, unit: 'mm/h', alpha: v => v < 0.05 ? 0 : 120 + Math.min(1, v / 3) * 100 },
  wind: { key: 'W', stops: WIND_STOPS, unit: 'mph', alpha: () => 170 },
  cloud_cover: { key: 'C', stops: CLOUD_STOPS, unit: '%', alpha: v => Math.min(1, Math.max(0, (v - 8) / 70)) * 190 },
  waves: { key: 'H', stops: WAVE_STOPS, unit: 'm', alpha: v => v < 0.03 ? 0 : 175 }
};
function ramp(stops, v) {
  if (v <= stops[0][0]) return stops[0][1];
  for (let k = 1; k < stops.length; k++) {
    if (v <= stops[k][0]) {
      const [a, ca] = stops[k - 1], [b, cb] = stops[k], u = (v - a) / (b - a);
      return [ca[0] + (cb[0] - ca[0]) * u, ca[1] + (cb[1] - ca[1]) * u, ca[2] + (cb[2] - ca[2]) * u];
    }
  }
  return stops[stops.length - 1][1];
}
const tempColor = t => `rgb(${ramp(TEMP_STOPS, t).map(Math.round)})`;
function mapMsg(t) { const m = $('#mapMsg'); m.hidden = !t; m.textContent = t || ''; }

/* ---- basemap ---- */
function setBase(id, auto) {
  const b = BASEMAPS.find(x => x.id === id) || BASEMAPS[0];
  if (baseLayer) map.removeLayer(baseLayer);
  tileErrs = 0;
  baseLayer = L.tileLayer(b.url, b.opt).addTo(map);
  baseLayer.on('tileerror', () => {
    tileErrs++; clearTimeout(tileErrTimer); tileErrTimer = setTimeout(() => { tileErrs = 0; }, 5000);
    if (tileErrs >= 6 && navigator.onLine !== false) {
      tileErrs = 0;
      const next = BASEMAPS[(BASEMAPS.indexOf(b) + 1) % BASEMAPS.length];
      mapMsg(`${b.name} unavailable — switched to ${next.name}`); setTimeout(() => mapMsg(''), 5000);
      $('#mapBase').value = next.id; setBase(next.id, true);
    }
  });
  if (!auto) LS.set('wx.base', b.id);
  $('#mapBase').value = b.id;
}

/* ---- position controls ---- */
function setMapLock(lock, quiet) {
  mapState.locked = lock; LS.set('wx.maplock', lock);
  ['dragging', 'touchZoom', 'doubleClickZoom', 'boxZoom', 'keyboard'].forEach(h => map[h] && (lock ? map[h].disable() : map[h].enable()));
  if (lock) map.scrollWheelZoom.disable();
  const b = document.querySelector('.mapbtns [data-a="lock"]');
  if (b) { b.textContent = lock ? '🔒' : '🔓'; b.classList.toggle('on', lock); b.title = lock ? 'Map locked so the page scrolls — tap to move the map' : 'Lock the map so the page scrolls'; }
  if (lock && !quiet) { mapMsg('Map locked — tap 🔒 to pan it. Zoom buttons still work.'); setTimeout(() => mapMsg(''), 4500); }
}
function initMapButtons() {
  const Ctl = L.Control.extend({
    onAdd() {
      const d = L.DomUtil.create('div', 'leaflet-bar mapbtns');
      d.innerHTML = '<button type="button" data-a="centre" title="Centre on your place" aria-label="Centre on your place">⌖</button>' +
        '<button type="button" data-a="reset" title="Reset zoom" aria-label="Reset zoom">⟲</button>' +
        '<button type="button" data-a="expand" title="Expand the map" aria-label="Expand the map">⤢</button>' +
        '<button type="button" data-a="lock" aria-label="Lock or unlock the map"></button>';
      L.DomEvent.disableClickPropagation(d);
      d.addEventListener('click', e => {
        const a = e.target.closest('[data-a]'); if (!a) return;
        const here = [state.loc.lat, state.loc.lon];
        if (a.dataset.a === 'centre') map.setView(here, map.getZoom());
        else if (a.dataset.a === 'reset') map.setView(here, 7);
        else if (a.dataset.a === 'lock') setMapLock(!mapState.locked);
        else if (a.dataset.a === 'expand') {
          mapState.big = !mapState.big; $('#mapBox').classList.toggle('big', mapState.big);
          a.textContent = mapState.big ? '⤡' : '⤢'; a.title = mapState.big ? 'Shrink the map' : 'Expand the map'; a.classList.toggle('on', mapState.big);
          map.invalidateSize(); if (mapState.big) $('#mapBox').scrollIntoView({ block: 'start', behavior: 'smooth' });
        }
      });
      return d;
    }
  });
  new Ctl({ position: 'topleft' }).addTo(map);
  // Touch screens start locked so one-finger scrolling moves the page, not the map; desktop wheel-zoom only works while the map has been clicked.
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;   // phones and tablets (Leaflet's own touch flag is true on desktops too)
  setMapLock(mapState.locked == null ? !!touch : !!mapState.locked, mapState.locked != null || !touch);
  if (mapState.locked == null && touch) { mapMsg('Map locked so the page scrolls — tap 🔒 to pan it'); setTimeout(() => mapMsg(''), 5000); }
  map.scrollWheelZoom.disable();
  map.on('click', () => { if (!mapState.locked) map.scrollWheelZoom.enable(); });
  map.on('mouseout', () => map.scrollWheelZoom.disable());
}

/* ---- init ---- */
function initMap() {
  if (typeof L === 'undefined') { $('#map').innerHTML = '<p class="muted" style="padding:16px">Map needs an internet connection.</p>'; return; }
  $('#mapBase').innerHTML = BASEMAPS.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('');
  $('#mapFlow').value = mapState.flow;
  $('#mapOpacity').value = mapState.opacity;
  $('#mapWave').innerHTML = WAVE_MODELS.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
  if (!WAVE_MODELS.some(m => m.id === mapState.waveModel)) mapState.waveModel = 'best_match';
  $('#mapWave').value = mapState.waveModel;
  { const dt = new Date(), lo = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - 7), hi = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 15);
    const inp = $('#mapDate'); inp.min = isoLocal(lo); inp.max = isoLocal(hi); inp.value = mapState.date; }
  map = L.map('map', { zoomControl: false, minZoom: 3, maxZoom: 13, worldCopyJump: true }).setView([state.loc.lat, state.loc.lon], 7);
  L.control.zoom({ position: 'topright' }).addTo(map);
  setBase(LS.get('wx.base', 'osm'), true);
  const mk = (name, z) => { const p = map.createPane(name); p.style.zIndex = z; p.style.pointerEvents = 'none'; const c = document.createElement('canvas'); c.className = 'mapcv'; p.appendChild(c); return c; };
  fieldCv = mk('wxfield', 250); partCv = mk('wxparticles', 260);
  P.ctx = partCv.getContext('2d');
  markerLayer = L.layerGroup().addTo(map);
  placePin = L.circleMarker([state.loc.lat, state.loc.lon], { radius: 6, color: '#fff', weight: 2, fillColor: '#e4572e', fillOpacity: 1, interactive: false })
    .bindTooltip(state.loc.name, { permanent: true, direction: 'right', offset: [8, 0], className: 'pinlabel' }).addTo(map);
  initMapButtons();
  applyOverlay();

  map.on('zoomstart', () => { fieldCv.style.visibility = 'hidden'; stopParticles(true); });
  map.on('movestart', () => stopParticles(true));
  map.on('moveend', () => { redrawAll(); clearTimeout(mapTimer); mapTimer = setTimeout(loadGrid, 700); updateVentusky(); });
  map.on('resize', () => redrawAll());
  map.on('click', probe);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { mapNear = es[0].isIntersecting; if (mapNear && (mapDirty || !mapGrid)) loadGrid(); }, { rootMargin: '300px' }).observe($('#map'));
    new IntersectionObserver(es => { mapVisible = es[0].isIntersecting; mapVisible ? startParticles() : stopParticles(false); }).observe($('#map'));
  } else { mapNear = true; }
  document.addEventListener('visibilitychange', () => document.hidden ? stopParticles(false) : startParticles());
  updateVentusky();
}
function updateVentusky() {
  const c = map ? map.getCenter() : { lat: state.loc.lat, lng: state.loc.lon }, z = map ? map.getZoom() : 7;
  const layer = { temperature_2m: 'temperature-2m', precipitation: 'rain-3h', wind: 'wind-10m', cloud_cover: 'clouds-total', waves: 'waves' }[mapState.layer];
  $('#ventuskyLink').href = `https://www.ventusky.com/?p=${c.lat.toFixed(2)};${c.lng.toFixed(2)};${z}&l=${layer}`;
}

/* ---- data ---- */
function mapWindow() {
  const [y, m, d] = mapState.date.split('-').map(Number);
  const st = new Date(y, m - 1, d, 0, 0, 0), en = new Date(st.getTime() + 71 * 3600e3), limit = new Date(Date.now() + 15 * 86400e3);
  const iso = t => t.toISOString().slice(0, 10), last = iso(en > limit ? limit : en);
  return { st, startDate: iso(st), endDate: last < iso(st) ? iso(st) : last };
}
let mapNear = false, mapDirty = false, placePin = null;
async function loadGrid(force) {
  if (!map) return;
  if (!mapNear && force !== true) { mapDirty = true; return; }       // not on screen yet: it loads when you scroll to the map
  mapDirty = false;
  const w = mapWindow(), b = map.getBounds().pad(0.04), date = mapState.date, model = state.model;
  const south = Math.max(-85, b.getSouth()), north = Math.min(85, b.getNorth()), west = b.getWest(), east = b.getEast();
  const key = [model, w.startDate, w.endDate, south.toFixed(1), north.toFixed(1), west.toFixed(1), east.toFixed(1)].join('|');
  const hit = gridCache[key];
  if (hit && Date.now() - hit.ts < GRID_TTL) { mapMsg(''); useGrid(hit.g); return; }
  if (gridPending[key]) return;
  const lats = [], lons = [], wrap = v => ((v + 540) % 360) - 180;
  for (let r = 0; r < GRID_ROWS; r++) for (let c = 0; c < GRID_COLS; c++) {
    lats.push(+(south + (north - south) * r / (GRID_ROWS - 1)).toFixed(3));
    lons.push(+wrap(west + (east - west) * c / (GRID_COLS - 1)).toFixed(3));
  }
  const mkUrl = id => `https://api.open-meteo.com/v1/forecast?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
    `&timezone=GMT&wind_speed_unit=mph&models=${id}&start_date=${w.startDate}&end_date=${w.endDate}` +
    `&hourly=temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,cloud_cover`;
  mapMsg('Loading map data…');
  gridPending[key] = true;
  try {
    const j = await withModel(model, id => getJSON(mkUrl(id))), arr = Array.isArray(j) ? j : [j], times = arr[0].hourly.time;
    if (!arr.some(p => hasData(p))) throw new Error('this model has no data for the visible area');
    const wk = w.st.toISOString().slice(0, 13) + ':00';
    let start = times.indexOf(wk); if (start < 0) start = 0;
    const g = { south, north, west, east, rows: GRID_ROWS, cols: GRID_COLS, arr, start, H: Math.min(72, times.length - start), startMs: Date.parse(times[start] + ':00Z'), model, date };
    gridCache[key] = { ts: Date.now(), g };
    if (state.model === model && mapState.date === date) { useGrid(g); mapMsg(''); }
  } catch (e) {
    mapMsg(('Map data unavailable — ' + (e.message || '')).slice(0, 90)); setTimeout(() => mapMsg(''), 7000);
  } finally { delete gridPending[key]; }
}
function useGrid(g) {
  const same = mapGrid && mapGrid.startMs === g.startMs && mapGrid.H === g.H;
  mapGrid = g;
  $('#mapModel').textContent = '· ' + modelInfo(g.model).name;
  if (!same) {
    let idx = -1;
    for (let i = 0; i < g.H; i++) if (new Date(g.startMs + i * 3600e3).getHours() === mapState.hod) { idx = i; break; }
    mapState.hour = idx >= 0 ? idx : Math.min(g.H - 1, mapState.hod);
    buildTimeline();
  } else mapState.hour = Math.min(mapState.hour, g.H - 1);
  drawMap();
}
async function fetchWaves(g) {
  const model = mapState.waveModel; g.wv = g.wv || {};
  if (g.wv[model] || g.wvp === model) return;
  g.wvp = model; mapMsg('Loading wave data…');
  try {
    const lats = [], lons = [], wrap = v => ((v + 540) % 360) - 180;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      lats.push(+(g.south + (g.north - g.south) * r / (g.rows - 1)).toFixed(3));
      lons.push(+wrap(g.west + (g.east - g.west) * c / (g.cols - 1)).toFixed(3));
    }
    const iso = ms => new Date(ms).toISOString().slice(0, 10);
    const url = id => `https://marine-api.open-meteo.com/v1/marine?latitude=${lats.join(',')}&longitude=${lons.join(',')}` +
      `${id === 'best_match' ? '' : '&models=' + id}&timezone=GMT&start_date=${iso(g.startMs)}&end_date=${iso(g.startMs + (g.H - 1) * 3600e3)}` +
      `&hourly=wave_height,wave_period,wave_direction`;
    const wm = waveById(model), parts = wm.parts || [model], hasPt = p => !!(p && p.hourly && p.hourly.wave_height && p.hourly.wave_height.some(v => v != null));
    const got = await Promise.all(parts.map(pid => withModel(pid, id => getJSON(url(id)), wm.parts ? WAVE_PARTS : WAVE_MODELS)
      .then(j => (Array.isArray(j) ? j : [j]), e => { if (parts.length === 1) throw e; return null; })));
    const base = got.find(Boolean); if (!base) throw new Error('no wave data');
    const arr = base.map((_, i) => { for (const gp of got) if (gp && hasPt(gp[i])) return gp[i]; return base[i]; });   // regional model where it has data, else global
    if (!arr.some(p => p.hourly && p.hourly.wave_height && p.hourly.wave_height.some(v => v != null))) throw new Error(`${waveById(model).name} has no wave data in this view (sea only)`);
    let start = arr[0].hourly.time.indexOf(new Date(g.startMs).toISOString().slice(0, 13) + ':00'); if (start < 0) start = 0;
    g.wv[model] = { arr, start };
    mapMsg('');
  } catch (e) {
    mapMsg(('Wave data unavailable — ' + (e.message || '')).slice(0, 110)); setTimeout(() => mapMsg(''), 7000);
  } finally {
    g.wvp = null;
    if (mapGrid === g && mapState.layer === 'waves' && g.wv[mapState.waveModel]) drawMap(true);
  }
}
function buildFields(k) {
  const g = mapGrid, n = g.arr.length, F = { T: new Float32Array(n), P: new Float32Array(n), W: new Float32Array(n), C: new Float32Array(n), U: new Float32Array(n), V: new Float32Array(n), H: new Float32Array(n), WP: new Float32Array(n), WU: new Float32Array(n), WV: new Float32Array(n) };
  const wv = g.wv && g.wv[mapState.waveModel];
  if (wv) {
    const kw = wv.start + (k - g.start);
    wv.arr.forEach((p, i) => {
      const h = p.hourly || {}, v = a => (a && a[kw] != null) ? a[kw] : NaN;
      const ht = v(h.wave_height), per = v(h.wave_period), d = v(h.wave_direction) * Math.PI / 180, s = 8 + per * 1.6;
      F.H[i] = ht; F.WP[i] = per; F.WU[i] = -s * Math.sin(d); F.WV[i] = -s * Math.cos(d);
    });
  }
  g.arr.forEach((p, i) => {
    const h = p.hourly || {}, v = a => (a && a[k] != null) ? a[k] : NaN;
    F.T[i] = v(h.temperature_2m); F.P[i] = v(h.precipitation); F.C[i] = v(h.cloud_cover);
    const ws = v(h.wind_speed_10m), wd = v(h.wind_direction_10m) * Math.PI / 180;
    F.W[i] = ws; F.U[i] = -ws * Math.sin(wd); F.V[i] = -ws * Math.cos(wd);
  });
  return F;
}
function sampleF(F, lat, lon) {
  const g = mapGrid; if (!g) return NaN;
  lon = g.west + (((lon - g.west) % 360) + 360) % 360;
  const fr = (lat - g.south) / (g.north - g.south) * (g.rows - 1), fc = (lon - g.west) / (g.east - g.west) * (g.cols - 1);
  if (!(fr >= 0 && fc >= 0 && fr <= g.rows - 1 && fc <= g.cols - 1)) return NaN;
  const r0 = Math.min(g.rows - 2, Math.floor(fr)), c0 = Math.min(g.cols - 2, Math.floor(fc)), tr = fr - r0, tc = fc - c0, i = r0 * g.cols + c0;
  return (F[i] * (1 - tc) + F[i + 1] * tc) * (1 - tr) + (F[i + g.cols] * (1 - tc) + F[i + g.cols + 1] * tc) * tr;
}

/* ---- drawing ---- */
function placeCanvas(cv, size) {
  cv.width = size.x; cv.height = size.y;
  L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
}
const off = document.createElement('canvas');
function timeLabel(h) {
  return new Date(mapGrid.startMs + (h == null ? mapState.hour : h) * 3600e3).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function drawMap(keep) {
  if (!map || !mapGrid) return;
  const g = mapGrid;
  mapState.hour = Math.max(0, Math.min(g.H - 1, mapState.hour));
  if (mapState.layer === 'waves') fetchWaves(g);
  mapFields = buildFields(g.start + mapState.hour);
  mapState.hod = new Date(g.startMs + mapState.hour * 3600e3).getHours();
  $('#mapTime').textContent = timeLabel();
  updateTimeline();
  redrawAll(keep);
}
function redrawAll(keep) {
  if (!map) return;
  drawField(); drawLegend(); drawMarkers();
  if (keep === true && P.parts.length) startParticles(); else resetParticles();
}
function drawField() {
  if (!mapGrid || !mapFields) return;
  const size = map.getSize(), w = Math.ceil(size.x / STEP), h = Math.ceil(size.y / STEP);
  placeCanvas(fieldCv, size);
  off.width = w; off.height = h;
  const octx = off.getContext('2d'), img = octx.createImageData(w, h);
  const wl = mapState.layer === 'waves', L_ = LAYERS[mapState.layer], F = mapFields, vel = new Float32Array(w * h * 2), k = WIND_PX, vals = new Float32Array(w * h);
  let vmin = Infinity, vmax = -Infinity;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ll = map.containerPointToLatLng([x * STEP + STEP / 2, y * STEP + STEP / 2]);
    const i = y * w + x, val = sampleF(F[L_.key], ll.lat, ll.lng);
    vals[i] = val;
    if (val === val) { if (val < vmin) vmin = val; if (val > vmax) vmax = val; }
    const u = sampleF(wl ? F.WU : F.U, ll.lat, ll.lng), v = sampleF(wl ? F.WV : F.V, ll.lat, ll.lng);
    vel[i * 2] = u * k; vel[i * 2 + 1] = -v * k;       // NaN where there's no data
  }
  // colour scale: fixed, or stretched to what's currently in view
  const st = L_.stops, flo = st[0][0], fhi = st[st.length - 1][0];
  let lo = flo, hi = fhi;
  if (mapState.auto && vmax > vmin) {
    lo = vmin; hi = vmax;
    const span = (fhi - flo) * 0.1;
    if (hi - lo < span) { const mid = (hi + lo) / 2; lo = mid - span / 2; hi = mid + span / 2; }
  }
  mapState.range = [lo, hi];
  for (let i = 0; i < w * h; i++) {
    const val = vals[i]; if (val !== val) continue;
    const mv = flo + Math.min(1, Math.max(0, (val - lo) / (hi - lo))) * (fhi - flo);
    const c = ramp(st, mv), o = i * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = L_.alpha(val);
  }
  octx.putImageData(img, 0, 0);
  const ctx = fieldCv.getContext('2d');
  ctx.clearRect(0, 0, fieldCv.width, fieldCv.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, 0, 0, w, h, 0, 0, w * STEP, h * STEP);
  fieldCv.style.visibility = 'visible';
  P.vel = vel; P.vw = w; P.vh = h;
}
function drawLegend() {
  const L_ = LAYERS[mapState.layer], s = L_.stops, flo = s[0][0], fhi = s[s.length - 1][0];
  const [lo, hi] = mapState.range || [flo, fhi];
  const grad = s.map(([v, c]) => `rgb(${c.map(Math.round)}) ${((v - flo) / (fhi - flo) * 100).toFixed(1)}%`).join(',');
  const f = v => (hi - lo) < 10 ? v.toFixed(1) : Math.round(v);
  const plus = !mapState.auto && (mapState.layer === 'precipitation' || mapState.layer === 'wind' || mapState.layer === 'waves') ? '+' : '';
  $('#mapLegend').innerHTML = `<div class="lg" style="background:linear-gradient(90deg,${grad})"></div><div class="lgl"><span>${f(lo)}</span><span>${L_.unit}${mapState.auto ? ' · auto-scaled' : ''}</span><span>${f(hi)}${plus}</span></div>`;
}
function drawMarkers() {
  markerLayer.clearLayers();
  if (!mapState.values || !mapGrid || !mapFields) return;
  const g = mapGrid, F = mapFields, lay = mapState.layer, vb = map.getBounds();
  const size = map.getZoom() <= 5 ? 32 : 40, ms = map.getSize();
  const step = Math.max(1, Math.ceil(46 / Math.min(ms.x / (g.cols - 1), ms.y / (g.rows - 1))));
  for (let r = 0; r < g.rows; r += step) for (let c = 0; c < g.cols; c += step) {
    const i = r * g.cols + c, lat = g.south + (g.north - g.south) * r / (g.rows - 1), lon = g.west + (g.east - g.west) * c / (g.cols - 1);
    if (!vb.contains([lat, lon])) continue;
    const t = F.T[i], pr = F.P[i], ws = F.W[i], cl = F.C[i], wh = F.H[i];
    let html = '', cls = 'mk', style = '', sz = size, tip = '';
    if (lay === 'temperature_2m') { if (t !== t) continue; html = Math.round(t) + '°'; style = `background:${tempColor(t)}`; tip = `${t.toFixed(1)}°C`; }
    else if (lay === 'waves') { if (wh !== wh) continue; html = wh.toFixed(1); sz = 30 + Math.min(1, wh / 6) * 14; const c = ramp(WAVE_STOPS, wh); style = `background:rgb(${c.map(Math.round)});color:${wh > 3.2 ? '#fff' : '#111'}`; tip = `${wh.toFixed(1)} m · ${F.WP[i] === F.WP[i] ? F.WP[i].toFixed(0) + ' s' : ''}`; }
    else if (lay === 'precipitation') {
      if (pr !== pr) continue; html = pr >= 0.1 ? pr.toFixed(1) : '';
      sz = pr < 0.1 ? 10 : 26 + Math.min(1, pr / 4) * 18; style = pr < 0.1 ? 'background:rgba(150,160,180,.4)' : 'background:rgba(40,100,230,.85);color:#fff'; tip = `${pr.toFixed(1)} mm/h`;
    } else if (lay === 'wind') {
      if (ws !== ws) continue; cls = 'mk mk-w'; const d = (Math.atan2(-F.U[i], -F.V[i]) * 180 / Math.PI + 360) % 360;
      html = `<svg viewBox="0 0 16 16" style="transform:rotate(${(d + 180) % 360}deg)"><path d="M8 1l5 13-5-3-5 3z"/></svg><span>${Math.round(ws)}</span>`; sz = 40; tip = `${Math.round(ws)} mph ${compass(d)}`;
    } else { if (cl !== cl) continue; html = Math.round(cl) + '%'; const gg = Math.round(235 - cl * 1.3); style = `background:rgb(${gg},${gg + 4},${gg + 12});color:${cl > 60 ? '#fff' : '#111'}`; tip = `${Math.round(cl)}% cloud`; }
    const icon = L.divIcon({ className: '', html: `<div class="${cls}" style="width:${sz}px;height:${sz}px;${style}">${html}</div>`, iconSize: [sz, sz], iconAnchor: [sz / 2, sz / 2] });
    L.marker([lat, lon], { icon, keyboard: false }).bindTooltip(tip).addTo(markerLayer);
  }
}
function probe(e) {
  if (!mapGrid || !mapFields) return;
  const F = mapFields, a = e.latlng, s = f => sampleF(F[f], a.lat, a.lng);
  const t = s('T'), pr = s('P'), ws = s('W'), cl = s('C'), u = s('U'), v = s('V');
  const wh = s('H'), wp = s('WP');
  if (mapState.layer === 'waves') {
    if (wh !== wh) return;
    const wd = (Math.atan2(-s('WU'), -s('WV')) * 180 / Math.PI + 360) % 360;
    L.popup({ closeButton: false, className: 'probe' }).setLatLng(a).setContent(`<b>${$('#mapTime').textContent}</b><br>Waves ${wh.toFixed(1)} m<br>Period ${wp.toFixed(0)} s<br>From ${compass(wd)}`).openOn(map);
    return;
  }
  if (t !== t) return;
  const d = (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360;
  L.popup({ closeButton: false, className: 'probe' }).setLatLng(a).setContent(
    `<b>${$('#mapTime').textContent}</b><br>Temp ${t.toFixed(1)}°C<br>Rain ${pr.toFixed(1)} mm/h<br>Wind ${Math.round(ws)} mph ${compass(d)}<br>Cloud ${Math.round(cl)}%`).openOn(map);
}

/* ---- wind particles ---- */
function stopParticles(clear) {
  if (P.raf) { cancelAnimationFrame(P.raf); P.raf = null; }
  if (clear && P.ctx) P.ctx.clearRect(0, 0, partCv.width, partCv.height);
}
function spawn(p) { p.x = Math.random() * P.W; p.y = Math.random() * P.H; p.age = 0; p.life = 50 + Math.random() * 90; return p; }
function resetParticles() {
  if (!map) return;
  stopParticles(true);
  const size = map.getSize(); placeCanvas(partCv, size); P.W = size.x; P.H = size.y;
  // Light is the default: few, thin streaks so the map underneath stays readable and fast.
  const n = mapState.flow === 'normal' ? Math.max(250, Math.min(1000, Math.round(size.x * size.y / 1100))) : Math.max(120, Math.min(450, Math.round(size.x * size.y / 2600)));
  P.parts = Array.from({ length: n }, () => { const p = spawn({}); p.age = Math.floor(Math.random() * p.life); return p; });
  startParticles();
}
function startParticles() {
  if (P.raf || !map || !mapState.anim || document.hidden || !mapVisible || !P.vel) return;
  P.raf = requestAnimationFrame(frame);
}
function frame(ts) {
  P.raf = null;
  if (!mapState.anim || document.hidden || !mapVisible || !P.vel) return;
  if (ts - (P.last || 0) < 32) { P.raf = requestAnimationFrame(frame); return; }     // ~30 fps is plenty and halves the load
  P.last = ts;
  const c = P.ctx, vel = P.vel, vw = P.vw, vh = P.vh;
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(0, 0, P.W, P.H);
  c.globalCompositeOperation = 'source-over';
  c.lineWidth = mapState.flow === 'normal' ? 1.4 : 1.1; c.lineCap = 'round';
  c.strokeStyle = (mapState.layer === 'cloud_cover') ? 'rgba(29,29,78,.75)' : 'rgba(255,255,255,.85)';
  c.beginPath();
  for (const p of P.parts) {
    const ix = (p.x / STEP) | 0, iy = (p.y / STEP) | 0;
    if (ix < 0 || iy < 0 || ix >= vw || iy >= vh) { spawn(p); continue; }
    const vi = (iy * vw + ix) * 2, vx = vel[vi], vy = vel[vi + 1];
    if (vx !== vx || vy !== vy) { spawn(p); continue; }
    const nx = p.x + vx, ny = p.y + vy;
    c.moveTo(p.x, p.y); c.lineTo(nx, ny);
    p.x = nx; p.y = ny;
    if (++p.age > p.life) spawn(p);
  }
  c.stroke();
  P.raf = requestAnimationFrame(frame);
}

/* ---- controls ---- */
$('#mapLayers').addEventListener('click', e => {
  const b = e.target.closest('[data-l]'); if (!b) return;
  mapState.layer = b.dataset.l;
  $('#mapWaveWrap').hidden = mapState.layer !== 'waves';
  document.querySelectorAll('#mapLayers button').forEach(x => x.classList.toggle('on', x === b));
  if (map) { if (mapState.layer === 'waves' && mapGrid) { drawMap(); } else { drawField(); drawLegend(); drawMarkers(); } }
  updateVentusky();
});
$('#mapWave').addEventListener('change', e => { mapState.waveModel = e.target.value; LS.set('wx.wave', mapState.waveModel); if (map && mapGrid) drawMap(); });
/* ---- time bar (Ventusky-style) & date ---- */
let tlDayCount = 0;
function buildTimeline() {
  const g = mapGrid, H = g.H, times = [];
  for (let i = 0; i < H; i++) times.push(new Date(g.startMs + i * 3600e3));
  let days = '', i0 = 0, di = 0;
  for (let i = 1; i <= H; i++) {
    if (i === H || times[i].toDateString() !== times[i0].toDateString()) {
      const n = i - i0, d = times[i0];
      const lab = n >= 10 ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : n >= 4 ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : '';
      days += `<div class="tl-day${di % 2 ? ' alt' : ''}" style="width:${n / H * 100}%"><span>${lab}</span></div>`;
      i0 = i; di++;
    }
  }
  $('#tlDays').innerHTML = days;
  $('#tlTicks').innerHTML = times.map((d, i) => {
    const hr = d.getHours(); if (hr % 3) return '';
    return `<div class="tl-tick${hr % 6 === 0 ? ' maj' : ''}${hr % 12 === 0 ? ' h12' : ''}" style="left:${i / H * 100}%">${hr % 6 === 0 ? `<span>${pad2(hr)}</span>` : ''}</div>`;
  }).join('');
  const nowI = (Date.now() - g.startMs) / 3600e3, el = $('#tlNow');
  if (nowI >= 0 && nowI < H) { el.style.left = ((nowI + 0.5) / H * 100) + '%'; el.hidden = false; } else el.hidden = true;
}
function updateTimeline() {
  const g = mapGrid, H = g.H, pct = (mapState.hour + 0.5) / H * 100, tl = $('#timeline'), bub = $('#tlBubble');
  $('#tlHandle').style.left = pct + '%';
  bub.textContent = timeLabel();
  bub.className = pct < 12 ? 'l' : pct > 88 ? 'r' : '';
  tl.setAttribute('aria-valuemin', 0); tl.setAttribute('aria-valuemax', H - 1); tl.setAttribute('aria-valuenow', mapState.hour); tl.setAttribute('aria-valuetext', timeLabel());
}
function stopPlay() {
  if (mapPlayTimer) { clearInterval(mapPlayTimer); mapPlayTimer = null; }
  $('#mapPlay').textContent = '▶';
}
(function timelineEvents() {
  const tl = $('#timeline'); let dragging = false, raf = 0;
  const go = i => {
    if (!mapGrid) return;
    i = Math.max(0, Math.min(mapGrid.H - 1, i));
    if (i === mapState.hour) return;
    mapState.hour = i; updateTimeline();
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawMap(true); });
  };
  const fromX = x => { const r = tl.getBoundingClientRect(); go(Math.floor((x - r.left) / r.width * mapGrid.H)); };
  tl.addEventListener('pointerdown', e => { if (!mapGrid) return; dragging = true; tl.setPointerCapture(e.pointerId); stopPlay(); fromX(e.clientX); tl.focus({ preventScroll: true }); });
  tl.addEventListener('pointermove', e => { if (dragging) fromX(e.clientX); });
  const end = () => { dragging = false; };
  tl.addEventListener('pointerup', end); tl.addEventListener('pointercancel', end);
  tl.addEventListener('keydown', e => {
    if (!mapGrid) return;
    const step = e.shiftKey ? 6 : 1, k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowUp') go(mapState.hour + step);
    else if (k === 'ArrowLeft' || k === 'ArrowDown') go(mapState.hour - step);
    else if (k === 'PageUp') go(mapState.hour + 24);
    else if (k === 'PageDown') go(mapState.hour - 24);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(mapGrid.H - 1);
    else return;
    e.preventDefault();
  });
})();
function setMapDate(iso) {
  const inp = $('#mapDate'); if (!iso) return;
  if (inp.min && iso < inp.min) iso = inp.min;
  if (inp.max && iso > inp.max) iso = inp.max;
  mapState.date = iso; inp.value = iso; stopPlay();
  $('#mapToday').disabled = iso === isoLocal(new Date());
  loadGrid();
}
const shiftDate = n => { const [y, m, d] = mapState.date.split('-').map(Number); return isoLocal(new Date(y, m - 1, d + n)); };
$('#mapDate').addEventListener('change', e => setMapDate(e.target.value));
$('#mapPrevDay').addEventListener('click', () => setMapDate(shiftDate(-1)));
$('#mapNextDay').addEventListener('click', () => setMapDate(shiftDate(1)));
$('#mapToday').addEventListener('click', () => { mapState.hod = new Date().getHours(); setMapDate(isoLocal(new Date())); });
$('#mapToday').disabled = true;
$('#mapPlay').addEventListener('click', () => {
  if (mapPlayTimer) { stopPlay(); return; }
  if (!mapGrid) return;
  $('#mapPlay').textContent = '❚❚';
  mapPlayTimer = setInterval(() => {
    if (!mapGrid) return;
    mapState.hour = mapState.hour >= mapGrid.H - 1 ? 0 : mapState.hour + 1; drawMap(true);
  }, 600);
});
$('#mapAuto').addEventListener('change', e => { mapState.auto = e.target.checked; if (map) { drawField(); drawLegend(); } });
$('#mapFlow').addEventListener('change', e => {
  mapState.flow = e.target.value; mapState.anim = mapState.flow !== 'off'; LS.set('wx.mapflow', mapState.flow);
  if (mapState.anim) resetParticles(); else stopParticles(true);
});
function applyOverlay() {
  $('#mapBox').classList.toggle('nooverlay', !mapState.overlay);
  if (fieldCv) fieldCv.style.opacity = mapState.opacity / 100;
  if (partCv) partCv.style.opacity = Math.min(1, 0.35 + mapState.opacity / 100);
}
$('#mapOverlay').addEventListener('change', e => { mapState.overlay = e.target.checked; applyOverlay(); });
$('#mapOpacity').addEventListener('input', e => { mapState.opacity = +e.target.value; LS.set('wx.mapop', mapState.opacity); if (!mapState.overlay) { mapState.overlay = true; $('#mapOverlay').checked = true; } applyOverlay(); });
$('#mapReload').addEventListener('click', async e => {
  if (!map) return;
  const b = e.currentTarget; b.disabled = true; setTimeout(() => { b.disabled = false; }, 4000);
  Object.keys(gridCache).forEach(k => delete gridCache[k]); Object.keys(gridPending).forEach(k => delete gridPending[k]);
  mapMsg('Reloading map…');
  if (baseLayer) baseLayer.redraw();                 // fetch the base map tiles again
  await loadGrid(true);                              // and the forecast data for this view, bypassing the cache
});
$('#mapVals').addEventListener('change', e => { mapState.values = e.target.checked; drawMarkers(); });
$('#mapBase').addEventListener('change', e => { if (map) setBase(e.target.value, false); });

/* ---------- places ---------- */
function setLocation(loc) {
  state.loc = loc; state.day = 0; state.data = null; state.cmp = null;
  if (map) { map.setView([loc.lat, loc.lon], map.getZoom()); if (placePin) { placePin.setLatLng([loc.lat, loc.lon]); placePin.setTooltipContent(loc.name || 'Selected place'); } }
  LS.set('wx.loc', loc);
  $('#place').textContent = loc.name;
  $('#now').innerHTML = '';
  $('#results').hidden = true;
  $('#searchInput').value = '';
  if (findMarker) { findMarker.remove(); findMarker = null; }
  $('#mapSearchInput').value = '';
  refresh();
}

let searchTimer;
async function search(q, autoPick) {
  if (q.trim().length < 2) { $('#results').hidden = true; return; }
  try {
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=en&format=json`);
    const rs = j.results || [];
    if (autoPick && rs.length) { pick(rs[0]); return; }
    const ul = $('#results');
    ul.innerHTML = rs.length
      ? rs.map((r, i) => `<li><button type="button" data-r="${i}">${esc(r.name)} <small>${esc([r.admin1, r.country].filter(Boolean).join(', '))}</small></button></li>`).join('')
      : '<li><button type="button" disabled>No places found</button></li>';
    ul._rs = rs; ul.hidden = false;
  } catch { /* ignore transient search errors */ }
}
function pick(r) {
  setLocation({ name: r.name, admin: [r.admin1, r.country].filter(Boolean).join(', '), lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4) });
}

/* ---------- search on the map ---------- */
let findMarker = null, mapSearchTimer;
async function mapSearch(q, autoPick) {
  const ul = $('#mapResults');
  if (q.trim().length < 2) { ul.hidden = true; return; }
  try {
    const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=en&format=json`);
    const rs = j.results || [];
    if (autoPick && rs.length) { mapGoto(rs[0]); return; }
    ul.innerHTML = rs.length
      ? rs.map((r, i) => `<li><button type="button" data-r="${i}">${esc(r.name)} <small>${esc([r.admin1, r.country].filter(Boolean).join(', '))}</small></button></li>`).join('')
      : '<li><button type="button" disabled>No places found</button></li>';
    ul._rs = rs; ul.hidden = false;
  } catch { /* ignore transient search errors */ }
}
// Moves the map to a place without changing the forecast place; the popup offers to switch to it.
function mapGoto(r) {
  if (!map) return;
  const loc = { name: r.name, admin: [r.admin1, r.country].filter(Boolean).join(', '), lat: +r.latitude.toFixed(4), lon: +r.longitude.toFixed(4) };
  $('#mapResults').hidden = true; $('#mapSearchInput').value = loc.name;
  map.setView([loc.lat, loc.lon], Math.max(map.getZoom(), 8));
  if (findMarker) findMarker.remove();
  const el = document.createElement('div'), b = document.createElement('button');
  el.innerHTML = `<b>${esc(loc.name)}</b><br><small>${esc(loc.admin)}</small><br>`;
  b.type = 'button'; b.className = 'popbtn'; b.textContent = 'Show forecast for here';
  b.addEventListener('click', () => { map.closePopup(); setLocation(loc); });
  el.appendChild(b);
  findMarker = L.circleMarker([loc.lat, loc.lon], { radius: 7, color: '#fff', weight: 2, fillColor: '#1d4ed8', fillOpacity: 1 }).addTo(map).bindPopup(el, { closeButton: false }).openPopup();
}
$('#mapSearchInput').addEventListener('input', e => { clearTimeout(mapSearchTimer); mapSearchTimer = setTimeout(() => mapSearch(e.target.value, false), 300); });
$('#mapSearchForm').addEventListener('submit', e => { e.preventDefault(); clearTimeout(mapSearchTimer); mapSearch($('#mapSearchInput').value, true); });
$('#mapResults').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) mapGoto($('#mapResults')._rs[+b.dataset.r]); });
document.addEventListener('click', e => { if (!e.target.closest('.mapsearch')) $('#mapResults').hidden = true; });

/* ---------- events ---------- */
$('#searchInput').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => search(e.target.value, false), 300); });
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); clearTimeout(searchTimer); search($('#searchInput').value, true); });
$('#results').addEventListener('click', e => {
  const b = e.target.closest('[data-r]'); if (!b) return;
  pick($('#results')._rs[+b.dataset.r]);
});
document.addEventListener('click', e => { if (!e.target.closest('.search')) $('#results').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('#results').hidden = true; $('#mapResults').hidden = true; } });
$('#locateBtn').addEventListener('click', () => {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    p => setLocation({ name: 'My location', admin: '', lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }),
    () => setStatus('Location permission denied'), { timeout: 10000 });
});
$('#models').addEventListener('click', e => {
  const b = e.target.closest('[data-model]'); if (!b || b.dataset.model === state.model) return;
  state.model = b.dataset.model; LS.set('wx.model', state.model);
  renderModels();
  clearTimeout(modelTimer); modelTimer = setTimeout(refresh, 400);   // clicking through models quickly only loads the last one
});
let modelTimer;
window.addEventListener('wx-throttle', () => setStatus('Waiting for the API rate limit…'));
$('#days').addEventListener('click', e => {
  const b = e.target.closest('[data-day]'); if (!b) return;
  state.day = +b.dataset.day; renderDays(); renderDay();
});
$('#saved').addEventListener('click', e => {
  const saved = LS.get('wx.saved', []);
  const go = e.target.closest('[data-go]');
  if (go) { setLocation(saved[+go.dataset.go]); return; }
  if (e.target.closest('[data-save]')) {
    const i = saved.findIndex(p => p.lat === state.loc.lat && p.lon === state.loc.lon);
    if (i >= 0) saved.splice(i, 1); else saved.push(state.loc);
    LS.set('wx.saved', saved); renderSaved();
  }
});
$('#cmpTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  state.cmpVar = b.dataset.v;
  document.querySelectorAll('#cmpTabs button').forEach(x => x.classList.toggle('on', x === b));
  renderCompare();
});
$('#cmpMore').checked = state.cmpMore;
$('#cmpMore').addEventListener('change', e => {
  state.cmpMore = e.target.checked; LS.set('wx.cmpmore', state.cmpMore);
  if (state.cmpMore) loadCompare(true); else renderCompare();
});
$('#cmpLegend').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const id = b.dataset.m;
  state.hidden.has(id) ? state.hidden.delete(id) : state.hidden.add(id);
  renderCompare();
});

/* ---------- auto-update & PWA ---------- */
setInterval(refresh, REFRESH_MS);
setInterval(tickStatus, 60 * 1000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && Date.now() - state.fetchedAt > STALE_MS) refresh();
});
addEventListener('online', refresh);

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* optional */ });
}

(function init() {
  renderModels();
  renderSaved();
  $('#place').textContent = state.loc.name;
  const c = LS.get('wx.cache', null);
  if (c && c.key === cacheKey()) {   // paint instantly from the last good data, then refresh
    state.data = c.data; state.fetchedAt = c.ts; state.offline = false;
    try { render(); } catch { state.data = null; }
  }
  initMap();
  refresh();
})();
