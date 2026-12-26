import { laesLink, kodLink } from './opsaetning.js';
import { beregn, tilSkabeloner } from './beregning.js';
import { Visning } from './visning.js';
import qrcode from '../vendor/qrcode.mjs';

const $ = (id) => document.getElementById(id);
let o = laesLink();
const visning = new Visning($('laerred'));

function niveauFelter() {
  const boks = $('niveauhoejder');
  boks.innerHTML = '';
  for (let i = 0; i < o.n; i++) {
    const lab = document.createElement('label');
    lab.textContent = `Højde niveau ${i + 1} (mm)`;
    const inp = document.createElement('input');
    inp.type = 'number'; inp.min = '1'; inp.step = '1'; inp.inputMode = 'decimal';
    inp.value = o.nh[i] ?? '';
    inp.dataset.niveau = i;
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value.replace(',', '.'));
      if (Number.isFinite(v)) { o.nh[i] = v; opdater(false); }
    });
    lab.appendChild(inp);
    boks.appendChild(lab);
  }
}

function skrivFelter() {
  for (const k of ['l', 'b', 'h', 'bl', 'bb', 'n', 'sa', 't']) $(k).value = o[k];
  $('sb').value = o.sb ?? '';
  $('pt').value = o.pt ?? '';
  $('bundMindre').checked = o.bundMindre;
  $('bundfelter').hidden = !o.bundMindre;
  $('tilpasvalg').hidden = !o.bundMindre;
  document.querySelector(`input[name=tp][value="${o.tp || 'niveau'}"]`).checked = true;
  document.querySelector(`input[name=type][value="${o.type}"]`).checked = true;
  document.querySelector(`input[name=laas][value="${o.laas ? '1' : '0'}"]`).checked = true;
  $('laasvalg').hidden = o.type !== 'enkelt';
  niveauFelter();
}

const mm = (x) => (Math.round(x * 10) / 10).toLocaleString('da-DK');

function maalliste(r) {
  const liste = r.maalliste || [];
  let html = '<table><thead><tr><th>Nr.</th><th>Del</th><th>Niveau</th><th class="tal">Længde</th><th class="tal">Højde/bredde</th><th class="tal">Antal</th></tr></thead><tbody>';
  for (const d of liste) {
    const anden = d.type === 'plade' ? d.bredde : d.hoejde;
    const niv = d.type === 'plade' ? `mellem ${d.niveau} og ${d.niveau + 1}` : d.niveau;
    const tyk = d.type === 'plade' && r.kasse.pladeAfviger ? ` <span class="hjaelp">(tykkelse ${mm(d.tykkelse)} mm)</span>` : '';
    html += `<tr><td>${d.nr}</td><td>${d.navn.replace(/ \d+$/, '')}${tyk}</td><td>${niv}</td><td class="tal">${mm(d.laengde)}</td><td class="tal">${mm(anden)}</td><td class="tal">${d.antal}</td></tr>`;
  }
  html += '</tbody></table>';
  const fag = r.niveauer.filter((n) => n.slidsafstandLaengde != null).map((n) => `Niveau ${n.nr}: slidsafstand ${mm(n.slidsafstandLaengde)} mm langs længden (første slids ${mm(n.kantafstandLaengde)} mm fra enden) og ${mm(n.slidsafstandBredde)} mm langs bredden (første ${mm(n.kantafstandBredde)} mm fra enden)`);
  if (fag.length) html += `<p class="hjaelp">${fag.join('<br>')}</p>`;
  html += `<p class="hjaelp">Samlet højde af niveauer og skilleplader: ${mm(r.samletHoejde)} mm. Papykkelse, rumdelere: ${mm(r.kasse.t)} mm${r.kasse.pladeAfviger ? `. Tykkelse, skilleplader: ${mm(r.kasse.pt)} mm` : ''}.</p>`;
  $('maalliste').innerHTML = html;
}

let sidsteResultat = null;

// Fjerner indeks, der ikke findes længere, fx når slidsafstanden er ændret.
function rensValg(r) {
  if (!Array.isArray(o.valg) || o.type === 'enkelt') return;
  let aendret = false;
  if (o.valg.length > r.niveauer.length) aendret = true;
  o.valg = r.niveauer.map((niv, i) => {
    const v = o.valg[i] || {};
    const ud = {};
    for (const retning of ['langs', 'tvaers']) {
      const liste = v[retning];
      if (!Array.isArray(liste) || !niv.positioner) { ud[retning] = null; continue; }
      const antal = niv.positioner[retning].length;
      const gyldig = liste.filter((k) => k < antal);
      if (gyldig.length !== liste.length) aendret = true;
      ud[retning] = gyldig.length === antal && gyldig.every((k, j) => k === j) ? null : gyldig;
    }
    return ud;
  });
  if (o.valg.every((v) => v.langs == null && v.tvaers == null)) o.valg = null;
  return aendret;
}

function sikrValg(r) {
  if (!Array.isArray(o.valg)) o.valg = r.niveauer.map(() => ({ langs: null, tvaers: null }));
  while (o.valg.length < r.niveauer.length) o.valg.push({ langs: null, tvaers: null });
}

