'use strict';
/* Model registry. Each model has an internal `id` (what we store) and `ids`: the Open-Meteo API ids to try, in order.
   Open-Meteo occasionally renames models, so withModel() tries the alternatives and remembers whichever works. */

/* ---- forecast models (hourly/daily weather) ---- */
const MODELS = [
  { id: 'best_match', name: 'Best match', color: '#444444', note: 'Picks the model best suited to the selected place.' },
  { id: 'ukmo_seamless', family: 'ukmo', ids: ['ukmo_seamless'], name: 'UK Met Office', color: '#1d6fd1', note: 'UKV 2 km over the UK, blended with the Met Office global model further out.' },
  { id: 'ukv', family: 'ukmo', group: 'more', ids: ['ukmo_uk_deterministic_2km'], name: 'UKV 2 km', short: 'UKV', color: '#0b4f8f', region: [48.5, 61.5, -12, 4], regionName: 'the UK and Ireland',
    note: 'Met Office UKV: 2 km high-resolution model, UK and Ireland only, about 2 days ahead.' },
  { id: 'ecmwf_ifs025', family: 'ecmwf', ids: ['ecmwf_ifs025'], name: 'ECMWF IFS', color: '#e4572e', note: 'European Centre global model, 0.25° — widely regarded as the most skilful medium-range model (15 days).' },
  { id: 'ecmwf_aifs', family: 'ecmwf', group: 'more', ids: ['ecmwf_aifs025_single', 'ecmwf_aifs025'], name: 'ECMWF AIFS', color: '#ff8c42', note: 'ECMWF’s AI-based forecast system (AIFS), 0.25°, 15 days.' },
  { id: 'icon_seamless', family: 'icon', ids: ['icon_seamless'], name: 'DWD ICON', color: '#2a9d8f', note: 'German weather service: ICON-D2 / ICON-EU / ICON global blended.' },
  { id: 'icon_eu', family: 'icon', group: 'more', ids: ['icon_eu'], name: 'ICON-EU', color: '#52b788', region: [29.5, 70.5, -23.5, 62.5], regionName: 'Europe', note: 'DWD ICON-EU, about 7 km over Europe, 5 days.' },
  { id: 'icon_d2', family: 'icon', group: 'more', ids: ['icon_d2'], name: 'ICON-D2', color: '#1b7f5c', region: [43, 58, -4, 20.5], regionName: 'central Europe', note: 'DWD ICON-D2, 2 km over Germany and neighbouring countries, 2 days.' },
  { id: 'gfs_seamless', family: 'gfs', ids: ['gfs_seamless', 'ncep_gfs_seamless'], name: 'NOAA GFS', color: '#9b5de5', note: 'US Global Forecast System (GFS), 16 days, with HRRR for the short range over the US.' },
  { id: 'meteofrance_seamless', family: 'mf', ids: ['meteofrance_seamless'], name: 'Météo-France', color: '#f2c14e', note: 'AROME / ARPEGE blend.' },
  { id: 'arome', family: 'mf', group: 'more', ids: ['meteofrance_arome_france_hd', 'meteofrance_arome_france'], name: 'AROME 1.5 km', short: 'AROME', color: '#b8860b', region: [37, 55.5, -13, 16], regionName: 'France and nearby',
    note: 'Météo-France AROME: 1.5 km high-resolution model over France and surrounding areas, 2 days.' },
  { id: 'gem_seamless', family: 'gem', ids: ['gem_seamless'], name: 'Canada GEM', color: '#d81e5b', note: 'Environment Canada global model.' }
];
/* Main chips and the default comparison use one model per family. The high-resolution / regional models
   (and AIFS) are built from, or closely related to, a main model, so they sit in a separate "more" group. */
