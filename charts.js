'use strict';
/* Small SVG chart helper shared by the long-range and sea sections.
   drawChart(el, {
     n,                       number of x positions
     xLabel(i) -> string|null tick label under position i
     xGrid(i)  -> boolean     dashed vertical line at i (e.g. midnight)
     series: [{ name, color, vals, width, dash, type: 'line'|'bar', opacity }]
     bands:  [{ lo: [...], hi: [...], color, opacity }]
     min, max, zero (include 0), height, unit, fmt(v), ax(v), tip(i) -> html, aria
   }) */
function drawChart(el, o) {
  const W = 800, H = o.height || 260, L = 42, R = 14, T = 12, B = 30, n = o.n;
  const series = o.series || [], bands = o.bands || [];
  const isBar = series.some(s => s.type === 'bar');
  const nums = [];
  series.forEach(s => s.vals.forEach(v => { if (v != null && isFinite(v)) nums.push(v); }));
  bands.forEach(b => { b.lo.forEach(v => { if (v != null && isFinite(v)) nums.push(v); }); b.hi.forEach(v => { if (v != null && isFinite(v)) nums.push(v); }); });
  if (!nums.length) { el.innerHTML = '<p class="muted">No data to chart.</p>'; return; }
  let lo = o.min != null ? o.min : Math.min(...nums), hi = o.max != null ? o.max : Math.max(...nums);
  if (o.zero) lo = Math.min(0, lo);
  if (hi - lo < 1e-9) hi = lo + 1;
  const sc = niceScale(lo, hi);
  const x = i => isBar || o.center ? L + (i + 0.5) * (W - L - R) / n : L + i * (W - L - R) / Math.max(n - 1, 1);
  const y = v => T + (sc.hi - v) * (H - T - B) / (sc.hi - sc.lo);
  const fmtAx = o.ax || (v => v);
  let g = '';
  sc.ticks.forEach(t => { g += `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmtAx(t)}</text>`; });
  for (let i = 0; i < n; i++) {
    if (o.xGrid && o.xGrid(i)) g += `<line class="gridline" stroke-dasharray="3 3" x1="${x(i)}" x2="${x(i)}" y1="${T}" y2="${H - B}"/>`;
    const lab = o.xLabel ? o.xLabel(i) : null;
    if (lab) g += `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${lab}</text>`;
  }
  // bands
  bands.forEach(b => {
    let seg = [];
    const flush = () => {
      if (seg.length > 1) {
        const top = seg.map(i => `${x(i).toFixed(1)} ${y(b.hi[i]).toFixed(1)}`).join('L');
        const bot = seg.slice().reverse().map(i => `${x(i).toFixed(1)} ${y(b.lo[i]).toFixed(1)}`).join('L');
        g += `<path d="M${top}L${bot}Z" fill="${b.color}" opacity="${b.opacity == null ? 0.2 : b.opacity}" stroke="none"/>`;
      }
      seg = [];
    };
    for (let i = 0; i < n; i++) { if (b.lo[i] != null && b.hi[i] != null) seg.push(i); else flush(); }
    flush();
  });
  // bars then lines
  const bw = Math.max(2, (W - L - R) / n * 0.62);
  series.filter(s => s.type === 'bar').forEach(s => {
    s.vals.forEach((v, i) => {
      if (v == null) return;
      const y0 = y(Math.max(sc.lo, 0)), y1 = y(v);
      g += `<rect x="${x(i) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.abs(y0 - y1)}" rx="2" fill="${s.color}" opacity="${s.opacity == null ? 0.7 : s.opacity}"/>`;
    });
  });
  series.filter(s => s.type !== 'bar').forEach(s => {
    let d = '', pen = false;
    s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''} opacity="${s.opacity == null ? 1 : s.opacity}"/>`;
  });
  g += `<line class="cur" y1="${T}" y2="${H - B}" stroke="currentColor" stroke-width="1" visibility="hidden"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="axis" role="img" aria-label="${esc(o.aria || 'Chart')}">${g}</svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), cur = svg.querySelector('.cur');
  const move = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const step = (W - L - R) / (isBar || o.center ? n : Math.max(n - 1, 1));
    const i = Math.min(n - 1, Math.max(0, Math.round((px - L) / step - (isBar || o.center ? 0.5 : 0))));
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('visibility', 'visible');
    const html = o.tip ? o.tip(i) : series.map(s => s.vals[i] == null ? '' : `<div><i style="background:${s.color}"></i>${esc(s.name)}: ${o.fmt ? o.fmt(s.vals[i]) : s.vals[i]}</div>`).join('');
    if (!html) { tip.hidden = true; return; }
    tip.innerHTML = html; tip.hidden = false;
    tip.style.left = Math.min(Math.max(x(i) / W * r.width, 80), r.width - 80) + 'px';
    tip.style.top = '6px'; tip.style.transform = 'translate(-50%,0)';
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); });
}

/* percentile of a sorted numeric array (linear interpolation) */
function pctile(sorted, p) {
  if (!sorted.length) return null;
  const k = (sorted.length - 1) * p, f = Math.floor(k), c = Math.min(sorted.length - 1, f + 1);
  return sorted[f] + (sorted[c] - sorted[f]) * (k - f);
}
