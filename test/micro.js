/* « Écouter autour de moi » : le détecteur écoute les sons que le lecteur synthétise (rendus hors ligne, aucun micro), avec et sans bruit */
const T = require('./_dh.js'); const { ok, pause } = T;
(async () => {
  const S = await T.start({ vp: { width: 390, height: 844 } }); const P = S.P;
  const r = await P.evaluate(async () => {
    const cartes = PB.snd.filter(f => f.q !== 0), graine = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
    async function un(f, gain, bruit, essai) {
      const suite = PBSON.suite(/data-pbson="([^"]*)"/.exec(f.html())[1]), id = f.id.split(':')[1], voix = PBSV[id] || 'moyen', sr = 44100;
      const off = new OfflineAudioContext(1, Math.ceil((suite.reduce((a, x) => a + x[1] + 1, 0) + 6) * sr), sr); PBSON.a = off; PBSON.out = PBSON.chaine(off);
      let at = 1.5; for (const [k, d] of suite) { if (k === 'c') PBSON.cloche(at, d); else if (k === 's') PBSON.coup(at); else if (k === 'g') PBSON.gong(at, d); else PBSON.corne(at, d, voix); at += d + 1; }
      const x = (await off.startRendering()).getChannelData(0), R = graine(1234 + essai * 77 + id.length);
      let crete = 0; for (const v of x) crete = Math.max(crete, Math.abs(v)); let e = 0, n = 0; for (const v of x) if (Math.abs(v) > crete * .1) { e += v * v; n++; } const rms = Math.sqrt(e / n);
      /* bruit : blanc et grondement de vent dans les basses, à un rapport signal sur bruit donné */
      let lp = 0; const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { let v = x[i] * gain; if (bruit !== null) { const w = R() * 2 - 1; lp += (R() * 2 - 1 - lp) * .03; v += (w * .45 + lp * 5) * rms * gain * Math.pow(10, -bruit / 20) * 1.6; } y[i] = v; }
      const det = pbDetecteur(sr); for (let i = 0; i < y.length; i += 2048) det.pousser(y.subarray(i, i + 2048));
      const rc = pbReconnaitre(det.sons, det); return { ok: rc.ids.includes(f.id), faux: rc.ids.length > 0 && !rc.ids.includes(f.id) };
    }
    const out = [];
    for (const [nom, gain, bruit] of [['sans bruit', 1, null], ['loin (-20 dB)', .1, null], ['bruit à 20 dB', 1, 20], ['bruit à 10 dB', 1, 10], ['bruit à 0 dB', 1, 0]]) {
      const par = {}; for (const f of cartes) par[f.id.slice(4)] = await un(f, gain, bruit, 0); out.push({ nom, par });
    }
    return out;
  });
  const cloche = ['f4', 'f5', 'f7'];
  for (const { nom, par } of r) {
    const sifflets = Object.keys(par).filter(k => !cloche.includes(k)), n = sifflets.filter(k => par[k].ok).length, faux = Object.keys(par).filter(k => par[k].faux);
    console.log(`  ${nom} : ${n}/${sifflets.length} signaux au sifflet reconnus`);
    if (nom !== 'bruit à 0 dB') ok(n === sifflets.length, nom + ' : tous les signaux au sifflet reconnus');
    ok(!faux.length, nom + ' : aucune fausse reconnaissance ' + faux.join(', '));
  }
  await P.evaluate(() => { window.__gum = 0; navigator.mediaDevices.getUserMedia = async () => { window.__gum++; const a = new AudioContext(), d = a.createMediaStreamDestination(); window.__pistes = d.stream.getTracks(); return d.stream; }; openHelp('ref', 'snd'); pbShow(document.querySelector('.pbf[data-id="snd:ecoute"]')); });
  await pause(500); ok(await P.evaluate(() => window.__gum === 0 && !PBMIC.on), 'micro : rien sans appui');
  await P.click('.pbf.on [data-pbmic]'); await P.waitForFunction(() => window.__gum === 1 && PBMIC.flux); await P.click('.pbf.on .pbx');
  ok(await P.evaluate(() => !PBMIC.on && window.__pistes.every(t => t.readyState === 'ended')), 'micro : fiche fermée, micro coupé');
  ok(!S.errs.length, 'aucune erreur JS : ' + S.errs.join(' | '));
  console.log(T.count() + ' vérifications OK'); await S.stop();
})().catch(e => { console.error(e.message); process.exit(1); });
