Custom weather icons
====================
Put your own SVG files in this folder, then choose Customise > Weather icons > "Custom (icons folder)".
Any file you leave out falls back to the default colour icon, so you can replace just a few.

File names (all .svg, any size, square works best):
  clear-day.svg      clear-night.svg
  partly-day.svg     partly-night.svg
  cloud.svg          fog.svg
  drizzle.svg        rain.svg
  showers-day.svg    showers-night.svg
  snow.svg           thunder.svg

Tips
- Use a viewBox (e.g. viewBox="0 0 48 48") so the icon scales cleanly.
- Custom icons keep their own colours; they don't follow the theme.
- After adding or changing files, bump the CACHE name in sw.js so installed copies refresh.
