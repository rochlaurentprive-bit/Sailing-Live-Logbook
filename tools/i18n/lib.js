'use strict';
/* Bibliothèque commune des outils de langues de NOROHE (lecture de www/index.html, catalogue, blocs de langue).
   Rien ici ne modifie l'appli : voir i18n.js pour les commandes. */
const fs = require('fs'), path = require('path');
let ts; try { ts = require('typescript'); } catch (e) { console.error('Le module « typescript » est requis (NODE_PATH=$(npm root -g)).'); process.exit(2); }

const RACINE = path.join(__dirname, '..', '..'), HTML = path.join(RACINE, 'www', 'index.html');
const BASE = ['fr', 'nl', 'en', 'de', 'es'];                       // langues de la table RAW et des tuples
const AJOUT = ['da', 'sv', 'nb', 'fi', 'it', 'el', 'pt'];          // langues rangées dans des blocs inertes
const DEBUT = '<!-- @@I18N-BLOCS-DEBUT : langues ajoutées, blocs inertes générés par tools/i18n/i18n.js (ne pas modifier à la main) -->';
const FIN = '<!-- @@I18N-BLOCS-FIN -->';

/* Empreinte d'une clé française : 36 bits, écrite sur 6 caractères. LA MÊME fonction est dans l'appli (I18N, « H »). */
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const H = s => { let a = 0x811c9dc5, b = 0x9e3779b1; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b); b = (b << 13) | (b >>> 19); } return (a >>> 0) * 16 + ((b >>> 0) & 15); };
const id6 = n => { let s = ''; for (let i = 0; i < 6; i++) { s = A64[n % 64] + s; n = Math.floor(n / 64); } return s; };
const ID = cle => id6(H(cle));
const SEP = '\u0001';        // clé composée « français + anglais » quand un même texte français a deux sens
const AMBIGU = '\u0001';     // valeur d'un bloc : « ce texte français a plusieurs sens, lire la clé composée »

const lire = f => fs.readFileSync(f || HTML, 'utf8');
function lignes(html) { const idx = [0]; for (let i = 0; i < html.length; i++) if (html.charCodeAt(i) === 10) idx.push(i + 1); return p => { let lo = 0, hi = idx.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (idx[m] <= p) lo = m; else hi = m - 1; } return lo + 1; }; }

