#!/usr/bin/env node
'use strict';
/* Outil de langues de NOROHE, re-jouable à chaque arrivée de nouveaux textes sur « next ».
   NODE_PATH=$(npm root -g) node tools/i18n/i18n.js <commande>

   extraire                         catalogue de toutes les chaînes traduisibles -> tools/i18n/catalogue/source.jsonl (français, anglais, contexte)
   lots <langue> [--taille 180]     chaînes manquantes de la langue, en lots par module -> tools/i18n/lots/<langue>/NNN-module.jsonl
                [--radio]           inclut le vocabulaire des messages radio (jamais traduit sans source officielle)
   injecter <langue> <fichiers…>    contrôle des lots traduits ({"id","t"[,"src"]} par ligne), fusion dans tools/i18n/traductions/<langue>.tsv, blocs reconstruits
                [--strict]          les avertissements (longueur, texte resté en français) deviennent des refus
   construire                       reconstruit les blocs inertes de www/index.html depuis tools/i18n/traductions/*.tsv
   verifier [langue]                chaînes manquantes, variables ou balises perdues, longueurs excessives, traductions orphelines, blocs périmés
   relire <langue> [fichier.csv]    tableau français / anglais / traduction pour une relecture par une personne dont c'est la langue
   Les cinq langues de base (fr, nl, en, de, es) ne passent pas par cet outil : elles restent dans la table RAW et les tuples du code. */
const fs = require('fs'), path = require('path'), L = require('./lib');
const [, , cmd, ...args] = process.argv, opt = n => args.includes('--' + n), val = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const libres = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--taille'].includes(args[i - 1])));
const dir = (...p) => path.join(__dirname, ...p);
const langue = l => { if (!L.AJOUT.includes(l)) { console.error('Langue attendue : ' + L.AJOUT.join(', ')); process.exit(2); } return l; };

/* Règle de traduction d'une entrée. « radio » : vocabulaire des messages VHF et mots de procédure ; rien sans source officielle. */
const PROC = /\b(MAYDAY|PAN[ -]PAN|S[ÉE]CURIT[ÉE]|SILENCE (MAYDAY|FINI)|PRUDONCE|THIS IS|OVER|OUT|RECEIVED|ROGER|SAY AGAIN|ALL STATIONS|RELAY)\b/;
const regle = e => e.vhf ? 'radio' : PROC.test(e.fr) && PROC.test(e.en) ? 'procedure' : '';
const maxLen = e => { const m = Math.max(e.fr.length, e.nl.length, e.en.length, e.de.length, e.es.length); return e.fr.length <= 40 ? Math.ceil(m * 1.25) + 3 : Math.ceil(m * 1.5) + 10; };

