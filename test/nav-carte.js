'use strict';
/* Navigation sur carte : rubrique du pense-bête (fiches, animations, calculatrices) et mode « Naviguer sans GPS » de la carte.
   Les cas chiffrés sont calculés à la main ou par une seconde méthode (voir les commentaires). Réseau externe non requis. */
const T = require('./_dh.js'); const { ok, pause } = T; const fs = require('fs');
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
(async () => {
  const S = await T.start({ vp: { width: 360, height: 780 } }); const P = S.P;
  await P.route('**/*', r => { const u = r.request().url(); return u.startsWith(S.U) || u.startsWith('data:') || u.startsWith('blob:') ? r.continue() : r.abort(); });
  const cons = []; P.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_|vibrate/.test(m.text())) cons.push(m.text()); });

  /* ---------- la rubrique : chaque fiche a son dessin, sa source, son statut, ses cinq langues ---------- */
  const info = await P.evaluate(() => PB.nav.map(f => { const m = NAVC.M[f.id.slice(4)]; return { id: f.id, svg: /<svg[\s\S]*<\/svg>/.test(f.svg()), src: Array.isArray(f.src) && f.src.length === 5 && f.src.every(x => x && x.trim()), rv: f.rv || 0, tx: [f.t, ...f.p].every(t => t.length === 5 && t.every(x => typeof x === 'string' && x.trim())), m: !!m, steps: m && m.steps ? m.steps.length : 0, cap: !m || !m.steps || m.steps.every(s => s[0].length === 5 && s[0].every(x => x && x.trim()) && s[1] > 500), bord: !!(m && m.bord), calc: !!document.createRange().createContextualFragment(f.html ? f.html() : '').querySelector('.nccalc') }; }));
  ok(info.length === 22 && info.every(f => f.svg && f.src && f.tx && f.m && f.rv === 0), `${info.length} fiches : dessin, source en cinq langues, statut « Pas encore relue »`);
  ok(new Set(info.map(f => f.id)).size === info.length, 'identifiants uniques');
  ok(info.filter(f => f.steps >= 3).length === 21 && info.every(f => f.cap), `21 méthodes animées pas à pas, ${info.reduce((s, f) => s + f.steps, 0)} étapes légendées en cinq langues`);
  ok(info.filter(f => f.bord).map(f => f.id).join() === 'nav:relever,nav:alignement,nav:feuleve', 'vues du bord sur la scène marine : relever, alignement, feu qui se lève');
  ok(info.filter(f => f.calc).map(f => f.id.slice(4)).join() === 'rose,caps,derive,feuleve,transport,double,estime,route,vdt', 'neuf calculatrices sur les fiches concernées');
  ok(await P.evaluate(() => HELP_SUBS.some(s => s[0] === 'nav' && s[1].length === 5)), 'la rubrique est dans le pense-bête, en cinq langues');

  /* ---------- la carte fictive ---------- */
  const ch = await P.evaluate(() => { openHelp('ref', 'nav'); const G = NAVC.geom(), P_ = NAVC.PL; return { land: G.depth(300, 40), sea: G.depth(60, 400), banc: G.depth(P_.banc[0], P_.banc[1]), n: [0, 5, 10, 20, 50].map(l => G.iso[l].length), txt: document.querySelector('#ncChart').textContent, d: NAVC.dist(P_.tour, P_.epave), b: NAVC.brg(P_.front, P_.rear), g: NAVC.geo(P_.tour) }; });
  ok(ch.land < 0 && ch.sea > 30 && near(ch.banc, 3.7, 0.15) && ch.n.every(n => n >= 1), `carte fictive : terre, large, banc à ${ch.banc.toFixed(1)} m, isobathes 0, 5, 10, 20, 50 m`);
  ok(/CARTE FICTIVE/.test(ch.txt) && /ne pas naviguer/.test(ch.txt) && /Fl\(3\) 15s 20m 12M/.test(ch.txt), 'cartouche « CARTE FICTIVE », avertissement, libellé du feu');
  /* à la main : tourelle (150 ; 277) et épave (214 ; 334) uc, 30 uc par mille : √(64² + 57²) / 30 = 85,70 / 30 = 2,857 M ; alignement : atan(10,3 / 28,3) = 20,0° */
  ok(near(ch.d, 2.857, 0.005) && near(ch.b, 20, 0.2), 'distance tourelle-épave 2,86 M et alignement à 020° (calcul à la main)');
  /* tourelle : 47°35′ − 277/30′ = 47°25,77′ N ; 9°30′ − 150/(30 × cos 47,47°)′ = 9°30′ − 7,40′ = 9°22,60′ W */
  ok(near((ch.g.lat - 47) * 60, 25.77, 0.01) && near((-ch.g.lon - 9) * 60, 22.60, 0.02), 'position de la tourelle : 47°25,8′ N 9°22,6′ W');

  /* ---------- les formules (cas calculés à la main ou par deux méthodes) ---------- */
  const F = await P.evaluate(() => ({
    e1: NAVC.estime({ cv: 0, vit: 5, min: 60, cd: 90, ck: 2, kp: 5, cu: .5 }), e2: NAVC.estime({ cv: 300, vit: 5, min: 60, der: 5, am: -1, cd: 240, ck: 1 }), e3: NAVC.estime({ cv: 90, vit: 6, min: 30 }),
    s1: NAVC.sail(50, -2, 3, 0), s2: NAVC.sail(50, -2, 0, 6),
    c1: NAVC.cts({ rf: 0, vit: 5, cd: 90, ck: 2.5 }), c2: NAVC.cts({ rf: 38, vit: 5, cd: 90, ck: 1.5 }), c3: NAVC.cts({ rf: 0, vit: 5, cd: 90, ck: 6 }), c4: NAVC.cts({ rf: 90, vit: 5, cd: 90, ck: 2 }),
    t1: NAVC.twoB(30, 60, 2), t2: NAVC.twoB(26, 51, 1), t3: NAVC.twoB(45, 90, 3), t4: NAVC.twoB(60, 30, 2),
    h1: NAVC.horiz(9, 2), h2: NAVC.horiz(20, 2), h3: NAVC.horiz(49, 4),
    v1: NAVC.varAt({ d0: -(3 + 10 / 60), y0: 2026, an: 8, y: 2030 }), v1t: NAVC.fmtVar(NAVC.varAt({ d0: -(3 + 10 / 60), y0: 2026, an: 8, y: 2030 })), v2t: NAVC.fmtVar(NAVC.varAt({ d0: 1.5, y0: 2020, an: -6, y: 2026 })) }));
  /* cap 000° 5 nd, courant portant à l'est 2 nd, 1 h : est 2, nord 5 → route atan(2/5) = 21,80°, vitesse √29 = 5,385 ; doute √(0,25² + 0,5²) = 0,559 */
  ok(near(F.e1.rf, 21.80, 0.01) && near(F.e1.vf, 5.385, 0.001) && near(F.e1.unc, 0.559, 0.001), 'estime avec courant : route fond 021,8°, 5,39 nd, doute 0,56 M');
  /* 300° − 5° (vent de tribord) = 295° ; sans dérive ni courant, 6 nd pendant 30 min à l'est : 3 M, route 090° */
  ok(near(F.e2.rs, 295, 1e-9) && near(F.e3.d, 3, 1e-9) && near(F.e3.rf, 90, 1e-6) && near(F.e3.vf, 6, 1e-9), 'dérive appliquée du côté sous le vent ; estime sans courant : 3 M au 090°');
  /* 3 M à l'est depuis 50° N : Δlon = 3 / cos 50° = 4,667′ → 2°00′ W − 4,667′ = 1°55,33′ W ; 6 M au nord : 50°06′ N */
  ok(near(F.s1.lat, 50, 1e-9) && near((-F.s1.lon - 1) * 60, 55.333, 0.005) && near((F.s2.lat - 50) * 60, 6, 1e-9) && near(F.s2.lon, -2, 1e-9), 'point d’arrivée : 50°00′ N 1°55,33′ W ; 50°06′ N 2°00′ W');
  /* courant par le travers égal à la moitié de la vitesse : sin = 0,5 → 30° ; vitesse fond 5 × cos 30° = 4,330 */
  ok(near(F.c1.cap, 330, 1e-6) && near(F.c1.vf, 4.330, 0.001), 'route à suivre : courant traversier 2,5 nd à 5 nd → 30° de correction, 4,33 nd sur le fond');
  /* route 038°, courant au 090° : angle 52°, sin(corr) = 0,3 × sin 52° = 0,2364 → 13,67° ; cap 024,3° ; vitesse 5 cos 13,67° + 1,5 cos 52° = 4,858 + 0,923 = 5,78 */
  ok(near(F.c2.cap, 24.33, 0.02) && near(F.c2.vf, 5.78, 0.01) && F.c3 === null && near(F.c4.cap, 90, 1e-6) && near(F.c4.vf, 7, 1e-9), 'route à suivre : 024,3° et 5,78 nd ; courant trop fort refusé ; courant dans l’axe : 7 nd');
  /* angle doublé 30° / 60° : triangle isocèle, distance = chemin = 2 ; travers 2 × sin 60° = 1,732. Table 18 de Bowditch (26° / 51°) : 1,04 et 0,81. 45° / 90° : travers = chemin */
  ok(near(F.t1.d2, 2, 1e-9) && near(F.t1.abeam, 1.732, 0.001) && near(F.t2.d2, 1.04, 0.005) && near(F.t2.abeam, 0.81, 0.005) && near(F.t3.abeam, 3, 1e-9) && F.t4 === null, 'deux relèvements : angle doublé, table 18 de Bowditch (1,04 et 0,81), 45° / 90°, angles incohérents refusés');
  /* 2,08 × (3 + 1,4142) = 9,18 ; 2,08 × (4,4721 + 1,4142) = 12,24 ; même formule que la fiche « phare » : 2,08 × (7 + 2) = 18,72 */
  ok(near(F.h1, 9.18, 0.005) && near(F.h2, 12.24, 0.005) && near(F.h3, 18.72, 1e-9), 'feu qui se lève : 9,18 M, 12,24 M, et 18,72 M comme la fiche « Jusqu’où voit-on un phare ? »');
  /* 3°10′ W en 2026, 8′ E par an, en 2030 : 3°10′ − 32′ = 2°38′ W ; 1°30′ E en 2020, 6′ W par an, en 2026 : 1°30′ − 36′ = 0°54′ E */
  ok(F.v1t === '2°38′ W' && F.v2t === '0°54′ E', 'déclinaison corrigée de la variation annuelle : 2°38′ W ; 0°54′ E');

  /* ---------- les calculatrices à l'écran ---------- */
  const fiche = async id => { await P.evaluate(i => { openHelp('ref', 'nav'); pbShow([...document.querySelectorAll('.pbf[data-id]')].find(a => a.dataset.id === i)); }, id); await pause(250); };
  const out = async id => (await P.textContent(`.pbf[data-id="${id}"] .ncout`)).replace(/\s+/g, ' ');
  const fill = async (id, k, v) => P.fill(`.pbf[data-id="${id}"] [data-nck="${k}"]`, String(v));
  const seg = async (id, k, v) => P.click(`.pbf[data-id="${id}"] .ncsg[data-nck="${k}"] button[data-v="${v}"]`);
  await fiche('nav:vdt'); ok(/2,5 M/.test(await out('nav:vdt')) && /En 6 minutes : 0,5 M/.test(await out('nav:vdt')), 'vitesse, distance, temps : 5 nd × 30 min = 2,5 M ; six minutes : 0,5 M');
  await seg('nav:vdt', 'mode', 'v'); await fill('nav:vdt', 'd', 3); await fill('nav:vdt', 't', 45); ok(/Vitesse : 4 nd/.test(await out('nav:vdt')), '3 M en 45 min : 4 nd');
  await seg('nav:vdt', 'mode', 't'); await fill('nav:vdt', 'd', 6); await fill('nav:vdt', 'v', 4); ok(/Durée : 1 h 30 min/.test(await out('nav:vdt')), '6 M à 4 nd : 1 h 30');
  await fill('nav:vdt', 'v', ''); ok((await out('nav:vdt')).trim() === '', 'champ vide : aucun résultat inventé');
  await fiche('nav:caps'); await fill('nav:caps', 'cap', 50); await fill('nav:caps', 'dev', 4); await seg('nav:caps', 'devs', 1); await fill('nav:caps', 'dec', 6); await seg('nav:caps', 'decs', -1);
  ok(/Cap magnétique : 054°/.test(await out('nav:caps')) && /Cap vrai : 048°/.test(await out('nav:caps')) && /2° W/.test(await out('nav:caps')), 'compas 050°, déviation 4° E, déclinaison 6° W : magnétique 054°, vrai 048°, total 2° W');
  await seg('nav:caps', 'mode', 'cc'); await fill('nav:caps', 'cap', 48); ok(/Cap compas : 050°/.test(await out('nav:caps')), 'et retour : vrai 048° → compas 050°');
  await seg('nav:caps', 'mode', 'cv'); await fill('nav:caps', 'cap', 358); await fill('nav:caps', 'dev', 3); await fill('nav:caps', 'dec', 2); await seg('nav:caps', 'decs', 1); ok(/Cap vrai : 003°/.test(await out('nav:caps')), 'passage par le nord : 358° + 3° + 2° = 003°');
  ok(await P.evaluate(() => { const d = decl(); const t = document.querySelector('.pbf[data-id="nav:caps"] .ncout').textContent; return d.v == null || /proposée par l’appli/.test(t); }), 'la déclinaison connue de l’appli est proposée, avec sa provenance');
  await fiche('nav:rose'); await fill('nav:rose', 'y', 2030); ok(/2°38′ W/.test(await out('nav:rose')), 'rose : 3°10′ W 2026 (8′ E) → 2°38′ W en 2030');
  await fiche('nav:derive'); ok(/Route surface : 078°/.test(await out('nav:derive')), 'dérive : 070° + 8° = 078°'); await seg('nav:derive', 'am', -1); ok(/Route surface : 062°/.test(await out('nav:derive')), 'vent de tribord : 070° − 8° = 062°');
  await fiche('nav:route'); ok(/024°/.test(await out('nav:route')) && /5,78 nd/.test(await out('nav:route')), 'route à suivre affichée : 024°, 5,78 nd');
  await fill('nav:route', 'ck', 9); ok(/Courant trop fort/.test(await out('nav:route')), 'courant plus fort que le bateau : route refusée, rien d’inventé');
  await fiche('nav:transport'); ok(/Chemin parcouru : 2,5 M/.test(await out('nav:transport')) && /second relèvement : 3,11 M/.test(await out('nav:transport')), 'transport : 037° puis 357° en route au 090°, 2,5 M parcourus → 3,11 M de l’amer');
  /* 2,5 × sin 53° / sin 40° = 2,5 × 0,7986 / 0,6428 = 3,106 */
  await fiche('nav:double'); ok(/second relèvement : 2 M/.test(await out('nav:double')) && /travers : 1,73 M/.test(await out('nav:double')) && /Angle doublé/.test(await out('nav:double')), 'doublement : 30° puis 60°, 2 M parcourus → 2 M, 1,73 M par le travers');
  await fill('nav:double', 'g2', 20); ok(/Valeurs impossibles/.test(await out('nav:double')), 'second gisement plus petit que le premier : refusé');
  await fiche('nav:feuleve'); ok(/9,18 M/.test(await out('nav:feuleve')), 'feu qui se lève : 9 m et 2 m → 9,18 M');
  await fiche('nav:estime'); const es = await out('nav:estime');
  /* 295° 5 M : est −4,532, nord 2,113 ; courant 240° 1 M : est −0,866, nord −0,5 → est −5,398, nord 1,613 : route 286,6°, 5,63 nd */
  ok(/Route surface : 295° · 5 M/.test(es) && /Route fond : 287° · 5,63 nd/.test(es) && /± 0,56 M/.test(es) && /ordre de grandeur/.test(es), 'point estimé : route surface 295°, route fond 287° à 5,63 nd, doute ± 0,56 M (ordre de grandeur)');
  ok(await P.evaluate(() => Object.keys(NAVC.CALC).every(k => { const c = document.createRange().createContextualFragment(PB.nav.find(f => f.id === 'nav:' + k).html()); return [...c.querySelectorAll('.ncf input')].every(i => i.id && (c.querySelector(`label[for="${i.id}"]`) || i.getAttribute('aria-label'))); })), 'chaque champ a son libellé');

  /* ---------- le lecteur pas à pas ---------- */
  await fiche('nav:fix3');
  const st = () => P.evaluate(() => { const a = document.querySelector('.pbf[data-id="nav:fix3"]'), s = NAVC.state(a); return { k: s.k, t: s.t, idle: s.idle, run: s.run, cap: a.querySelector('.ncstep').textContent, n: a.querySelector('.ncpn').textContent, ins: a.querySelector('.nc-ins').innerHTML.length, ink: a.querySelectorAll('.nc-ink path').length }; });
  let s0 = await st(); ok(s0.idle && /7 étapes/.test(s0.cap) && s0.ink >= 4, 'fiche au repos : image finale (trois droites et le chapeau), invitation à lancer la lecture');
  ok(await P.evaluate(() => [...document.querySelectorAll('.pbf[data-id="nav:fix3"] .ncp button')].every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }) && document.querySelectorAll('.pbf[data-id="nav:fix3"] .ncp .b:not(.sec)').length === 1), 'commandes de 44 px, un seul bouton principal');
  await P.click('.pbf[data-id="nav:fix3"] [data-ncb="next"]'); await pause(3200); s0 = await st(); ok(s0.k === 0 && s0.t === 1 && !s0.run && /Étape 1 sur 7/.test(s0.n) && /trois amers/.test(s0.cap), 'étape suivante : une étape se joue puis s’arrête');
  await P.evaluate(() => NAVC.seek(document.querySelector('.pbf[data-id="nav:fix3"]'), 3, .8)); s0 = await st(); ok(/ncCras/.test(await P.evaluate(() => document.querySelector('.pbf[data-id="nav:fix3"] .nc-ins').innerHTML)) && s0.ink === 1, 'étape 4 : la règle Cras est posée, la première droite se trace');
  await P.click('.pbf[data-id="nav:fix3"] [data-ncb="prev"]'); s0 = await st(); ok(s0.k === 2 && s0.t === 1, 'étape précédente');
  await P.click('.pbf[data-id="nav:fix3"] [data-ncb="play"]'); await pause(700); s0 = await st(); ok(s0.run && s0.k === 3, 'lecture'); await P.click('.pbf[data-id="nav:fix3"] [data-ncb="play"]'); s0 = await st(); ok(!s0.run, 'pause');
  await P.emulateMedia({ reducedMotion: 'reduce' }); await P.evaluate(() => NAVC.idle(document.querySelector('.pbf[data-id="nav:fix3"]')));
  await P.click('.pbf[data-id="nav:fix3"] [data-ncb="play"]'); s0 = await st(); const s1 = (await P.click('.pbf[data-id="nav:fix3"] [data-ncb="next"]'), await st());
  ok(s0.k === 0 && s0.t === 1 && !s0.run && s1.k === 1 && s1.t === 1 && !s1.run, 'animations réduites : chaque étape s’affiche en image fixe, sans mouvement');
  await P.emulateMedia({ reducedMotion: 'no-preference' });
  /* la calculatrice redessine le schéma */
  await fiche('nav:route'); const a0 = await P.evaluate(() => document.querySelector('.pbf[data-id="nav:route"] .nc-hud').textContent); await fill('nav:route', 'rf', 60); await fill('nav:route', 'ck', 2);
  const a1 = await P.evaluate(() => document.querySelector('.pbf[data-id="nav:route"] .nc-hud').textContent); ok(a0 !== a1 && /060°/.test(a1), 'changer une valeur redessine le schéma');
  /* vues du bord : la scène marine est montée et le calque rempli */
  await fiche('nav:relever'); await pause(900);
  ok(await P.evaluate(() => { const a = document.querySelector('.pbf[data-id="nav:relever"]'), c = a.querySelector('.ncv canvas'); return !!c && c.width > 100 && /007° V/.test(a.querySelector('.ncv svg').textContent); }), 'relever un amer : scène marine montée, compas de relèvement et relèvement corrigé sur le calque');
  await fiche('nav:feuleve'); await P.evaluate(() => NAVC.seek(document.querySelector('.pbf[data-id="nav:feuleve"]'), 1, 1)); await pause(500);
  const fl = await P.evaluate(() => { const a = document.querySelector('.pbf[data-id="nav:feuleve"]'); const r = { bord: !a.querySelector('.ncv').hidden && a.querySelector('svg.nc').style.display === 'none' }; NAVC.seek(a, 3, 1); r.table = a.querySelector('.ncv').hidden && a.querySelector('svg.nc').style.display !== 'none'; return r; });
  ok(fl.bord && fl.table, 'feu qui se lève : deux étapes vues du bord, puis la table à cartes');
  await P.keyboard.press('Escape');

  /* ---------- cinq langues, trois thèmes, 360 px ---------- */
  for (const [lang, theme] of [['fr', 'day'], ['fr', 'night'], ['fr', 'red'], ['nl', 'day'], ['en', 'red'], ['de', 'night'], ['es', 'day']]) {
    const bad = await P.evaluate(async ([lang, theme]) => {
      I18N.lang = lang; document.documentElement.dataset.theme = theme; const out = []; openHelp('ref', 'nav'); await new Promise(r => setTimeout(r, 150));
      const pb = document.querySelector('#helpBody .pb'); if (!pb || pb.querySelectorAll('.pbf[data-id]').length !== PB.nav.length) out.push('fiches');
      if (document.documentElement.scrollWidth > innerWidth) out.push('débordement liste');
      for (const a of pb.querySelectorAll('.pbf[data-id]')) {
        pbShow(a); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (/undefined|NaN|\[object/.test(a.innerHTML)) out.push(a.dataset.id + ' texte manquant');
        if (a.scrollWidth > a.clientWidth + 1) out.push(a.dataset.id + ' débordement');
        const st = NAVC.state(a), m = NAVC.M[a.dataset.id.slice(4)];
        if (m.steps && !st) out.push(a.dataset.id + ' lecteur absent');
        if (st) for (let k = 0; k < m.steps.length; k++) { NAVC.seek(a, k, .7); const t = a.querySelector('.ncstep').textContent; if (!t || t.length < 12) out.push(a.dataset.id + ' légende ' + k); if (/undefined|NaN/.test(a.querySelector('.pbdraw').innerHTML)) out.push(a.dataset.id + ' dessin ' + k); if (a.scrollWidth > a.clientWidth + 1) out.push(a.dataset.id + ' débordement étape ' + k); }
        if (st) NAVC.idle(a);
        const x = a.querySelector('.pbx').getBoundingClientRect(); if (x.width < 44 || x.height < 44) out.push(a.dataset.id + ' cible');
        for (const i of a.querySelectorAll('.ncf input,.ncsg button')) { const r = i.getBoundingClientRect(); if (r.height && r.height < 44) out.push(a.dataset.id + ' champ bas'); }
      }
      pbClose(); return out;
    }, [lang, theme]);
    ok(!bad.length, `${lang} ${theme} 360 px : ${bad.slice(0, 6).join(', ') || 'rien à signaler'}`);
  }
  const red = await P.evaluate(() => { I18N.lang = 'fr'; document.documentElement.dataset.theme = 'red'; const cs = getComputedStyle(document.documentElement), hex = ['--nc-paper', '--nc-land', '--nc-sh1', '--nc-ink', '--nc-mag', '--nc-hl', '--nc-est', '--nc-w1', '--nc-gl', '--nc-br1', '--nc-pc1'].map(k => cs.getPropertyValue(k).trim()); document.documentElement.dataset.theme = 'day'; return hex.map(h => { const n = parseInt(h.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r >= g && r >= b && g - b < 60; }); });
  ok(red.every(Boolean), 'thème rouge : carte, table, instruments et tracés tous en nuances de rouge');

  /* ---------- le mode « Naviguer sans GPS » de la carte ---------- */
  await P.evaluate(() => { I18N.lang = 'fr'; pbClose(); go('map'); }); await pause(900);
  ok(await P.evaluate(() => { const b = document.querySelector('#mDr'); return !!b && b.title === 'Naviguer sans GPS' && !!b.closest('#mapMore,#mapBtns') && document.querySelector('#ncPan') === null; }), 'bouton « Naviguer sans GPS » rangé avec les outils de la carte ; rien d’ouvert au quotidien');
  /* à la main : amer A (50° N, 0°) relevé au 000° → le bateau est sur le méridien 0° ; amer B (49°54′ N, 0°09,3′ E) relevé au 090° → sur le parallèle 49°54′ N. Point : 49°54′ N, 0°00′ */
  const fx = await P.evaluate(() => { const f2 = NAVMAP.fix([{ lat: 50, lon: 0, brg: 0, ref: 'V' }, { lat: 49.9, lon: .155, brg: 90, ref: 'V' }]);
    const B = { lat: 51.35, lon: 3.2 }, k = Math.cos(B.lat * Math.PI / 180), am = [NAVC.sail(B.lat, B.lon, 2, 3), NAVC.sail(B.lat, B.lon, -3, 2.5), NAVC.sail(B.lat, B.lon, -1, -3)], br = a => (Math.atan2((a.lon - B.lon) * 60 * k, (a.lat - B.lat) * 60) * 180 / Math.PI + 360) % 360;
    const f3 = NAVMAP.fix(am.map(a => ({ lat: a.lat, lon: a.lon, brg: br(a), ref: 'V' }))), f3e = NAVMAP.fix(am.map((a, i) => ({ lat: a.lat, lon: a.lon, brg: br(a) + [2, -2, 2][i], ref: 'V' })));
    return { f2, f3, f3e, B, par: NAVMAP.fix([{ lat: 50, lon: 0, brg: 40, ref: 'V' }, { lat: 50.1, lon: .1, brg: 221, ref: 'V' }]), c: NAVMAP.trueBrg({ brg: 52, ref: 'C', dev: -2, dec: 1 }), v: NAVMAP.trueBrg({ brg: 52, ref: 'V', dev: -2, dec: 1 }) }; });
  ok(fx.f2.n === 2 && near(fx.f2.lat, 49.9, 1e-6) && near(fx.f2.lon, 0, 1e-6), 'deux relèvements : 49°54′ N 0°00′ (calcul à la main)');
  ok(fx.f3.n === 3 && near(fx.f3.lat, fx.B.lat, 2e-4) && near(fx.f3.lon, fx.B.lon, 2e-4) && fx.f3.hat < 0.03, 'trois relèvements exacts : le point retombe sur le bateau, chapeau nul');
  ok(fx.f3e.hat > 0.1 && fx.f3e.hat < 1 && Math.hypot((fx.f3e.lat - fx.B.lat) * 60, (fx.f3e.lon - fx.B.lon) * 60 * 0.62) < 0.4, `relèvements faussés de 2° : chapeau de ${fx.f3e.hat.toFixed(2)} M, point au centre du triangle`);
  ok(fx.par.par === true && fx.c === 51 && fx.v === 52, 'droites presque parallèles refusées ; 052° compas − 2° + 1° = 051° vrai');
  /* parcours à l'écran : amer touché, relèvement saisi, droite tracée */
  await P.click('#mMore'); await pause(200); await P.click('#mDr'); await pause(400);
  ok(await P.isVisible('#ncPan') && /estimation/.test(await P.textContent('#ncPan .ncmn')), 'le panneau s’ouvre, avec le rappel : la carte officielle fait foi, une position estimée est une estimation');
  ok(await P.evaluate(() => document.querySelectorAll('#ncPan .ncmb .b:not(.sec)').length === 1 && document.documentElement.scrollWidth <= innerWidth), 'un seul bouton principal, pas de débordement à 360 px');
  await P.evaluate(() => { NAVMAP.set({ lops: [], fixes: [], dr: null, prm: {} }); MV.auto = false; MV.z = 11; });
  for (const [dx, dy, b] of [[.62, .2, 34], [.2, .22, 306], [.4, .52, 198]]) {
    await P.click('#ncPan [data-ma="pick"]'); await pause(250); const box = await (await P.$('#map')).boundingBox(); await P.mouse.click(box.x + box.width * dx, box.y + box.height * dy); await pause(350);
    await P.fill('#ncPan [data-m="brg"]', String(b)); await P.click('#ncPan .ncsg[data-m="ref"] button[data-v="V"]'); await P.click('#ncPan [data-ma="add"]'); await pause(250);
  }
  const ui = await P.evaluate(() => ({ n: NAVMAP.state().lops.length, t: document.querySelector('#ncPan').textContent, f: NAVMAP.fix(NAVMAP.state().lops) }));
  ok(ui.n === 3 && /Point par 3 relèvements/.test(ui.t) && /Chapeau/.test(ui.t) && ui.f && ui.f.n === 3, 'trois amers touchés sur la carte, trois droites : le point et le chapeau s’affichent');
  await P.click('#ncPan [data-ma="save"]'); await pause(400);
  const sv = await P.evaluate(() => ({ fx: NAVMAP.state().fixes, lops: NAVMAP.state().lops.length, msg: document.querySelector('#ncPan .ncmm').textContent, log: (cur && cur.log || []).filter(e => e.nc && e.nc.k === 'obs').map(e => e.note) }));
  ok(sv.fx.length === 1 && sv.fx[0].kind === 'obs' && sv.lops === 0 && /Point observé enregistré/.test(sv.msg), 'point observé enregistré');
  ok(sv.log.length === 1 && /Point observé \(3 relèvements\)/.test(sv.log[0]), 'et noté dans le journal du trajet en cours');
  /* l'estime : cap 090° vrai, 6 nd, sans courant, partie il y a 30 min de 50° N 2° W → 1°55,33′ W ; doute √(0,15² + 0,25²) = 0,292 M */
  const dr = await P.evaluate(() => { const t0 = NOW(); NAVMAP.set({ dr: { t0: t0 - 1800000, lat: 50, lon: -2, src: 'obs', unc0: 0, cv: 90, vit: 6, der: 0, am: 1, cd: 0, ck: 0, kp: 5, cu: .5 } });
    const a = NAVMAP.drAt(t0), b = NAVMAP.drAt(t0 + 1800000), c = NAVMAP.drAt(t0 + 3 * 3600000); NAVMAP.set({ dr: Object.assign({}, NAVMAP.state().dr, { cd: 180, ck: 2 }) }); const d = NAVMAP.drAt(t0);
    return { a, b, c, d }; });
  ok(near(dr.a.lat, 50, 1e-6) && near((-dr.a.lon - 1) * 60, 55.333, 0.01) && near(dr.a.unc, 0.292, 0.002), 'estime sans courant : 50°00′ N 1°55,33′ W après 30 min, doute 0,29 M');
  ok(dr.b.unc > dr.a.unc * 1.9 && dr.c.unc > dr.b.unc * 2.9, `le doute grandit avec le temps : ${dr.a.unc.toFixed(2)} M, ${dr.b.unc.toFixed(2)} M, ${dr.c.unc.toFixed(2)} M`);
  /* avec un courant portant au sud de 2 nd pendant 30 min : 1 M plus au sud, soit 49°59′ N */
  ok(near((50 - dr.d.lat) * 60, 1, 0.001) && near((-dr.d.lon - 1) * 60, 55.333, 0.02), 'estime avec courant : 1 M plus au sud, 49°59′ N');
  /* distinction visuelle : carré violet en tirets, libellé ESTIMÉE ; jamais la forme du bateau GPS */
  await P.evaluate(() => { const g = { lat: D.lat, lon: D.lon }; NAVMAP.set({ dr: { t0: NOW() - 3600000, lat: g.lat + .06, lon: g.lon - .12, src: 'gps', unc0: 0, cv: 80, vit: 5, der: 0, am: 1, cd: 0, ck: 0, kp: 5, cu: .5 } }); MV.auto = false; MV.lat = g.lat; MV.lon = g.lon; MV.z = 11; NAVMAP.action('tab', { dataset: { t: 'e' } }); NAVMAP.action('fold'); renderMap(); });
  await pause(500);
  const px = await P.evaluate(() => { renderMap(); const L = NAVMAP._last, c = document.querySelector('#map'), k = c.width / c.clientWidth, g = c.getContext('2d'), at = (x, y) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data].slice(0, 3); return { L, edges: [at(L.x - 9, L.y + 4), at(L.x + 9, L.y - 4), at(L.x - 4, L.y - 9), at(L.x + 4, L.y + 9)], boat: (() => { const p = toXY({ lat: D.lat, lon: D.lon }); return Math.hypot(p[0] - L.x, p[1] - L.y); })() }; });
  ok(px.L && px.L.color === '#7a3fb3' && px.edges.filter(e => Math.abs(e[0] - 122) < 30 && Math.abs(e[1] - 63) < 30 && Math.abs(e[2] - 179) < 30).length >= 3 && px.L.r > 3 && px.boat > 60, 'point estimé : carré violet et cercle de doute sur la carte, distinct de la position GPS');
  ok(/ESTIMÉE/.test(await P.evaluate(() => { NAVMAP.action('fold'); return document.querySelector('#ncPan .ncmest').textContent; })) && /ordre de grandeur/.test(await P.textContent('#ncPan .ncmest')), 'libellé « ESTIMÉE » et doute « ordre de grandeur » dans le panneau');
  /* les instruments du bord sont proposés, jamais appliqués d'office */
  const ins = await P.evaluate(() => ({ t: (document.querySelector('#ncPan .ncminst') || {}).textContent || '', cap: document.querySelector('#ncPan [data-m="cap"]').value }));
  ok(/Proposé par les instruments du bord/.test(ins.t) && ins.cap === '', 'cap et vitesse des instruments proposés et marqués comme tels, champs laissés vides');
  await P.click('#ncPan [data-ma="inst"]'); await pause(200); ok(await P.evaluate(() => +document.querySelector('#ncPan [data-m="cap"]').value >= 0 && document.querySelector('#ncPan [data-m="cap"]').value !== '' && document.querySelector('#ncPan [data-m="vit"]').value !== ''), '« Reprendre ces valeurs » remplit le cap et la vitesse');
  /* un nouveau point observé recale l'estime */
  const rc = await P.evaluate(() => { NAVMAP.set({ lops: [{ lat: 50, lon: 0, brg: 0, ref: 'V', t: Date.now() }, { lat: 49.9, lon: .155, brg: 90, ref: 'V', t: Date.now() }] }); NAVMAP.action('save'); const d = NAVMAP.state().dr; return { lat: d.lat, lon: d.lon, src: d.src, msg: document.querySelector('#ncPan .ncmm').textContent }; });
  ok(near(rc.lat, 49.9, 1e-6) && near(rc.lon, 0, 1e-6) && rc.src === 'obs' && /recalée/.test(rc.msg), 'un point observé recale l’estime : elle repart de lui');
  await P.click('#ncPan [data-ma="tab"][data-t="e"]'); await P.click('#ncPan [data-ma="log"]'); await pause(300);
  ok(await P.evaluate(() => (cur.log || []).some(e => e.nc && e.nc.k === 'est' && /Position ESTIMÉE/.test(e.note)) && NAVMAP.state().fixes.some(x => x.kind === 'est')), 'position estimée notée dans le journal, libellée ESTIMÉE');
  /* sauvegarde JSON et restauration */
  const dp = P.waitForEvent('download'); await P.evaluate(() => download('carnet-sauvegarde.json', '{"v":2,"trips":[]}', 'application/json')); const dl = await dp; const file = '/tmp/navc-sauvegarde.json'; await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8')); ok(bk.navc && bk.navc.fixes.length >= 3 && bk.navc.fixes.some(x => x.kind === 'obs') && bk.navc.fixes.some(x => x.kind === 'est') && bk.navc.dr, 'la sauvegarde JSON contient les points observés, estimés et l’estime en cours');
  const nb = bk.navc.fixes.length; await P.evaluate(() => NAVMAP.set({ fixes: [], dr: null, lops: [] })); await P.evaluate(() => go('set')); await P.setInputFiles('#bImport', file); await pause(800);
  await P.evaluate(() => { const m = [...document.querySelectorAll('button')].find(b => /^OK$/i.test(b.textContent.trim()) && b.offsetParent); if (m) m.click(); });
  ok(await P.evaluate(n => NAVMAP.state().fixes.length === n && !!NAVMAP.state().dr, nb), 'restauration : les points et l’estime reviennent');
  ok(await P.evaluate(() => { const o = JSON.parse(localStorage.getItem('navc')); return o.fixes.length > 0; }), 'tout reste sur l’appareil (localStorage « navc »)');
  /* perte du GPS : une proposition discrète, jamais d'activation automatique */
  P.on('dialog', d => d.accept());
  const ask = await P.evaluate(() => { NAVMAP.set({ dr: null }); NAVMAP.open(false); go('map'); const keep = T.lat; T.lat = NOW() - 185000; NAVMAP.tick(); const a = document.querySelector('#ncAsk'), r = { t: a ? a.textContent : '', open: NAVMAP.ui().open, dr: !!NAVMAP.state().dr, w: a ? a.getBoundingClientRect().width : 0 }; T.lat = keep; return r; });
  ok(/Plus de position GPS depuis 3 min/.test(ask.t) && !ask.open && !ask.dr && ask.w <= 360, 'GPS muet depuis 3 min : proposition discrète, le mode ne s’ouvre pas tout seul');
  await P.click('#ncAsk [data-ask="open"]'); await pause(400);
  ok(await P.evaluate(() => NAVMAP.ui().open && NAVMAP.ui().tab === 'e' && !NAVMAP.state().dr && /GPS/.test(document.querySelector('#ncPan').textContent)), 'acceptée : le volet Estime s’ouvre, départ proposé au dernier point GPS, rien ne démarre sans l’utilisateur');
  await P.evaluate(() => { NAVMAP.open(false); NAVMAP.set({ fixes: [], dr: null, lops: [] }); });
  /* cinq langues du mode carte */
  const lg = await P.evaluate(() => { const out = []; for (const l of ['fr', 'nl', 'en', 'de', 'es']) { I18N.lang = l; NAVMAP.set({ lops: [{ lat: 50, lon: 0, brg: 0, ref: 'C', dev: 1, dec: -2, t: Date.now() }], dr: { t0: NOW() - 600000, lat: 50, lon: 0, src: 'man', unc0: 0, cv: 10, vit: 5, der: 0, am: 1, cd: 90, ck: 1, kp: 5, cu: .5 } }); NAVMAP.open(true); for (const t of ['b', 'e']) { NAVMAP.action('tab', { dataset: { t } }); const p = document.querySelector('#ncPan'); if (/undefined|NaN|\[object/.test(p.innerHTML)) out.push(l + t + ' texte'); if (p.scrollWidth > p.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) out.push(l + t + ' débordement'); } } I18N.lang = 'fr'; NAVMAP.open(false); NAVMAP.set({ fixes: [], dr: null, lops: [] }); return out; });
  ok(!lg.length, `mode carte en cinq langues, 360 px : ${lg.join(', ') || 'rien à signaler'}`);
  ok(!S.errs.length && !cons.length, `aucune erreur de page ni de console${S.errs.length || cons.length ? ' : ' + S.errs.concat(cons).slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${T.count()} vérifications réussies`); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