/* Table RAW : lignes « fr|nl|en|de|es » ; les lignes d'un autre format (marqueurs de section) sont ignorées, comme dans l'appli. */
function raw(html) {
  const a = html.indexOf('const RAW=`'); if (a < 0) throw new Error('table RAW introuvable');
  const b = html.indexOf('`;', a), txt = html.slice(a + 11, b), out = []; let pos = a + 11, sec = '';
  for (const l of txt.split('\n')) {
    const p = l.split('|');
    if (p.length === 5) out.push({ fr: p[0], nl: p[1], en: p[2], de: p[3], es: p[4], pos, sec });
    else { const m = /@@\/?([A-Z-]+?)-RAW/.exec(l); if (m) sec = /END|@@\//.test(l) ? '' : m[1]; }
    pos += l.length + 1;
  }
  return { debut: a + 11, fin: b, lignes: out };
}

function scripts(html) {
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g, out = []; let m;
  while ((m = re.exec(html))) { const attr = m[1] || ''; if (/type="text\/plain"|application\/json/.test(attr)) continue; out.push({ debut: m.index + m[0].indexOf('>') + 1, code: m[2], attr }); }
  return out;
}

/* Tuples [fr,nl,en,de,es] écrits dans le code des modules, trouvés par analyse syntaxique.
   Formes reconnues : tableau d'exactement cinq chaînes ; suite d'exactement cinq chaînes dans un tableau plus long (code + cinq langues) ;
   cinq gabarits `…${x}…` (rendus en motifs {1} {2}). Ordre VHF [fr,en,nl,de,es] : repéré par la portée « vhf-js ». */
/* Faux tuples connus (listes de cinq textes français), relus à la main : « premier élément|troisième élément ». */
const EXCLUS = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, 'exclusions.json'), 'utf8')).tuples);
const pur = n => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
function tuples(html) {
  const out = [], rawZone = raw(html);
  for (const sc of scripts(html)) {
    const sf = ts.createSourceFile('x.js', sc.code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), estVhf = /id="vhf-js"/.test(sc.attr); let vhf = false;
    const ajoute = (els, forme) => {
      const pos = sc.debut + els[0].getStart(sf); if (pos >= rawZone.debut && pos < rawZone.fin) return;
      let v, motif = false;
      if (els.every(pur)) v = els.map(e => e.text);
      else {   // gabarits : chaque ${…} devient {n}, dans l'ordre d'apparition du français
        motif = true; const noms = [];
        v = els.map(e => { if (pur(e)) return e.text; let s = e.head.text; for (const sp of e.templateSpans) { const x = sp.expression.getText(sf).replace(/\.replace\(.*\)$/, ''); let k = noms.indexOf(x); if (k < 0) { noms.push(x); k = noms.length - 1; } s += '{' + (k + 1) + '}' + sp.literal.text; } return s; });
      }
      if (new Set(v).size === 1) return;                                   // identique dans les cinq langues : rien à traduire
      if (!v.some(x => /\p{L}/u.test(x))) return;
      if (v.every(x => /^[a-z0-9_:.-]*$/.test(x))) return;                 // identifiants techniques
      if (v.some(x => x === '' || /^(var\(--|#[0-9a-f]{3,8}$)/.test(x)) || v.filter(x => /^[a-z]{1,3}$/.test(x)).length >= 2) return;   // fiches de configuration, pas des traductions
      if (EXCLUS.has(v[0] + '|' + v[2])) return;
      const o = vhf ? [0, 2, 1, 3, 4] : [0, 1, 2, 3, 4];                   // -> ordre fr, nl, en, de, es
      out.push({ fr: v[o[0]], nl: v[o[1]], en: v[o[2]], de: v[o[3]], es: v[o[4]], pos, forme, motif, vhf });
    };
    const visite = n => {
      /* vocabulaire des messages radio : « const V={…} » du module VHF, écrit dans l'ordre fr, en, nl, de, es */
      if (estVhf && ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === 'V' && n.initializer && ts.isObjectLiteralExpression(n.initializer)) { vhf = true; ts.forEachChild(n, visite); vhf = false; return; }
      if (ts.isArrayLiteralExpression(n)) {
        const e = n.elements, chaine = x => pur(x) || ts.isTemplateExpression(x);
        if (e.length === 5 && e.every(chaine)) ajoute([...e], '5');
        else if (e.length > 5) {                                            // suites de chaînes dans un tableau plus long
          let i = 0; while (i < e.length) {
            if (!pur(e[i])) { i++; continue; } let j = i; while (j < e.length && pur(e[j])) j++;
            const n5 = j - i;
            if (n5 === 5 && e.length <= 9) ajoute(e.slice(i, j), e.length + '@' + i);
            else if (n5 === 6 && e.length === 6 && e[0].text.length <= 16) ajoute(e.slice(1, 6), '6@1');   // code + cinq langues
            i = j;
          }
        }
      }
      ts.forEachChild(n, visite);
    };
    visite(sf);
  }
  return out;
}

/* Contexte d'une position du fichier : écran (partie HTML) ou module (dernier commentaire d'en-tête avant la position). */
function contexte(html) {
  const marks = []; let m;
  const reS = /<section[^>]*id="(v-[a-z0-9]+)"|<div id="([a-zA-Z]+Modal)"/g; while ((m = reS.exec(html))) marks.push([m.index, 'écran ' + (m[1] || m[2])]);
  const reC = /\/\* ?=+ ?([^=*]{3,80}?) ?=+ ?\*\/|\/\* ?@@([A-Z][A-Z0-9-]+)[ :]|<script id="([a-z-]+)"/g; while ((m = reC.exec(html))) marks.push([m.index, (m[1] || m[2] || m[3]).trim()]);
  marks.sort((a, b) => a[0] - b[0]);
  return pos => { let lo = 0, hi = marks.length - 1; if (!marks.length || marks[0][0] > pos) return ''; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (marks[mid][0] <= pos) lo = mid; else hi = mid - 1; } return marks[lo][1]; };
}

/* Catalogue : une entrée par clé (texte français, ou français + anglais si le même texte français a deux traductions anglaises). */
function catalogue(html) {
  html = html || lire(); const R = raw(html), T = tuples(html), ctx = contexte(html), ligne = lignes(html);
  const horsRaw = html.slice(0, R.debut - 11) + ' '.repeat(R.fin - R.debut + 11) + html.slice(R.fin);
  const parFr = new Map();
  const pousse = (e, src) => { let l = parFr.get(e.fr); if (!l) parFr.set(e.fr, l = []); let x = l.find(y => y.en === e.en); if (!x) { x = { fr: e.fr, nl: e.nl, en: e.en, de: e.de, es: e.es, src: new Set(), pos: [], motif: /\{\d\}/.test(e.fr) }; l.push(x); } x.src.add(src); x.pos.push(e.pos); if (e.sec) x.sec = e.sec; if (e.motif) x.gabarit = true; if (e.vhf) x.vhf = true; };
  const vuRaw = new Set();
  for (const e of R.lignes) { if (vuRaw.has(e.fr)) continue; vuRaw.add(e.fr); pousse(e, 'raw'); }   // comme l'appli : la première ligne gagne
  for (const e of T) pousse(e, 'tuple');
  const out = [];
  for (const [fr, l] of parFr) for (const x of l) {
    const ambigu = l.length > 1, cle = ambigu ? fr + SEP + x.en : fr;
    let c = x.sec || '';
    if (!c) { let p = x.pos[0]; if (x.src.has('raw') && !x.src.has('tuple')) { const u = x.motif ? -1 : horsRaw.indexOf(fr); p = u; } c = p >= 0 ? ctx(p) : ''; }
    out.push({ id: ID(cle), fr, en: x.en, nl: x.nl, de: x.de, es: x.es, ctx: c, src: [...x.src].join('+'), ambigu, motif: x.motif, gabarit: !!x.gabarit, vhf: !!x.vhf, ligne: ligne(x.pos[0]), n: x.pos.length });
  }
  const ids = new Map(); for (const e of out) { if (ids.has(e.id)) throw new Error('collision d’empreinte entre « ' + e.fr.slice(0, 60) + ' » et « ' + ids.get(e.id).slice(0, 60) + ' »'); ids.set(e.id, e.fr); }
  return out;
}

/* Éléments qui doivent survivre à la traduction : variables, balises, entités, retours à la ligne, puces de début. */
function jetons(s) {
  const t = [];
  for (const re of [/\{\d\}/g, /%[sd]/g, /\$\{[^}]*\}/g, /<\/?[a-zA-Z][^>]*>/g, /&[a-zA-Z]+;|&#\d+;/g, /\n/g]) for (const m of s.match(re) || []) t.push(m.replace(/\s+/g, ' '));
  const p = /^(\s*[•●▬🔔\-–—→←↑↓★☆✓✗⚠]+\s*)/u.exec(s); if (p) t.push('début:' + p[1].trim());
  return t.sort();
}

/* Fichier de traductions d'une langue : « id <tab> traduction », une ligne par clé, \n et \\ échappés. */
const ech = s => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n'), dech = s => s.replace(/\\(\\|n)/g, (m, c) => c === 'n' ? '\n' : '\\');
const fTrad = l => path.join(__dirname, 'traductions', l + '.tsv');
function lireTrad(l) { const m = new Map(), f = fTrad(l); if (!fs.existsSync(f)) return m; for (const x of fs.readFileSync(f, 'utf8').split('\n')) { const i = x.indexOf('\t'); if (i === 6) m.set(x.slice(0, 6), dech(x.slice(7))); } return m; }
function ecrireTrad(l, m, cat) { fs.mkdirSync(path.dirname(fTrad(l)), { recursive: true }); const ordre = new Map(cat.map((e, i) => [e.id, i])); const ks = [...m.keys()].sort((a, b) => (ordre.get(a) ?? 1e9) - (ordre.get(b) ?? 1e9) || (a < b ? -1 : 1)); fs.writeFileSync(fTrad(l), ks.map(k => k + '\t' + ech(m.get(k))).join('\n') + '\n'); }

module.exports = { RACINE, HTML, BASE, AJOUT, DEBUT, FIN, H, ID, id6, SEP, AMBIGU, lire, lignes, raw, scripts, tuples, contexte, catalogue, jetons, ech, dech, fTrad, lireTrad, ecrireTrad };
