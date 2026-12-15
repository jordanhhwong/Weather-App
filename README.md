# Personal Weather PWA

A single-page, installable weather app for personal use. It has a Met Office-style layout (current conditions, 8-day strip, hourly table, charts) and lets you switch between forecast models, Ventusky-style. No build step, no dependencies, no API key.

## Features

- **Current conditions:** temperature, feels-like, wind and gusts, humidity, chance of rain, sunrise and sunset
- **8-day strip** with icons, high/low and rain chance
- **Hourly table** for any day: weather, temperature, feels-like, rain chance and mm, wind direction and speed, gusts, humidity, visibility, UV. Night hours are shaded.
- **Model switching:** one chip per model family — **Best match** (picks the model for the selected place and says why; UK → Met Office, France → Météo-France, central Europe → ICON, rest of Europe and most of the world → ECMWF, US → GFS, southern Canada and north → GEM; edit `BEST_RULES` in `models.js` to change this), UK Met Office, ECMWF IFS, DWD ICON, NOAA GFS, Météo-France and Canada GEM — with a second row of high-resolution and regional models (UKV 2 km, ECMWF AIFS, ICON-EU, ICON-D2, AROME 1.5 km). The blends in the first row already include the high-resolution models, so the comparison chart shows each family once by default, with a checkbox to add the extras. Regional models (UKV, ICON-EU, ICON-D2, AROME) are dimmed outside their area, and if one has no data for your place the app falls back to Best match and says so. Your choice is remembered.
- **Compare models:** overlay every model on one chart (temperature, rain or wind, next 72 hours). Hover or tap for values; tap legend items to hide models.
- **Long range** (own section): three tabs.
  - *16-day models:* highs, lows, rain and wind from every model that reaches that far (ECMWF IFS and AIFS 15 d, GFS 16 d, GEM 10 d, ICON and Met Office 7 d), with a model average, the min–max spread and a "models agree" indicator. The average and the agreement indicator count each model family once, so ECMWF IFS and AIFS don't count twice.
  - *Ensemble spread:* a probability fan (10/25/50/75/90th percentile) for temperature, and the chance of rain per day, from ECMWF, AIFS, GEFS (up to 35 days), GEM, ICON and MOGREPS-G ensembles.
  - *Weeks & months:* ECMWF extended-range and seasonal ensemble mean compared with the 1991–2020 average for the place. This is an anomaly guide only: the seasonal data is not bias-corrected, so treat it as a rough signal.
- **Sea & waves** (own section): wave height, period and direction, swell and wind-wave split, sea temperature, a 48-hour table, an 8-day chart and a wave-model comparison. Models: ECMWF WAM, GFS Wave, DWD ICON waves (the European EWAM where it covers, otherwise the global GWAM) and Météo-France MFWAM. Wave data only exists over the sea, so inland places show a prompt with coastal shortcuts. Open-Meteo serves at most 8 days of marine data.
- **Sun & daylight:** sunrise, sunset, daylight length and change from the neighbouring day, with a live sun-position arc for today
- **Weather map:** a Ventusky-style map with a smooth colour field (temperature, rain, wind speed or cloud), animated wind particles, a legend and click-anywhere readouts. It follows the selected model. A **Waves** layer (with its own wave-model selector) shows wave height with flow arrows moving in the wave direction; it is blank over land. Zoom from region level down to street level (max zoom 13).
  - **Time bar:** a Ventusky-style timeline with day blocks, 3-hourly ticks and a "now" marker. Click or drag to scrub through 72 hours; arrow keys step by 1 hour (Shift for 6, Page Up/Down for a day); the play button animates it.
  - **Date:** pick any date from 7 days back to 15 days ahead, or step with the ◀ ▶ buttons and "Today". The hour of day is kept when you change date. How far ahead you get depends on the model (ECMWF goes furthest).
  - **Colours:** fixed scale by default, or "Auto-scale colours" to stretch the legend to the values currently on screen, which brings out small differences when zoomed in.
  - **Values:** optional number markers (every forecast point that fits on screen).
  - **Basemaps:** four keyless options (OpenStreetMap, CARTO Light, Esri Satellite, OpenTopoMap); if one is blocked it switches to the next automatically. "Open in Ventusky" jumps to the same area there.
- **Customise:** the ◐ Customise button opens a panel to change the page, panel, header and night-shading backgrounds; main, secondary and header text colours; accent and border colours; font (six system fonts) and text size (85–130%). Six presets (Default, Dark, High contrast, Sepia, Slate, Forest). Changes apply instantly and are remembered in this browser; Export / Import copies them to another device (a text box with Copy, Save file and Open file, so it works even where the clipboard is blocked).
- **Icon packs:** Customise → Weather icons switches between Colour (default), Line and Solid (single-colour, follow your text colour and theme), Emoji (your device's own), and Custom (your own SVGs, see below).
- **Places:** search by name, use your current location, and save favourites (stored on the device).
- **Auto-updating:** refreshes every 15 minutes, and again when you return to the app after about 10 minutes or come back online.
- **Offline:** the app shell is cached, and the last good forecast is shown if the network is down.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Styling (responsive, phone to desktop) |
| `models.js` | Model registry (forecast, ensemble, wave), regions, and model-ID fallback logic |
| `charts.js` | Small shared SVG chart helper used by the long-range and wave sections |
| `longrange.js` | Long range section |
| `waves.js` | Sea & waves section |
| `app.js` | Data fetching, rendering, charts, map, search, auto-refresh |
| `icons/` | Optional custom weather icons (drop SVG files here; see `icons/README.txt`) |
| `theme.js` | Appearance settings panel; applies and saves colours, font and text size |
| `sw.js` | Service worker (offline app shell) |
| `manifest.webmanifest` | Install metadata |
| `icon.svg`, `icon-192.png`, `icon-512.png` | App icons |

## Running it

Service workers (and so installation) need HTTP(S). Opening `index.html` directly from disk will show the app but won't register the service worker.

**Locally**

```sh
cd weather-pwa
python3 -m http.server 8000
# open http://localhost:8000
```

**Hosted (to install on your phone)**

Upload the folder to any static HTTPS host, for example GitHub Pages, Netlify, Cloudflare Pages or your own server. Then open the URL and choose **Install app** (Chrome/Edge) or **Share → Add to Home Screen** (iOS Safari).

## Data source

Forecasts come from [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, CC BY 4.0, no key needed). It serves the same national model outputs that sites like Ventusky display. Ventusky itself has no public API, and its terms don't allow scraping, so it is not used directly. Place search uses the Open-Meteo geocoding API. The map uses [Leaflet](https://leafletjs.com/) (loaded from cdnjs) with [CARTO](https://carto.com/attributions)/OpenStreetMap base tiles, Esri/OpenTopoMap are alternative basemaps. The colour field and wind animation are interpolated in the browser from a 13×9 grid of Open-Meteo forecast points covering the visible area (cached for 20 minutes, so panning around doesn't burn through the free rate limit).

