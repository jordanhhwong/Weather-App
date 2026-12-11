'use strict';
/* Model registry. Each model has an internal `id` (what we store) and `ids`: the Open-Meteo API ids to try, in order.
   Open-Meteo occasionally renames models, so withModel() tries the alternatives and remembers whichever works. */

/* ---- forecast models (hourly/daily weather) ---- */
const MODELS = [
  { id: 'best_match', name: 'Best match', color: '#444444', note: 'Open-Meteo picks the best available model for this location.' },
  { id: 'ukmo_seamless', ids: ['ukmo_seamless'], name: 'UK Met Office', color: '#1d6fd1', note: 'UKV 2 km over the UK, blended with the Met Office global model further out.' },
  { id: 'ukv', ids: ['ukmo_uk_deterministic_2km'], name: 'UKV 2 km', short: 'UKV', color: '#0b4f8f', region: [48.5, 61.5, -12, 4], regionName: 'the UK and Ireland',
    note: 'Met Office UKV: 2 km high-resolution model, UK and Ireland only, about 2 days ahead.' },
  { id: 'ecmwf_ifs025', ids: ['ecmwf_ifs025'], name: 'ECMWF IFS', color: '#e4572e', note: 'European Centre global model, 0.25° — widely regarded as the most skilful medium-range model (15 days).' },
  { id: 'ecmwf_aifs', ids: ['ecmwf_aifs025_single', 'ecmwf_aifs025'], name: 'ECMWF AIFS', color: '#ff8c42', note: 'ECMWF’s AI-based forecast system (AIFS), 0.25°, 15 days.' },
  { id: 'icon_seamless', ids: ['icon_seamless'], name: 'DWD ICON', color: '#2a9d8f', note: 'German weather service: ICON-D2 / ICON-EU / ICON global blended.' },
  { id: 'icon_eu', ids: ['icon_eu'], name: 'ICON-EU', color: '#52b788', region: [29.5, 70.5, -23.5, 62.5], regionName: 'Europe', note: 'DWD ICON-EU, about 7 km over Europe, 5 days.' },
  { id: 'icon_d2', ids: ['icon_d2'], name: 'ICON-D2', color: '#1b7f5c', region: [43, 58, -4, 20.5], regionName: 'central Europe', note: 'DWD ICON-D2, 2 km over Germany and neighbouring countries, 2 days.' },
  { id: 'gfs_seamless', ids: ['gfs_seamless', 'ncep_gfs_seamless'], name: 'NOAA GFS', color: '#9b5de5', note: 'US Global Forecast System (GFS), 16 days, with HRRR for the short range over the US.' },
  { id: 'meteofrance_seamless', ids: ['meteofrance_seamless'], name: 'Météo-France', color: '#f2c14e', note: 'AROME / ARPEGE blend.' },
  { id: 'arome', ids: ['meteofrance_arome_france_hd', 'meteofrance_arome_france'], name: 'AROME 1.5 km', short: 'AROME', color: '#b8860b', region: [37, 55.5, -13, 16], regionName: 'France and nearby',
    note: 'Météo-France AROME: 1.5 km high-resolution model over France and surrounding areas, 2 days.' },
  { id: 'gem_seamless', ids: ['gem_seamless'], name: 'Canada GEM', color: '#d81e5b', note: 'Environment Canada global model.' }
];
const COMPARE = MODELS.filter(m => m.id !== 'best_match');
const modelById = id => MODELS.find(m => m.id === id) || MODELS[0];
function inRegion(m, lat, lon) {
  if (!m.region) return true;
  const [s, n, w, e] = m.region;
  return lat >= s && lat <= n && lon >= w && lon <= e;
}

/* ---- deterministic models that run beyond a week (long-range tab) ---- */
const LONG_MODELS = [
  { id: 'ecmwf_ifs025', name: 'ECMWF IFS', color: '#e4572e', days: 15 },
  { id: 'ecmwf_aifs', name: 'ECMWF AIFS', color: '#ff8c42', days: 15 },
  { id: 'gfs_seamless', name: 'NOAA GFS', color: '#9b5de5', days: 16 },
  { id: 'gem_seamless', name: 'Canada GEM', color: '#d81e5b', days: 10 },
  { id: 'icon_seamless', name: 'DWD ICON', color: '#2a9d8f', days: 7 },
  { id: 'ukmo_seamless', name: 'UK Met Office', color: '#1d6fd1', days: 7 }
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
const WAVE_MODELS = [
  { id: 'best_match', name: 'Best match', color: '#444444', note: 'Open-Meteo picks the best wave model for this location.' },
  { id: 'ecmwf_wam', ids: ['ecmwf_wam', 'ecmwf_wam025'], name: 'ECMWF WAM', color: '#e4572e', note: 'ECMWF global wave model (WAM), 9 km. The API serves up to 8 days.' },
  { id: 'gfswave', ids: ['ncep_gfswave025', 'ncep_gfswave016'], name: 'GFS Wave', color: '#9b5de5', note: 'NOAA WAVEWATCH III global wave model driven by GFS, 0.25°.' },
  { id: 'ewam', ids: ['dwd_ewam', 'ewam'], name: 'ICON-EU WAM (EWAM)', short: 'EWAM', color: '#2a9d8f', region: [30, 66, -20, 45], regionName: 'European seas',
    note: 'DWD’s European wave model (EWAM), driven by ICON-EU: about 5 km, European waters, 78 hours.' },
  { id: 'gwam', ids: ['dwd_gwam', 'gwam'], name: 'ICON GWAM', short: 'GWAM', color: '#1d6fd1', note: 'DWD’s global wave model (GWAM), driven by ICON: about 25 km, around 7 days.' },
  { id: 'mfwam', ids: ['meteofrance_wave'], name: 'Météo-France MFWAM', short: 'MFWAM', color: '#f2a900', note: 'Météo-France global wave model, about 8 km, 10 days.' }
];
const waveById = id => WAVE_MODELS.find(m => m.id === id) || WAVE_MODELS[0];

/* ---- id resolution with fallback ---- */
const MODEL_ERR = /invalid|cannot initialize|unknown|unsupported|not supported|corrupted/i;
const isModelErr = e => MODEL_ERR.test((e && e.message) || '');
class NoData extends Error { constructor(m) { super(m || 'no data'); this.noData = true; } }

async function withModel(modelId, run, list) {
  const m = (list || MODELS).find(x => x.id === modelId) || { id: modelId };
  const ids = m.ids || [m.id];
  let saved = null, map = {};
  try { map = JSON.parse(localStorage.getItem('wx.mid') || '{}'); saved = map[(list === WAVE_MODELS ? 'w:' : list === ENS_MODELS ? 'e:' : '') + m.id]; } catch (e) { /* ignore */ }
  const order = saved && ids.includes(saved) ? [saved, ...ids.filter(x => x !== saved)] : ids;
  let last;
  for (const id of order) {
    try {
      const r = await run(id);
      if (saved !== id && ids.length > 1) {
        try { map[(list === WAVE_MODELS ? 'w:' : list === ENS_MODELS ? 'e:' : '') + m.id] = id; localStorage.setItem('wx.mid', JSON.stringify(map)); } catch (e) { /* ignore */ }
      }
      return r;
    } catch (e) {
      last = e;
      if (!isModelErr(e)) throw e;       // network / rate-limit errors: don't burn through alternatives
    }
  }
  throw last;
}