function valgte(r, niveau, retning) {
  return r.niveauer[niveau].positioner[retning].filter((p) => p.valgt).map((p) => p.indeks);
}

function saetRetning(r, niveau, retning, liste) {
  sikrValg(r);
  const antal = r.niveauer[niveau].positioner[retning].length;
  o.valg[niveau][retning] = liste.length === antal ? null : liste;
  if (o.valg.every((v) => v.langs == null && v.tvaers == null)) o.valg = null;
}

function skiftPosition(pos) {
  const r = sidsteResultat;
  if (!r || !Number.isInteger(pos.indeks) || !r.niveauer[pos.niveau - 1]?.positioner) return;
  const nu = valgte(r, pos.niveau - 1, pos.retning);
  const ny = nu.includes(pos.indeks) ? nu.filter((k) => k !== pos.indeks) : [...nu, pos.indeks].sort((a, b) => a - b);
  saetRetning(r, pos.niveau - 1, pos.retning, ny);
  opdater(false);
}

function passerMoenster(r, niveauer, retninger, hver) {
  for (const i of niveauer) {
    if (!r.niveauer[i]?.positioner) continue;
    for (const retning of retninger) {
      const antal = r.niveauer[i].positioner[retning].length;
      const forventet = Array.from({ length: antal }, (_, k) => k).filter((k) => k % hver === 0);
      const nu = valgte(r, i, retning);
      if (nu.length !== forventet.length || nu.some((k, j) => k !== forventet[j])) return false;
    }
  }
  return true;
}

function opdaterKnapmarkering(r) {
  const knapper = [...document.querySelectorAll('#strimmelvalg button[data-hver]')];
  if (!knapper.length || o.type === 'enkelt' || !r?.niveauer) return;
  const nv = $('valgNiveau').value;
  const ret = $('valgRetning').value;
  const niveauer = nv === 'alle' || nv === '' ? r.niveauer.map((_, i) => i) : [Number(nv) - 1];
  const retninger = ret === 'begge' ? ['langs', 'tvaers'] : [ret];
  let markeret = null;
  for (const hver of [1, 2, 3]) {
    if (passerMoenster(r, niveauer, retninger, hver)) { markeret = hver; break; }
  }
  for (const b of knapper) {
    const paa = Number(b.dataset.hver) === markeret;
    b.classList.toggle('valgt', paa);
    b.setAttribute('aria-pressed', paa ? 'true' : 'false');
  }
}

function opdaterStrimmelvalg(r) {
  $('strimmelvalg').hidden = o.type === 'enkelt';
  const sel = $('valgNiveau');
  const foer = sel.value;
  sel.innerHTML = '<option value="alle">Alle niveauer</option>' + r.niveauer.map((n) => `<option value="${n.nr}">Niveau ${n.nr}</option>`).join('');
  sel.value = [...sel.options].some((x) => x.value === foer) ? foer : 'alle';
}

function opdaterSkjul(r) {
  const el = $('skjulNiveauer');
  el.max = String(Math.max(0, r.niveauer.length - 1));
  if (Number(el.value) > Number(el.max)) el.value = el.max;
  el.disabled = r.niveauer.length < 2;
  visning.saetSkjulte(Number(el.value));
  const k = Number(el.value);
  $('skjulTekst').textContent = k === 0 ? 'Skjul niveauer fra oven' : k === 1 ? 'Øverste niveau er skjult' : `De ${k} øverste niveauer er skjult`;
}

async function hentPdf() {
  if (!window.PapindsatsSkabeloner) throw new Error('Skabelonmodulet er ikke indlæst');
  const data = tilSkabeloner(sidsteResultat, { qrUrl: kodLink(o) });
  const bytes = await window.PapindsatsSkabeloner.lavSkabelonerPdf(data);
  return new Blob([bytes], { type: 'application/pdf' });
}

function tegnQr(url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
}

function opdater(skrivNiveauer = true) {
  if (skrivNiveauer) niveauFelter();
  $('bundfelter').hidden = !o.bundMindre;
  $('tilpasvalg').hidden = !o.bundMindre;
  $('laasvalg').hidden = o.type !== 'enkelt';
  const r = beregn({ ...o, tilpasning: o.bundMindre ? (o.tp || 'niveau') : 'niveau', valg: o.type === 'enkelt' ? undefined : (o.valg || undefined) });
  if (rensValg(r)) {
    Object.assign(r, beregn({ ...o, tilpasning: o.bundMindre ? (o.tp || 'niveau') : 'niveau', valg: o.valg || undefined }));
  }
  sidsteResultat = r;
  visning.byg(o, r);
  opdaterStrimmelvalg(r);
  opdaterKnapmarkering(r);
  opdaterSkjul(r);
  $('advarsler').innerHTML = r.advarsler.map((a) => `<p>${a}</p>`).join('');
  maalliste(r);
  const url = kodLink(o);
  $('link').value = url;
  tegnQr(url);
  history.replaceState(null, '', url);
}

