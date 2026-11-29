// Brand: the user's "1* ONE ASS TO RISK" sign — black shield, white "1*", thin blue line across it.
let n = 0;
const SERIF = "'Libre Baskerville','Times New Roman',Times,serif";
export function mark(cls = '') {
  const id = `mk${++n}`;
  return `<svg class="mark ${cls}" viewBox="0 0 100 120" aria-hidden="true"><defs>
<clipPath id="${id}c"><path d="M10 8H90V68Q90 92 50 113Q10 92 10 68Z"/></clipPath>
<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3D7BFF"/><stop offset="1" stop-color="#1546D8"/></linearGradient>
</defs>
<path class="m-shield" d="M10 8H90V68Q90 92 50 113Q10 92 10 68Z" fill="#05070C" stroke="#F2F5FB" stroke-width="5" stroke-linejoin="round"/>
<g clip-path="url(#${id}c)"><g class="m-line"><path d="M104 -6L-4 118" stroke="#05070C" stroke-width="19"/><path d="M104 -6L-4 118" stroke="#F2F5FB" stroke-width="13"/><path d="M104 -6L-4 118" stroke="url(#${id}b)" stroke-width="9"/></g></g>
<text class="m-one" x="37" y="86" font-family="${SERIF}" font-weight="700" font-size="80" fill="#F2F5FB" text-anchor="middle">1</text>
<text class="m-star" x="66" y="46" font-family="${SERIF}" font-weight="700" font-size="36" fill="#F2F5FB" text-anchor="middle">*</text>
</svg>`;
}
/** Horizontal sign: black bars, blue band, serif lettering — like the original. */
export function banner(cls = '') {
  return `<svg class="banner ${cls}" viewBox="0 0 520 64" aria-label="One Ass To Risk" role="img">
<rect x="0" y="0" width="520" height="64" rx="8" fill="#05070C"/>
<rect class="b-band" x="0" y="15" width="520" height="34" fill="#1E5BFF"/>
<rect x="0" y="13.5" width="520" height="1.5" fill="#C9D3E6" opacity=".7"/><rect x="0" y="49" width="520" height="1.5" fill="#C9D3E6" opacity=".7"/>
<text x="290" y="45" font-family="${SERIF}" font-weight="700" font-size="31" letter-spacing="1" fill="#05070C" stroke="#F2F5FB" stroke-width="1.2" paint-order="stroke" text-anchor="middle">ONE ASS TO RISK</text>
<g transform="translate(8 3) scale(.48)">${mark().replace(/<svg[^>]*>/, '').replace('</svg>', '')}</g>
</svg>`;
}
export const flag = (cls = '') => `<svg class="flag ${cls}" viewBox="0 0 30 20" role="img" aria-label="România"><rect width="10" height="20" fill="#002B7F"/><rect x="10" width="10" height="20" fill="#FCD116"/><rect x="20" width="10" height="20" fill="#CE1126"/></svg>`;

const P = {
  today: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1"/><circle cx="4.8" cy="12" r="1.1"/><circle cx="4.8" cy="17.5" r="1.1"/>',
  up: '<path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 14.5v3a2.5 2.5 0 0 0 2.5 2.5h11a2.5 2.5 0 0 0 2.5-2.5v-3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  left: '<path d="M14.5 6 8.5 12l6 6"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  trash: '<path d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4.5h6V7"/>',
  down: '<path d="M12 4v11.5M7.5 11 12 15.5l4.5-4.5"/><path d="M4 17.5v.5A2.5 2.5 0 0 0 6.5 20.5h11A2.5 2.5 0 0 0 20 18v-.5"/>',
  file: '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5M9 13h6M9 16.5h6"/>',
  text: '<path d="M5 6.5h14M5 11h14M5 15.5h9"/>',
  loop: '<path d="M17 3.5 20.5 7 17 10.5"/><path d="M3.5 12V10a3 3 0 0 1 3-3h14M7 20.5 3.5 17 7 13.5"/><path d="M20.5 12v2a3 3 0 0 1-3 3h-14"/>',
  brush: '<path d="M18.5 3.5a2.1 2.1 0 0 1 3 3L12 16l-4-4z"/><path d="M8 12c-2.5 0-4 1.6-4 4 0 1.6-.8 2.7-2 3.5 3.5.9 8 .4 8-3.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  note: '<path d="M6.5 3.5h8l4 4v12a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5 19.5v-14.5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h4.5"/>',
  camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h1.8l1.4-2h5.6l1.4 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.5" r="3.4"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.8c1.8.6 3.1 2.2 3.5 4.7"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z"/>',
};
export const ic = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
