// WorkShift opening (2026-12-01, the user: "fundal negru, o mașină de poliție care face o urmărire, o patrulă
// care oprește o mașină"). One canvas, night street seen from the side: the patrol car chases a sedan with the
// light bar going, both slow down, the sedan pulls over, the patrol stops behind it and an officer walks to the
// driver's window with a flashlight. Generic patrol car: white with a blue band, no crest or official lettering.
// playChase(canvas) → Promise that resolves when the scene is over (or skipped with stop()).

export const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = t => 1 - Math.pow(1 - clamp(t), 3);
export const easeIO = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

// timeline (ms)
export const T = { chase: 300, brake: 2500, stop: 3900, walk: 4200, title: 4000, door: 4300, team: 4550, end: 10200 };

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Building silhouettes for one parallax layer, repeated every `span` px. */
function makeSkyline(seed, span, minH, maxH, wMin, wMax) {
  const r = rng(seed); const out = []; let x = 0;
  while (x < span) {
    const w = wMin + r() * (wMax - wMin), h = minH + r() * (maxH - minH);
    const wins = []; const cols = Math.floor(w / 14), rows = Math.floor(h / 18);
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (r() < .13) wins.push([6 + i * 14, 10 + j * 18, r()]);
    out.push({ x, w, h, wins, ant: r() < .2 });
    x += w + 4 + r() * 18;
  }
  return out;
}

export function lights(t) {
  // two quick flashes red, then two blue, every 640 ms
  const p = t % 640;
  const red = (p < 70 || (p > 140 && p < 210)) ? 1 : 0;
  const blue = (p > 320 && p < 390) || (p > 460 && p < 530) ? 1 : 0;
  return { red, blue };
}

