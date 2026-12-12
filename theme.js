'use strict';
/* Appearance customisation: colours, font and text size. Saved in this browser (localStorage). */
(function () {
  var KEY = 'wx.theme';
  var DEFAULT = {
    bg: '#eef1f7', card: '#ffffff', header: '#1d1d4e', night: '#f3f4fa',
    ink: '#1b1f2a', muted: '#5b6578', onHeader: '#ffffff',
    accent: '#2d6cdf', line: '#dde2ec', font: 'system', size: 100, pack: 'colour'
  };
  var PACKS = {
    colour: 'Colour (default)', line: 'Line (follows text colour)', solid: 'Solid (follows text colour)',
    emoji: 'Emoji', custom: 'Custom (icons folder)'
  };
  var PRESETS = {
    'Default': DEFAULT,
    'Dark': { bg: '#0f121a', card: '#1a1f2d', header: '#27315a', night: '#141927', ink: '#e8ecf5', muted: '#9ba7be', onHeader: '#ffffff', accent: '#5b9cff', line: '#2c3449' },
    'High contrast': { bg: '#000000', card: '#000000', header: '#0b2a8f', night: '#1c1c1c', ink: '#ffffff', muted: '#d6d6d6', onHeader: '#ffffff', accent: '#ffd400', line: '#8a8a8a' },
    'Sepia': { bg: '#f1e8d8', card: '#fbf5e8', header: '#5b3a29', night: '#efe4cf', ink: '#3a2a1c', muted: '#7a6652', onHeader: '#fbf5e8', accent: '#b4561b', line: '#dccfb6' },
    'Slate': { bg: '#e4e9ee', card: '#f7f9fb', header: '#2f3e4e', night: '#edf0f4', ink: '#1f2933', muted: '#5f6c7b', onHeader: '#ffffff', accent: '#2a8a8a', line: '#cdd5dd' },
    'Forest': { bg: '#e8efe6', card: '#f8fbf6', header: '#1f4630', night: '#eef3ec', ink: '#1b2a20', muted: '#5a6e5f', onHeader: '#f8fbf6', accent: '#2f8f4e', line: '#cfdccb' }
  };
  var FONTS = {
    system: ['System default', 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif'],
    humanist: ['Humanist', '"Segoe UI",Candara,"Gill Sans","Gill Sans MT",Optima,Calibri,sans-serif'],
    rounded: ['Rounded', 'ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN",Quicksand,Nunito,"Varela Round",system-ui,sans-serif'],
    readable: ['Readable (Verdana)', 'Verdana,Tahoma,Geneva,sans-serif'],
    serif: ['Serif', 'Georgia,"Times New Roman",Times,serif'],
    mono: ['Monospace', 'ui-monospace,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace']
  };
  var COLOURS = [
    ['Backgrounds', [['bg', 'Page'], ['card', 'Panels & cards'], ['header', 'Header & top banner'], ['night', 'Night shading in tables']]],
    ['Text', [['ink', 'Main text'], ['muted', 'Secondary text'], ['onHeader', 'Header text']]],
    ['Accents', [['accent', 'Buttons & links'], ['line', 'Borders & lines']]]
  ];
  var HEX = /^#[0-9a-f]{6}$/i;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    var t = clone(DEFAULT);
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s) for (var k in DEFAULT) if (k in s && valid(k, s[k])) t[k] = s[k];
    } catch (e) { /* storage unavailable: defaults */ }
    return t;
  }
  function valid(k, v) {
    if (k === 'font') return v in FONTS;
    if (k === 'pack') return v in PACKS;
    if (k === 'size') return typeof v === 'number' && v >= 80 && v <= 140;
    return typeof v === 'string' && HEX.test(v);
  }
  function save(t) {
    try {
      if (same(t, DEFAULT)) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(t));
    } catch (e) { /* ignore */ }
  }
  function same(a, b) { for (var k in DEFAULT) if (a[k] !== b[k]) return false; return true; }

  function rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); }).join(''); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(h) {
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  var root = document.documentElement;
  function apply(t) {
    var st = root.style, isDefaultBanner = t.header === DEFAULT.header && t.accent === DEFAULT.accent;
    st.setProperty('--bg', t.bg); st.setProperty('--card', t.card); st.setProperty('--navy', t.header);
    st.setProperty('--night', t.night); st.setProperty('--ink', t.ink); st.setProperty('--muted', t.muted);
    st.setProperty('--on-header', t.onHeader); st.setProperty('--blue', t.accent); st.setProperty('--line', t.line);
    st.setProperty('--navy-2', isDefaultBanner ? '#2b2b7a' : mix(t.header, t.accent, 0.3));
    st.setProperty('--hero-end', isDefaultBanner ? '#3a56c4' : mix(t.header, t.accent, 0.75));
    st.setProperty('--on-accent', (lum(t.accent) + 0.05) / 0.05 > 1.05 / (lum(t.accent) + 0.05) ? '#111111' : '#ffffff');
    st.setProperty('--oh-10', rgba(t.onHeader, 0.1)); st.setProperty('--oh-35', rgba(t.onHeader, 0.35));
    st.setProperty('--rain', rgba(t.accent, 0.28));
    st.setProperty('--font', FONTS[t.font][1]); st.setProperty('--fs', String(t.size / 100));
    if (root.dataset.iconpack !== t.pack) { root.dataset.iconpack = t.pack; window.dispatchEvent(new Event('wx-iconpack')); }
    st.colorScheme = lum(t.card) < 0.3 ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t.header);
  }

  var theme = load();
  apply(theme);                     // before first paint, so there's no flash of the default colours

  document.addEventListener('DOMContentLoaded', function () {
    var btn = document.getElementById('themeBtn'); if (!btn) return;
    var panel = document.createElement('aside');
    panel.id = 'themePanel'; panel.className = 'drawer'; panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Customise appearance');

    var h = '<div class="drawer-head"><h2>Customise</h2><button type="button" id="themeClose" aria-label="Close">✕</button></div><div class="drawer-body">';
    h += '<h3>Presets</h3><div class="presets" id="themePresets">' + Object.keys(PRESETS).map(function (n) {
      var p = PRESETS[n];
      return '<button type="button" data-p="' + n + '"><i style="--a:' + p.bg + ';--b:' + p.header + ';--c:' + p.accent + '"></i>' + n + '</button>';
    }).join('') + '</div>';
    COLOURS.forEach(function (g) {
      h += '<h3>' + g[0] + '</h3>' + g[1].map(function (f) {
        return '<div class="crow"><label for="tc-' + f[0] + '">' + f[1] + '</label><code id="tv-' + f[0] + '"></code><input type="color" id="tc-' + f[0] + '" data-k="' + f[0] + '"></div>';
      }).join('');
    });
    h += '<h3>Text &amp; icons</h3><div class="crow"><label for="tfont">Font</label><select id="tfont">' +
      Object.keys(FONTS).map(function (k) { return '<option value="' + k + '">' + FONTS[k][0] + '</option>'; }).join('') + '</select></div>' +
      '<div class="crow"><label for="tpack">Weather icons</label><select id="tpack">' + Object.keys(PACKS).map(function (k) { return '<option value="' + k + '">' + PACKS[k] + '</option>'; }).join('') + '</select></div>' +
      '<div class="crow"><label for="tsize">Text size <code id="tsizev"></code></label><input type="range" id="tsize" min="85" max="130" step="5"></div>' +
      '<p class="hint">Changes apply instantly and are remembered on this device. They don’t carry over to other devices — use Export / Import to copy them.</p></div>' +
      '<div class="xfer" id="themeXfer" hidden><p class="msg" id="xferMsg"></p><textarea id="xferText" spellcheck="false" aria-label="Theme settings text"></textarea><div class="row"><button type="button" id="xferCopy">Copy</button><button type="button" id="xferSave">Save file</button><button type="button" id="xferLoad">Open file…</button><button type="button" class="primary" id="xferApply">Apply</button><button type="button" id="xferClose">Close</button><input type="file" id="xferFile" accept=".json,application/json,text/plain" hidden></div></div>' +
      '<div class="drawer-foot"><button type="button" id="themeReset">Reset</button><button type="button" id="themeExport">Export</button><button type="button" id="themeImport">Import</button><span class="sp"></span><button type="button" class="primary" id="themeDone">Done</button></div>';
    panel.innerHTML = h;
    document.body.appendChild(panel);

    function $(id) { return document.getElementById(id); }
    function sync() {
      COLOURS.forEach(function (g) { g[1].forEach(function (f) { $('tc-' + f[0]).value = theme[f[0]]; $('tv-' + f[0]).textContent = theme[f[0]]; }); });
      $('tfont').value = theme.font; $('tpack').value = theme.pack; $('tsize').value = theme.size; $('tsizev').textContent = theme.size + '%';
      Array.prototype.forEach.call(panel.querySelectorAll('[data-p]'), function (b) {
        var p = clone(PRESETS[b.dataset.p]); p.font = theme.font; p.size = theme.size; p.pack = theme.pack;
        b.classList.toggle('on', same(theme, Object.assign(clone(DEFAULT), p)));
      });
    }
    function change(k, v) { theme[k] = v; apply(theme); save(theme); sync(); }
    function open(on) {
      panel.hidden = !on; btn.setAttribute('aria-expanded', String(on));
      if (on) { sync(); $('themeClose').focus(); } else btn.focus();
    }

    btn.addEventListener('click', function () { open(panel.hidden); });
    $('themeClose').addEventListener('click', function () { open(false); });
    $('themeDone').addEventListener('click', function () { open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) open(false); });
    panel.addEventListener('input', function (e) {
      var k = e.target.dataset && e.target.dataset.k;
      if (k) change(k, e.target.value);
      else if (e.target.id === 'tfont') change('font', e.target.value);
      else if (e.target.id === 'tpack') change('pack', e.target.value);
      else if (e.target.id === 'tsize') change('size', +e.target.value);
    });
    $('themePresets').addEventListener('click', function (e) {
      var b = e.target.closest('[data-p]'); if (!b) return;
      var p = Object.assign(clone(DEFAULT), PRESETS[b.dataset.p]); p.font = theme.font; p.size = theme.size; p.pack = theme.pack;
      theme = p; apply(theme); save(theme); sync();
    });
    $('themeReset').addEventListener('click', function () { theme = clone(DEFAULT); apply(theme); save(theme); sync(); });
    // Export / Import use a visible text box: window.prompt and the clipboard API are blocked in many
    // browsers and installed apps, which made the old buttons look like they did nothing.
    var X = { box: $('themeXfer'), text: $('xferText'), msg: $('xferMsg') };
    function xfer(mode) {
      X.mode = mode; X.box.hidden = false;
      $('xferCopy').hidden = $('xferSave').hidden = mode !== 'export';
      $('xferApply').hidden = $('xferLoad').hidden = mode !== 'import';
      X.text.readOnly = mode === 'export';
      if (mode === 'export') { X.text.value = JSON.stringify(theme); X.msg.textContent = 'Copy this text, or save it as a file, then use Import on your other device.'; X.text.focus(); X.text.select(); }
      else { X.text.value = ''; X.msg.textContent = 'Paste a theme exported from this app (or open a saved file), then press Apply.'; X.text.focus(); }
    }
    $('themeExport').addEventListener('click', function () { xfer('export'); });
    $('themeImport').addEventListener('click', function () { xfer('import'); });
    $('xferClose').addEventListener('click', function () { X.box.hidden = true; });
    $('xferCopy').addEventListener('click', function () {
      X.text.focus(); X.text.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
      if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(X.text.value).then(function () { X.msg.textContent = 'Copied to the clipboard ✓'; }, function () { X.msg.textContent = 'Couldn’t copy automatically — the text is selected, so use your device’s Copy.'; });
      } else X.msg.textContent = ok ? 'Copied to the clipboard ✓' : 'Couldn’t copy automatically — the text is selected, so use your device’s Copy.';
    });
    $('xferSave').addEventListener('click', function () {
      try {
        var u = URL.createObjectURL(new Blob([X.text.value], { type: 'application/json' })), a = document.createElement('a');
        a.href = u; a.download = 'weather-theme.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 1000);
        X.msg.textContent = 'Saved as weather-theme.json ✓';
      } catch (e) { X.msg.textContent = 'Couldn’t save a file here — copy the text instead.'; }
    });
    $('xferLoad').addEventListener('click', function () { $('xferFile').click(); });
    $('xferFile').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      var r = new FileReader(); r.onload = function () { X.text.value = String(r.result || ''); X.msg.textContent = 'File loaded — press Apply.'; }; r.readAsText(f); e.target.value = '';
    });
    $('xferApply').addEventListener('click', function () {
      try {
        var s = JSON.parse(X.text.value), t = clone(DEFAULT), n = 0;
        for (var k in DEFAULT) if (k in s && valid(k, s[k])) { t[k] = s[k]; n++; }
        if (!n) throw new Error('empty');
        theme = t; apply(theme); save(theme); sync(); X.msg.textContent = 'Theme applied ✓';
      } catch (e) { X.msg.textContent = 'That doesn’t look like a theme from this app.'; }
    });
  });
})();
