'use strict';
const { start, ok, count } = require('./_dh');
(async () => {
  const T = await start(), P = T.P;
  const tx = (t, lang) => P.evaluate(([t, l]) => { VHF.set({ lang: l || 'en' }); return VHF.text(t); }, [t, lang]);
  await P.evaluate(() => { IDENT.set('call', 'ON4ABC'); IDENT.set('reg', 'B-1234'); IDENT.set('type', 'sail'); const s = IDENT.S(); s.crew.length = 0; s.crew.push({ id: 'a', first: 'A', last: 'B', aboard: true }, { id: 'b', first: 'C', last: 'D', aboard: true }, { id: 'c', first: 'E', last: 'F', aboard: true }); IDENT.save(); VHF.set({ nature: 'flood', assist: 'imm', hz: 'haz1', nights: '1' }); });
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
  ok(/\[call sign\]/.test(await tx('mayday')) && /\[roepnaam\]/.test(await tx('mayday', 'nl')) && /\[indicatif\]/.test(await tx('mayday', 'fr')) && (await P.evaluate(() => VHF.missing('mayday').length)) > 0, 'indicatif manquant : blanc explicite dans la langue du message et liste des champs à compléter');
  /* MOB actif */
  await P.evaluate(() => { MOB = { active: true, t: Date.now(), lat: 47.1, lon: -3.2 }; });
  await P.evaluate(() => VHF.open('mayday')); const mob = await tx('mayday'); ok(/MAN OVERBOARD/.test(mob), 'MOB actif : « homme à la mer » prérempli');
  ok(/47° 06\.00′ N/.test(mob), 'MOB actif : position du MOB présente et distincte de la position actuelle');
  await P.evaluate(() => { MOB = null; });
  /* ---------- données absentes : jamais un mot nu ni une valeur jamais choisie ---------- */
  await P.evaluate(() => { ['name', 'call', 'mmsi', 'type', 'loa', 'hull', 'deck', 'marks', 'draft', 'air'].forEach(k => IDENT.set(k, '')); IDENT.set('name', ''); const s = IDENT.S(); s.crew.length = 0; IDENT.save(); cfg.boat = ''; cfg.aisMe = ''; VHF.set({ nature: '', assist: '', hz: '', nights: '', stn: '', chan: '', eta: '', intent: '', aT: '', rName: '', rPos: '', rNat: '', rAs: '', rT: '', rf: '', rb: '', rd: '', hzx: '', wch: '' }); });
  const CAS = [['mayday'], ['panpan'], ['panpan', { wch: '67' }], ['securite'], ['securite', { hz: 'haz3' }], ['relay'], ['cancel'], ['routine', { req: 'berth' }], ['routine', { req: 'lock' }], ['routine', { req: 'bridge' }], ['routine', { req: 'ship' }], ['check']];
  const holes = () => P.evaluate(C => C.map(([t, o]) => { VHF.set(Object.assign({ hz: '', req: 'berth', wch: '' }, o || {})); const L = VHF.compose(t).flatMap(s => s.lines || []); return { c: t + (o ? ' ' + Object.values(o)[0] : ''), h: [...new Set(L.flatMap(l => l.p.filter(q => q && q.h).map(q => q.h)))], nu: L.map(l => l.p.map(q => typeof q === 'string' ? q : '[' + q.l + ']').join('')).filter(x => ['BATEAU', 'VESSEL', 'VAARTUIG', 'FAHRZEUG', 'EMBARCACIÓN', 'undefined', 'null'].includes(x.trim()) || /undefined|null|NaN/.test(x)) }; }), CAS);
  const H = await holes(); if (process.env.TABLE) console.log(H.map(r => r.c + ' : ' + r.h.join(', ')).join('\n'));
  const need = { mayday: ['name', 'call', 'mmsi', 'nat', 'as', 'n', 'd'], 'panpan': ['name', 'call', 'mmsi', 'nat', 'as', 'n', 'd'], securite: ['name', 'call', 'mmsi', 'hz'], 'securite haz3': ['hzx'], relay: ['name', 'call', 'mmsi', 'rT', 'rName', 'rPos', 'rNat', 'rAs'], cancel: ['name', 'call', 'mmsi', 'aT'], 'routine berth': ['stn', 'name', 'chan', 'd', 'n', 'eta', 'nights'], 'routine lock': ['stn', 'name', 'chan', 'd'], 'routine bridge': ['d'], 'routine ship': ['intent'], check: ['stn', 'name'] };
  for (const r of H) { ok(r.nu.length === 0 && (need[r.c] || []).every(k => r.h.includes(k)), r.c + ' : donnée absente = étiquette (' + r.h.join(' ') + ')'); }
  ok(await P.evaluate(() => { IDENT.set('type', 'sail'); VHF.set({ lang: 'fr' }); const a = VHF.text('mayday'); IDENT.set('type', ''); IDENT.set('loa', '11.5'); const b = VHF.text('mayday'), c = (VHF.set({ lang: 'en' }), VHF.text('mayday')); IDENT.set('loa', ''); return /\nVOILIER\n/.test(a) && /\n\[type de bateau\], 11,5 MÈTRES\n/.test(b) && /\n\[type of vessel\], 11\.5 METRES\n/.test(c); }), 'type seul : « VOILIER » ; type inconnu : étiquette, jamais le mot générique');
  ok(await P.evaluate(() => { VHF.open('mayday'); const o = document.querySelector('#vf_nature option:checked'); return o && o.value === ''; }), 'nature jamais choisie : « à choisir » dans la liste');
  ok(await P.evaluate(() => { localStorage.setItem('vhfSet', JSON.stringify({ nature: 'flood', assist: 'imm', hz: 'haz1', nights: '1' })); return true; }), 'ancien réglage posé');
  await P.reload(); await T.pause(2500);
  ok(await P.evaluate(() => { const s = VHF.get(); return s.nature === '' && s.assist === '' && s.hz === '' && s.nights === '' && s.v === 2; }), 'réglages d’avant : les valeurs d’office sont effacées une fois');
  /* ---------- cohérence de langue : aucun mot d'une autre langue dans le corps du message ---------- */
  for (const filled of [false, true]) {
    const mix = await P.evaluate(([C, filled]) => {
      if (filled) { IDENT.set('name', 'Mon voilier'); IDENT.set('call', 'ON4ABC'); IDENT.set('mmsi', '205123456'); IDENT.set('type', 'sail'); IDENT.set('loa', '11'); IDENT.set('draft', '1.8'); IDENT.set('air', '16'); const s = IDENT.S(); s.crew.push({ id: 'a', first: 'A', last: 'B', aboard: true }); IDENT.save(); }
      const L = ['fr', 'en', 'nl', 'de', 'es'], I = { fr: 0, en: 1, nl: 2, de: 3, es: 4 }, V = VHF.V;
      /* formules et abréviations internationales, gardées dans toutes les langues */
      const INT = new Set('MAYDAY RELAY PAN SECURITE THIS IS OVER OUT ALL STATIONS PLEASE GO TO CHANNEL CANCEL MY DISTRESS ALERT OF RADIO CHECK MMSI UTC EPIRB PLB AIS MOB'.split(' '));
      const words = s => String(s).toUpperCase().split(/[^A-ZÀ-ÖØ-ÞẞŒ]+/).filter(w => w.length > 1);
      const voc = l => { const out = new Set(), add = s => words(s).forEach(w => out.add(w)); const walk = o => Array.isArray(o) && o.length === 5 && typeof o[0] === 'string' ? add(o[I[l]]) : Array.isArray(o) ? add(Object.values(o[I[l]] || {}).join(' ')) : Object.values(o).forEach(walk); walk(V); VHF.DG[l].forEach(add); add(VHF.DEC[l]); return out; };
      const VOC = Object.fromEntries(L.map(l => [l, voc(l)])), bad = [];
      const user = new Set(words('Mon voilier ON4ABC'));
      let n = 0;
      for (const app of L) { I18N.setLang(app);
        for (const msg of L) { if (msg === app) continue;
          for (const [t, o] of C) for (const nat of [...VHF.NAT, '']) { if (nat && !['mayday', 'panpan'].includes(t)) continue;
            VHF.set(Object.assign({ lang: msg, nature: nat, assist: nat ? VHF.ASS[VHF.NAT.indexOf(nat) % VHF.ASS.length] : '', hz: '', req: 'berth', wch: '' }, o || {}));
            for (const ln of VHF.compose(t).flatMap(s => s.lines || [])) {
              const body = ln.p.map(q => typeof q === 'string' ? q : q.l).join('') + ' ' + (ln.sp || ''); n++;
              for (const w of words(body)) if (!VOC[msg].has(w) && !INT.has(w) && !user.has(w) && L.some(x => x !== msg && VOC[x].has(w)) && !/^(ALFA|BRAVO|CHARLIE|DELTA|ECHO|FOXTROT|GOLF|HOTEL|INDIA|JULIETT|KILO|LIMA|MIKE|NOVEMBER|OSCAR|PAPA|QUEBEC|ROMEO|SIERRA|TANGO|UNIFORM|VICTOR|WHISKY|YANKEE|ZULU)$/.test(w)) bad.push(app + '>' + msg + ' ' + t + ' ' + w);
              for (const q of ln.p) if (q && q.h && q.l !== V.h[q.h][I[msg]]) bad.push(msg + ' étiquette ' + q.h + ' ' + q.l);
            } } } }
      I18N.setLang('fr'); return { bad: [...new Set(bad)].slice(0, 30), n };
    }, [CAS, filled]);
    ok(mix.bad.length === 0 && mix.n > 1000, 'aucun mot d’une autre langue dans le corps (' + (filled ? 'identité remplie' : 'identité vide') + ', ' + mix.n + ' lignes) ' + mix.bad.join(' | '));
  }
  /* le dernier élément de l'écran reste au-dessus de la barre de navigation */
  for (const w of [360, 390]) {
    await P.setViewportSize({ width: w, height: 780 });
    for (const t of ['mayday', 'routine', 'cancel']) {
      await P.evaluate(t => { VHF.set({ type: t }); VHF.open(t); }, t); await T.pause(400); await P.evaluate(() => scrollTo(0, 1e6)); await T.pause(300);
      ok(await P.evaluate(() => { const n = document.querySelector('nav').getBoundingClientRect().top; const b = Math.max(...[...document.querySelectorAll('#v-vhf .mbt, #v-vhf .mbwarn, #v-vhf .vasn, #v-vhf .vln')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().bottom)); return b <= n && document.documentElement.scrollWidth <= innerWidth; }), w + ' px, ' + t + ' : fin de défilement entièrement visible');
    }
  }
  await P.setViewportSize({ width: 1440, height: 900 });
  /* écran */
  await P.evaluate(() => VHF.open('mayday')); await T.pause(700);
  ok(await P.evaluate(() => { const e = document.getElementById('v-vhf'); return e.classList.contains('on') && e.getBoundingClientRect().width > 900 }), 'écran VHF affiché');
  ok(T.errs.length === 0, 'aucune erreur JavaScript ' + T.errs.join('|'));
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
