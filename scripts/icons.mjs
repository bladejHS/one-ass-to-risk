// node scripts/icons.mjs  (needs sharp; resolved from ../inner-beast/node_modules)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../inner-beast/package.json', import.meta.url));
const sharp = require('sharp');
const { mark } = await import('../js/icons.js');
const inner = mark().replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const icon = (scale, bg = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><radialGradient id="bg" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="#143273"/><stop offset=".55" stop-color="#071433"/><stop offset="1" stop-color="#020611"/></radialGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#3D7BFF" stop-opacity=".45"/><stop offset="1" stop-color="#3D7BFF" stop-opacity="0"/></radialGradient></defs>
${bg ? '<rect width="512" height="512" fill="url(#bg)"/><circle cx="256" cy="250" r="230" fill="url(#glow)"/>' : ''}
<g transform="translate(256 256) scale(${scale}) translate(-60 -60)">${inner}</g></svg>`;
writeFileSync('icons/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${inner}</svg>`);
const out = [['icons/icon-512.png', 512, 3.4], ['icons/icon-192.png', 192, 3.4], ['icons/apple-touch-icon.png', 180, 3.4], ['icons/maskable-512.png', 512, 2.7]];
for (const [f, size, sc] of out) await sharp(Buffer.from(icon(sc))).resize(size, size).png().toFile(f);
console.log('icons done');
