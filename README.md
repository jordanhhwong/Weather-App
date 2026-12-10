# Personal Weather PWA

A single-page, installable weather app for personal use. It has a Met Office-style layout (current conditions, 8-day strip, hourly table, charts) and lets you switch between forecast models, Ventusky-style. No build step, no dependencies, no API key.

## Features

- **Current conditions:** temperature, feels-like, wind and gusts, humidity, chance of rain, sunrise and sunset
- **8-day strip** with icons, high/low and rain chance
- **Hourly table** for any day: weather, temperature, feels-like, rain chance and mm, wind direction and speed, gusts, humidity, visibility, UV. Night hours are shaded.
- **Model switching:** Best match, UK Met Office, ECMWF IFS, DWD ICON, NOAA GFS, Météo-France, Canada GEM. Your choice is remembered.
- **Compare models:** overlay every model on one chart (temperature, rain or wind, next 72 hours). Hover or tap for values; tap legend items to hide models.
- **Sun & daylight:** sunrise, sunset, daylight length and change from the neighbouring day, with a live sun-position arc for today
- **Weather map:** pan and zoom a map showing temperature, rain, wind or cloud for the selected model, with a time slider and play button (next 72 hours). Changing model redraws the map. "Open in Ventusky" jumps to the same area on Ventusky.
- **Places:** search by name, use your current location, and save favourites (stored on the device).
- **Auto-updating:** refreshes every 15 minutes, and again when you return to the app after about 10 minutes or come back online.
- **Offline:** the app shell is cached, and the last good forecast is shown if the network is down.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Styling (responsive, phone to desktop) |
| `app.js` | Data fetching, rendering, charts, search, auto-refresh |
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

Forecasts come from [Open-Meteo](https://open-meteo.com/) (free for non-commercial use, CC BY 4.0, no key needed). It serves the same national model outputs that sites like Ventusky display. Ventusky itself has no public API, and its terms don't allow scraping, so it is not used directly. Place search uses the Open-Meteo geocoding API. The map uses [Leaflet](https://leafletjs.com/) (loaded from cdnjs) with [CARTO](https://carto.com/attributions)/OpenStreetMap base tiles, and draws a 7×5 grid of Open-Meteo forecast points for the visible area.

Open-Meteo's free tier has rate limits. Normal personal use (a few requests every 15 minutes) is well within them.

## Customising

All in `app.js`:

- **Default place:** `DEFAULT_LOC` (name, latitude, longitude)
- **Models:** the `MODELS` array. Each `id` is an Open-Meteo model name; add or remove entries, and `COMPARE` follows automatically.
- **Refresh interval:** `REFRESH_MS`
- **Units:** temperatures are °C and wind is mph (`wind_speed_unit=mph` in `base()`). Change that parameter to `kmh`, `ms` or `kn`, and update the labels in `renderDay` and `renderHero`.
- **Colours:** CSS variables at the top of `style.css`

## Updating after changes

The service worker caches the app shell. After editing any file, bump `CACHE` in `sw.js` (e.g. `wx-shell-v4`) so installed copies pick up the change.

## Notes

- Not an official forecast. Don't rely on it for safety-critical decisions.
- The map needs an internet connection (Leaflet and the base tiles are loaded from the web, not cached by the app).
- Model availability varies by location. If a model has no data for your area, it is omitted from the comparison chart.
- Saved places, the chosen model and the last forecast live in the browser's `localStorage`, so they are per device and per browser.
