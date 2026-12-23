'use strict';
const { start, ok, count } = require('./_dh');
(async () => {
  const T = await start(), P = T.P;
  const tx = (t, lang) => P.evaluate(([t, l]) => { VHF.set({ lang: l || 'en' }); return VHF.text(t); }, [t, lang]);
  await P.evaluate(() => { IDENT.set('call', 'ON4ABC'); IDENT.set('reg', 'B-1234'); IDENT.set('type', 'sail'); const s = IDENT.S(); s.crew.length = 0; s.crew.push({ id: 'a', first: 'A', last: 'B', aboard: true }, { id: 'b', first: 'C', last: 'D', aboard: true }, { id: 'c', first: 'E', last: 'F', aboard: true }); IDENT.save(); });
  const m = await tx('mayday'); if (process.env.DBG) console.log(JSON.stringify(m));
  ok(/MAYDAY MAYDAY MAYDAY\nTHIS IS\nALBATROS ALBATROS ALBATROS\nON4ABC\nMMSI 205 123 456/.test(m), 'Mayday : appel MAYDAY x3, THIS IS, nom x3, indicatif, MMSI');
  ok(/\nMAYDAY ALBATROS\nON4ABC\nMMSI 205 123 456\nPOSITION\n\d\d° \d\d\.\d\d′ [NS]/.test(m), 'Mayday : message avec nom une seule fois et position degrés-minutes');
  ok(/UTC \d\d:\d\d/.test(m) && /PERSONS ON BOARD 3/.test(m) && /OVER$/.test(m), 'Mayday : heure UTC, 3 personnes à bord (carnet d’équipage), OVER');
  ok(!/\[indicatif\]/.test(m), 'indicatif renseigné : aucun blanc');
  const pp = await tx('panpan'); ok(/^Message d’urgence[^\n]*\nPAN PAN PAN PAN PAN PAN\nALL STATIONS ALL STATIONS ALL STATIONS\nTHIS IS/.test(pp), 'Pan Pan : PAN PAN x3, ALL STATIONS x3');
  const sc = await tx('securite'); ok(/\nSECURITE SECURITE SECURITE\nALL STATIONS/.test(sc), 'Sécurité : SECURITE x3');
  const rl = await tx('relay'); ok(/MAYDAY RELAY MAYDAY RELAY MAYDAY RELAY/.test(rl) && /I AM NOT IN DISTRESS/.test(rl), 'Mayday Relay');
  const ca = await tx('cancel'); ok(/PLEASE CANCEL MY DISTRESS ALERT OF \[hh:mm UTC\]/.test(ca), 'Annulation : formule UIT avec heure à compléter');
  const ro = await tx('routine'); ok(/THIS IS\nALBATROS ALBATROS\n/.test(ro) && /OVER/.test(ro) && !/ALBATROS ALBATROS ALBATROS/.test(ro), 'Appel de routine : nom répété 2 fois, jamais 3');
  const ch = await tx('check'); ok(/RADIO CHECK\nOVER/.test(ch), 'Essai radio');
  ok(await P.evaluate(() => VHF.spell('ON4')) === 'OSCAR NOVEMBER FOWER', 'épellation OACI + chiffres SMCP');
  ok(await P.evaluate(() => VHF.spell('J')) === 'JULIETT', 'JULIETT à deux T');
  const mf = await tx('mayday', 'fr'), mn = await tx('mayday', 'nl'), md = await tx('mayday', 'de'), me = await tx('mayday', 'es');
  ok(/MAYDAY MAYDAY MAYDAY\nTHIS IS/.test(mf + mn + md + me) && /VOIE D’EAU/.test(mf) && /WATERINBRAAK/.test(mn) && /WASSEREINBRUCH/.test(md) && /VÍA DE AGUA/.test(me), 'message en FR/NL/DE/ES, formules internationales conservées');
  /* position absente / périmée */
  const np = await P.evaluate(() => { VHF.set({ lang: 'en' }); T.lat = T.lon = NOW() - 60000; return VHF.text('mayday'); });
  ok(/POSITION UNKNOWN/.test(np) && !/\d\d° \d\d\.\d\d/.test(np), 'GPS périmé : « POSITION UNKNOWN », aucune ancienne position');
  /* champs manquants */
  await P.evaluate(() => IDENT.set('call', ''));
  ok(/\[indicatif\]/.test(await tx('mayday')) && (await P.evaluate(() => VHF.missing('mayday').length)) > 0, 'indicatif manquant : blanc explicite [indicatif] et liste des champs à compléter');
  /* MOB actif */
  await P.evaluate(() => { MOB = { active: true, t: Date.now(), lat: 47.1, lon: -3.2 }; });
  await P.evaluate(() => VHF.open('mayday')); const mob = await tx('mayday'); ok(/MAN OVERBOARD/.test(mob), 'MOB actif : « homme à la mer » prérempli');
  ok(/47° 06\.00′ N/.test(mob), 'MOB actif : position du MOB présente et distincte de la position actuelle');
  await P.evaluate(() => { MOB = null; });
  /* écran */
  await P.evaluate(() => VHF.open('mayday')); await T.pause(700);
  ok(await P.evaluate(() => { const e = document.getElementById('v-vhf'); return e.classList.contains('on') && e.getBoundingClientRect().width > 900 }), 'écran VHF affiché');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