const MAIN_MODELS = MODELS.filter(m => !m.group);
const MORE_MODELS = MODELS.filter(m => m.group === 'more');
const COMPARE = MAIN_MODELS.filter(m => m.id !== 'best_match');
const COMPARE_MORE = MORE_MODELS;
/* mean per family, so near-copies (e.g. IFS + AIFS) count once */
const famVals = (ms, f) => { const g = {}; ms.forEach(m => { const v = f(m); if (v != null) (g[m.family || m.id] = g[m.family || m.id] || []).push(v); }); return Object.values(g).map(a => a.reduce((x, y) => x + y, 0) / a.length); };
/* "Best match": a location-specific pick with a one-line reason. This is an editorial choice, not a measured
   ranking: the finest-resolution model that covers the place, otherwise ECMWF. First matching rule wins. */
const BEST_RULES = [
  { box: [49.8, 61, -11, 2.2], id: 'ukmo_seamless', why: 'The Met Office’s 2 km UKV model is built for UK weather, so it picks up local hills, coasts and showers that coarser global models smooth over.' },
  { box: [41, 51.5, -5.5, 9.7], id: 'meteofrance_seamless', why: 'Météo-France’s 1.5 km AROME model is built for French weather, including mountain terrain and Mediterranean storms.' },
  { box: [43, 58, -4, 20.5], id: 'icon_seamless', why: 'DWD’s ICON blend includes the 2 km ICON-D2 model, which gives very detailed short-range forecasts across central Europe.' },
  { box: [29.5, 70.5, -23.5, 62.5], id: 'ecmwf_ifs025', why: 'No very-high-resolution model covers this area, so ECMWF’s global model, generally the most accurate in the medium range, is the safest choice.' },
  { box: [42.8, 49, -83.5, -71.5], id: 'gem_seamless', why: 'Environment Canada’s GEM model is tuned for Canadian weather and includes a higher-resolution model for the short range.' },
  { box: [24, 50, -125, -66], id: 'gfs_seamless', why: 'NOAA’s GFS blends in the high-resolution HRRR model over the US, which is strong for the next few hours.' },
  { box: [49, 72, -141, -52], id: 'gem_seamless', why: 'Environment Canada’s GEM model is tuned for Canadian weather and includes a higher-resolution model for the short range.' }
];
const BEST_DEFAULT = { id: 'ecmwf_ifs025', why: 'No high-resolution regional model covers this area, so ECMWF’s global model, generally the most accurate overall, is used.' };
function bestFor(lat, lon) {
  const r = BEST_RULES.find(x => lat >= x.box[0] && lat <= x.box[1] && lon >= x.box[2] && lon <= x.box[3]) || BEST_DEFAULT;
  return { id: r.id, why: r.why };
}
const modelById = id => MODELS.find(m => m.id === id) || MODELS[0];
function inRegion(m, lat, lon) {
  if (!m.region) return true;
  const [s, n, w, e] = m.region;
  return lat >= s && lat <= n && lon >= w && lon <= e;
}

/* ---- deterministic models that run beyond a week (long-range tab) ---- */
const LONG_MODELS = [
  { id: 'ecmwf_ifs025', family: 'ecmwf', name: 'ECMWF IFS', color: '#e4572e', days: 15 },
  { id: 'ecmwf_aifs', family: 'ecmwf', name: 'ECMWF AIFS', color: '#ff8c42', days: 15 },
  { id: 'gfs_seamless', family: 'gfs', name: 'NOAA GFS', color: '#9b5de5', days: 16 },
  { id: 'gem_seamless', family: 'gem', name: 'Canada GEM', color: '#d81e5b', days: 10 },
  { id: 'icon_seamless', family: 'icon', name: 'DWD ICON', color: '#2a9d8f', days: 7 },
  { id: 'ukmo_seamless', family: 'ukmo', name: 'UK Met Office', color: '#1d6fd1', days: 7 }
];