/* Contrôle d'une traduction. Renvoie {err:[…], avert:[…]}. */
function controle(e, t, l, src) {
  const err = [], avert = [];
  if (typeof t !== 'string' || !t.trim()) return { err: ['traduction vide'], avert };
  if (/<\/script|<!--|[\u0000-\u0008\u000b-\u001f]|¤/i.test(t)) err.push('caractères interdits (fin de script, commentaire HTML, caractère de contrôle ou ¤)');
  if (/undefined|\[object /.test(t)) err.push('« undefined » dans le texte');
  const jf = L.jetons(e.fr).join(' '), je = L.jetons(e.en).join(' '), jt = L.jetons(t).join(' ');
  if (jt !== jf && jt !== je) err.push('variables, balises, entités ou puce différentes : attendu « ' + jf + ' », reçu « ' + jt + ' »');
  const bord = s => [/^\s*/.exec(s)[0], /\s*$/.exec(s)[0]].join('|');
  if (bord(t) !== bord(e.fr) && bord(t) !== bord(e.en)) err.push('espaces de début ou de fin différents');
  if (e.gabarit && t.includes('|')) err.push('« | » interdit dans une phrase à valeurs');
  const r = regle(e);
  if (r === 'radio' && t !== e.en && !src) err.push('vocabulaire radio : source officielle exigée (champ "src"), sinon recopier l’anglais');
  if (r === 'procedure') for (const m of e.en.match(new RegExp(PROC.source, 'g')) || []) if (!t.includes(m)) err.push('mot de procédure international « ' + m + ' » absent');
  if (t.length > maxLen(e)) avert.push('longueur ' + t.length + ' > ' + maxLen(e) + ' (plus longue langue existante : ' + Math.max(e.fr.length, e.nl.length, e.en.length, e.de.length, e.es.length) + ')');
  if (t === e.fr && e.fr !== e.en && /\p{L}{4}/u.test(e.fr)) avert.push('identique au français');
  const grec = /[\u0370-\u03ff\u1f00-\u1fff]/.test(t);
  if (l === 'el' && !grec && /\p{Ll}{4}/u.test(t) && t !== e.en && !/^[\p{Lu}\d\s·.,:()/-]+$/u.test(t)) avert.push('aucune lettre grecque');
  if (l !== 'el' && (grec || /[\u0400-\u04ff]/.test(t)) && !/[\u0370-\u03ff]/.test(e.fr + e.en)) err.push('lettres grecques ou cyrilliques inattendues');
  return { err, avert };
}

/* Bloc inerte d'une langue : « empreinte(6) + traduction » par ligne ; « ~motif français|traduction » pour les phrases à valeurs des modules. */
function bloc(l, cat, trad) {
  const lignes = [], ambigus = new Set(); let n = 0;
  for (const e of cat) {
    const t = trad.get(e.id); if (t == null || t === e.en) continue; n++;   // identique à l'anglais : le repli suffit, rien à stocker
    if (e.gabarit) { lignes.push('~' + L.ech(e.fr) + '|' + L.ech(t)); continue; }
    if (e.ambigu && !ambigus.has(e.fr)) { ambigus.add(e.fr); lignes.push(L.ID(e.fr) + '¤'); }
    lignes.push(e.id + L.ech(t));
  }
  return n ? `<script type="text/plain" id="i18n-${l}" data-n="${n}">\n${lignes.join('\n')}\n</script>` : '';
}
function blocs(html, cat) {
  const a = html.indexOf(L.DEBUT), b = html.indexOf(L.FIN); if (a < 0 || b < a) throw new Error('marqueurs @@I18N-BLOCS introuvables dans www/index.html');
  const parts = []; for (const l of L.AJOUT) { const x = bloc(l, cat, L.lireTrad(l)); if (x) parts.push(x); }
  return html.slice(0, a + L.DEBUT.length) + '\n' + parts.map(x => x + '\n').join('') + html.slice(b);
}
const construire = cat => { const html = L.lire(), neuf = blocs(html, cat || L.catalogue(html)); if (neuf !== html) fs.writeFileSync(L.HTML, neuf); return neuf.length - html.length; };

const cmds = {
  extraire() {
    const cat = L.catalogue(); fs.mkdirSync(dir('catalogue'), { recursive: true });
    fs.writeFileSync(dir('catalogue', 'source.jsonl'), cat.map(e => JSON.stringify({ id: e.id, fr: e.fr, en: e.en, ctx: e.ctx, src: e.src, ligne: e.ligne, max: maxLen(e), regle: regle(e) || undefined, ambigu: e.ambigu || undefined })).join('\n') + '\n');
    const o = k => cat.reduce((s, e) => s + Buffer.byteLength(e[k]), 0), par = {}; for (const e of cat) par[e.src] = (par[e.src] || 0) + 1;
    console.log(`${cat.length} chaînes (table RAW : ${par.raw || 0}, tuples des modules : ${par.tuple || 0}, les deux : ${par['raw+tuple'] || 0}) ; français ${(o('fr') / 1024).toFixed(0)} Ko, anglais ${(o('en') / 1024).toFixed(0)} Ko`);
    console.log(`dont ${cat.filter(e => e.motif).length} phrases à valeurs, ${cat.filter(e => e.ambigu).length} à double sens, ${cat.filter(e => regle(e) === 'radio').length} de vocabulaire radio, ${cat.filter(e => regle(e) === 'procedure').length} avec mots de procédure`);
    console.log('-> tools/i18n/catalogue/source.jsonl');
  },
  lots() {
    const l = langue(libres[0]), cat = L.catalogue(), trad = L.lireTrad(l), taille = +val('taille', 180), d = dir('lots', l);
    fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
    const manq = cat.filter(e => !trad.has(e.id) && (opt('radio') || regle(e) !== 'radio')), par = new Map();
    for (const e of manq) { const k = e.ctx || 'divers'; if (!par.has(k)) par.set(k, []); par.get(k).push(e); }
    let n = 0; const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'divers';
    for (const [k, es] of [...par].sort((a, b) => a[1][0].ligne - b[1][0].ligne)) for (let i = 0; i < es.length; i += taille) {
      n++; fs.writeFileSync(path.join(d, String(n).padStart(3, '0') + '-' + slug(k) + '.jsonl'), es.slice(i, i + taille).map(e => JSON.stringify({ id: e.id, fr: e.fr, en: e.en, ctx: e.ctx, max: maxLen(e), regle: regle(e) || undefined })).join('\n') + '\n');
    }
    console.log(`${l} : ${manq.length} chaînes à traduire en ${n} lots -> tools/i18n/lots/${l}/ (déjà traduites : ${cat.filter(e => trad.has(e.id)).length} sur ${cat.length})`);
  },
  injecter() {
    const l = langue(libres[0]), cat = L.catalogue(), parId = new Map(cat.map(e => [e.id, e])), trad = L.lireTrad(l); let ok = 0, refus = 0, av = 0;
    for (const f of libres.slice(1)) for (const [i, ligne] of fs.readFileSync(f, 'utf8').split('\n').entries()) {
      if (!ligne.trim()) continue; let o; try { o = JSON.parse(ligne); } catch (e) { console.log(`REFUS ${f}:${i + 1} JSON illisible`); refus++; continue; }
      const e = parId.get(o.id); if (!e) { console.log(`REFUS ${f}:${i + 1} identifiant inconnu ${o.id}`); refus++; continue; }
      const c = controle(e, o.t, l, o.src);
      if (c.err.length || (opt('strict') && c.avert.length)) { console.log(`REFUS ${f}:${i + 1} ${o.id} « ${e.fr.slice(0, 50)} » : ${[...c.err, ...(opt('strict') ? c.avert : [])].join(' ; ')}`); refus++; continue; }
      if (c.avert.length) { av++; console.log(`avert. ${o.id} « ${e.fr.slice(0, 50)} » -> « ${String(o.t).slice(0, 50)} » : ${c.avert.join(' ; ')}`); }
      trad.set(o.id, o.t); ok++;
    }
    L.ecrireTrad(l, trad, cat); const d = construire(cat);
    console.log(`${l} : ${ok} traductions acceptées (${av} avec avertissement), ${refus} refusées ; ${trad.size} au total ; www/index.html ${d >= 0 ? '+' : ''}${d} caractères`);
    if (refus) process.exitCode = 1;
  },
  construire() { const d = construire(); console.log(`blocs reconstruits : www/index.html ${d >= 0 ? '+' : ''}${d} caractères`); },
  verifier() {
    const html = L.lire(), cat = L.catalogue(html), parId = new Map(cat.map(e => [e.id, e])), langs = libres[0] ? [langue(libres[0])] : L.AJOUT; let mauvais = 0;
    const perime = blocs(html, cat) !== html; if (perime) { console.log('BLOCS PÉRIMÉS : www/index.html ne correspond pas à tools/i18n/traductions (lancer « construire »)'); mauvais++; }
    const aTraduire = cat.filter(e => regle(e) !== 'radio');
    console.log(`catalogue : ${cat.length} chaînes, dont ${cat.length - aTraduire.length} de vocabulaire radio laissées en anglais sauf source`);
    for (const l of langs) {
      const trad = L.lireTrad(l); let err = 0, av = 0; const ex = [];
      for (const [id, t] of trad) { const e = parId.get(id); if (!e) continue; const c = controle(e, t, l, 'x'); if (c.err.length) { err++; if (ex.length < 12) ex.push('  ERREUR ' + id + ' « ' + e.fr.slice(0, 40) + ' » : ' + c.err.join(' ; ')); } else if (c.avert.length) { av++; if (opt('detail') && ex.length < 200) ex.push('  avert. ' + id + ' « ' + e.fr.slice(0, 40) + ' » -> « ' + t.slice(0, 40) + ' » : ' + c.avert.join(' ; ')); } }
      const orph = [...trad.keys()].filter(k => !parId.has(k)).length, manq = aTraduire.filter(e => !trad.has(e.id)).length;
      console.log(`${l} : ${trad.size - orph} traduites, ${manq} manquantes (affichées en anglais), ${err} en erreur, ${av} avertissements, ${orph} orphelines (texte français modifié ou supprimé)`); ex.forEach(x => console.log(x)); mauvais += err;
    }
    if (mauvais) process.exitCode = 1;
  },
  relire() {
    const l = langue(libres[0]), cat = L.catalogue(), trad = L.lireTrad(l), f = libres[1] || dir('lots', 'relecture-' + l + '.csv'), q = s => '"' + String(s).replace(/"/g, '""') + '"';
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '\ufeff' + ['id;module;français;anglais;' + l + ';correction'].concat(cat.filter(e => trad.has(e.id)).map(e => [e.id, q(e.ctx), q(e.fr), q(e.en), q(trad.get(e.id)), ''].join(';'))).join('\n') + '\n');
    console.log('-> ' + f);
  }
};
module.exports = { controle, regle, maxLen, bloc, blocs };
if (require.main === module) {
  if (!cmds[cmd]) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 15).join('\n')); process.exit(cmd ? 2 : 0); }
  cmds[cmd]();
}