function tal(el, fallback) {
  const v = parseFloat(el.value.replace(',', '.'));
  return Number.isFinite(v) ? v : fallback;
}

for (const k of ['l', 'b', 'h', 'bl', 'bb', 'sa', 't']) {
  $(k).addEventListener('input', () => { o[k] = tal($(k), o[k]); opdater(false); });
}
$('sb').addEventListener('input', () => {
  const v = parseFloat($('sb').value.replace(',', '.'));
  o.sb = Number.isFinite(v) ? v : null;
  opdater(false);
});
for (const r of document.querySelectorAll('input[name=tp]')) r.addEventListener('change', () => { o.tp = r.value; opdater(false); });
$('pt').addEventListener('input', () => {
  const v = parseFloat($('pt').value.replace(',', '.'));
  o.pt = Number.isFinite(v) && v > 0 ? v : null;
  opdater(false);
});
$('n').addEventListener('input', () => {
  const n = Math.max(1, Math.min(8, Math.round(tal($('n'), o.n))));
  while (o.nh.length < n) o.nh.push(o.nh.length ? o.nh[o.nh.length - 1] : 50);
  o.n = n;
  opdater(true);
});
$('bundMindre').addEventListener('change', () => {
  o.bundMindre = $('bundMindre').checked;
  if (o.bundMindre && (o.bl >= o.l || o.bb >= o.b)) { o.bl = Math.round(o.l * 0.9); o.bb = Math.round(o.b * 0.9); $('bl').value = o.bl; $('bb').value = o.bb; }
  opdater(false);
});
for (const r of document.querySelectorAll('input[name=type]')) r.addEventListener('change', () => { o.type = r.value; opdater(false); });
for (const r of document.querySelectorAll('input[name=laas]')) r.addEventListener('change', () => { o.laas = r.value === '1'; opdater(false); });

$('eksploder').addEventListener('input', () => visning.saetEksploderet($('eksploder').value / 100));
$('skjulNiveauer').addEventListener('input', () => { if (sidsteResultat) opdaterSkjul(sidsteResultat); });
$('visMulige').addEventListener('change', () => visning.saetMulige($('visMulige').checked));
$('valgNiveau').addEventListener('change', () => opdaterKnapmarkering(sidsteResultat));
$('valgRetning').addEventListener('change', () => opdaterKnapmarkering(sidsteResultat));
for (const b of document.querySelectorAll('#strimmelvalg button[data-hver]')) {
  b.addEventListener('click', () => {
    const r = sidsteResultat;
    if (!r) return;
    const hver = Number(b.dataset.hver);
    const nv = $('valgNiveau').value;
    const ret = $('valgRetning').value;
    const niveauer = nv === 'alle' ? r.niveauer.map((_, i) => i) : [Number(nv) - 1];
    const retninger = ret === 'begge' ? ['langs', 'tvaers'] : [ret];
    for (const i of niveauer) {
      if (!r.niveauer[i]?.positioner) continue;
      for (const retning of retninger) {
        const antal = r.niveauer[i].positioner[retning].length;
        saetRetning(r, i, retning, Array.from({ length: antal }, (_, k) => k).filter((k) => k % hver === 0));
      }
    }
    opdater(false);
  });
}
{
  const c = $('laerred');
  let start = null;
  c.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; });
  c.addEventListener('pointerup', (e) => {
    if (!start) return;
    const flyttet = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    start = null;
    if (flyttet > 6 || o.type === 'enkelt') return;
    const pos = visning.findPosition(e.clientX, e.clientY);
    if (pos) skiftPosition(pos);
  });
}
$('visKasse').addEventListener('change', () => visning.saetKasse($('visKasse').checked));
$('nulstil').addEventListener('click', () => visning.nulstilKamera(o));
$('kopier').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('link').value); $('kopier').textContent = 'Kopieret'; }
  catch { $('link').select(); $('kopier').textContent = 'Markér og kopiér'; }
  setTimeout(() => { $('kopier').textContent = 'Kopiér'; }, 1500);
});
window.addEventListener('popstate', () => { o = laesLink(); skrivFelter(); opdater(false); });

skrivFelter();
opdater(false);
window.papindsats = { hent: () => o, visning, hentPdf, resultat: () => sidsteResultat };

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

let pdfUrl = null;
async function lavPdf(vis) {
  const status = $('pdfStatus');
  status.textContent = 'Laver PDF…';
  try {
    const blob = await hentPdf();
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = URL.createObjectURL(blob);
    if (vis) {
      $('pdfVisning').src = pdfUrl;
      $('pdfVisning').hidden = false;
    } else {
      const a = document.createElement('a');
      a.href = pdfUrl;
      a.download = `papindsats-${o.l}x${o.b}x${o.h}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
    }
    status.textContent = '';
  } catch (e) {
    status.textContent = 'PDF kunne ikke laves: ' + e.message;
  }
}
$('hentPdf').addEventListener('click', () => lavPdf(false));
$('visPdf').addEventListener('click', () => lavPdf(true));