/* ---- ensembles (long-range spread) ---- */
const ENS_MODELS = [
  { id: 'ecmwf', ids: ['ecmwf_ifs025_ensemble', 'ecmwf_ifs025'], name: 'ECMWF IFS ensemble', days: 15, members: 51 },
  { id: 'aifs', ids: ['ecmwf_aifs025_ensemble', 'ecmwf_aifs025'], name: 'ECMWF AIFS ensemble', days: 15, members: 51 },
  { id: 'gefs35', ids: ['ncep_gefs05', 'gfs05'], name: 'GEFS 0.5° (35 days)', days: 35, members: 31 },
  { id: 'gem', ids: ['gem_global_ensemble', 'gem_global'], name: 'GEM ensemble', days: 16, members: 21 },
  { id: 'icon', ids: ['icon_seamless_eps', 'dwd_icon_seamless_eps', 'icon_seamless'], name: 'ICON ensemble', days: 7, members: 40 },
  { id: 'mogreps', ids: ['ukmo_global_ensemble_20km'], name: 'MOGREPS-G', days: 8, members: 18 }
];

/* ---- wave models (Open-Meteo marine API) ---- */
const WAVE_PARTS = [
  { id: 'ewam', ids: ['dwd_ewam', 'ewam'], name: 'ICON-EU WAM (EWAM)', short: 'EWAM', color: '#2a9d8f', region: [30, 66, -20, 45], regionName: 'European seas' },
  { id: 'gwam', ids: ['dwd_gwam', 'gwam'], name: 'ICON GWAM', short: 'GWAM', color: '#2a9d8f' }
];
const WAVE_MODELS = [
  { id: 'best_match', name: 'Best match', color: '#444444', note: 'Open-Meteo picks the best wave model for this location.' },
  { id: 'ecmwf_wam', ids: ['ecmwf_wam', 'ecmwf_wam025'], name: 'ECMWF WAM', color: '#e4572e', note: 'ECMWF global wave model (WAM), 9 km. The API serves up to 8 days.' },
  { id: 'gfswave', ids: ['ncep_gfswave025', 'ncep_gfswave016'], name: 'GFS Wave', color: '#9b5de5', note: 'NOAA WAVEWATCH III global wave model driven by GFS, 0.25°.' },
  { id: 'icon_wam', parts: ['ewam', 'gwam'], name: 'DWD ICON waves', color: '#2a9d8f',
    note: 'DWD’s ICON wave models: the European one (EWAM, about 5 km, 78 hours) where it covers, otherwise the global one (GWAM, about 25 km, around 7 days). Both are driven by ICON winds.' },
  { id: 'mfwam', ids: ['meteofrance_wave'], name: 'Météo-France MFWAM', short: 'MFWAM', color: '#f2a900', note: 'Météo-France global wave model, about 8 km, 10 days.' }
];
const normWave = id => (id === 'ewam' || id === 'gwam') ? 'icon_wam' : id;   // older saved choices
const waveById = id => WAVE_MODELS.find(m => m.id === id) || WAVE_PARTS.find(m => m.id === id) || WAVE_MODELS[0];

/* ---- id resolution with fallback ---- */
const MODEL_ERR = /invalid|cannot initialize|unknown|unsupported|not supported|corrupted/i;
const isModelErr = e => MODEL_ERR.test((e && e.message) || '');
class NoData extends Error { constructor(m) { super(m || 'no data'); this.noData = true; } }

async function withModel(modelId, run, list) {
  const m = (list || MODELS).find(x => x.id === modelId) || { id: modelId };
  const ids = m.ids || [m.id];
  let saved = null, map = {};
  try { map = JSON.parse(localStorage.getItem('wx.mid') || '{}'); saved = map[((list === WAVE_MODELS || list === WAVE_PARTS) ? 'w:' : list === ENS_MODELS ? 'e:' : '') + m.id]; } catch (e) { /* ignore */ }
  const order = saved && ids.includes(saved) ? [saved, ...ids.filter(x => x !== saved)] : ids;
  let last;
  for (const id of order) {
    try {
      const r = await run(id);
      if (saved !== id && ids.length > 1) {
        try { map[((list === WAVE_MODELS || list === WAVE_PARTS) ? 'w:' : list === ENS_MODELS ? 'e:' : '') + m.id] = id; localStorage.setItem('wx.mid', JSON.stringify(map)); } catch (e) { /* ignore */ }
      }
      return r;
    } catch (e) {
      last = e;
      if (!isModelErr(e)) throw e;       // network / rate-limit errors: don't burn through alternatives
    }
  }
  throw last;
}