/** A sedan seen from the left side, facing right. (x, y) = rear end at the road. */
export function car(ctx, x, y, L, o) {
  const P = (u, v) => [x + u * L, y + v * L];
  const bounce = o.bounce || 0;
  ctx.save();
  ctx.translate(0, bounce);
  // shadow
  const sh = ctx.createRadialGradient(x + L / 2, y, 2, x + L / 2, y, L * .6);
  sh.addColorStop(0, 'rgba(0,0,0,.75)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh; ctx.fillRect(x - L * .1, y - L * .05, L * 1.2, L * .1);

  // body
  const pts = [[.015, -.075], [0, -.17], [.03, -.215], [.2, -.235], [.31, -.365], [.37, -.385], [.57, -.385], [.66, -.36], [.75, -.25], [.94, -.225], [.995, -.18], [1, -.09], [.985, -.07]];
  ctx.beginPath();
  pts.forEach(([u, v], i) => { const [px, py] = P(u, v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y - L * .39, 0, y - L * .07);
  if (o.police) { g.addColorStop(0, '#f4f7fc'); g.addColorStop(.55, '#d9e1ee'); g.addColorStop(1, '#8e9bb0'); }
  else { g.addColorStop(0, '#3a4150'); g.addColorStop(.5, '#20252f'); g.addColorStop(1, '#0d1016'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  // highlight line along the shoulder
  ctx.strokeStyle = o.police ? 'rgba(255,255,255,.9)' : 'rgba(160,180,210,.35)'; ctx.lineWidth = Math.max(1, L * .006);
  ctx.beginPath(); ctx.moveTo(...P(.03, -.2)); ctx.lineTo(...P(.97, -.205)); ctx.stroke();
  if (o.police) {
    // blue band + chevrons at the rear
    ctx.fillStyle = '#1264E8'; ctx.fillRect(x, y - L * .175, L, L * .05);
    ctx.fillStyle = '#0b3f9e'; ctx.fillRect(x, y - L * .127, L, L * .012);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(...P(.035 + i * .028, -.175)); ctx.lineTo(...P(.05 + i * .028, -.175)); ctx.lineTo(...P(.035 + i * .028, -.125)); ctx.lineTo(...P(.02 + i * .028, -.125)); ctx.fill(); }
  }
  // light from the other car's light bar, on the body
  if (o.wash) { ctx.fillStyle = o.wash; ctx.fillRect(x, y - L * .4, L, L * .4); }
  ctx.restore();

  // windows
  ctx.beginPath(); [[.225, -.235], [.32, -.355], [.375, -.37], [.56, -.37], [.64, -.345], [.715, -.245]].forEach(([u, v], i) => { const [px, py] = P(u, v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
  const wg = ctx.createLinearGradient(...P(.3, -.37), ...P(.6, -.24));
  wg.addColorStop(0, '#2b3d5c'); wg.addColorStop(.45, '#0a1220'); wg.addColorStop(1, '#16233a');
  ctx.fillStyle = wg; ctx.fill();
  ctx.fillStyle = o.police ? '#c9d2e0' : '#1a1f28'; ctx.fillRect(...P(.462, -.375), L * .018, L * .135); // B-pillar
  // door seams + handle
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(...P(.47, -.235)); ctx.lineTo(...P(.47, -.085)); ctx.moveTo(...P(.72, -.24)); ctx.lineTo(...P(.72, -.09)); ctx.stroke();

  // light bar
  if (o.police) {
    const lb = o.lb || { red: 0, blue: 0 };
    ctx.fillStyle = '#1b2230'; ctx.fillRect(...P(.4, -.405), L * .14, L * .02);
    ctx.fillStyle = lb.red ? '#ff3b3b' : '#5a1414'; ctx.fillRect(...P(.405, -.425), L * .06, L * .022);
    ctx.fillStyle = lb.blue ? '#3d8bff' : '#102a5c'; ctx.fillRect(...P(.475, -.425), L * .06, L * .022);
  }

  // lamps
  if (o.hazard) {
    for (const [u, v] of [[0, -.15], [.985, -.13]]) { const [hx, hy] = P(u, v); const hg = ctx.createRadialGradient(hx, hy, 1, hx, hy, L * .2);
      hg.addColorStop(0, 'rgba(255,170,40,.95)'); hg.addColorStop(.2, 'rgba(255,150,30,.35)'); hg.addColorStop(1, 'rgba(255,150,30,0)'); ctx.fillStyle = hg; ctx.fillRect(hx - L * .2, hy - L * .2, L * .4, L * .4); }
  }
  const tail = o.brake ? 1 : .55;
  ctx.fillStyle = `rgba(255,40,40,${tail})`; ctx.fillRect(...P(-.002, -.19), L * .022, L * .04);
  ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.ellipse(...P(.99, -.165), L * .012, L * .02, 0, 0, TAU); ctx.fill();

  // wheels
  for (const u of [.2, .8]) {
    const [cx, cy] = P(u, -.085); const r = L * .085;
    ctx.fillStyle = '#05070a'; ctx.beginPath(); ctx.arc(cx, cy, r * 1.12, Math.PI, 0); ctx.fill(); // arch
    ctx.fillStyle = '#0b0d11'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7d8899'; ctx.beginPath(); ctx.arc(cx, cy, r * .55, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2a313c'; ctx.lineWidth = Math.max(1.2, r * .12);
    for (let k = 0; k < 5; k++) { const a = o.wheel + k * TAU / 5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * .5, cy + Math.sin(a) * r * .5); ctx.stroke(); }
    if (o.blur) { ctx.fillStyle = 'rgba(125,136,153,.35)'; ctx.beginPath(); ctx.arc(cx, cy, r * .52, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#c3ccd8'; ctx.beginPath(); ctx.arc(cx, cy, r * .12, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** The black intervention van (mascații), seen from the side, facing right: tall box, tinted glass, blue LED
 *  strobes in the grille and above the windshield. No lettering. (x, y) = rear end at the road. */
function van(ctx, x, y, L, o) {
  const P = (u, v) => [x + u * L, y + v * L];
  const sh = ctx.createRadialGradient(x + L / 2, y, 2, x + L / 2, y, L * .6);
  sh.addColorStop(0, 'rgba(0,0,0,.8)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh; ctx.fillRect(x - L * .1, y - L * .05, L * 1.2, L * .1);
  ctx.beginPath();
  [[.01, -.07], [0, -.44], [.025, -.47], [.74, -.47], [.79, -.45], [.87, -.32], [.96, -.27], [.995, -.22], [1, -.09], [.985, -.07]]
    .forEach(([u, v], i) => { const [px, py] = P(u, v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y - L * .47, 0, y - L * .07);
  g.addColorStop(0, '#4a5262'); g.addColorStop(.12, '#1a1e26'); g.addColorStop(.6, '#0c0e12'); g.addColorStop(1, '#030405');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(150,180,230,.45)'; ctx.lineWidth = Math.max(1, L * .006); ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(150,170,200,.28)'; ctx.lineWidth = Math.max(1, L * .005);
  ctx.beginPath(); ctx.moveTo(...P(.02, -.26)); ctx.lineTo(...P(.97, -.255)); ctx.stroke();
  if (o.wash) { ctx.fillStyle = o.wash; ctx.fillRect(x, y - L * .5, L, L * .5); }
  ctx.restore();
  // glass: cab window and a long tinted side window
  const glass = (pts) => { ctx.beginPath(); pts.forEach(([u, v], i) => { const [px, py] = P(u, v); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.fillStyle = '#05080e'; ctx.fill(); ctx.strokeStyle = 'rgba(120,150,200,.18)'; ctx.stroke(); };
  glass([[.66, -.43], [.77, -.43], [.84, -.31], [.66, -.31]]);
  glass([[.1, -.43], [.6, -.43], [.6, -.31], [.1, -.31]]);
  if (o.door) {
    // the sliding door opens back over the side: a dark opening with a little blue light inside
    const w = .26 * o.door;
    const [ix, iy] = P(.37, -.44); const ig = ctx.createLinearGradient(ix, iy, ix, y - L * .09);
    ig.addColorStop(0, 'rgba(40,90,180,.35)'); ig.addColorStop(1, '#000');
    ctx.fillStyle = ig; ctx.fillRect(ix, iy, L * w, L * .35);
    ctx.fillStyle = '#0c0e12'; ctx.fillRect(...P(.37 - w, -.44), L * .26, L * .35);
    ctx.strokeStyle = 'rgba(150,180,230,.3)'; ctx.strokeRect(...P(.37 - w, -.44), L * .26, L * .35);
  }
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(...P(.36, -.44)); ctx.lineTo(...P(.36, -.09)); ctx.moveTo(...P(.63, -.44)); ctx.lineTo(...P(.63, -.09)); ctx.stroke();
  // lamps + blue strobes
  ctx.fillStyle = `rgba(255,40,40,${o.brake ? 1 : .5})`; ctx.fillRect(...P(-.002, -.3), L * .018, L * .06);
  ctx.fillStyle = '#fff6d8'; ctx.fillRect(...P(.985, -.2), L * .014, L * .035);
  const on = o.strobe;
  ctx.fillStyle = on ? '#4d9bff' : '#0d2450';
  ctx.fillRect(...P(.97, -.15), L * .028, L * .018); ctx.fillRect(...P(.7, -.462), L * .1, L * .014);
  if (on) {
    for (const [u, v, r] of [[.99, -.14, .5], [.75, -.46, .7]]) {
      const [gx, gy] = P(u, v); const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, L * r);
      gg.addColorStop(0, 'rgba(90,160,255,.9)'); gg.addColorStop(.12, 'rgba(60,130,255,.3)'); gg.addColorStop(1, 'rgba(60,130,255,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gg; ctx.fillRect(gx - L * r, gy - L * r, L * r * 2, L * r * 2); ctx.globalCompositeOperation = 'source-over';
    }
  }
  for (const u of [.17, .82]) {
    const [cx, cy] = P(u, -.085); const r = L * .085;
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(cx, cy, r * 1.14, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#0b0d11'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b3038'; ctx.beginPath(); ctx.arc(cx, cy, r * .55, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#11151b'; ctx.lineWidth = Math.max(1.2, r * .12);
    for (let k = 0; k < 6; k++) { const a = o.wheel + k * TAU / 6; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r * .5, cy + Math.sin(a) * r * .5); ctx.stroke(); }
  }
}

/** A masked intervention officer: helmet, balaclava, plate carrier, rifle at the ready, walking right. */
export function swat(ctx, x, y, h, phase, rim) {
  const sw = Math.sin(phase) * h * .1;
  ctx.save();
  ctx.fillStyle = '#040507'; ctx.strokeStyle = '#040507'; ctx.lineCap = 'round';
  // legs (bent a little: moving low)
  ctx.lineWidth = h * .11;
  ctx.beginPath(); ctx.moveTo(x, y - h * .45); ctx.lineTo(x + sw * .6 + h * .03, y - h * .22); ctx.lineTo(x + sw, y);
  ctx.moveTo(x, y - h * .45); ctx.lineTo(x - sw * .6 + h * .03, y - h * .22); ctx.lineTo(x - sw, y); ctx.stroke();
  // torso with the vest, leaning forward
  ctx.beginPath(); ctx.moveTo(x - h * .12, y - h * .44); ctx.lineTo(x - h * .1, y - h * .8); ctx.lineTo(x + h * .1, y - h * .82); ctx.lineTo(x + h * .14, y - h * .46); ctx.closePath(); ctx.fill();
  // helmet + balaclava
  ctx.beginPath(); ctx.arc(x + h * .03, y - h * .9, h * .095, Math.PI * .95, Math.PI * 2.05); ctx.fill();
  ctx.beginPath(); ctx.roundRect(x - h * .045, y - h * .91, h * .14, h * .11, h * .03); ctx.fill();
  ctx.fillStyle = 'rgba(120,170,255,.55)'; ctx.fillRect(x + h * .04, y - h * .885, h * .05, h * .014); // eye slit catching the strobes
  // rifle at the ready, pointing ahead and down
  ctx.strokeStyle = '#020203'; ctx.lineWidth = h * .045;
  ctx.beginPath(); ctx.moveTo(x - h * .02, y - h * .66); ctx.lineTo(x + h * .42, y - h * .6); ctx.stroke();
  ctx.lineWidth = h * .06; ctx.beginPath(); ctx.moveTo(x + h * .02, y - h * .7); ctx.lineTo(x + h * .14, y - h * .62); ctx.stroke(); // arm
  if (rim) {
    ctx.strokeStyle = 'rgba(90,150,255,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(x + h * .03, y - h * .9, h * .095, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - h * .1, y - h * .8); ctx.lineTo(x - h * .12, y - h * .44); ctx.stroke();
  }
  // reflective strip on the back of the vest
  ctx.fillStyle = 'rgba(200,215,240,.35)'; ctx.fillRect(x - h * .1, y - h * .7, h * .06, h * .1);
  ctx.restore();
}

/** Police helicopter: dark silhouette, rotor blur, blinking lights. (x, y) = body centre. */
function heli(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-.06);
  ctx.fillStyle = '#05070b'; ctx.strokeStyle = 'rgba(120,160,220,.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(0, 0, s * .5, s * .2, 0, 0, TAU); ctx.fill(); ctx.stroke();       // body
  ctx.beginPath(); ctx.moveTo(-s * .4, -s * .04); ctx.lineTo(-s * 1.1, -s * .08); ctx.lineTo(-s * 1.1, s * .02); ctx.lineTo(-s * .4, s * .08); ctx.fill(); // tail boom
  ctx.beginPath(); ctx.moveTo(-s * 1.12, -s * .2); ctx.lineTo(-s * 1.02, -s * .08); ctx.lineTo(-s * 1.08, s * .02); ctx.fill(); // fin
  ctx.fillStyle = 'rgba(80,130,200,.35)'; ctx.beginPath(); ctx.ellipse(s * .26, -s * .02, s * .2, s * .12, 0, 0, TAU); ctx.fill(); // canopy
  ctx.strokeStyle = '#05070b'; ctx.lineWidth = s * .03;
  ctx.beginPath(); ctx.moveTo(-s * .3, s * .3); ctx.lineTo(s * .35, s * .3); ctx.moveTo(-s * .15, s * .18); ctx.lineTo(-s * .2, s * .3); ctx.moveTo(s * .2, s * .18); ctx.lineTo(s * .25, s * .3); ctx.stroke(); // skids
  ctx.fillStyle = '#05070b'; ctx.fillRect(-s * .03, -s * .3, s * .06, s * .12);                   // mast
  const a = .25 + .2 * Math.abs(Math.sin(t / 25));
  ctx.fillStyle = `rgba(170,190,220,${a})`; ctx.beginPath(); ctx.ellipse(0, -s * .3, s * .95, s * .03, 0, 0, TAU); ctx.fill(); // rotor blur
  ctx.strokeStyle = `rgba(170,190,220,${a})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-s * 1.1, -s * .05, s * .14, 0, TAU); ctx.stroke(); // tail rotor
  if ((t % 900) < 90) { ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(-s * 1.08, -s * .19, 2.5, 0, TAU); ctx.fill(); }
  if ((t % 1200) < 60) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, s * .2, 3, 0, TAU); ctx.fill(); }
  ctx.restore();
}

/** Headlight beam forward from the car's nose. */
export function beam(ctx, x, y, L, a) {
  const g = ctx.createLinearGradient(x, 0, x + L * 1.6, 0);
  g.addColorStop(0, `rgba(255,246,214,${.55 * a})`); g.addColorStop(1, 'rgba(255,246,214,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - L * .175); ctx.lineTo(x + L * 1.6, y - L * .32); ctx.lineTo(x + L * 1.6, y + L * .02); ctx.lineTo(x, y - L * .15); ctx.closePath(); ctx.fill();
}

/** The officer: a silhouette with cap, walking (phase), flashlight pointed at (tx, ty). */
export function officer(ctx, x, y, h, phase, tx, ty, on) {
  if (on) {
    const hx = x + h * .16, hy = y - h * .56;
    const ang = Math.atan2(ty - hy, tx - hx);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, 0, h * 1.4, 0);
    g.addColorStop(0, 'rgba(255,240,200,.55)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(h * 1.4, -h * .22); ctx.lineTo(h * 1.4, h * .22); ctx.lineTo(0, 2); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#03050a';
  const sw = Math.sin(phase) * h * .09;
  // legs
  ctx.lineCap = 'round'; ctx.strokeStyle = '#03050a'; ctx.lineWidth = h * .1;
  ctx.beginPath(); ctx.moveTo(x, y - h * .46); ctx.lineTo(x + sw, y); ctx.moveTo(x, y - h * .46); ctx.lineTo(x - sw, y); ctx.stroke();
  // torso
  ctx.beginPath(); ctx.roundRect(x - h * .1, y - h * .8, h * .2, h * .38, h * .06); ctx.fill();
  // arm forward with the flashlight
  ctx.lineWidth = h * .07; ctx.beginPath(); ctx.moveTo(x, y - h * .74); ctx.lineTo(x + h * .16, y - h * .56); ctx.stroke();
  // head + cap
  ctx.beginPath(); ctx.arc(x, y - h * .89, h * .075, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - h * .09, y - h * .93); ctx.lineTo(x + h * .13, y - h * .93); ctx.lineTo(x + h * .07, y - h * .99); ctx.lineTo(x - h * .08, y - h * .99); ctx.fill();
  // reflective stripe on the vest
  ctx.fillStyle = 'rgba(230,240,255,.55)'; ctx.fillRect(x - h * .1, y - h * .62, h * .2, h * .025);
}

/* Prologue (2026-12-02, the user: "o mașină de poliție în spate cu girofar și un bătrân care aleargă și trage de
   clanțele de la mașini, iar polițiștii din spate spun «Mai repede!» «Dă-i drumul acasă!»"). Static street, three
   parked cars; the old man trots along and tries every door handle, the patrol rolls behind him with the lights on. */
const PRO = 4300;
const STOPS = [[300, 1000, 1450], [1450, 1900, 2350], [2350, 2800, 3250]]; // run from, reach handle, let go
const PARKED = [['#5a1f24', '#2a0e11'], ['#3b4252', '#191c24'], ['#2c3e2a', '#121a11']];

/** The old man: flat cap, white beard and hair, hunched, in a dark coat. pull = 0..1 (arm on the handle, leaning back). */
function oldMan(ctx, x, y, h, run, pull, hx, hy) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lean = pull ? -.12 - .06 * Math.sin(pull * 40) : .22;
  const hipX = x, hipY = y - h * .45;
  const shX = hipX + Math.sin(lean) * h * .32, shY = hipY - Math.cos(lean) * h * .32;
  const sw = pull ? h * .05 : Math.sin(run) * h * .13;
  ctx.strokeStyle = '#3d4352'; ctx.lineWidth = h * .085; // trousers
  ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + sw * .5 + h * .02, y - h * .22); ctx.lineTo(hipX + sw, y); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX - sw * .5 + h * .02, y - h * .22); ctx.lineTo(hipX - sw, y); ctx.stroke();
  ctx.strokeStyle = '#0d0f12'; ctx.lineWidth = h * .1; ctx.beginPath(); ctx.moveTo(hipX + sw, y); ctx.lineTo(hipX + sw + h * .06, y); ctx.moveTo(hipX - sw, y); ctx.lineTo(hipX - sw + h * .06, y); ctx.stroke(); // shoes
  ctx.strokeStyle = '#5b6680'; ctx.lineWidth = h * .16; // coat
  ctx.beginPath(); ctx.moveTo(hipX, hipY + h * .04); ctx.lineTo(shX, shY); ctx.stroke();
  // arms: one on the handle when pulling, both swinging when running
  ctx.lineWidth = h * .06;
  if (pull) { ctx.beginPath(); ctx.moveTo(shX, shY + h * .03); ctx.lineTo(hx, hy); ctx.stroke(); ctx.beginPath(); ctx.moveTo(shX, shY + h * .03); ctx.lineTo(shX - h * .12, shY - h * .06 + Math.sin(pull * 50) * h * .04); ctx.stroke(); }
  else { const a = Math.sin(run) * h * .14; ctx.beginPath(); ctx.moveTo(shX, shY + h * .03); ctx.lineTo(shX + a, shY + h * .2); ctx.moveTo(shX, shY + h * .03); ctx.lineTo(shX - a, shY + h * .2); ctx.stroke(); }
  // head: skin, white hair + beard, flat cap
  const hdX = shX + Math.sin(lean) * h * .1, hdY = shY - h * .11;
  ctx.fillStyle = '#c99a7c'; ctx.beginPath(); ctx.arc(hdX, hdY, h * .07, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.ellipse(hdX + h * .03, hdY + h * .05, h * .05, h * .045, 0, 0, TAU); ctx.fill(); // beard
  ctx.beginPath(); ctx.arc(hdX - h * .045, hdY, h * .03, 0, TAU); ctx.fill(); // hair at the back
  ctx.fillStyle = '#4a4f5a'; ctx.beginPath(); ctx.ellipse(hdX + h * .005, hdY - h * .05, h * .08, h * .035, -.1, Math.PI, 0); ctx.fill(); ctx.fillRect(hdX, hdY - h * .055, h * .1, h * .015); // cap + peak
  ctx.restore();
}

/** A speech bubble with a tail pointing at (px, py). */
/** The punchline: a red rubber stamp that thumps down near the bottom, like on a report. q = time since it lands (ms). */
export function stamp(ctx, text, W, H, q) {
  if (q < 0) return;
  const k = Math.min(1, q / 220), sc = 1.9 - .9 * (1 - Math.pow(1 - k, 3)), a = Math.min(1, q / 120);
  const size = Math.max(13, Math.min(19, W * .04));
  ctx.save(); ctx.translate(W / 2, H * .885); ctx.rotate(-.09); ctx.scale(sc, sc); ctx.globalAlpha = a * .95;
  ctx.font = `900 ${size}px 'Plus Jakarta Sans', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = text.split(' '), lines = []; const max = W * .78;
  for (const w of words) { const l = lines.length ? `${lines.at(-1)} ${w}` : w; if (lines.length && ctx.measureText(l).width > max) lines.push(w); else if (lines.length) lines[lines.length - 1] = l; else lines.push(w); }
  const lh = size * 1.2, bw = Math.max(...lines.map(l => ctx.measureText(l).width)) + size * 1.6, bh = lines.length * lh + size * .9;
  ctx.fillStyle = 'rgba(20,0,0,.55)'; ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.strokeStyle = '#ff4747'; ctx.lineWidth = 3; ctx.strokeRect(-bw / 2, -bh / 2, bw, bh); ctx.lineWidth = 1.2; ctx.strokeRect(-bw / 2 + 5, -bh / 2 + 5, bw - 10, bh - 10);
  ctx.fillStyle = '#ff5a5a'; lines.forEach((l, i) => ctx.fillText(l, 0, -bh / 2 + size * .45 + lh * (i + .5)));
  ctx.restore();
}

export function bubble(ctx, text, x, y, px, py, a, size) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'left';
  ctx.font = `800 ${size}px 'Plus Jakarta Sans', system-ui, sans-serif`;
  // wrap to the screen width, so a long line never runs off the phone
  const max = ctx.canvas.clientWidth - 24 - size * 1.4, lines = [];
  for (const word of text.split(' ')) { const l = lines.length ? `${lines.at(-1)} ${word}` : word; if (lines.length && ctx.measureText(l).width > max) lines.push(word); else if (lines.length) lines[lines.length - 1] = l; else lines.push(word); }
  const lh = size * 1.25, w = Math.max(...lines.map(l => ctx.measureText(l).width)) + size * 1.4, h = lines.length * lh + size * .75;
  const bx = Math.max(12, Math.min(x - w / 2, ctx.canvas.clientWidth - w - 12)), by = y - h;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(bx, by, w, h, Math.min(h / 2, size)); ctx.fill();
  const tx = Math.min(Math.max(px, bx + 18), bx + w - 18);
  ctx.beginPath(); ctx.moveTo(tx - 8, by + h - 1); ctx.lineTo(px, py); ctx.lineTo(tx + 8, by + h - 1); ctx.fill();
  ctx.fillStyle = '#0B1B33'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  lines.forEach((l, i) => ctx.fillText(l, bx + size * .7, by + size * .375 + lh * (i + .5) + 1));
  ctx.restore();
}

/** Amadeus, who stands by the shop door every night: beanie, beard, long coat, paper cup held out. */
export function amadeus(ctx, x, y, h, tg) {
  ctx.save(); ctx.lineCap = 'round';
  const sway = Math.sin(tg / 500) * h * .015;
  ctx.strokeStyle = '#3b3326'; ctx.lineWidth = h * .09;
  ctx.beginPath(); ctx.moveTo(x - h * .04, y - h * .42); ctx.lineTo(x - h * .05, y); ctx.moveTo(x + h * .04, y - h * .42); ctx.lineTo(x + h * .05, y); ctx.stroke();
  ctx.fillStyle = '#4a3f2e'; ctx.beginPath(); ctx.moveTo(x - h * .13 + sway, y - h * .8); ctx.lineTo(x + h * .12 + sway, y - h * .8); ctx.lineTo(x + h * .15, y - h * .25); ctx.lineTo(x - h * .16, y - h * .25); ctx.closePath(); ctx.fill(); // coat
  ctx.strokeStyle = '#4a3f2e'; ctx.lineWidth = h * .065; ctx.beginPath(); ctx.moveTo(x + h * .08 + sway, y - h * .74); ctx.lineTo(x + h * .24, y - h * .58); ctx.stroke(); // arm out
  ctx.fillStyle = '#e9e2d0'; ctx.beginPath(); ctx.moveTo(x + h * .23, y - h * .66); ctx.lineTo(x + h * .3, y - h * .66); ctx.lineTo(x + h * .29, y - h * .57); ctx.lineTo(x + h * .24, y - h * .57); ctx.closePath(); ctx.fill(); // cup
  const hx = x + sway, hy = y - h * .88;
  ctx.fillStyle = '#b98b6e'; ctx.beginPath(); ctx.arc(hx, hy, h * .07, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6b6258'; ctx.beginPath(); ctx.ellipse(hx + h * .01, hy + h * .05, h * .06, h * .05, 0, 0, TAU); ctx.fill(); // beard
  ctx.fillStyle = '#7a2b2b'; ctx.beginPath(); ctx.arc(hx, hy - h * .02, h * .075, Math.PI, 0); ctx.fill(); ctx.fillRect(hx - h * .08, hy - h * .025, h * .16, h * .025); // beanie
  ctx.restore();
}

/** The shop on the corner: lit windows, a door and a sign with its name. */
export function shop(ctx, x, ground, w, h, label = 'PROFI') {
  ctx.fillStyle = '#11151d'; ctx.fillRect(x, ground - h, w, h);
  const gl = ctx.createLinearGradient(0, ground - h * .72, 0, ground);
  gl.addColorStop(0, 'rgba(255,244,220,.85)'); gl.addColorStop(1, 'rgba(255,230,190,.55)');
  ctx.fillStyle = gl; ctx.fillRect(x + w * .06, ground - h * .7, w * .36, h * .62); ctx.fillRect(x + w * .6, ground - h * .7, w * .36, h * .62);
  ctx.fillStyle = '#1b2230'; ctx.fillRect(x + w * .44, ground - h * .72, w * .14, h * .72); // door
  ctx.fillStyle = 'rgba(255,240,210,.35)'; ctx.fillRect(x + w * .455, ground - h * .68, w * .11, h * .6);
  // spill of shop light onto the pavement
  const sp = ctx.createRadialGradient(x + w / 2, ground, 4, x + w / 2, ground, w * .7);
  sp.addColorStop(0, 'rgba(255,230,180,.25)'); sp.addColorStop(1, 'rgba(255,230,180,0)');
  ctx.fillStyle = sp; ctx.fillRect(x - w * .2, ground - h, w * 1.4, h * 1.2);
  // sign
  const sh = h * .2; ctx.fillStyle = '#f2f4f8'; ctx.fillRect(x + w * .08, ground - h - sh * .2, w * .84, sh);
  ctx.save(); ctx.shadowColor = 'rgba(255,255,255,.8)'; ctx.shadowBlur = 14;
  ctx.fillStyle = '#0B1B33'; ctx.font = `900 ${sh * .72}px 'Plus Jakarta Sans', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, ground - h - sh * .2 + sh / 2 + 1); ctx.restore();
}

function prologue(ctx, tg, W, H, L, carY, lb) {
  // the PROFI shop behind the parked cars, and Amadeus by its door
  const g0 = H * .66;
  const sw = Math.min(W * .5, 300), sx = W - sw - W * .02;
  shop(ctx, sx, g0 - 6, sw, H * .19);
  const ax = sx - L * .12, ah = L * .72;
  amadeus(ctx, ax, g0 - 4, ah, tg);
  ctx.save(); ctx.font = `800 ${Math.max(11, L * .065)}px 'Plus Jakarta Sans', system-ui, sans-serif`; ctx.textAlign = 'center';
  const tw = ctx.measureText('Amadeus').width + 14; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.roundRect(ax - tw / 2, g0 - 4 - ah * 1.12, tw, Math.max(18, L * .1), 9); ctx.fill();
  ctx.fillStyle = '#E8B94F'; ctx.textBaseline = 'middle'; ctx.fillText('Amadeus', ax, g0 - 4 - ah * 1.12 + Math.max(18, L * .1) / 2 + 1); ctx.restore();
  { const sz = Math.max(15, Math.min(22, L * .1)); const a = tg > 250 && tg < 1300 ? Math.min(1, (tg - 250) / 150, (1300 - tg) / 150) : 0;
    if (a > 0) bubble(ctx, 'Ai un leu, tatiii?', ax - L * .2, g0 - 4 - ah * 1.2, ax + ah * .05, g0 - 4 - ah * 1.02, a, sz); }

  const Lc = L * .82, vy = carY - L * .13;
  const xs = [W * .04, W * .04 + Lc * 1.12, W * .04 + Lc * 2.24];
  // where the old man is
  let ox = -L * .5, pull = 0, at = -1;
  const handle = i => [xs[i] + Lc * .56, vy - Lc * .215];
  if (tg >= STOPS[2][2]) ox = handle(2)[0] - L * .12 + (tg - STOPS[2][2]) / 1000 * W * .7;
  else for (let i = 0; i < 3; i++) {
    const [from, reach, go] = STOPS[i]; const hxp = handle(i)[0] - L * .12;
    const prev = i ? handle(i - 1)[0] - L * .12 : -L * .5;
    if (tg < from) { ox = prev; break; }
    if (tg < reach) { ox = prev + (hxp - prev) * easeIO((tg - from) / (reach - from)); break; }
    if (tg < go) { ox = hxp; pull = (tg - reach) / 1000 + .01; at = i; break; }
  }
  // the parked cars (the one being pulled rocks, the ones tried keep blinking)
  xs.forEach((x, i) => {
    const tried = tg > STOPS[i][1];
    car(ctx, x, vy, Lc, { wheel: 0, bounce: at === i ? Math.sin(tg / 30) * 1.5 : 0, hazard: tried && (tg % 700) < 350, wash: lb.red ? 'rgba(255,40,40,.12)' : lb.blue ? 'rgba(40,110,255,.14)' : null });
  });
  const [hx, hy] = at >= 0 ? handle(at) : [0, 0];
  oldMan(ctx, ox, carY - L * .04, L * .7, tg / 80, pull, hx, hy);
  // the patrol rolls slowly behind him
  const px = Math.min(ox - L * 1.25, W * .3) ;
  car(ctx, px, carY + L * .05, L, { police: true, lb, wheel: tg / 120, bounce: 0 });
  beam(ctx, px + L, carY + L * .05, L, 1);
  if (lb.red || lb.blue) {
    const [gx, gy] = [px + L * (lb.red ? .435 : .505), carY + L * .05 - L * .415];
    const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, L * .9); const c = lb.red ? '255,60,60' : '70,140,255';
    gg.addColorStop(0, `rgba(${c},.85)`); gg.addColorStop(.12, `rgba(${c},.35)`); gg.addColorStop(1, `rgba(${c},0)`);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gg; ctx.fillRect(gx - L, gy - L, L * 2, L * 2); ctx.globalCompositeOperation = 'source-over';
  }
  // what the patrol shouts
  const sz = Math.max(15, Math.min(22, L * .1));
  const say = (txt, a, b) => { if (tg < a || tg > b) return; const al = Math.min(1, (tg - a) / 150, (b - tg) / 150); const wx = px + L * .6, wy = carY + L * .05 - L * .36;
    bubble(ctx, txt, wx + L * .25, wy - L * .25 - (1 - al) * 6, wx, wy, al, sz); };
  say('Mai repede!', 1300, 2500);
  say('Dă-i drumul acasă!', 2650, 4100);
}

export function playChase(canvas, { onTitle } = {}) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, raf = 0, stopped = false, titled = false;
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  const far = makeSkyline(7, 1400, 60, 190, 50, 120), near = makeSkyline(21, 1800, 40, 140, 70, 160);
  const stars = Array.from({ length: 70 }, (_, i) => { const r = rng(i * 97 + 3); return [r(), r() * .5, r()]; });
  let dist = 0, last = 0, t0 = 0; const smoke = [];
  const speedAt = t => t < T.brake ? 1500 : 1500 * (1 - ease((t - T.brake) / (T.stop - T.brake)));

  return new Promise(resolve => {
    const finish = () => { if (stopped) return; stopped = true; cancelAnimationFrame(raf); removeEventListener('resize', fit); resolve(); };
    canvas._stop = finish;
    const frame = now => {
      if (stopped) return;
      if (!t0) { t0 = now; last = now; }
      // slowed down so every line can be read (2026-12-02)
      const SLOW = .6, tg = (now - t0) * SLOW, pro = tg < PRO, t = tg - PRO, dt = Math.min(50, now - last) / 1000 * SLOW; last = now;
      const v = pro ? 0 : speedAt(t); dist += v * dt;
      const L = Math.min(W * .42, 340, H * .5), ground = H * .66;
      const lb = pro ? (tg > 200 ? lights(tg) : { red: 0, blue: 0 }) : t > T.chase ? lights(t) : { red: 0, blue: 0 };
      const hit = t > T.stop - 120 && t < T.stop + 380 ? (1 - (t - T.stop + 120) / 500) * 7 : 0; // the stop lands hard
      const shake = (v > 200 ? (Math.random() - .5) * 1.6 : 0) + (Math.random() - .5) * hit;
      // positions first (the camera follows them)
      const carY = ground + (H - ground) * .3;
      const k = ease((t - T.brake) / (T.stop - T.brake));
      const wob = 1 - k;
      const civX = (W * .52 + Math.sin(t / 380) * W * .07 * wob) * (1 - k) + (W - L * 1.08) * k;
      const polTarget = civX - L * 1.2;
      const polX = (Math.min(W * .06, W - L * 2.45) + Math.sin(t / 470 + 1.3) * W * .05) * (1 - k) + polTarget * k;
      const enter = ease(t / 700);
      const civXe = civX - (1 - enter) * W * .9, polXe = polX - (1 - enter) * W * 1.1;

      ctx.save(); ctx.translate((Math.random() - .5) * hit, shake);
      // camera: starts tight and low on the chase, pulls back to the whole street while they brake
      const z = 1 + .5 * (1 - easeIO(t / (T.brake + 900)));
      if (!pro && z > 1.001) {
        const fx = (polXe + civXe + L) / 2, fy = carY - L * .25, f = (z - 1) / .5;
        ctx.translate(fx + (W * .5 - fx) * f, fy + (H * .6 - fy) * f); ctx.scale(z, z); ctx.translate(-fx, -fy);
      }
      // sky: black, a little deep blue at the horizon
      const sky = ctx.createLinearGradient(0, 0, 0, ground);
      sky.addColorStop(0, '#000'); sky.addColorStop(1, '#040a17');
      ctx.fillStyle = sky; ctx.fillRect(0, -4, W, ground + 4);
      for (const [sx, sy, tw] of stars) { ctx.fillStyle = `rgba(200,215,255,${.25 + .35 * Math.abs(Math.sin(t / 700 + tw * 9))})`; ctx.fillRect(((sx * W * 1.5 - dist * .01) % W + W) % W, sy * ground, 1.2, 1.2); }
      // siren wash in the sky
      if (lb.red || lb.blue) {
        const c = lb.red ? '255,40,40' : '40,110,255';
        const wg = ctx.createRadialGradient(W * .3, ground, 10, W * .3, ground, W * .9);
        wg.addColorStop(0, `rgba(${c},.28)`); wg.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = wg; ctx.fillRect(0, 0, W, H);
      }
      // skylines
      const layer = (b, k, col, winA) => {
        const span = b.at(-1).x + b.at(-1).w + 30; const off = (dist * k) % span;
        for (let rep = -1; rep < Math.ceil(W / span) + 1; rep++) for (const s of b) {
          const bx = s.x - off + rep * span; if (bx > W || bx + s.w < 0) continue;
          ctx.fillStyle = col; ctx.fillRect(bx, ground - s.h, s.w, s.h);
          if (s.ant) ctx.fillRect(bx + s.w / 2, ground - s.h - 18, 2, 18);
          for (const [wx, wy, f] of s.wins) { ctx.fillStyle = `rgba(255,${190 + f * 50 | 0},${110 + f * 60 | 0},${winA * (.4 + f * .6)})`; ctx.fillRect(bx + wx, ground - s.h + wy, 5, 7); }
        }
      };
      layer(far, .08, '#070b14', .35);
      layer(near, .22, '#0a0f1a', .55);
      // sidewalk + streetlights
      ctx.fillStyle = '#0c1018'; ctx.fillRect(0, ground - 6, W, 8);
      const poleGap = 340, poleOff = dist * .9 % poleGap;
      for (let px = -poleOff; px < W + poleGap; px += poleGap) {
        ctx.fillStyle = '#151a24'; ctx.fillRect(px, ground - H * .34, 4, H * .34); ctx.fillRect(px, ground - H * .34, 34, 4);
        const lg = ctx.createRadialGradient(px + 30, ground - H * .33, 2, px + 30, ground - H * .2, H * .32);
        lg.addColorStop(0, 'rgba(255,190,110,.22)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(px + 22, ground - H * .33); ctx.lineTo(px + 38, ground - H * .33); ctx.lineTo(px + 110, ground + H * .1); ctx.lineTo(px - 50, ground + H * .1); ctx.fill();
        ctx.fillStyle = '#ffd59a'; ctx.fillRect(px + 24, ground - H * .33 + 3, 12, 3);
      }
      // road
      const rg = ctx.createLinearGradient(0, ground, 0, H);
      rg.addColorStop(0, '#0d1017'); rg.addColorStop(1, '#030407');
      ctx.fillStyle = rg; ctx.fillRect(0, ground + 2, W, H - ground);
      const laneY = ground + (H - ground) * .42, dashGap = 120, dOff = dist % dashGap;
      ctx.fillStyle = 'rgba(220,228,240,.5)';
      for (let lx = -dOff; lx < W; lx += dashGap) ctx.fillRect(lx, laneY, 60, 3);
      // siren reflection on the road
      if (lb.red || lb.blue) {
        const c = lb.red ? '255,50,50' : '50,120,255';
        const rr = ctx.createRadialGradient(W * .3, ground + 30, 4, W * .3, ground + 30, W * .55);
        rr.addColorStop(0, `rgba(${c},.35)`); rr.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = rr; ctx.fillRect(0, ground, W, H - ground);
      }
      // speed streaks
      if (v > 400) {
        ctx.strokeStyle = `rgba(180,200,240,${.12 * v / 1500})`; ctx.lineWidth = 1;
        for (let i = 0; i < 14; i++) { const r = rng(i * 13 + (t / 90 | 0)); const sy = ground - H * .2 + r() * H * .45, sx = r() * W; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 60 + r() * 140, sy); ctx.stroke(); }
      }

      if (pro) prologue(ctx, tg, W, H, L, carY, lb);
      else {
      // braking: skid marks and tyre smoke behind both cars
      if (t > T.brake && t < T.stop + 200) {
        const len = Math.min(L * 1.6, v * .18);
        ctx.fillStyle = 'rgba(0,0,0,.55)';
        for (const cx of [civXe, polXe]) for (const u of [.2, .8]) ctx.fillRect(cx + u * L - len, carY - 2, len, 3);
        for (const cx of [civXe, polXe]) if (Math.random() < .9) smoke.push({ x: cx + L * .2, y: carY - L * .05, vx: -40 - Math.random() * 60, vy: -20 - Math.random() * 30, r: L * .06, life: 1 });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i]; p.x += (p.vx - v) * dt; p.y += p.vy * dt; p.r += L * .25 * dt; p.life -= dt * .8;
        if (p.life <= 0) { smoke.splice(i, 1); continue; }
        const sg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);
        sg.addColorStop(0, `rgba(160,170,185,${.28 * p.life})`); sg.addColorStop(1, 'rgba(160,170,185,0)');
        ctx.fillStyle = sg; ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      const wheel = dist / (L * .085);
      const bump = s => (v > 100 ? Math.sin(t / 60 + s) * 1.4 : 0);
      // the black van comes in on the far lane while they brake and stops level with the sedan, boxing it in
      if (t > T.brake - 300) {
        const vk = ease((t - (T.brake - 300)) / (T.stop + 300 - (T.brake - 300)));
        const VL = L * 1.05, vy = carY - L * .13;
        const vx = -VL * 1.3 + (civX - L * .02 + VL * 1.3) * vk;
        const vs = (t % 520) < 60 || ((t % 520) > 120 && (t % 520) < 180);
        beam(ctx, vx + VL, vy, VL, .7);
        van(ctx, vx, vy, VL, { wheel: dist / (VL * .085) + vk * 40, strobe: vs, brake: vk > .6, door: ease((t - T.door) / 450), wash: lb.red ? 'rgba(255,40,40,.08)' : lb.blue ? 'rgba(40,110,255,.1)' : null });
        // the team jumps out of the side door and fans out around the stopped car, one after another
        const spots = [-.08, .22, .52, .84];
        spots.forEach((sp, i) => {
          const t1 = T.team + i * 230; if (t < t1) return;
          const q = easeIO((t - t1) / 950);
          const x0 = vx + VL * .5, x1 = civX + L * sp;
          swat(ctx, x0 + (x1 - x0) * q, vy + 1, VL * .5, q < 1 ? (t - t1) / 85 : 0, vs || lb.blue);
        });
      }
      beam(ctx, polXe + L, carY, L, 1);
      beam(ctx, civXe + L, carY, L, 1);
      const washPol = lb.red ? 'rgba(255,40,40,.12)' : lb.blue ? 'rgba(40,110,255,.14)' : null;
      car(ctx, civXe, carY, L, { wheel, blur: v > 600, brake: t > T.brake, bounce: bump(0), wash: washPol });
      car(ctx, polXe, carY, L, { police: true, lb, wheel: wheel * 1.02, blur: v > 600, bounce: bump(2) });
      // light bar glow
      if (lb.red || lb.blue) {
        const [gx, gy] = [polXe + L * (lb.red ? .435 : .505), carY - L * .415];
        const gg = ctx.createRadialGradient(gx, gy, 1, gx, gy, L * .9);
        const c = lb.red ? '255,60,60' : '70,140,255';
        gg.addColorStop(0, `rgba(${c},.85)`); gg.addColorStop(.12, `rgba(${c},.35)`); gg.addColorStop(1, `rgba(${c},0)`);
        ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gg; ctx.fillRect(gx - L, gy - L, L * 2, L * 2); ctx.globalCompositeOperation = 'source-over';
      }
      // the officer walks from the patrol car to the driver's window
      if (t > T.walk) {
        const w = easeIO((t - T.walk) / 1300);
        const ox = polXe + L * .9 + (civXe + L * .38 - (polXe + L * .9)) * w;
        officer(ctx, ox, carY + 2, L * .52, (t - T.walk) / 110 * (w < 1 ? 1 : 0), civXe + L * .55, carY - L * .3, true);
        const sz = Math.max(15, Math.min(22, L * .1));
        const fd = (a, b) => (t < a || t > b ? 0 : Math.min(1, (t - a) / 160, (b - t) / 160));
        bubble(ctx, 'Bună seara! Știți de ce v-am oprit? Nici noi.', ox, carY - L * .62, ox + L * .05, carY - L * .5, fd(5600, 6900), sz);
        bubble(ctx, 'Atunci pot să plec?', civXe + L * .6, carY - L * .62, civXe + L * .55, carY - L * .3, fd(7000, 7900), sz);
        bubble(ctx, 'Nu. Am chemat elicopterul, mascații și duba. Acum stați.', ox, carY - L * .62, ox + L * .05, carY - L * .5, fd(8000, 10000), sz);
      }
      // the helicopter comes in from the right with its searchlight, sweeps the chase, then locks on the car
      if (t > 1300) {
        const hk = ease((t - 1300) / 1500);
        const hx = W * 1.25 - (W * 1.25 - W * .74) * hk + Math.sin(t / 900) * 6, hy = H * .2 + Math.sin(t / 650) * 5;
        const lock = ease((t - T.stop) / 600);
        const tx = (civXe + L * .5 + Math.sin(t / 300) * L * .6) * (1 - lock) + (civXe + L * .5) * lock, ty = carY - L * .05;
        const ang = Math.atan2(ty - hy, tx - hx), d = Math.hypot(tx - hx, ty - hy), spread = L * (.35 + .1 * lock);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createLinearGradient(hx, hy, tx, ty);
        cg.addColorStop(0, 'rgba(220,235,255,.32)'); cg.addColorStop(1, 'rgba(220,235,255,.1)');
        ctx.fillStyle = cg; ctx.beginPath();
        const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
        ctx.moveTo(hx + nx * 3, hy + ny * 3); ctx.lineTo(tx + nx * spread, ty + ny * spread * .3); ctx.lineTo(tx - nx * spread, ty - ny * spread * .3); ctx.lineTo(hx - nx * 3, hy - ny * 3); ctx.fill();
        const pg = ctx.createRadialGradient(tx, ty, 2, tx, ty, spread * 1.3);
        pg.addColorStop(0, `rgba(235,242,255,${.3 + .2 * lock})`); pg.addColorStop(1, 'rgba(235,242,255,0)');
        ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(tx, ty, spread * 1.3, spread * .5, 0, 0, TAU); ctx.fill();
        ctx.restore();
        heli(ctx, hx, hy, Math.min(L * .45, 110), t);
      }
      }
      ctx.restore();

      // fade in from black, vignette
      const vg = ctx.createRadialGradient(W / 2, H * .55, Math.min(W, H) * .3, W / 2, H * .55, Math.max(W, H) * .8);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.85)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      if (tg < 500) { ctx.fillStyle = `rgba(0,0,0,${1 - tg / 500})`; ctx.fillRect(0, 0, W, H); }
      // cut from the prologue to the chase: a quick dip to black
      if (Math.abs(t) < 180) { ctx.fillStyle = `rgba(0,0,0,${1 - Math.abs(t) / 180})`; ctx.fillRect(0, 0, W, H); }
      // cinema bars during the chase, opening up for the title
      const bar = H * .085 * (1 - ease((t - T.title + 300) / 600));
      if (bar > .5) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar); }
      // the title lands: a flash and a blue shock ring
      if (t > T.title && t < T.title + 900) {
        const q = (t - T.title) / 900;
        if (q < .3) { ctx.fillStyle = `rgba(200,220,255,${.3 * (1 - q / .3)})`; ctx.fillRect(0, 0, W, H); }
        ctx.strokeStyle = `rgba(77,148,255,${.8 * (1 - q)})`; ctx.lineWidth = 3 * (1 - q) + .5;
        ctx.beginPath(); ctx.ellipse(W / 2, H * .13 + 90, 40 + q * W * .7, (40 + q * W * .7) * .45, 0, 0, TAU); ctx.stroke();
      }

      stamp(ctx, 'DOSAR ÎNCHIS: ȘOFERUL VENEA DE LA NAȘUL', W, H, t - (T.end - 1300));
      if (!titled && t > T.title) { titled = true; onTitle?.(); }
      if (t >= T.end) { finish(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  });
}
