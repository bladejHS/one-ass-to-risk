// Calendar cameos (2026-12-02, the user: at a CM day a sub-inspector slides in from the left and asks "Băietu, ce
// boală te încearcă?"; at a forțare an inspector says "Nu mai fac planificarea..."). The characters' names are typed
// by the user in Setări and stay on the phone: the published app carries no real person's name.
import { S } from '../store.js';
import { esc } from '../core.js';

export const CAMEOS = {
  cm: { line: 'Băietu, ce boală te încearcă?', who: 'Șeful de tură', key: 'cameoCM', tone: '#EF4444' },
  force: { line: 'Nu mai fac planificarea...', who: 'Cel care face planificarea', key: 'cameoForce', tone: '#E8B94F' },
};
export const cameoName = kind => (S.settings[CAMEOS[kind].key] || '').trim() || CAMEOS[kind].who;

/** A drawn officer: cap with a badge, face, uniform with shoulder boards. */
const figure = tone => `<svg viewBox="0 0 120 170" class="cm-fig" aria-hidden="true">
  <path d="M18 170c2-38 18-58 42-60s40 22 42 60z" fill="#1b2b4a"/><path d="M48 112l12 22 12-22" fill="#cfe0f5"/><path d="M57 118h6l-1 30h-4z" fill="#0b1b33"/>
  <rect x="22" y="118" width="20" height="7" rx="2" fill="${tone}"/><rect x="78" y="118" width="20" height="7" rx="2" fill="${tone}"/>
  <circle cx="60" cy="74" r="27" fill="#d6a789"/><circle cx="50" cy="72" r="3" fill="#1d1d1d"/><circle cx="70" cy="72" r="3" fill="#1d1d1d"/>
  <path d="M50 88q10 6 20 0" stroke="#7a4a3a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M44 64q6-4 12-1M64 63q6-3 12 1" stroke="#4a3a2c" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M28 52q32-26 64 0l-4 8H32z" fill="#0b1b33"/><rect x="30" y="56" width="60" height="7" rx="2" fill="#0b1b33"/><path d="M34 62h52l4 6H30z" fill="#111"/>
  <circle cx="60" cy="47" r="6" fill="#E8B94F"/></svg>`;

/* 2026-12-02, the user: on a working day, "Agent de poliție <your name>" comes in and says something very funny
   about the shift. Lines per shift type, plus weekend / holiday / anytime ones; never the same line twice in a row. */
const LINES = {
  S1: ['Schimbul 1: te trezești la 4:30 ca să ajungi la 6 să bei cafeaua de la 7.', 'La 6 dimineața suntem treji doar noi și cocoșii. Cocoșii măcar au program fix.', 'Prima tură: soarele răsare. Eu nu.', 'Dimineața e liniște. Până sună primul vecin că i-a parcat cineva pe locul „lui”.', 'Ora 6: oamenii merg la muncă. Noi mergem după oamenii care n-au ajuns acasă de aseară.'],
  S2: ['Schimbul 2: prânzul îl mănânc la cină, iar cina în vis.', 'Intri la 14, ieși la 22, iar la 21:58 sună dispeceratul pentru „ceva rapid”.', 'După-amiaza toată lumea iese de la muncă și se ceartă în trafic. Noi suntem invitații speciali.', 'Tura de după-amiază: prea târziu pentru cafea, prea devreme pentru somn, exact bine pentru scandal.'],
  S3: ['Schimbul 3: noaptea toate pisicile sunt negre și toate apelurile sunt „urgente”.', 'La 3 noaptea pe stradă suntem doar noi, taximetriștii și unul care și-a uitat cheile.', 'Tura de noapte: cafeaua numărul 4 nu mai e cafea, e strategie.', 'La 4 dimineața orice tufiș pare suspect. Și jumătate chiar sunt.', 'Noaptea vorbesc doar cu dispecerul, cu luna și cu un nene care „doar trecea pe acolo”.'],
  T8: ['Tura de 8 ore: aproape program de birou. Doar că biroul are girofar.', 'De la 8 la 16, ca la bancă. Numai că la noi clienții fug.'],
  Z: ['12 ore de zi: intri cu soarele, ieși cu el. Doar că el nu scrie procese-verbale.', 'Tura lungă de zi: dimineața ești polițist, seara ești psiholog, mediator și GPS.'],
  N: ['12 ore de noapte: liliecii ne salută ca pe colegi.', 'Tura de noapte lungă: pe la 5 dimineața încep să vorbesc cu stația și ea îmi răspunde.'],
  weekend: ['Weekend în tură: toată lumea e la grătar, noi suntem la grătarul mașinii.', 'Sâmbătă seara oamenii petrec, iar noi îi ajutăm să ajungă acasă. Uneori cu duba.', 'Duminică: ziua în care toți își amintesc că vecinul e de vină.'],
  holiday: ['Sărbătoare legală: tu vezi artificiile, eu văd cine le-a aprins în parcare.', 'De sărbători toată lumea e fericită. Până se termină țuica.'],
  any: ['Azi e o tură liniștită. Am zis-o. Gata, am stricat-o.', 'Regula de aur: nu spune niciodată „ce liniște e azi”.', 'Planul de azi: cafea, patrulare, cafea, proces-verbal, cafea.', 'Dacă nu e în proces-verbal, nu s-a întâmplat. Dacă e, s-a întâmplat și mai ciudat.', 'Stația a tăcut de 10 minute. Ceva se pregătește.', 'Mi-am luat sandviș pentru tură. Statistic, îl mănânc rece la ora 3.'],
};
let lastLine = '';
export function shiftLine(typeId, { weekend = false, holiday = false } = {}) {
  const pool = [...(LINES[typeId] || []), ...(weekend ? LINES.weekend : []), ...(holiday ? LINES.holiday : []), ...LINES.any].filter(l => l !== lastLine);
  lastLine = pool[Math.floor(Math.random() * pool.length)];
  return lastLine;
}
export function myName() {
  const p = S.profile || {}; const name = [p.prenume, p.nume].filter(Boolean).join(' ').trim();
  return `${(p.grad || '').trim() || 'Agent de poliție'}${name ? ` ${name}` : ''}`;
}

let timer = 0;
export function showCameo(kind, custom) {
  if (S.settings.cameos === false) return;
  const c = custom || CAMEOS[kind]; if (!c) return;
  document.querySelector('.cameo')?.remove(); clearTimeout(timer);
  const el = document.createElement('div');
  el.className = 'cameo'; el.style.setProperty('--tone', c.tone); el.setAttribute('role', 'status');
  el.innerHTML = `${figure(c.tone)}<div class="cm-talk"><span class="cm-who">${esc(custom ? c.who : cameoName(kind))}</span><p>${esc(c.line)}</p></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const out = () => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 450); };
  el.addEventListener('click', out); addEventListener('hashchange', out, { once: true }); timer = setTimeout(out, 3800);
}
