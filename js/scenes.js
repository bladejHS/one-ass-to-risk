// WorkShift openings, part 2 (2026-12-02): short night-call scenes that take turns with the chase, one per launch.
// Fictional characters only (no real names): the user asked for scenes from calls; real people's names were left out.
// Each scene: playScene(canvas, draw, { onTitle }) → Promise, same title moment and skip as the chase.
import { TAU, ease, easeIO, lights, bubble, officer, car, swat, beam, amadeus, shop, stamp } from './chase.js';
import { S } from './store.js';

// the logo comes only after the scene, on black (2026-12-02: it must not cover the action)
const TITLE = 1e9, END = 10400;
/** The punchline stamp of each scene. */
const STAMPS = { fridge: 'PROCES-VERBAL: SUSPECTUL A FUGIT PRIN CONGELATOR', radiation: 'CAZ REZOLVAT: S-A SCHIMBAT PAROLA LA WI-FI', call: 'INTERVENȚIE FINALIZATĂ: 3 PORȚII DE CIORBĂ', dispatch: 'MISIUNE ÎNDEPLINITĂ: 300 G PARIZER, PÂINEA S-A TERMINAT', pension: 'PENSIONARE AMÂNATĂ: AL 7-LEA AN LA RÂND', spin: 'RAPORT: DIRECȚIA MERGE. ECHIPAJUL NU PREA', doctor: 'DIAGNOSTIC: FASOLE CU CIOLAN', bribe: 'BON FISCAL: ÎN CURS DE EMITERE (2031)', swat: 'AMENDĂ ACHITATĂ: 1 LEU, ÎN 12 RATE', watch: 'CEAS CONFISCAT: ARATĂ ORA EXACTĂ DE DOUĂ ORI PE ZI' };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const fade = (t, a, b, f = 160) => (t < a || t > b ? 0 : Math.min(1, (t - a) / f, (b - t) / f));

/** A flat at night: wall, floor, a window on the city, a warm ceiling lamp. Returns the floor line. */
function room(ctx, W, H, t, opt = {}) {
  const floor = H * .8;
  const wg = ctx.createLinearGradient(0, 0, 0, floor);
  wg.addColorStop(0, '#05070c'); wg.addColorStop(1, opt.wall || '#121826');
  ctx.fillStyle = wg; ctx.fillRect(0, 0, W, floor);
  ctx.fillStyle = '#07080b'; ctx.fillRect(0, floor, W, H - floor);
  ctx.fillStyle = '#1a2030'; ctx.fillRect(0, floor - 6, W, 6);
  // window
  const wx = opt.winX ?? W * .06, wy = H * .36, ww = W * .26, wh = H * .2;
  ctx.fillStyle = '#020409'; ctx.fillRect(wx, wy, ww, wh);
  for (let i = 0; i < 14; i++) { const r = Math.sin(i * 91.7) * .5 + .5, q = Math.sin(i * 37.3) * .5 + .5; ctx.fillStyle = `rgba(255,210,140,${.35 + .3 * q})`; ctx.fillRect(wx + 6 + r * (ww - 14), wy + wh * .45 + q * wh * .45, 3, 4); }
  ctx.fillStyle = 'rgba(230,235,255,.8)'; ctx.beginPath(); ctx.arc(wx + ww * .78, wy + wh * .22, 7, 0, TAU); ctx.fill();
  if (opt.siren) { // a patrol outside: the window flashes
    const lb = lights(t);
    if (lb.red || lb.blue) { ctx.fillStyle = lb.red ? 'rgba(255,40,40,.55)' : 'rgba(40,110,255,.6)'; ctx.fillRect(wx, wy, ww, wh);
      const sp = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 4, wx + ww / 2, wy + wh / 2, W * .8);
      sp.addColorStop(0, lb.red ? 'rgba(255,40,40,.22)' : 'rgba(40,110,255,.25)'); sp.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sp; ctx.fillRect(0, 0, W, H); }
  }
  ctx.strokeStyle = '#2a3142'; ctx.lineWidth = 4; ctx.strokeRect(wx, wy, ww, wh); ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.stroke();
  // lamp
  const lx = opt.lampX ?? W * .6;
  ctx.strokeStyle = '#1b2130'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, H * .3); ctx.stroke();
  ctx.fillStyle = '#ffd89a'; ctx.beginPath(); ctx.arc(lx, H * .31, 6, 0, TAU); ctx.fill();
  const lg = ctx.createRadialGradient(lx, H * .31, 4, lx, H * .5, H * .5);
  lg.addColorStop(0, 'rgba(255,205,140,.22)'); lg.addColorStop(1, 'rgba(255,205,140,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
  return floor;
}