Open-Meteo's free tier has rate limits. Normal personal use (a few requests every 15 minutes) is well within them.

## Customising

All in `app.js`:

- **Default place:** `DEFAULT_LOC` (name, latitude, longitude)
- **Models:** the `MODELS`, `ENS_MODELS` and `WAVE_MODELS` arrays in `models.js`. Each entry has an `id` and an `ids` list of Open-Meteo model names to try in order; add or remove entries and the chips, comparison charts and map follow.
- **Refresh interval:** `REFRESH_MS`
- **Units:** temperatures are °C and wind is mph (`wind_speed_unit=mph` in `base()`). Change that parameter to `kmh`, `ms` or `kn`, and update the labels in `renderDay` and `renderHero`.
- **Default colours:** `DEFAULT` and `PRESETS` in `theme.js` (and the matching variables at the top of `style.css`)

## Custom icon packs

Put SVG files in the `icons/` folder using these names, then choose Customise → Weather icons → Custom:

`clear-day`, `clear-night`, `partly-day`, `partly-night`, `cloud`, `fog`, `drizzle`, `rain`, `showers-day`, `showers-night`, `snow`, `thunder` (each as `.svg`).

You can supply just a few; any missing file falls back to the Colour icon. Custom icons keep their own colours (they don't follow the theme). To add another built-in pack in code, add a function to `ICON_PACKS` in `app.js` and an entry to `PACKS` in `theme.js`.

## Updating after changes

The service worker caches the app shell. After editing any file, bump `CACHE` in `sw.js` (e.g. `wx-shell-v8`) so installed copies pick up the change.

## Map controls

- **Search box above the map:** type a place and pick a result (or press Enter for the first one) and the map jumps there without changing your forecast place. A popup offers **Show forecast for here** if you want to switch the whole app to it.
- **↻ Reload map** re-fetches the base map tiles and the forecast data for the current view, ignoring the cache (it costs about 117 API calls, so it pauses for a few seconds between uses).
- **Flow animation:** Off, Light (default) or Normal. Light uses a few hundred thin streaks at about 30 frames a second; Normal is denser.
- **Overlay:** a tick box to hide the colour layer and a slider for how strong it is.
- **Position buttons** on the map: ⌖ centre on your place, ⟲ reset zoom, ⤢ expand or shrink the map, 🔒 lock or unlock it. On phones and tablets the map starts locked so one-finger scrolling moves the page; unlock it to pan. On desktop, the mouse wheel only zooms the map after you've clicked it. Your place is marked with a labelled pin.

## Rate limits

Open-Meteo's free tier allows roughly 600 weighted calls a minute, and a request counts once per location, so the map grid (117 points) is expensive. The app keeps well under that: all requests go through a rolling budget that queues bursts instead of failing, a rate-limit reply is retried after a pause, the model comparison is kept per place (not re-fetched when you change model), clicking through models quickly only loads the last one, and the map only loads data once it is near the screen. Switching back to a model you've already viewed on the map reuses its cached data for 20 minutes. The limit is `API_BUDGET` in `app.js` if you want to change it.

## Model names and fallback

Open-Meteo has renamed models over time and I couldn't check every name against the live service when building this. So each model lists several candidate names; the app tries them in turn when the service says a name is invalid, and remembers the one that works (browser storage key `wx.mid`). If a model never loads, find its current name in the [Open-Meteo docs](https://open-meteo.com/en/docs) and add it to that model's `ids` list in `models.js`. Climate averages for the Weeks & months tab are cached under `wx.clim`.

## Notes

- Not an official forecast. Don't rely on it for safety-critical decisions.
- Detail is limited by the forecast model's own resolution (roughly 2–25 km depending on model and region), so zooming in further than that smooths rather than adds detail.
- The wind animation is switched off automatically if your device is set to "reduce motion" (you can still tick "Animate wind"), and it pauses when the map is off-screen or the tab is hidden.
- Opening `index.html` from disk (a `file://` address) can make OpenStreetMap refuse tiles because no referrer is sent. Use the hosted or localhost address.
- The map needs an internet connection (Leaflet and the base tiles are loaded from the web, not cached by the app).
- Model availability varies by location. If a model has no data for your area, it is omitted from the comparison chart.
- Appearance settings are stored under `wx.theme` in `localStorage`. Clearing site data resets them.
- Saved places, the chosen model and the last forecast live in the browser's `localStorage`, so they are per device and per browser.
