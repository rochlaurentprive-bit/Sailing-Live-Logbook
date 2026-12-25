'use strict';
/* Instantané des textes affichés, par langue, sur tout le parcours des écrans.
   Usage : node tools/i18n/instantane.js <dossier www> <fichier de sortie.json> [langues séparées par des virgules] [--court]
           node tools/i18n/instantane.js --compare avant.json apres.json
   Les chiffres sont remplacés par # (les valeurs de la démo bougent) : on compare les mots, pas les mesures. */
const fs = require('fs'), { serve, launch, ouvrir, parcours } = require('./parcours');
const norm = s => s.replace(/\d+([.,:]\d+)*/g, '#');
if (process.argv[2] === '--compare') {
  const A = JSON.parse(fs.readFileSync(process.argv[3])), B = JSON.parse(fs.readFileSync(process.argv[4])); let diff = 0, tot = 0;
  for (const l of Object.keys(A)) for (const e of new Set([...Object.keys(A[l]), ...Object.keys(B[l] || {})])) {
    const a = new Set((A[l][e] || []).map(x => x.join('|'))), b = new Set(((B[l] || {})[e] || []).map(x => x.join('|'))); tot += a.size;
    const moins = [...a].filter(x => !b.has(x)), plus = [...b].filter(x => !a.has(x));
    if (moins.length || plus.length) { diff += moins.length + plus.length; console.log(`[${l}] ${e}`); moins.slice(0, 8).forEach(x => console.log('   - ' + x.slice(0, 160))); plus.slice(0, 8).forEach(x => console.log('   + ' + x.slice(0, 160))); }
  }
  console.log(diff ? `${diff} écart(s) sur ${tot} textes` : `Aucun écart : ${tot} textes identiques`); process.exit(diff ? 1 : 0);
}
(async () => {
  const [, , www, out, langs = 'fr,nl,en,de,es'] = process.argv, court = process.argv.includes('--court');
  const { srv, url } = await serve(www), b = await launch(), S = {};
  for (const l of langs.split(',')) {
    const t0 = Date.now(), P = await ouvrir(b, url, l), R = await parcours(P, { court });
    for (const k in R) R[k] = R[k].map(([a, s]) => [a, norm(s)]);
    S[l] = R; const n = Object.values(R).reduce((s, x) => s + x.length, 0);
    console.log(l, Object.keys(R).length, 'étapes,', n, 'textes,', P.errs.length, 'erreur(s)', ((Date.now() - t0) / 1000).toFixed(0) + ' s'); if (P.errs.length) console.log('  ', P.errs.slice(0, 5));
    await P.context().close();
  }
  fs.writeFileSync(out, JSON.stringify(S)); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
