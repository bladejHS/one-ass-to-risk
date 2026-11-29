// Small SVG charts that draw themselves (CSS animations; static when Reduce Motion is on).
import { esc, fmtH } from './core.js';

/** Vertical bars. data: [{label, value, sub?}] */
export function bars(data, { unit = 'h', h = 150, color = 'var(--blue)', highlight = -1 } = {}) {
  const max = Math.max(1, ...data.map(d => d.value));
  const W = 320, pad = 6, bw = (W - pad * 2) / data.length;
  const items = data.map((d, i) => {
    const bh = Math.max(d.value ? 4 : 0, (d.value / max) * (h - 38));
    const x = pad + i * bw + bw * 0.18, w = bw * 0.64, y = h - 22 - bh;
    return `<g class="bar ${i === highlight ? 'hi' : ''}" style="--i:${i}">
      <rect x="${x}" y="${h - 22 - (h - 38)}" width="${w}" height="${h - 38}" rx="${Math.min(8, w / 2)}" class="bar-bg"/>
      <rect x="${x}" y="${y}" width="${w}" height="${bh}" rx="${Math.min(8, w / 2)}" class="bar-fg" style="fill:${color};transform-origin:${x + w / 2}px ${h - 22}px"/>
      ${d.value ? `<text x="${x + w / 2}" y="${y - 5}" class="bar-v">${fmtH(d.value)}</text>` : ''}
      <text x="${x + w / 2}" y="${h - 6}" class="bar-l">${esc(d.label)}</text></g>`;
  }).join('');
  return `<svg class="chart bars" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(data.map(d => `${d.label}: ${fmtH(d.value)} ${unit}`).join(', '))}">${items}</svg>`;
}

/** Donut. segs: [{label, value, color}] */
export function donut(segs, { size = 132, stroke = 16, center = '', sub = '' } = {}) {
  const total = segs.reduce((a, s) => a + s.value, 0) || 1;
  const r = (size - stroke) / 2, C = 2 * Math.PI * r; let off = 0;
  const arcs = segs.filter(s => s.value > 0).map((s, i) => {
    const len = (s.value / total) * C; const gap = segs.length > 1 ? Math.min(3, len * 0.2) : 0;
    const a = `<circle class="arc" style="--i:${i};--len:${len - gap};--C:${C}" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${len - gap} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
    off += len; return a;
  }).join('');
  return `<div class="donut-wrap"><svg class="chart donut" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(segs.map(s => `${s.label}: ${s.value}`).join(', '))}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" class="donut-bg" stroke-width="${stroke}"/>${arcs}</svg>
    <div class="donut-c"><b>${esc(center)}</b><span>${esc(sub)}</span></div></div>`;
}
export const legend = segs => `<div class="ch-legend">${segs.filter(s => s.value > 0).map(s => `<span><i style="background:${s.color}"></i>${esc(s.label)} <b>${s.value}</b></span>`).join('')}</div>`;

/** Line with area. pts: [{label, value}] */
export function line(pts, { h = 140, color = 'var(--blue)', fmt = v => v } = {}) {
  if (!pts.length) return '';
  const W = 320, pl = 8, pr = 8, top = 18, bottom = 24;
  const max = Math.max(1, ...pts.map(p => p.value)), min = Math.min(...pts.map(p => p.value)) * 0.85;
  const X = i => pl + (pts.length === 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (pts.length - 1));
  const Y = v => top + (1 - (v - min) / (max - min || 1)) * (h - top - bottom);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
  const area = `${d} L${X(pts.length - 1).toFixed(1)},${h - bottom} L${X(0).toFixed(1)},${h - bottom} Z`;
  return `<svg class="chart line" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(pts.map(p => `${p.label}: ${fmt(p.value)}`).join(', '))}">
    <defs><linearGradient id="lg-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#lg-area)" class="line-area"/>
    <path d="${d}" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" class="line-path" pathLength="1"/>
    ${pts.map((p, i) => `<circle cx="${X(i)}" cy="${Y(p.value)}" r="${i === pts.length - 1 ? 4.5 : 3}" class="line-dot" style="--i:${i};fill:${i === pts.length - 1 ? color : 'var(--surface)'};stroke:${color}"/><text x="${X(i)}" y="${h - 7}" class="bar-l">${esc(p.label)}</text>`).join('')}
  </svg>`;
}

/** Progress ring. */
export function ring(p, { size = 64, stroke = 6, color = 'var(--blue)', label = '' } = {}) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r; const v = Math.max(0, Math.min(1, p));
  return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" class="ring-bg" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" class="ring-fg" style="--C:${C};--off:${C * (1 - v)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>
    <span class="ring-l">${label}</span></div>`;
}
