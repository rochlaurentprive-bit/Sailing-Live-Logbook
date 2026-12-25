'use strict';
/* Instantané des textes affichés, par langue, sur tout le parcours des écrans.
   Usage : node tools/i18n/instantane.js <dossier www> <fichier de sortie.json> [langues séparées par des virgules] [--court]
           node tools/i18n/instantane.js --compare avant.json apres.json
   Les chiffres sont remplacés par # (les valeurs de la démo bougent) : on compare les mots, pas les mesures. */
const fs = require('fs'), { serve, launch, ouvrir, parcours } = require('./parcours');
const norm = s => s.replace(/\d+([.,:]\d+)*/g, '#');
if (process.argv[2] === '--compare') {
  /* --compare avant.json apres.json [avant-bis.json] : par langue, l'ensemble des textes vus sur tout le parcours.
     Avec un second relevé « avant », les textes qui bougent d'un passage à l'autre (états de la démo) sont écartés :
     on signale tout texte stable disparu et tout texte nouveau jamais vu avant. */
  const lis = f => JSON.parse(fs.readFileSync(f)), tous = S => { const o = {}; for (const l in S) { o[l] = new Set(); for (const e in S[l]) for (const x of S[l][e]) o[l].add(x.join('|')); } return o; };
  const A = tous(lis(process.argv[3])), B = tous(lis(process.argv[4])), A2 = process.argv[5] ? tous(lis(process.argv[5])) : A; let diff = 0, tot = 0;
  for (const l of Object.keys(A)) {
    if (!B[l]) continue; const stable = [...A[l]].filter(x => A2[l].has(x)); tot += stable.length;
    const moins = stable.filter(x => !B[l].has(x)), plus = [...B[l]].filter(x => !A[l].has(x) && !A2[l].has(x)); diff += moins.length + plus.length;
    console.log(`[${l}] ${stable.length} textes stables, ${moins.length} disparus, ${plus.length} nouveaux`);
    moins.slice(0, 40).forEach(x => console.log('   - ' + x.slice(0, 170))); plus.slice(0, 40).forEach(x => console.log('   + ' + x.slice(0, 170)));
  }
  console.log(diff ? `${diff} écart(s) sur ${tot} textes stables` : `Aucun écart : ${tot} textes identiques`); process.exit(diff ? 1 : 0);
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