function head(ctx, x, y, r, skin = '#c99a7c') { ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

/** The second officer of the crew: plain standing pose (no flashlight), can jump with fright or wear a foil hat. */
function partner(ctx, x, y, h, o = {}) {
  ctx.save(); ctx.translate(0, -(o.jump || 0));
  officer(ctx, x, y, h, o.walk || 0, x, y, false);
  if (o.foil) { const fg = ctx.createLinearGradient(x - h * .1, 0, x + h * .1, 0); fg.addColorStop(0, '#8d95a3'); fg.addColorStop(.5, '#f4f7fb'); fg.addColorStop(1, '#7d8593');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(x - h * .1, y - h * .98); ctx.lineTo(x + h * .02, y - h * 1.2); ctx.lineTo(x + h * .13, y - h * .98); ctx.closePath(); ctx.fill(); }
  if (o.hatOff) { ctx.fillStyle = '#03050a'; ctx.beginPath(); ctx.ellipse(x + h * .02, y - h * 1.08 - o.hatOff, h * .1, h * .03, .3, 0, TAU); ctx.fill(); }
  ctx.restore();
}

/* ───────── scene 1: the priest and the haunted fridge ───────── */
function priest(ctx, x, y, h, t) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = '#07080b'; ctx.beginPath(); ctx.moveTo(x - h * .12, y - h * .78); ctx.lineTo(x + h * .12, y - h * .78); ctx.lineTo(x + h * .2, y); ctx.lineTo(x - h * .2, y); ctx.closePath(); ctx.fill(); // cassock
  ctx.strokeStyle = 'rgba(232,185,79,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - h * .72); ctx.lineTo(x, y - h * .5); ctx.moveTo(x - h * .04, y - h * .65); ctx.lineTo(x + h * .04, y - h * .65); ctx.stroke(); // cross on the chest
  head(ctx, x, y - h * .86, h * .07);
  ctx.fillStyle = '#9a9aa0'; ctx.beginPath(); ctx.ellipse(x + h * .01, y - h * .79, h * .07, h * .09, 0, 0, TAU); ctx.fill(); // beard
  ctx.fillStyle = '#07080b'; ctx.fillRect(x - h * .075, y - h * .99, h * .15, h * .09); // kamilavka
  // arm with the censer, swinging towards the fridge
  const a = Math.sin(t / 260) * .5;
  const hx = x + h * .16, hy = y - h * .6;
  ctx.strokeStyle = '#07080b'; ctx.lineWidth = h * .055; ctx.beginPath(); ctx.moveTo(x + h * .05, y - h * .72); ctx.lineTo(hx, hy); ctx.stroke();
  const cx = hx + Math.sin(a) * h * .3, cy = hy + Math.cos(a) * h * .3;
  ctx.strokeStyle = 'rgba(232,185,79,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(cx, cy); ctx.stroke();
  ctx.fillStyle = '#E8B94F'; ctx.beginPath(); ctx.arc(cx, cy, h * .035, 0, TAU); ctx.fill();
  ctx.restore();
  return [cx, cy];
}
function fridge(ctx, x, y, w, h, shake, open, t) {
  ctx.save(); ctx.translate(shake ? Math.sin(t / 25) * shake : 0, 0);
  const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#d7dce6'); g.addColorStop(1, '#9aa3b4');
  if (open > 0) { // green glow from inside
    const gg = ctx.createRadialGradient(x + w / 2, y - h * .45, 4, x + w / 2, y - h * .45, w * 1.6);
    gg.addColorStop(0, `rgba(120,255,170,${.45 * open})`); gg.addColorStop(1, 'rgba(120,255,170,0)'); ctx.fillStyle = gg; ctx.fillRect(x - w, y - h * 1.3, w * 3, h * 1.5);
    ctx.fillStyle = '#0b2a1a'; ctx.fillRect(x, y - h * .68, w, h * .66);
  }
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y - h, w, h * .3, 6); ctx.fill(); // freezer
  const dw = w * (1 - .75 * open);
  ctx.beginPath(); ctx.roundRect(x, y - h * .68, dw, h * .66, 6); ctx.fill(); // fridge door (opening towards us)
  ctx.fillStyle = '#5c6478'; ctx.fillRect(x + w * .08, y - h * .93, 4, h * .14); ctx.fillRect(x + dw - w * .12, y - h * .6, 4, h * .2);
  // green light leaking at the seam
  if (shake) { ctx.fillStyle = 'rgba(130,255,170,.8)'; ctx.fillRect(x + dw - 2, y - h * .68, 2, h * .66); }
  ctx.restore();
}
function ghost(ctx, x, y, s, t, a) {
  ctx.save(); ctx.globalAlpha = a;
  const gl = ctx.createRadialGradient(x, y, 2, x, y, s * 1.4); gl.addColorStop(0, 'rgba(170,255,200,.45)'); gl.addColorStop(1, 'rgba(170,255,200,0)');
  ctx.fillStyle = gl; ctx.fillRect(x - s * 1.4, y - s * 1.4, s * 2.8, s * 2.8);
  ctx.fillStyle = 'rgba(235,255,240,.95)'; ctx.beginPath(); ctx.moveTo(x - s * .5, y + s * .6); ctx.lineTo(x - s * .5, y - s * .1); ctx.arc(x, y - s * .1, s * .5, Math.PI, 0);
  ctx.lineTo(x + s * .5, y + s * .6);
  for (let i = 0; i < 4; i++) { const px = x + s * .5 - (i + .5) * s * .25; ctx.quadraticCurveTo(px + s * .06, y + s * (.45 + .15 * Math.sin(t / 120 + i)), px - s * .125, y + s * .6); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0a0f0c'; ctx.beginPath(); ctx.ellipse(x - s * .17, y - s * .15, s * .07, s * .11, 0, 0, TAU); ctx.ellipse(x + s * .17, y - s * .15, s * .07, s * .11, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x, y + s * .12, s * .1, s * .13, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
function sceneFridge(ctx, t, W, H, sz) {
  const floor = room(ctx, W, H, t, { wall: '#141a24', winX: W * .04, lampX: W * .5 });
  const h = Math.min(H * .3, W * .64);
  const fw = h * .45, fx = W * .62, fh = h * 1.02;
  const open = ease((t - 3000) / 400) * (1 - ease((t - 4300) / 400));
  fridge(ctx, fx, floor, fw, fh, t > 2000 && t < 3000 ? 3 : 0, open, t);
  // smoke from the censer
  const [cx, cy] = priest(ctx, W * .3, floor, h, t);
  for (let i = 0; i < 6; i++) { const q = ((t / 1400) + i / 6) % 1; ctx.fillStyle = `rgba(200,205,215,${.25 * (1 - q)})`; ctx.beginPath(); ctx.arc(cx + Math.sin(q * 6 + i) * 10, cy - q * h * .5, 4 + q * 14, 0, TAU); ctx.fill(); }
  officer(ctx, W * .9, floor, h * .92, 0, fx + fw * .5, floor - fh * .5, t > 2000);
  const jump = t > 3250 && t < 3750 ? Math.sin((t - 3250) / 500 * Math.PI) * h * .25 : 0;
  partner(ctx, W * .08, floor, h * .9, { jump, hatOff: t > 3250 && t < 4200 ? Math.min(h * .4, (t - 3250) / 2) : 0 });
  bubble(ctx, 'Mamăăă!', W * .12, floor - h * 1.05 - jump, W * .08, floor - h * .95 - jump, fade(t, 3300, 4100), sz);
  // the ghost: peeks out, then flies off through the ceiling
  if (t > 3100) {
    const fly = ease((t - 5400) / 700);
    const gx = fx + fw * .5 + fly * W * .2, gy = floor - fh * .45 - (t - 3100) / 900 * h * .15 - fly * H * .5;
    ghost(ctx, gx, gy, h * .28, t, clamp((t - 3100) / 250) * (1 - fly * .6));
    const ga = fade(t, 3250, 3900);
    if (ga) { bubble(ctx, 'Buuu!', gx + h * .2, gy - h * .25, gx + h * .05, gy - h * .12, ga, sz);
      ctx.save(); ctx.globalAlpha = ga; ctx.font = `800 ${sz * .7}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#9CFFC0'; ctx.fillText('Poltergeist', gx, gy + h * .36); ctx.restore(); }
  }
  bubble(ctx, 'Doamne, alungă duhul din frigider!', W * .32, floor - h * 1.12, W * .3, floor - h * .98, fade(t, 400, 1700), sz);
  bubble(ctx, 'OCUPAT!', fx + fw * .5, floor - fh * 1.08, fx + fw * .5, floor - fh * .9, fade(t, 1800, 2800), sz * 1.2);
  { const gy = floor - fh * .45 - h * .15; bubble(ctx, 'Și închideți ușa, că se strică salamul!', W * .55, gy - h * .45, fx + fw * .6, gy - h * .25, fade(t, 4000, 5300), sz); }
  bubble(ctx, 'Pe dumneavoastră v-am sfințit din greșeală. E gratis.', W * .45, floor - h * 1.2, W * .3, floor - h * .98, fade(t, 5500, 6700), sz);
  bubble(ctx, 'Trecem: „duh fără acte, a refuzat legitimarea”.', W * .6, floor - h * 1.25, W * .88, floor - h * 1.02, fade(t, 6800, 8800), sz);
}

/* ───────── scene 2: "the neighbour irradiates me" ───────── */
function lady(ctx, x, y, h, t) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = '#6b3d55'; ctx.beginPath(); ctx.moveTo(x - h * .1, y - h * .78); ctx.lineTo(x + h * .1, y - h * .78); ctx.lineTo(x + h * .17, y - h * .12); ctx.lineTo(x - h * .17, y - h * .12); ctx.closePath(); ctx.fill(); // dress
  ctx.strokeStyle = '#3a2a33'; ctx.lineWidth = h * .06; ctx.beginPath(); ctx.moveTo(x - h * .05, y - h * .14); ctx.lineTo(x - h * .05, y); ctx.moveTo(x + h * .05, y - h * .14); ctx.lineTo(x + h * .05, y); ctx.stroke();
  // arm pointing at the wall, shaking with indignation
  ctx.strokeStyle = '#6b3d55'; ctx.lineWidth = h * .055; ctx.beginPath(); ctx.moveTo(x - h * .04, y - h * .72); ctx.lineTo(x - h * .3, y - h * .78 + Math.sin(t / 60) * h * .02); ctx.stroke();
  head(ctx, x, y - h * .86, h * .075);
  ctx.fillStyle = '#c9c9cf'; ctx.beginPath(); ctx.arc(x + h * .02, y - h * .9, h * .07, Math.PI * .9, Math.PI * 2.1); ctx.fill(); // grey hair
  // tinfoil hat, glinting
  const fg = ctx.createLinearGradient(x - h * .08, 0, x + h * .08, 0); fg.addColorStop(0, '#8d95a3'); fg.addColorStop(.5, '#f4f7fb'); fg.addColorStop(1, '#7d8593');
  ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(x - h * .09, y - h * .93); ctx.lineTo(x + h * .02, y - h * 1.13); ctx.lineTo(x + h * .1, y - h * .93); ctx.closePath(); ctx.fill();
  if ((t % 1300) < 120) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + h * .02, y - h * 1.13, 3, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function sceneRadiation(ctx, t, W, H, sz) {
  const floor = room(ctx, W, H, t, { wall: '#16141f', winX: W * .68, lampX: W * .78 });
  const h = Math.min(H * .3, W * .64);
  // the wall between the two flats, with the neighbour's "device" behind it
  const wx = W * .3;
  ctx.fillStyle = '#0b0d13'; ctx.fillRect(0, H * .3, wx, floor - H * .3);
  ctx.fillStyle = '#2a2f3f'; ctx.fillRect(wx, H * .3, 10, floor - H * .3);
  const dx = wx * .45, dy = floor - h * .35;
  ctx.fillStyle = '#1d2230'; ctx.fillRect(dx - h * .12, dy, h * .24, h * .13); // the box
  ctx.strokeStyle = '#1d2230'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(dx - h * .06, dy); ctx.lineTo(dx - h * .1, dy - h * .14); ctx.moveTo(dx + h * .06, dy); ctx.lineTo(dx + h * .1, dy - h * .14); ctx.stroke();
  for (let i = 0; i < 4; i++) { ctx.fillStyle = (t / 200 + i) % 4 < 1 ? '#3ee07a' : '#164a2a'; ctx.fillRect(dx - h * .09 + i * h * .05, dy + h * .05, 4, 4); }
  ctx.fillStyle = '#e1e6ef'; ctx.font = `700 ${Math.max(9, sz * .55)}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.fillText(t > 7000 ? 'Wi-Fi: VECINA_NU_INTRA' : t > 3600 ? 'Router Wi-Fi' : '???', dx, dy + h * .25);
  // waves through the wall
  for (let i = 0; i < 4; i++) { const q = ((t / 900) + i / 4) % 1; ctx.strokeStyle = `rgba(120,200,255,${.6 * (1 - q)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dx, dy, h * (.1 + q * 1.2), -.5, .5); ctx.stroke(); }
  lady(ctx, W * .55, floor, h, t);
  officer(ctx, W * .86, floor, h * .92, 0, dx, dy, t > 2600);
  { const k = ease((t - 5000) / 700); if (k > 0) partner(ctx, W * 1.12 - W * .16 * k, floor, h * .9, { walk: k < 1 ? t / 90 : 0, foil: true });
    bubble(ctx, 'Eu zic să nu riscăm.', W * .8, floor - h * 1.32, W * .95, floor - h * 1.05, fade(t, 5800, 6900), sz); }
  bubble(ctx, 'Mă iradiază vecinul cu aparatul!', W * .52, floor - h * 1.25, W * .55, floor - h * 1.12, fade(t, 400, 1800), sz);
  bubble(ctx, 'Am pus staniol și pe pisică. Acum prinde Antena 3.', W * .52, floor - h * 1.25, W * .55, floor - h * 1.12, fade(t, 1900, 3300), sz);
  bubble(ctx, 'Doamnă, e routerul de internet.', W * .62, floor - h * 1.12, W * .86, floor - h * .98, fade(t, 3400, 4500), sz);
  bubble(ctx, 'Atunci de ce-mi bâzâie plombele?!', W * .5, floor - h * 1.3, W * .55, floor - h * 1.12, fade(t, 4600, 5700), sz);
  bubble(ctx, '(prin perete) Doamnă, dacă vă deranjează, vă dau parola!', W * .3, floor - h * 1.3, W * .15, floor - h * .7, fade(t, 7000, 8800), sz);
}

/* ───────── scene 3: the fight with mum and the call to 112 ───────── */
function son(ctx, x, y, h, t, calling) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = '#1e2433'; ctx.lineWidth = h * .08; ctx.beginPath(); ctx.moveTo(x - h * .05, y - h * .45); ctx.lineTo(x - h * .06, y); ctx.moveTo(x + h * .05, y - h * .45); ctx.lineTo(x + h * .07, y); ctx.stroke(); // jeans
  ctx.fillStyle = '#b3261e'; ctx.beginPath(); ctx.roundRect(x - h * .13, y - h * .8, h * .26, h * .4, h * .06); ctx.fill(); // hoodie
  head(ctx, x, y - h * .87, h * .075);
  ctx.fillStyle = '#1b130e'; ctx.beginPath(); ctx.arc(x, y - h * .9, h * .075, Math.PI, 0); ctx.fill(); // hair
  ctx.strokeStyle = '#b3261e'; ctx.lineWidth = h * .055;
  if (calling) {
    ctx.beginPath(); ctx.moveTo(x + h * .1, y - h * .74); ctx.lineTo(x + h * .1, y - h * .87); ctx.stroke();
    ctx.fillStyle = '#9fd1ff'; ctx.fillRect(x + h * .07, y - h * .95, h * .05, h * .09); // phone at the ear
    const g = ctx.createRadialGradient(x + h * .1, y - h * .9, 1, x + h * .1, y - h * .9, h * .25); g.addColorStop(0, 'rgba(150,200,255,.4)'); g.addColorStop(1, 'rgba(150,200,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - h * .2, y - h * 1.2, h * .6, h * .6);
  } else { ctx.beginPath(); ctx.moveTo(x - h * .1, y - h * .74); ctx.lineTo(x - h * .26, y - h * .9 + Math.sin(t / 70) * h * .04); ctx.stroke(); } // waving an arm
  ctx.restore();
}
function mum(ctx, x, y, h, t) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = '#3f5a7a'; ctx.beginPath(); ctx.moveTo(x - h * .1, y - h * .75); ctx.lineTo(x + h * .1, y - h * .75); ctx.lineTo(x + h * .16, y - h * .1); ctx.lineTo(x - h * .16, y - h * .1); ctx.closePath(); ctx.fill(); // dress
  ctx.fillStyle = '#e9e4da'; ctx.fillRect(x - h * .08, y - h * .55, h * .16, h * .42); // apron
  ctx.strokeStyle = '#2b2b2f'; ctx.lineWidth = h * .055; ctx.beginPath(); ctx.moveTo(x - h * .05, y - h * .12); ctx.lineTo(x - h * .05, y); ctx.moveTo(x + h * .05, y - h * .12); ctx.lineTo(x + h * .05, y); ctx.stroke();
  // wooden spoon, wagging
  ctx.strokeStyle = '#3f5a7a'; ctx.beginPath(); ctx.moveTo(x + h * .06, y - h * .7); ctx.lineTo(x + h * .24, y - h * .8); ctx.stroke();
  const a = Math.sin(t / 90) * .4; ctx.strokeStyle = '#b08850'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + h * .24, y - h * .8); ctx.lineTo(x + h * .24 + Math.sin(a) * h * .2, y - h * .8 - Math.cos(a) * h * .2); ctx.stroke();
  head(ctx, x, y - h * .83, h * .075);
  ctx.fillStyle = '#6d6a66'; ctx.beginPath(); ctx.arc(x - h * .01, y - h * .87, h * .075, Math.PI * .95, Math.PI * 2.05); ctx.fill(); ctx.beginPath(); ctx.arc(x - h * .06, y - h * .93, h * .035, 0, TAU); ctx.fill(); // bun
  ctx.restore();
}
function sceneCall(ctx, t, W, H, sz) {
  const floor = room(ctx, W, H, t, { wall: '#1a1722', winX: W * .37, lampX: W * .5, siren: t > 5200 });
  const h = Math.min(H * .3, W * .64);
  const calling = t > 2650 && t < 5700;
  son(ctx, W * .24, floor, h, t, calling);
  mum(ctx, W * .62, floor, h * .94, t);
  tag(ctx, castName('son'), W * .24, floor - h * 1.0, sz);
  tag(ctx, castName('mum'), W * .62, floor - h * .98, sz, '#F9A8D4');
  // the shouting: jagged red signs between them, while they argue
  if (t < 2650 || (t > 7600 && t < 8300)) for (let i = 0; i < 6; i++) { const q = ((t / 380) + i / 6) % 1; ctx.fillStyle = `rgba(255,80,80,${.75 * (1 - q)})`; ctx.font = `900 ${sz * 1.1}px sans-serif`; ctx.fillText(['!', '#', '?!', '@', '!!', '%'][i], W * (.36 + .16 * Math.sin(i * 2.3)), floor - h * (.85 + q * .35)); }
  // the call
  if (calling) {
    const a = fade(t, 2650, 5700);
    ctx.save(); ctx.globalAlpha = a; const bx = W * .24 + h * .16, by = floor - h * 1.0;
    ctx.fillStyle = '#0B1B33'; ctx.beginPath(); ctx.roundRect(bx, by, 80, 36, 12); ctx.fill(); ctx.strokeStyle = '#4D94FF'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${20}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('112', bx + 40, by + 19); ctx.restore();
  }
  const top = floor - h * 1.32;
  bubble(ctx, 'Lasă-mă în pace, am 34 de ani!', W * .3, top, W * .24, floor - h * 1.12, fade(t, 300, 1400), sz);
  bubble(ctx, 'Și ce? Tot nu ți-ai făcut patul!', W * .6, top, W * .62, floor - h * 1.1, fade(t, 1500, 2600), sz);
  bubble(ctx, 'Alo, 112? Mă ceartă mama!', W * .35, top, W * .24, floor - h * 1.12, fade(t, 2700, 3700), sz);
  bubble(ctx, '(din telefon) Câți ani aveți, domnule?', W * .5, top, W * .24 + h * .3, floor - h * 1.0, fade(t, 3800, 4600), sz);
  bubble(ctx, '34. Dar ea are 61 și e mai puternică!', W * .35, top, W * .24, floor - h * 1.12, fade(t, 4700, 5600), sz);
  bubble(ctx, 'Și să le spui că n-ai mâncat nici ciorba!', W * .6, top, W * .62, floor - h * 1.1, fade(t, 5700, 6600), sz);
  { const k = ease((t - 5800) / 900);
    if (k > 0) { officer(ctx, W * 1.18 - W * .24 * k, floor, h * .92, k < 1 ? t / 90 : 0, 0, 0, false); partner(ctx, W * 1.38 - W * .27 * k, floor, h * .9, { walk: k < 1 ? t / 85 : 0 }); }
    bubble(ctx, 'Am venit. Cine-i agresorul?', W * .7, top, W * .94, floor - h * 1.0, fade(t, 6700, 7500), sz);
    // both point at each other at the same moment
    if (t > 7600 && t < 8300) { const a = fade(t, 7600, 8300);
      bubble(ctx, 'EA!', W * .2, floor - h * 1.15, W * .24, floor - h * 1.0, a, sz * 1.3);
      bubble(ctx, 'EL!', W * .66, floor - h * 1.15, W * .62, floor - h * .98, a, sz * 1.3); }
    bubble(ctx, 'Bun. Amândoi la masă. Noi luăm câte o ciorbă și închidem dosarul.', W * .55, top, W * .94, floor - h * 1.0, fade(t, 8400, 10200), sz); }
}

/* ───────── scene 4: dispatcher Mitică and the bologna ───────── */
function dispatcher(ctx, x, y, h, t, talking) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = '#9cc3e8'; ctx.beginPath(); ctx.roundRect(x - h * .16, y - h * .62, h * .32, h * .36, h * .06); ctx.fill(); // shirt
  ctx.fillStyle = '#1b2b4a'; ctx.fillRect(x - h * .015, y - h * .6, h * .03, h * .2); // tie
  head(ctx, x, y - h * .72, h * .1);
  ctx.fillStyle = '#5a4a3c'; ctx.beginPath(); ctx.arc(x, y - h * .75, h * .1, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); // hair
  ctx.fillStyle = '#4a3a2c'; ctx.beginPath(); ctx.ellipse(x + h * .02, y - h * .665, h * .05, h * .015, 0, 0, TAU); ctx.fill(); // moustache
  // glasses
  ctx.strokeStyle = '#111'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(x - h * .035, y - h * .73, h * .03, 0, TAU); ctx.arc(x + h * .045, y - h * .73, h * .03, 0, TAU); ctx.moveTo(x - h * .005, y - h * .73); ctx.lineTo(x + h * .015, y - h * .73); ctx.stroke();
  ctx.fillStyle = 'rgba(160,210,255,.35)'; ctx.beginPath(); ctx.arc(x - h * .035, y - h * .73, h * .028, 0, TAU); ctx.arc(x + h * .045, y - h * .73, h * .028, 0, TAU); ctx.fill();
  // headset + mic
  ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - h * .74, h * .11, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + h * .1, y - h * .72); ctx.quadraticCurveTo(x + h * .1, y - h * .64, x + h * .04, y - h * .64); ctx.stroke();
  // arm on the radio button, pressing while he talks
  ctx.strokeStyle = '#9cc3e8'; ctx.lineWidth = h * .06; ctx.beginPath(); ctx.moveTo(x + h * .12, y - h * .55); ctx.lineTo(x + h * .26, y - h * .4 + (talking ? Math.sin(t / 80) * 2 : 0)); ctx.stroke();
  ctx.restore();
}
function sceneDispatch(ctx, t, W, H, sz) {
  const floor = room(ctx, W, H, t, { wall: '#0f1520', winX: W * .7, lampX: W * .35 });
  const h = Math.min(H * .3, W * .64);
  // desk with two monitors showing the city map
  const dy = floor - h * .38;
  for (const [mx, i] of [[W * .08, 0], [W * .38, 1]]) {
    const mw = W * .27, mh = h * .3, my = dy - mh - h * .05;
    ctx.fillStyle = '#05080f'; ctx.fillRect(mx, my, mw, mh); ctx.strokeStyle = '#2a3346'; ctx.lineWidth = 3; ctx.strokeRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(77,148,255,.35)'; ctx.lineWidth = 1;
    for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(mx, my + mh * k / 5); ctx.lineTo(mx + mw, my + mh * (k / 5 + .08 * Math.sin(k + i))); ctx.stroke(); ctx.beginPath(); ctx.moveTo(mx + mw * k / 5, my); ctx.lineTo(mx + mw * (k / 5 - .05), my + mh); ctx.stroke(); }
    for (let k = 0; k < 3; k++) { if ((t / 300 + k + i) % 3 < 1.5) { ctx.fillStyle = k ? '#4D94FF' : '#ff4d4d'; ctx.beginPath(); ctx.arc(mx + mw * (.25 + .25 * k), my + mh * (.3 + .2 * ((k + i) % 2)), 3, 0, TAU); ctx.fill(); } }
    const glow = ctx.createRadialGradient(mx + mw / 2, my + mh / 2, 4, mx + mw / 2, my + mh / 2, mw); glow.addColorStop(0, 'rgba(77,148,255,.12)'); glow.addColorStop(1, 'rgba(77,148,255,0)'); ctx.fillStyle = glow; ctx.fillRect(mx - mw / 2, my - mh, mw * 2, mh * 3);
  }
  const talk = fade(t, 400, 1500) || fade(t, 2700, 4000) || fade(t, 5300, 6400) || fade(t, 7300, 8800);
  dispatcher(ctx, W * .3, dy + h * .02, h, t, talk > 0);
  ctx.fillStyle = '#1a1f2b'; ctx.fillRect(0, dy, W * .7, h * .06); ctx.fillStyle = '#10141d'; ctx.fillRect(W * .04, dy + h * .06, W * .62, floor - dy - h * .06); // desk
  ctx.fillStyle = '#e8e2d0'; ctx.fillRect(W * .52, dy - h * .1, h * .07, h * .1); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(W * .52, dy - h * .1, h * .07, h * .015); // mug of coffee
  ctx.fillStyle = '#c33'; ctx.beginPath(); ctx.arc(W * .3 + h * .26, dy - h * .02, h * .03, 0, TAU); ctx.fill(); // radio button
  // name tag
  ctx.save(); ctx.font = `800 ${Math.max(11, sz * .72)}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; const tw = ctx.measureText('Dispecer Mitică').width + 14;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.roundRect(W * .3 - tw / 2, dy - h * .93, tw, sz * 1.2, 9); ctx.fill();
  ctx.fillStyle = '#E8B94F'; ctx.textBaseline = 'middle'; ctx.fillText('Dispecer Mitică', W * .3, dy - h * .93 + sz * .6 + 1); ctx.restore();
  // the crew on the radio: an inset with the patrol car, lights on
  const k = ease((t - 1400) / 500);
  if (k > 0) {
    const iw = W * .5, ih = h * .42, ix = W - iw - 10 + (1 - k) * (iw + 20), iy = floor - ih - h * .05;
    ctx.save(); ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, 12); ctx.clip();
    ctx.fillStyle = '#02040a'; ctx.fillRect(ix, iy, iw, ih);
    const go = ease((t - 7600) / 900), L = iw * .62;
    const lb = lights(t);
    if (lb.red || lb.blue) { ctx.fillStyle = lb.red ? 'rgba(255,40,40,.18)' : 'rgba(40,110,255,.2)'; ctx.fillRect(ix, iy, iw, ih); }
    ctx.fillStyle = 'rgba(220,228,240,.4)'; for (let x = ix - ((t * go) % 60); x < ix + iw; x += 60) ctx.fillRect(x, iy + ih * .9, 30, 2);
    car(ctx, ix + iw * .18 + go * iw, iy + ih * .86, L, { police: true, lb, wheel: t / 60 * go, blur: go > .3 });
    ctx.restore();
    ctx.strokeStyle = 'rgba(77,148,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(ix, iy, iw, ih, 12); ctx.stroke();
    ctx.fillStyle = 'rgba(77,148,255,.9)'; ctx.font = `800 ${Math.max(10, sz * .62)}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'left'; ctx.fillText('● Echipajul 3 · stație', ix + 10, iy + 16);
    bubble(ctx, 'Recepționat! Unde mergem?', ix + iw * .5, iy - 8, ix + iw * .5, iy + 4, fade(t, 1700, 2650), sz);
    bubble(ctx, 'Cu girofarul?', ix + iw * .5, iy - 8, ix + iw * .5, iy + 4, fade(t, 4100, 5200), sz);
    bubble(ctx, 'Muștar dulce sau iute?', ix + iw * .5, iy - 8, ix + iw * .5, iy + 4, fade(t, 6500, 7200), sz);
  }
  bubble(ctx, 'Echipajul 3, prioritate maximă!', W * .38, dy - h * .98, W * .33, dy - h * .82, fade(t, 400, 1500), sz);
  bubble(ctx, 'La magazin. 300 de grame de parizer și o pâine.', W * .4, dy - h * .98, W * .33, dy - h * .82, fade(t, 2750, 4000), sz);
  bubble(ctx, 'Cu girofarul! Și luați și muștar!', W * .4, dy - h * .98, W * .33, dy - h * .82, fade(t, 5300, 6400), sz);
  bubble(ctx, 'Iute! Că e urgență!', W * .4, dy - h * .98, W * .33, dy - h * .82, fade(t, 7300, 8800), sz);
}

/* ───────── shared bits for the street scenes ───────── */
/** Character names come from Setări (on the phone only); the published app has only role labels. */
export const CAST = { pension: 'Agent-șef principal', spin: 'Agentul de la volan', doctor: 'Agentul de serviciu', swat: '', son: 'Fiul, 34 de ani', mum: 'Mama' };
const castName = k => { try { const v = (S.settings?.cast?.[k] || '').trim(); if (v) return v; if (k === 'swat') return S.profile?.nume ? `Agent ${S.profile.nume}` : 'Agentul mascat'; } catch { /* */ } return CAST[k] || ''; };
function tag(ctx, text, x, y, sz, col = '#E8B94F') {
  ctx.save(); ctx.font = `800 ${Math.max(11, sz * .72)}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 14, h = sz * 1.2, bx = Math.max(6, Math.min(x - w / 2, ctx.canvas.clientWidth - w - 6));
  ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.beginPath(); ctx.roundRect(bx, y - h, w, h, 9); ctx.fill();
  ctx.fillStyle = col; ctx.fillText(text, bx + w / 2, y - h / 2 + 1); ctx.restore();
}
/** Night street from the side: black sky, a dark skyline, pavement and road. Returns the road line for cars. */
function street(ctx, W, H) {
  const ground = H * .66;
  const sky = ctx.createLinearGradient(0, 0, 0, ground); sky.addColorStop(0, '#000'); sky.addColorStop(1, '#050b18');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, ground);
  for (let i = 0; i < 9; i++) { const bx = i * W / 8 - 10, bh = H * (.08 + .1 * (Math.sin(i * 7.1) * .5 + .5)); ctx.fillStyle = '#080c15'; ctx.fillRect(bx, ground - bh, W / 8 - 4, bh);
    for (let k = 0; k < 4; k++) if (Math.sin(i * 13 + k * 5) > .2) { ctx.fillStyle = 'rgba(255,200,130,.4)'; ctx.fillRect(bx + 6 + (k % 2) * 14, ground - bh + 10 + Math.floor(k / 2) * 16, 5, 7); } }
  ctx.fillStyle = '#0c1018'; ctx.fillRect(0, ground - 6, W, 8);
  const rg = ctx.createLinearGradient(0, ground, 0, H); rg.addColorStop(0, '#0d1017'); rg.addColorStop(1, '#030407'); ctx.fillStyle = rg; ctx.fillRect(0, ground + 2, W, H - ground);
  ctx.fillStyle = 'rgba(220,228,240,.45)'; for (let x = 0; x < W; x += 120) ctx.fillRect(x, ground + (H - ground) * .42, 60, 3);
  return ground;
}
function sirenGlow(ctx, x, y, L, t) {
  const lb = lights(t); if (!lb.red && !lb.blue) return lb;
  const gg = ctx.createRadialGradient(x, y, 1, x, y, L * .9); const c = lb.red ? '255,60,60' : '70,140,255';
  gg.addColorStop(0, `rgba(${c},.85)`); gg.addColorStop(.12, `rgba(${c},.35)`); gg.addColorStop(1, `rgba(${c},0)`);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gg; ctx.fillRect(x - L, y - L, L * 2, L * 2); ctx.restore();
  return lb;
}
const SZ = (W) => Math.max(14, Math.min(20, W * .042));

/* ───────── scene: retiring "next month", at the petrol station ───────── */
function scenePension(ctx, t, W, H, sz) {
  const g = street(ctx, W, H); const L = Math.min(W * .42, 330, H * .5), cy = g + (H - g) * .3;
  // the station: canopy with its sign, a pump, light pouring down
  const cx0 = W * .02, cw = W * .96, ch = H * .05, top = g - H * .27;
  const lg = ctx.createLinearGradient(0, top, 0, g + 40); lg.addColorStop(0, 'rgba(255,255,255,.28)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = lg; ctx.fillRect(cx0, top, cw, g - top + 40);
  ctx.fillStyle = '#e9edf3'; ctx.fillRect(cx0, top, cw, ch); ctx.fillStyle = '#d32f2f'; ctx.fillRect(cx0, top + ch, cw, 4);
  ctx.save(); ctx.fillStyle = '#0B1B33'; ctx.font = `900 ${ch * .62}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('PETROM', W / 2, top + ch / 2 + 1); ctx.restore();
  ctx.fillStyle = '#1a2030'; ctx.fillRect(W * .12, top + ch, 8, g - top - ch); ctx.fillRect(W * .86, top + ch, 8, g - top - ch);
  ctx.fillStyle = '#c62828'; ctx.fillRect(W * .7, g - H * .1, W * .08, H * .1); ctx.fillStyle = '#111'; ctx.fillRect(W * .715, g - H * .085, W * .05, H * .03);
  // the patrol car parked, lights idle-flashing; the old hand leans on it with a coffee
  const px = W * .02; car(ctx, px, cy, L, { police: true, lb: lights(t), wheel: 0 }); sirenGlow(ctx, px + L * .47, cy - L * .415, L, t);
  const h = L * .75, ox = px + L * 1.12;
  officer(ctx, ox, cy, h, 0, ox, cy, false);
  ctx.fillStyle = '#ddd'; ctx.fillRect(ox + h * .14, cy - h * .6, h * .07, h * .09); // the coffee
  ctx.fillStyle = '#9a9aa0'; ctx.fillRect(ox - h * .02, cy - h * .84, h * .1, h * .02); // grey moustache
  partner(ctx, ox + h * .55, cy, h * .95);
  tag(ctx, castName('pension'), ox, cy - h * 1.12, sz);
  bubble(ctx, 'Nepoate, luna viitoare ies la pensie.', ox, cy - h * 1.28, ox + h * .05, cy - h * 1.15, fade(t, 500, 2700), sz);
  bubble(ctx, 'Asta ziceai și anul trecut.', ox + h * .6, cy - h * 1.28, ox + h * .58, cy - h * 1.08, fade(t, 2900, 4300), sz);
  bubble(ctx, 'Anul trecut era altă „lună viitoare”.', ox, cy - h * 1.28, ox + h * .05, cy - h * 1.15, fade(t, 4400, 5600), sz);
  bubble(ctx, 'Și asta când vine?', ox + h * .6, cy - h * 1.28, ox + h * .58, cy - h * 1.08, fade(t, 5700, 6700), sz);
  bubble(ctx, 'Când se ieftinește cafeaua la Petrom.', ox, cy - h * 1.28, ox + h * .05, cy - h * 1.15, fade(t, 6800, 8800), sz);
}

/* ───────── scene: spinning the patrol car (seen from above) ───────── */
function carTop(ctx, x, y, s, a, lb) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.roundRect(-s * .52, -s * .25, s * 1.04, s * .5, s * .12); ctx.fill();
  ctx.fillStyle = '#eef2f8'; ctx.beginPath(); ctx.roundRect(-s * .5, -s * .23, s, s * .46, s * .12); ctx.fill();
  ctx.fillStyle = '#1264E8'; ctx.fillRect(-s * .5, -s * .23, s, s * .05); ctx.fillRect(-s * .5, s * .18, s, s * .05);
  ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.roundRect(-s * .18, -s * .19, s * .44, s * .38, s * .06); ctx.fill(); // glass
  ctx.fillStyle = '#e9edf3'; ctx.fillRect(-s * .1, -s * .17, s * .26, s * .34); // roof
  ctx.fillStyle = lb.red ? '#ff3b3b' : '#5a1414'; ctx.fillRect(-s * .02, -s * .15, s * .08, s * .14);
  ctx.fillStyle = lb.blue ? '#3d8bff' : '#102a5c'; ctx.fillRect(-s * .02, s * .01, s * .08, s * .14);
  ctx.fillStyle = '#fff6d8'; ctx.fillRect(s * .47, -s * .18, s * .03, s * .08); ctx.fillRect(s * .47, s * .1, s * .03, s * .08);
  ctx.restore();
}
function sceneSpin(ctx, t, W, H, sz) {
  // an empty car park at night, from above
  ctx.fillStyle = '#07090d'; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(230,236,245,.25)'; ctx.lineWidth = 3;
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(i * W / 6, H * .3); ctx.lineTo(i * W / 6, H * .38); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i * W / 6, H * .86); ctx.lineTo(i * W / 6, H * .94); ctx.stroke(); }
  const cx = W / 2, cy = H * .62, R = Math.min(W, H) * .2, s = Math.min(W * .34, 200);
  const spin = ease(t / 900) * (1 - ease((t - 5200) / 900)), a = (t / 1000) * 5.5 * (t < 5200 ? 1 : 1 - ease((t - 5200) / 900) * .7);
  // tyre marks: circles that build up
  ctx.strokeStyle = 'rgba(0,0,0,.9)'; ctx.lineWidth = 6;
  for (const r of [R * .85, R * 1.15]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.min(TAU, t / 2200 * TAU)); ctx.stroke(); }
  for (let i = 0; i < 8; i++) { const q = ((t / 700) + i / 8) % 1, aa = a - q * 2; ctx.fillStyle = `rgba(170,175,185,${.2 * (1 - q) * spin})`; ctx.beginPath(); ctx.arc(cx + Math.cos(aa) * R, cy + Math.sin(aa) * R, 10 + q * 40, 0, TAU); ctx.fill(); }
  const lb = lights(t);
  if (lb.red || lb.blue) { const gg = ctx.createRadialGradient(cx, cy, 4, cx, cy, W * .7); gg.addColorStop(0, lb.red ? 'rgba(255,40,40,.25)' : 'rgba(40,110,255,.28)'); gg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H); }
  const px = cx + Math.cos(a) * R * spin, py = cy + Math.sin(a) * R * spin;
  carTop(ctx, px, py, s, a + Math.PI / 2 * spin, lb);
  tag(ctx, castName('spin'), W / 2, H * .42, sz);
  bubble(ctx, 'Echipajul 5, unde sunteți?', W / 2, H * .37, W * .9, H * .2, fade(t, 600, 2200), sz);
  bubble(ctx, 'În sens giratoriu!', W / 2, H * .37, W / 2, H * .44, fade(t, 2400, 4200), sz);
  bubble(ctx, 'Acolo nu e sens giratoriu!', W / 2, H * .37, W * .9, H * .2, fade(t, 4400, 5600), sz);
  bubble(ctx, 'Acum este!', W / 2, H * .37, W / 2, H * .44, fade(t, 5700, 6800), sz);
  bubble(ctx, 'Și dacă vine cineva, îi dăm prioritate. Din dreapta. Și din stânga. Și din dreapta.', W / 2, H * .37, W / 2, H * .44, fade(t, 6900, 8800), sz);
}

/* ───────── scene: on the phone with the hospital doctor ───────── */
function doctor(ctx, x, y, h) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.fillStyle = '#f2f4f7'; ctx.beginPath(); ctx.moveTo(x - h * .12, y - h * .78); ctx.lineTo(x + h * .12, y - h * .78); ctx.lineTo(x + h * .17, y - h * .1); ctx.lineTo(x - h * .17, y - h * .1); ctx.closePath(); ctx.fill(); // white coat
  ctx.strokeStyle = '#2f3b52'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - h * .05, y - h * .76); ctx.quadraticCurveTo(x, y - h * .55, x + h * .05, y - h * .76); ctx.stroke(); // stethoscope
  ctx.strokeStyle = '#2f3b52'; ctx.lineWidth = h * .055; ctx.beginPath(); ctx.moveTo(x - h * .05, y - h * .12); ctx.lineTo(x - h * .05, y); ctx.moveTo(x + h * .05, y - h * .12); ctx.lineTo(x + h * .05, y); ctx.stroke();
  head(ctx, x, y - h * .86, h * .075);
  ctx.fillStyle = '#5a3a24'; ctx.beginPath(); ctx.arc(x, y - h * .88, h * .085, Math.PI * .9, Math.PI * 2.1); ctx.fill(); ctx.fillRect(x - h * .085, y - h * .88, h * .03, h * .14); ctx.fillRect(x + h * .055, y - h * .88, h * .03, h * .14); // hair
  ctx.strokeStyle = '#f2f4f7'; ctx.lineWidth = h * .05; ctx.beginPath(); ctx.moveTo(x - h * .08, y - h * .72); ctx.lineTo(x - h * .09, y - h * .87); ctx.stroke();
  ctx.fillStyle = '#9fd1ff'; ctx.fillRect(x - h * .12, y - h * .94, h * .045, h * .085); // phone
  ctx.restore();
}
function sceneDoctor(ctx, t, W, H, sz) {
  // split: left the officer by the car, right the hospital corridor
  const g = street(ctx, W, H); const h = Math.min(H * .3, W * .6), y = g + (H - g) * .3;
  ctx.fillStyle = '#0e1a22'; ctx.fillRect(W * .52, H * .3, W * .48, y - H * .3); // hospital wall
  ctx.fillStyle = 'rgba(160,230,255,.12)'; ctx.fillRect(W * .52, H * .3, W * .48, y - H * .3);
  ctx.fillStyle = '#1c9a6b'; ctx.fillRect(W * .58, H * .33, W * .36, H * .04); ctx.save(); ctx.fillStyle = '#fff'; ctx.font = `900 ${H * .024}px 'Plus Jakarta Sans', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('URGENȚE', W * .76, H * .35); ctx.restore();
  ctx.fillStyle = '#3d8bff'; ctx.fillRect(W * .515, H * .3, 4, y - H * .3);
  officer(ctx, W * .25, y, h, 0, W * .25, y, false);
  ctx.fillStyle = '#9fd1ff'; ctx.fillRect(W * .25 + h * .08, y - h * .95, h * .045, h * .085);
  doctor(ctx, W * .78, y, h * .95);
  tag(ctx, castName('doctor'), W * .25, y - h * 1.12, sz); tag(ctx, 'Doctorița de gardă', W * .78, y - h * 1.08, sz, '#9CFFC0');
  bubble(ctx, 'Cum ați spus că vă numiți?', W * .7, y - h * 1.3, W * .75, y - h * 1.1, fade(t, 400, 1900), sz);
  bubble(ctx, 'Fasui, doamna, Fasui! De la fasole!', W * .3, y - h * 1.3, W * .25, y - h * 1.14, fade(t, 2100, 4100), sz);
  bubble(ctx, 'Aaa! Cu ciolan sau fără?', W * .7, y - h * 1.3, W * .75, y - h * 1.1, fade(t, 4300, 5500), sz);
  bubble(ctx, 'Doamnă, vă sun pentru un rănit!', W * .3, y - h * 1.3, W * .25, y - h * 1.14, fade(t, 5600, 6800), sz);
  bubble(ctx, 'Atunci cu ciolan. Pentru proteine.', W * .7, y - h * 1.3, W * .75, y - h * 1.1, fade(t, 6900, 8800), sz);
}

/* ───────── scene: the roadside stop with a card reader ───────── */
function sceneBribe(ctx, t, W, H, sz) {
  const g = street(ctx, W, H); const L = Math.min(W * .5, 340, H * .5), cy = g + (H - g) * .3;
  const pol = W - L * .55; car(ctx, pol, cy, L, { police: true, lb: lights(t), wheel: 0 }); sirenGlow(ctx, pol + L * .47, cy - L * .415, L, t);
  const cx = W * .02; beam(ctx, cx + L, cy, L, .8); car(ctx, cx, cy, L, { wheel: 0, brake: true });
  const h = L * .62, ox = cx + L * .62;
  officer(ctx, ox, cy + 4, h, 0, ox, cy, false);
  // the card reader, beeping
  ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.roundRect(ox - h * .2, cy - h * .66, h * .14, h * .2, 4); ctx.fill();
  ctx.fillStyle = (t % 600) < 300 ? '#3ee07a' : '#164a2a'; ctx.fillRect(ox - h * .185, cy - h * .64, h * .11, h * .06);
  bubble(ctx, '200 la băiatu’ sau amendă 2000?', ox, cy - h * 1.25, ox, cy - h * 1.02, fade(t, 500, 2600), sz);
  bubble(ctx, 'Merge și contactless?', W * .3, cy - h * 1.25, cx + L * .45, cy - L * .3, fade(t, 2800, 4300), sz);
  if (t > 4400 && t < 5600) { ctx.fillStyle = '#ff3b3b'; ctx.font = `900 ${sz}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('✕ RESPINS', ox - h * .13, cy - h * .74); }
  bubble(ctx, '„Tranzacție respinsă: fonduri insuficiente.”', ox, cy - h * 1.25, ox - h * .13, cy - h * .7, fade(t, 4400, 5600), sz);
  bubble(ctx, 'Nicio problemă. Avem și rate fără dobândă. 24 de luni.', ox, cy - h * 1.25, ox, cy - h * 1.02, fade(t, 5700, 7000), sz);
  bubble(ctx, 'Și primesc puncte de fidelitate?', W * .3, cy - h * 1.25, cx + L * .45, cy - L * .3, fade(t, 7100, 8800), sz);
}

/* ───────── scene: the masked agent fines Amadeus at the shop ───────── */
function sceneSwat(ctx, t, W, H, sz) {
  const g = street(ctx, W, H);
  const sw = Math.min(W * .62, 330), sx = W - sw - W * .02; shop(ctx, sx, g - 6, sw, H * .19);
  const h = Math.min(H * .25, W * .55);
  const ax = sx + sw * .15; amadeus(ctx, ax, g - 4, h * .95, t);
  tag(ctx, 'Amadeus', ax, g - 4 - h * 1.07, sz);
  const k = ease((t - 300) / 900), mx = -h * .4 + (ax - h * .55 + h * .4) * k;
  swat(ctx, mx, g - 2, h * .95, k < 1 ? t / 85 : 0, true);
  if (t > 1300) { ctx.fillStyle = '#f2f4f8'; ctx.fillRect(mx + h * .22, g - h * .7, h * .14, h * .18); ctx.fillStyle = '#c33'; ctx.fillRect(mx + h * .22, g - h * .7, h * .14, h * .03); } // the fine book
  tag(ctx, castName('swat'), mx, g - 4 - h * 1.07, sz, '#4D94FF');
  bubble(ctx, 'Amendă: cerșit fără autorizație!', mx + h * .3, g - h * 1.25, mx + h * .05, g - h * 1.0, fade(t, 1300, 3000), sz);
  bubble(ctx, 'Ai un leu, tatiii? S-o plătesc.', ax, g - h * 1.25, ax, g - h * 1.0, fade(t, 3200, 5000), sz);
  bubble(ctx, '...Am doar card. Ai POS?', mx + h * .3, g - h * 1.25, mx + h * .05, g - h * 1.0, fade(t, 5100, 6300), sz);
  bubble(ctx, 'Am. Contactless sau cu chip?', ax, g - h * 1.25, ax, g - h * 1.0, fade(t, 6400, 7500), sz);
  if (t > 6400) { ctx.fillStyle = '#1f2937'; ctx.fillRect(ax + h * .22, g - h * .7, h * .12, h * .17); ctx.fillStyle = (t % 600) < 300 ? '#3ee07a' : '#164a2a'; ctx.fillRect(ax + h * .235, g - h * .68, h * .09, h * .05); }
  bubble(ctx, 'Tatiii... ai și chitanță?', mx + h * .3, g - h * 1.25, mx + h * .05, g - h * 1.0, fade(t, 7600, 8800), sz);
}

/* ───────── scene: "I've got a deal" (watches inside the coat) ───────── */
function sceneWatch(ctx, t, W, H, sz) {
  const g = street(ctx, W, H); const h = Math.min(H * .26, W * .56), y = g + 4;
  const L = Math.min(W * .5, 340, H * .5); car(ctx, W * .55, g + (H - g) * .3, L, { police: true, lb: lights(t), wheel: 0 }); sirenGlow(ctx, W * .55 + L * .47, g + (H - g) * .3 - L * .415, L, t);
  const ox = W * .34, open = ease((t - 900) / 500);
  officer(ctx, ox, y, h, 0, ox, y, false);
  if (open > 0) { // the coat flap with the watches
    ctx.save(); ctx.fillStyle = '#0d1424'; ctx.beginPath(); ctx.moveTo(ox + h * .06, y - h * .8); ctx.lineTo(ox + h * (.06 + .3 * open), y - h * .78); ctx.lineTo(ox + h * (.06 + .32 * open), y - h * .3); ctx.lineTo(ox + h * .1, y - h * .3); ctx.closePath(); ctx.fill();
    for (let i = 0; i < 6; i++) { const wx = ox + h * (.12 + .11 * (i % 2)) * open + h * .02, wy = y - h * (.72 - .14 * Math.floor(i / 2));
      ctx.fillStyle = '#E8B94F'; ctx.beginPath(); ctx.arc(wx + h * .04, wy, h * .03, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(wx + h * .04, wy, h * .018, 0, TAU); ctx.fill();
      if ((t / 150 + i) % 6 < 1) { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(wx + h * .06, wy - h * .02, 2.5, 0, TAU); ctx.fill(); } }
    ctx.restore();
  }
  // the customer
  const cx = W * .1; ctx.fillStyle = '#2b3240'; ctx.beginPath(); ctx.roundRect(cx - h * .12, y - h * .78, h * .24, h * .46, h * .06); ctx.fill(); head(ctx, cx, y - h * .87, h * .075);
  ctx.strokeStyle = '#1c2230'; ctx.lineWidth = h * .08; ctx.beginPath(); ctx.moveTo(cx - h * .05, y - h * .34); ctx.lineTo(cx - h * .05, y); ctx.moveTo(cx + h * .05, y - h * .34); ctx.lineTo(cx + h * .05, y); ctx.stroke();
  bubble(ctx, 'Am o combinație: vrei un ceas de 1000 de lei? Ți-l dau cu 200.', ox, y - h * 1.22, ox, y - h * 1.02, fade(t, 800, 3200), sz);
  bubble(ctx, 'E original?', cx + h * .3, y - h * 1.22, cx, y - h * 1.02, fade(t, 3400, 4600), sz);
  bubble(ctx, 'Original. Merge și când stă.', ox, y - h * 1.22, ox, y - h * 1.02, fade(t, 4800, 6000), sz);
  bubble(ctx, 'Și de ce scrie pe el „ROLAX”?', cx + h * .3, y - h * 1.22, cx, y - h * 1.02, fade(t, 6100, 7300), sz);
  bubble(ctx, 'E ediție limitată. Pentru Moldova.', ox, y - h * 1.22, ox, y - h * 1.02, fade(t, 7400, 8800), sz);
}

export const SCENES = { fridge: sceneFridge, radiation: sceneRadiation, call: sceneCall, dispatch: sceneDispatch, pension: scenePension, spin: sceneSpin, doctor: sceneDoctor, bribe: sceneBribe, swat: sceneSwat, watch: sceneWatch };
void SZ;

export function playScene(canvas, name, { onTitle } = {}) {
  const draw = SCENES[name];
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, raf = 0, stopped = false, titled = false, t0 = 0;
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  return new Promise(resolve => {
    const finish = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); resolve(); };
    canvas._stop = finish;
    const frame = now => {
      if (stopped) return;
      if (!t0) t0 = now;
      // 2026-12-02, the user: "scrie repede, nu apuc să citesc" → the whole scene plays slower
      const t = (now - t0) * .55;
      ctx.clearRect(0, 0, W, H);
      const sz = Math.max(14, Math.min(20, W * .042));
      draw(ctx, t, W, H, sz);
      const vg = ctx.createRadialGradient(W / 2, H * .6, Math.min(W, H) * .3, W / 2, H * .6, Math.max(W, H) * .8);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.85)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      if (t < 450) { ctx.fillStyle = `rgba(0,0,0,${1 - t / 450})`; ctx.fillRect(0, 0, W, H); }
      const bar = H * .085 * (1 - ease((t - TITLE + 300) / 600));
      if (bar > .5) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); }
      if (t > TITLE && t < TITLE + 900) {
        const q = (t - TITLE) / 900;
        if (q < .3) { ctx.fillStyle = `rgba(200,220,255,${.3 * (1 - q / .3)})`; ctx.fillRect(0, 0, W, H); }
        ctx.strokeStyle = `rgba(77,148,255,${.8 * (1 - q)})`; ctx.lineWidth = 3 * (1 - q) + .5;
        ctx.beginPath(); ctx.ellipse(W / 2, H * .13 + 90, 40 + q * W * .7, (40 + q * W * .7) * .45, 0, 0, TAU); ctx.stroke();
      }
      stamp(ctx, STAMPS[name] || '', W, H, t - (END - 1500));
      if (!titled && t > TITLE) { titled = true; onTitle?.(); }
      if (t >= END) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
void easeIO;
