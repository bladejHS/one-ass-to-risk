// Calendar cameos (2026-12-02, the user: at a CM day a sub-inspector slides in from the left and asks "Băietu, ce
// boală te încearcă?"; at a forțare an inspector says "Nu mai fac planificarea..."). The characters' names are typed
// by the user in Setări and stay on the phone: the published app carries no real person's name.
import { S } from '../store.js';
import { esc } from '../core.js';

export const CAMEOS = {
  cm: { lines: ["Băietu, ce boală te încearcă?", "Băietu, iar CM? Ce ai, gripă de planificare?", "Medicul ți-a dat CM sau ți l-a dictat mama?", "Ce diagnostic ai? „Alergie la schimbul 3”?", "Să te faci bine repede! Până joi. Joi ai tură.", "Ai febră? Și eu, când văd câți lipsesc de pe planificare.", "Te doare ceva sau doar s-a terminat concediul de odihnă?", "Bine, băietu. Dar să știi că și eu tușesc. Și vin la serviciu.", "CM în weekend? Ce coincidență, și meciul e în weekend.", "Am înțeles: lumbago. Exact la tura de noapte. Medicina e fascinantă.", "Fă-te bine! Și adu-mi și mie un ceai când revii, că mă îmbolnăvesc de grija ta.", "Pune-ți ciorbă de pui și nu te uita la telefon. Mai ales dacă sun eu."], who: 'Șeful de tură', key: 'cameoCM', tone: '#EF4444' },
  force: { lines: ["Nu mai fac planificarea...", "Nu mai fac planificarea. De data asta pe bune. Până luna viitoare.", "Ai ieșit la 22 și intri la 6? E antrenament de supraviețuire, nu forțare.", "Opt ore pauză e destul. Napoleon dormea patru.", "Știu că e forțare. Trece-o la „experiență”.", "Nu e forțare, e „continuitate operativă”.", "Planificarea am făcut-o la 2 noaptea, după a cincea cafea. Se vede?", "Dacă găsești pe cineva care vrea să facă planificarea, îi dau și biroul, și scaunul, și nervii.", "Am pus tura asta pentru că ești cel mai bun. Și pentru că ceilalți au CM.", "Doarme-te în mașină 20 de minute. Eu așa am crescut trei copii.", "Excel-ul a zis că merge. Eu doar am ascultat de Excel.", "Lasă, că la anul fac planificarea cu inteligență artificială. Și ea o să te forțeze."], who: 'Cel care face planificarea', key: 'cameoForce', tone: '#E8B94F' },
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
// 2026-12-02, the user asked for more and funnier lines
LINES.S1.push(...["La 5:30 m-am uitat în oglindă. Oglinda a cerut întăriri.", "Schimbul 1 e singura tură în care cafeaua are nevoie și ea de o cafea.", "Am pus alarma la 4:45. Alarma a sunat, eu am semnat proces-verbal de constatare și m-am culcat la loc.", "Dimineața devreme, singurul care fuge de noi e somnul.", "Prima intervenție a zilei: eu contra plapumei. Plapuma a avut avocat.", "La 6 fix predau tura. Colegul din noapte mă privește ca pe un salvator. Sau ca pe un sandviș.", "Mic-dejun de schimbul 1: un covrig, o cafea și trei apeluri de la aceeași doamnă."]);
LINES.S2.push(...["Schimbul 2: ziua mea începe când a altora se termină, iar a mea se termină când începe scandalul.", "La 14:00 sunt odihnit. La 14:07 sună prima vecină. La 14:08 nu mai sunt odihnit.", "După-amiaza oamenii ies de la job și își aduc aminte că au și vecini.", "Pe schimbul 2 îți vezi familia doar dimineața, când doarme, și seara, când doarme.", "Mama mă întreabă de ce nu vin la masă. Mamă, la 18:00 eu sunt la o ceartă pe o parcare.", "Programul perfect: prânz la 16, cină la 23, viață socială în 2031."]);
LINES.S3.push(...["Schimbul 3: la 2 noaptea am văzut un om plimbând o pisică în lesă. Pisica părea cea mai lucidă.", "Noaptea, „doar o bere” are de obicei 14 beri și un martor.", "La 3 dimineața toți șoferii opriți vin „de la nașul”. Nașul ăsta are o nuntă care ține din 2019.", "Tura de noapte: corpul e la serviciu, sufletul e în pat, iar stomacul e la shaormeria non-stop.", "Ora 4: am început să salut felinarele. Unul mi-a răspuns. Mă duc la medic dimineață.", "Noaptea nu există întrebări proaste. Doar oameni care le pun cu mult entuziasm și fără tricou.", "Ce-i mai frumos noaptea? Liniștea. Ce-i mai rar noaptea? Liniștea.", "La 5 dimineața vine răsăritul să-mi spună că am supraviețuit. Mersi, răsăritule, treci și mâine."]);
LINES.T8.push(...["Tura de 8 ore e ca o vacanță scurtă. Doar că în vacanță nu te sună dispeceratul.", "8 ore fix. Colegii din tura de 12 mă privesc ca pe un turist."]);
LINES.Z.push(...["Tura de 12 ore: am intrat tânăr, ies cu experiență și cu trei procese-verbale în plus.", "12 ore de zi: suficient cât să rezolvi două scandaluri, un accident și o pisică urcată pe un stâlp.", "La ora 11 din tura de 12 încep să număr minutele. La ora 12 sună cineva „că e urgent”."]);
LINES.N.push(...["12 ore de noapte: dacă vezi un om care vorbește cu luna, s-ar putea să fiu eu, pe stație.", "Tura de noapte de 12 ore: intri cu pizza, ieși cu cearcăne cât stema."]);
LINES.weekend.push(...["Vineri seara toată lumea are „doar două pahare”. Statistic, paharele astea sunt găleți.", "Weekendul e momentul în care oamenii descoperă karaoke la 2 noaptea și vecinii descoperă 112.", "Sâmbătă: nunți, botezuri, scandaluri. Uneori la același eveniment, în ordinea asta.", "Duminică dimineața tot orașul doarme. În afară de omul cu bormașina. El nu doarme niciodată."]);
LINES.holiday.push(...["De Crăciun toată lumea vrea liniște. Mai puțin cumnatul, după al treilea pahar.", "De Revelion număr invers și eu: 3, 2, 1... „Alo, poliția? Vecinul a aruncat o petardă în cutia poștală!”", "De Paști ciocnim ouă. Unii ciocnesc și mașini. Pe aceia îi vizităm noi."]);
LINES.any.push(...["Sistemul nostru de operare: cafea 1.0, cafea 2.0 și cafea Pro Max.", "Am o teorie: lunile pline și salariile vin în aceeași zi. Atunci sună toată lumea.", "Dacă un apel începe cu „nu vreau să fac scandal, dar...”, îmi pun vesta.", "Cea mai periculoasă armă din tură: tanti de la etajul 3 care „a văzut tot”.", "Am învățat să citesc oamenii. Majoritatea sunt scriși cu greșeli de ortografie.", "Am patru motive să fiu treaz: cafea, cafea, sergentul și încă o cafea.", "Stația bâzâie. Inima bate. Sandvișul tremură. Începe tura.", "Uniforma îmi stă bine. Nu și programul.", "Dacă primesc un leu pentru fiecare „știți cine sunt eu?”, ies la pensie înainte de Agent-șef.", "Proces-verbal de constatare: am constatat că tura e lungă.", "GPS-ul mașinii zice „Ați ajuns la destinație”. Destinația zice „N-am chemat pe nimeni”.", "În tura asta îmi propun două lucruri: să nu se întâmple nimic și să nu spun asta cu voce tare. Deja am eșuat.", "Am fost la un scandal între două vecine. Am plecat cu trei rețete de sarmale și un dosar.", "Când văd un om liniștit în tură, mă îngrijorez. Liniștea e doar o pauză de reclame."]);
LINES.L = ["Zi liberă: azi singurul proces-verbal e cel al canapelei cu mine.", "Liber! Telefonul e pe silențios, dar inima tot tresare la fiecare sirenă.", "Azi nu sunt polițist. Sunt doar un om care se uită urât la cei care parchează pe trecere.", "Liber: dorm până la 11, apoi mă trezesc speriat că am întârziat la tură.", "Zi liberă. Prima dată în luna asta când văd soarele fără vestă.", "Liber. Nevasta zice că „azi facem curățenie”. Aș prefera schimbul 3.", "Azi nu răspund la stație. Răspund doar la „vii la masă?”.", "Liber, dar dacă sună șeful, eu sunt în Grecia. Fără semnal. În apă.", "Am liber și nu știu ce să fac cu mâinile. Le-am pus din reflex pe centură.", "Liber: am plecat la piață și am legitimat trei roșii. Erau suspecte.", "Zi liberă. Ceasul biologic tot la 5 m-a trezit. Ceasul biologic nu știe de planificare.", "Liber! Azi singura mea misiune e să găsesc telecomanda.", "Mi-am promis că azi nu mă gândesc la serviciu. Mi-am promis asta de cinci ori până acum.", "Liber. Mama a aflat. Am deja trei invitații la masă și un vecin cu „o problemă mică”.", "Am liber, deci azi tot orașul se descurcă singur. Doamne ajută.", "Liber și fericit. Până văd planificarea pe mâine."];
LINES.CO = ["Concediu de odihnă! Prima zi o petrec dormind, a doua explicând rudelor ce fac la muncă.", "Concediu: plaja, marea și colegul care mă sună „doar o întrebare scurtă”.", "În concediu sunt civil. Dar tot mă uit în oglinda retrovizoare ca în tură.", "Concediu de odihnă. Accent pe odihnă. Spune-i asta și copiilor.", "Am plecat în concediu. La munte. Fără semnal. Am verificat de trei ori.", "Concediu: la check-in recepționera m-a întrebat „cu ce ocazie?”. Am zis „supraviețuire”.", "În concediu m-am prins că dau prioritate pietonilor din reflex. Și și porumbeilor.", "Concediul trece în trei zile. Planificarea de după el durează o veșnicie.", "Sunt în concediu, nu mă căutați. Dacă mă căutați, nu mă găsiți. Dacă mă găsiți, sunt în concediu.", "Concediu de odihnă: plec cu bagajul și cu grija că cine îmi ține locul de parcare."];
LINES.REC = ["Zi de recuperare: recuperez somnul pierdut în 2024.", "Recuperare: statul îmi dă înapoi orele. Mai trebuie să-mi dea și tinerețea.", "Azi recuperez. Pe la 3 după-amiază recuperez și masa de prânz din tura de noapte.", "Zi de recuperare: corpul e acasă, banca de ore e în sfârșit în plus.", "Recuperez ore. Nevasta zice că recuperez și restanțele de la bucătărie.", "Recuperare: am dormit 11 ore. Simt că am furat ceva."];
LINES.CURS = ["Curs: azi învăț din PowerPoint ce am făcut ieri pe teren.", "La curs: slide-ul 87 din 140. Cafeaua de la automat nu mai face față.", "Curs de pregătire. Lectorul zice „e simplu”. În teren nu e simplu.", "La curs am învățat procedura. Pe teren cetățeanul n-a citit procedura.", "Curs: azi nu fug după nimeni, doar după pauza de cafea.", "Am fost la curs. Am primit diplomă. Diploma nu mă scutește de schimbul 3."];
const pickFrom = arr => { const pool = arr.filter(l => l !== lastLine); lastLine = pool[Math.floor(Math.random() * pool.length)] || arr[0]; return lastLine; };
let lastLine = '';
export function shiftLine(typeId, { weekend = false, holiday = false } = {}) {
  const own = LINES[typeId] || []; const off = ['L', 'CO', 'REC', 'CURS'].includes(typeId);
  const pool = (off ? own : [...own, ...(weekend ? LINES.weekend : []), ...(holiday ? LINES.holiday : []), ...LINES.any]).filter(l => l !== lastLine);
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
  el.innerHTML = `${figure(c.tone)}<div class="cm-talk"><span class="cm-who">${esc(custom ? c.who : cameoName(kind))}</span><p>${esc(c.line || pickFrom(c.lines))}</p></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  const out = () => { el.classList.remove('in'); el.classList.add('out'); setTimeout(() => el.remove(), 450); };
  el.addEventListener('click', out); addEventListener('hashchange', out, { once: true }); timer = setTimeout(out, 3800);
}
