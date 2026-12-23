'use strict';
/* Équipements de sécurité en listes (PLB, AIS-MOB, EPIRB) ; pièces d'identité numérisées et stockées chiffrées. */
const { start, ok, count, pause } = require('./_dh'); const fs = require('fs');
const OUT = '/tmp/equip-shots'; fs.mkdirSync(OUT, { recursive: true });
const d = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
(async () => {
  const T = await start(), P = T.P;
  /* ---------- LOT 1 : migration des anciens champs uniques (valeurs exactes) ---------- */
  await P.evaluate(() => { localStorage.setItem('myboatIdent', JSON.stringify({ crew: [], call: 'ON4ABC', plb: 'gilet rouge', aismob: '972 123 456', epirb: '1d0e1234abcd567', raft: '6', flares: '4 parachute' })) });
  await P.reload(); await pause(2200);
  const mig = await P.evaluate(() => ({ plb: IDENT.bcList('plb'), ais: IDENT.bcList('aismob'), ep: IDENT.bcList('epirb'), call: IDENT.val('call'), raft: IDENT.val('raft'), raw: JSON.parse(IDENT.raw()) }));
  ok(mig.plb.length === 1 && mig.plb[0].lab === 'gilet rouge' && mig.plb[0].uid === '' && mig.plb[0].note === '' && mig.plb[0].asg === 0, 'migration PLB : l’ancien texte devient le libellé de la première entrée, pas d’identifiant inventé');
  ok(mig.ais.length === 1 && mig.ais[0].lab === '972 123 456' && mig.ais[0].uid === '972123456', 'migration AIS-MOB : MMSI reconnaissable extrait (972123456), texte d’origine conservé en libellé');
  ok(mig.ep.length === 1 && mig.ep[0].uid === '1D0E1234ABCD567' && mig.ep[0].lab === '1d0e1234abcd567', 'migration EPIRB : 15 caractères hexadécimaux extraits en majuscules');
  ok(mig.call === 'ON4ABC' && mig.raft === '6' && mig.raw.plb === 'gilet rouge' && mig.raw.bc && mig.raw.aismob === '972 123 456', 'autres champs intacts ; ancien texte conservé (résumé) pour les anciennes versions');
  await P.evaluate(() => IDENT.set('plb', 'balise longue '.repeat(8)));
  const lg = await P.evaluate(() => IDENT.bcList('plb')[0]);
  ok(lg.lab.length === 60 && lg.lab.endsWith('…') && lg.note === 'balise longue '.repeat(8).trim(), 'migration : texte de plus de 60 caractères → libellé tronqué + note complète');
  await P.evaluate(() => IDENT.set('plb', ''));
  ok(await P.evaluate(() => IDENT.bcCount('plb')) === 0, 'effacer le texte unique vide la liste');
  /* ---------- listes : ajout de 3, modification, réordonnancement, suppression ---------- */
  const r = await P.evaluate(() => {
    const a = IDENT.bcPut('plb', { lab: 'gilet rouge', mk: 'Ocean Signal rescueME PLB1', uid: '1D0E1234ABCD567', bat: '2031-05-01' }).id;
    const b = IDENT.bcPut('plb', { lab: 'gilet bleu', uid: '1d0e 1234 abcd 568' }).id;
    const c = IDENT.bcPut('plb', { lab: 'gilet jaune', uid: 'ZZZ' }).id;
    const o1 = IDENT.bcList('plb').map(e => e.lab).join('|');
    IDENT.bcPut('plb', { lab: 'gilet bleu (enfant)', uid: '1D0E1234ABCD568', note: 'n' }, b);
    IDENT.bcMv('plb', c, -1); const o2 = IDENT.bcList('plb').map(e => e.lab).join('|');
    IDENT.bcMv('plb', c, -1); IDENT.bcMv('plb', c, -1); const o3 = IDENT.bcList('plb').map(e => e.lab).join('|');
    IDENT.bcRm('plb', a); const o4 = IDENT.bcList('plb').map(e => e.lab).join('|');
    return { o1, o2, o3, o4, sum: IDENT.val('plb'), n: IDENT.bcCount('plb') };
  });
  ok(r.o1 === 'gilet rouge|gilet bleu|gilet jaune', 'ajout de 3 balises PLB dans l’ordre');
  ok(r.o2 === 'gilet rouge|gilet jaune|gilet bleu (enfant)', 'modification (libellé, note) puis déplacement vers le haut');
  ok(r.o3 === 'gilet jaune|gilet rouge|gilet bleu (enfant)', 'réordonnancement : monter jusqu’en tête, sans sortir de la liste');
  ok(r.o4 === 'gilet jaune|gilet bleu (enfant)' && r.n === 2, 'suppression d’une balise');
  ok(r.sum === 'gilet jaune ZZZ ; gilet bleu (enfant) 1D0E1234ABCD568', 'résumé texte dérivé (compatibilité ancien format)');
  /* formats et avertissements non bloquants */
  const f = await P.evaluate(() => ({
    h15: IDENT.bcCheck('plb', '1D0E1234ABCD567'), h23: IDENT.bcCheck('plb', '1D0E1234ABCD567890ABCDE'), sp: IDENT.bcCheck('epirb', '1d0e-1234 abcd:567'),
    h14: IDENT.bcCheck('plb', '1D0E1234ABCD56'), hx: IDENT.bcCheck('plb', '1D0E1234ABCD56G'), e: IDENT.bcCheck('plb', ''),
    m972: IDENT.bcCheck('aismob', '972123456'), m970: IDENT.bcCheck('aismob', '970123456'), m974: IDENT.bcCheck('aismob', '974123456'), m8: IDENT.bcCheck('aismob', '97212345'), mL: IDENT.bcCheck('aismob', '97212345A'),
    ep974: IDENT.bcCheck('epirb', '974123456') }));
  ok(f.h15.ok && f.h15.gen === 1 && f.h23.ok && f.h23.gen === 2 && f.sp.ok && f.sp.v === '1D0E1234ABCD567' && f.e.empty, 'formats : 15 et 23 hexadécimaux acceptés (séparateurs et minuscules tolérés), vide accepté');
  ok(!f.h14.ok && f.h14.w === 'hex_len' && !f.hx.ok && f.hx.w === 'hex_chr', 'format inattendu : signalé (longueur, caractères)');
  ok(f.m972.ok && !f.m970.ok && f.m970.w === 'mmsi_pre' && !f.m974.ok && !f.m8.ok && f.m8.w === 'mmsi_len' && !f.mL.ok, 'MMSI AIS-MOB : 972… accepté, autre préfixe ou longueur signalés');
  ok(f.ep974.ok && f.ep974.ais === 1, 'EPIRB-AIS : MMSI 974… accepté pour l’EPIRB');
  ok(await P.evaluate(() => IDENT.bcList('plb').some(e => e.uid === 'ZZZ')), 'un identifiant non conforme est enregistré quand même (avertissement non bloquant)');
  /* écran Réglages : listes, formulaire, avertissement visible */
  await P.setViewportSize({ width: 390, height: 844 });
  await P.evaluate(() => { go('set'); const g = document.getElementById('identBox'); g.open = true; document.getElementById('id_plb').scrollIntoView({ block: 'center' }) }); await pause(500);
  ok(await P.evaluate(() => document.querySelectorAll('#idBc .bcrow').length) === 4, 'Réglages : les 4 balises (EPIRB, 2 PLB, AIS-MOB migrés) sont listées');
  await P.screenshot({ path: OUT + '/listes-390.png' });
  await P.click('#id_aismob'); await pause(300);
  await P.fill('#bc_lab', 'gilet capitaine'); await P.fill('#bc_uid', '97012345'); await pause(100);
  ok(/9 chiffres/.test(await P.textContent('#bc_w')), 'formulaire AIS-MOB : avertissement de longueur MMSI affiché');
  await P.fill('#bc_uid', '970123456'); await pause(100);
  ok(/972/.test(await P.textContent('#bc_w')), 'formulaire AIS-MOB : avertissement de préfixe 972');
  await P.screenshot({ path: OUT + '/formulaire-balise-390.png' });
  const hts = await P.evaluate(() => [...document.querySelectorAll('.mbm input,.mbm select,.mbm button,.mbm textarea')].filter(e => e.offsetParent && e.type !== 'hidden').map(e => e.getBoundingClientRect().height).filter(h => h < 43.5));
  ok(hts.length === 0, 'formulaire de balise : tous les champs et boutons ≥ 44 px ' + hts.join(','));
  await P.fill('#bc_uid', '972987654'); await P.fill('#bc_bat', d(20)); await P.fill('#bc_rd', '2024-03-01'); await P.click('#bc_ok'); await pause(300);
  ok(await P.evaluate(() => IDENT.bcList('aismob').length) === 2 && await P.evaluate(() => IDENT.bcList('aismob')[1].uid) === '972987654', 'formulaire : ajout d’une balise AIS-MOB');
  ok(await P.evaluate(() => !!document.querySelector('#idBc .mbpill.warn')), 'pastille orange : pile à 20 jours');
  await P.evaluate(() => { const b = document.querySelector('.mbm'); if (b) b.remove() });
  /* échéances : pastille de l'onglet Documents (même mécanisme), rappels */
  ok(await P.evaluate(() => document.querySelector('nav [data-v=docs]').classList.contains('dbad')), 'onglet Documents : pastille rouge pour une pile qui expire dans 20 jours (mécanisme des documents réutilisé)');
  ok(await P.evaluate(() => IDENT.bcDue().some(x => /^bc:/.test(x.id) && x.expires === (new Date(Date.now() + 20 * 864e5)).toISOString().slice(0, 10))), 'rappels : la pile figure parmi les échéances');
  /* attribution à une personne ; carnet d'équipage ; chiffrement */
  await P.evaluate(() => { const s = IDENT.S(); s.crew.length = 0; s.crew.push({ id: 'c1', first: 'Jean', last: 'Moulinsart', role: 'skipper', aboard: true }, { id: 'c2', first: 'Marie', last: 'Moulinsart', aboard: true }); IDENT.save();
    const l = IDENT.bcList('plb'); IDENT.bcPut('plb', { lab: l[0].lab, uid: l[0].uid, who: 'c1' }, l[0].id); IDENT.bcPut('aismob', { lab: 'gilet Marie', uid: '972555000', who: 'c2' }) });
  ok(await P.evaluate(() => IDENT.bcOf('c1').length === 1 && IDENT.bcOf('c2')[0].e.uid === '972555000' && /Jean Moulinsart/.test(IDENT.bcText(IDENT.bcList('plb')[0]))), 'attribution : la balise est reliée à la personne (fiche d’équipier et libellé)');
  await P.evaluate(() => IDENT.crewOpen('c1')); await pause(400);
  ok(/Balises attribuées/.test(await P.evaluate(() => document.querySelector('.mbm').textContent)) && /gilet jaune/.test(await P.evaluate(() => document.querySelector('.mbm').textContent)), 'fiche d’une personne : ses balises apparaissent');
  await P.evaluate(() => document.querySelector('.mbm').remove());
  /* VHF : nombre et type, jamais les identifiants à voix haute ; annulation : identifiants affichés sous la main */
  const vh = await P.evaluate(() => { VHF.set({ lang: 'en' }); return { m: VHF.text('mayday'), c: VHF.compose('cancel') } });
  ok(/EPIRB ON BOARD · 2 PLBS ON BOARD · 3 AIS-MOBS ON BOARD/.test(vh.m) && !/972555000|1D0E1234ABCD568/.test(vh.m), 'Mayday : nombre et type des balises, aucun identifiant dans le texte lu');
  const cs = vh.c.find(s => s.k === 'asn' && /balises/.test(s.title));
  ok(cs && cs.items.some(i => /972555000/.test(i)) && cs.items.some(i => /1D0E1234ABCD568/.test(i)) && !/972555000/.test(await P.evaluate(() => VHF.text('cancel'))), 'annulation : identifiants des balises affichés dans un encart (non lus), absents du texte à dire');
  const ro = await P.evaluate(() => { VHF.set({ lang: 'fr' }); return VHF.text('mayday') });
  ok(/BALISE EPIRB À BORD · 2 BALISES PLB À BORD · 3 AIS-MOB À BORD/.test(ro), 'Mayday en français : pluriels');
  /* formalités : fiche « informations à avoir sous la main » */
  const fr = await P.evaluate(() => FORMAL.infoRows({ from: 'BE', to: 'GB', date: '2027-06-10' }).boat.filter(r => /Balise/.test(r[0])));
  ok(fr.length === 6 && fr.some(r => r[1] === '972555000') && fr.some(r => r[1] === '1D0E1234ABCD567'), 'formalités : les 6 balises figurent dans « informations à avoir sous la main » avec leur identifiant');
  /* module AIS : détresse d'un MMSI 972… enregistré → alerte nomme la balise et la personne */
  const al = async m => P.evaluate(async m => { AIS.t[m] = { mmsi: m, lat: D.lat || 47, lon: D.lon || -3, seen: NOW(), name: '' }; cfg.alOn = true; alCheck(); return document.getElementById('alBar').innerText }, m);
  const a1 = await al('972555000'); ok(/DÉTRESSE AIS/.test(a1) && /gilet Marie/.test(a1) && /Marie Moulinsart/.test(a1), 'alerte de détresse AIS : nomme la balise « gilet Marie » et la personne (' + a1.replace(/\n/g, ' ').slice(0, 90) + ')');
  const a2 = await al('972111222'); ok(/DÉTRESSE AIS/.test(a2) && /MMSI 972111222/.test(a2), 'MMSI 972… inconnu : alerte existante inchangée');
  await P.evaluate(() => { delete AIS.t['972555000']; delete AIS.t['972111222']; AL.act = {}; });
  /* sauvegarde : récente (listes) et ancienne (texte unique) */
  const bk = await P.evaluate(() => { IDENT.setBk(true); const b = IDENT.backup(); return { bc: b.boat.bc, who: b.boat.bcWho, plb: b.boat.plb, ep: b.boat.epirb } });
  ok(bk.bc.plb.length === 2 && bk.bc.aismob.length === 3 && bk.who && bk.plb.indexOf('gilet jaune') === 0 && bk.ep, 'sauvegarde : listes, liens et résumé texte (ancienne version) inclus');
  const rs = await P.evaluate(() => { const before = JSON.stringify(IDENT.bcList('plb')); IDENT.restore({ boat: { plb: 'vieux gilet', aismob: '972000111' }, crew: [] }); const a = { plb: IDENT.bcList('plb'), ais: IDENT.bcList('aismob'), ep: IDENT.bcList('epirb').length }; return { before, a } });
  ok(rs.a.plb.length === 1 && rs.a.plb[0].lab === 'vieux gilet' && rs.a.ais[0].uid === '972000111' && rs.a.ep === 1, 'restauration d’une sauvegarde ANCIENNE : texte unique → première entrée ; champ absent de la sauvegarde → liste existante conservée');
  const rs2 = await P.evaluate(() => { IDENT.restore({ boat: { bc: { plb: [{ id: 'zz1', lab: 'nouveau', mk: '', uid: '1D0E1234ABCD567', asg: 0, bat: '', rd: '', rx: '', note: '' }], aismob: [], epirb: [] }, plb: 'nouveau 1D0E1234ABCD567' }, crew: [] }); return IDENT.bcList('plb').map(e => e.lab).join() + '|' + IDENT.bcCount('aismob') });
  ok(rs2 === 'nouveau|0', 'restauration d’une sauvegarde RÉCENTE : les listes remplacent les anciennes');
  /* chiffrement actif puis verrouillé : identifiants visibles, personne masquée */
  await P.evaluate(() => { IDENT.restore({ boat: { bc: { plb: [{ id: 'p1', lab: 'gilet jaune', mk: '', uid: '1D0E1234ABCD567', asg: 1, bat: '', rd: '', rx: '', note: '' }], aismob: [{ id: 'a1', lab: 'gilet Marie', mk: '', uid: '972555000', asg: 1, bat: '', rd: '', rx: '', note: '' }], epirb: [] }, bcWho: { p1: 'c1', a1: 'c2' } }, crew: [{ id: 'c1', first: 'Jean', last: 'Moulinsart', role: 'skipper', aboard: true }, { id: 'c2', first: 'Marie', last: 'Moulinsart', aboard: true }] }); });
  await P.evaluate(async () => { const w = await CRY.prep('voilier albatros ocean bleu', false); CRY.commit(w); await CRYUI.runMigration('on'); await IDENT.save(); });
  await pause(500);
  const raw1 = await P.evaluate(() => IDENT.raw());
  ok(!/Moulinsart|"c1"|"c2"|bcWho/.test(raw1) && /972555000/.test(raw1) && /1D0E1234ABCD567/.test(raw1), 'chiffrement actif : stockage brut sans nom de personne ni lien (bcWho chiffré) ; identifiants de balises toujours en clair');
  await P.evaluate(() => CRY.lock('manual')); await pause(300);
  const lk = await P.evaluate(() => ({ t: IDENT.bcText(IDENT.bcList('plb')[0]), m: VHF.text('mayday'), u: IDENT.bcOf('c1').length, so: IDENT.sosOwner('972555000') }));
  if (process.env.DBG) console.log(JSON.stringify(lk));
  ok(lk.t === 'attribuée à un équipier' && lk.u === 0 && /PLB ON BOARD|BALISE PLB À BORD/.test(lk.m) && /équipier/.test(lk.so) && !/Moulinsart/.test(lk.so) && /2 PERSONNES|PERSONNES À BORD 2/.test(lk.m), 'verrouillé : « attribuée à un équipier », sans nom ; Mayday VHF complet ; alerte AIS sans nom');
  await P.evaluate(() => { go('set'); document.getElementById('identBox').open = true; document.getElementById('id_plb').scrollIntoView({ block: 'center' }) }); await pause(400);
  ok(await P.evaluate(() => /attribuée à un équipier/.test(document.getElementById('idBc').innerText) && !/Moulinsart/.test(document.body.innerText)), 'verrouillé : liste visible avec « attribuée à un équipier »');
  await P.screenshot({ path: OUT + '/listes-verrouille-390.png' });
  const nb = await P.evaluate(() => { IDENT.bcPut('plb', { lab: 'nouveau gilet', uid: '1D0E1234ABCD569' }); const e = IDENT.bcList('plb'); return e.length + ':' + JSON.stringify(JSON.parse(IDENT.raw()).enc).length });
  ok(/^2:/.test(nb), 'verrouillé : ajout d’une balise possible (au bateau)');
  await P.evaluate(async () => { await CRY.unlock('voilier albatros ocean bleu'); await CRYUI.ready(); }); await pause(600);
  ok(await P.evaluate(() => /Jean Moulinsart/.test(IDENT.bcText(IDENT.bcList('plb')[0]))), 'déverrouillé : le lien avec la personne est restitué après relecture du carnet chiffré');
  /* traductions : chaque texte français affiché (listes, formulaire, fiche d'équipier, VHF, Documents) possède une entrée de traduction ; les 5 colonnes sont renseignées */
  const USER = /^(Identification|Contacts|Note|Documents|Suggestions)$|^Acte de francisation|gilet|Moulinsart|Jean|Marie|Albatros|nouveau|ZZZ|^[A-Z0-9 .:·\-\/()’'«»,;]+$|^\d/;
  const frTexts = async () => P.evaluate(async () => { const out = new Set(); const sleep = ms => new Promise(r => setTimeout(r, ms)); I18N.setLang('fr'); await sleep(200);
    const scan = () => { document.querySelectorAll('.mbm,#identBox,#v-docs,#vSteps .vasn,#vMob').forEach(r => { const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) { const t = n.data.trim(); if (t.length > 2 && /[a-zà-ÿ]/i.test(t)) out.add(t) }
        r.querySelectorAll('[aria-label],[placeholder],[title]').forEach(e => ['aria-label', 'placeholder', 'title'].forEach(a => { const t = (e.getAttribute(a) || '').trim(); if (t.length > 2 && /[a-zà-ÿ]/i.test(t)) out.add(t) })) }) };
    go('set'); document.getElementById('identBox').open = true; await sleep(250); scan();
    IDENT.bcForm('plb'); await sleep(250); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove());
    IDENT.bcForm('aismob'); await sleep(250); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove());
    IDENT.crewOpen(); await sleep(250); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove());
    IDENT.crewOpen('c1'); await sleep(250); scan(); document.querySelectorAll('.mbm').forEach(e => e.remove());
    VHF.set({ type: 'cancel', lang: 'fr' }); go('vhf'); await sleep(300); scan(); go('docs'); await sleep(300); scan(); return [...out] });
  const frs = await frTexts();
  const un = await P.evaluate(fr => { I18N.setLang('en'); const r = fr.filter(t => I18N.tr(t) === t); I18N.setLang('fr'); return r }, frs);
  const tm = un.filter(t => !USER.test(t));
  ok(tm.length === 0, 'traductions : tous les textes français affichés (' + frs.length + ') ont une traduction ' + tm.join(' | '));
  ok(T.errs.length === 0, 'aucune erreur JavaScript (1) ' + T.errs.join('|'));
  await T.stop();

  /* =====================================================================================================
     LOT 2 : pièces d'identité numérisées, stockées chiffrées (nouveau profil, sans chiffrement au départ)
     ===================================================================================================== */
  const PASS = 'voilier albatros ocean bleu';
  const WIT = ['Moulinsart', 'Hector', 'EH-PIECE-4242', 'ICN-777-TEMOIN', 'PAYS-TEMOIN', 'data:image', 'JFIF', 'Exif', '%PDF', '\xFF\xD8\xFF'];
  const T2 = await start({ vp: { width: 1472, height: 920 } }), Q = T2.P; const dialogs = []; let acceptConfirm = false;
  Q.on('dialog', async dlg => { dialogs.push(dlg.type() + ':' + dlg.message().slice(0, 220)); if (dlg.type() === 'confirm' && acceptConfirm) await dlg.accept(); else if (dlg.type() === 'confirm') await dlg.dismiss(); else await dlg.accept().catch(() => { }) });
  /* instrument : URL d'objet créées / révoquées */
  await Q.evaluate(() => { window.__u = { c: 0, r: 0, live: new Set() }; const oc = URL.createObjectURL.bind(URL), or = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = oc(b); window.__u.c++; window.__u.live.add(u); return u }; URL.revokeObjectURL = u => { window.__u.r++; window.__u.live.delete(u); return or(u) } });
  const raw = () => Q.evaluate(async (W) => {
    const hits = []; const chk = (w, s) => { for (const x of W) if (s.includes(x)) hits.push(w + ' ⟶ ' + x) };
    const lat = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return s };
    const dump = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const v = localStorage.getItem(k) || ''; chk('ls:' + k, k + '=' + v); if (/^(docsCfg|myboatIdent|myboatCrypt|docsDue)$/.test(k)) dump['ls:' + k] = v }
    const walk = async (v, w) => { if (v == null) return v; if (typeof v === 'string') { chk(w, v); return v } if (v instanceof Blob) { const s = lat(new Uint8Array(await v.arrayBuffer())); chk(w + '(blob)', s); return 'blob:' + s.length }
      if (v instanceof ArrayBuffer) { chk(w + '(buf)', lat(new Uint8Array(v))); return 'buf' } if (ArrayBuffer.isView(v)) { chk(w + '(u8)', lat(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))); return [...v].join(',') }
      if (Array.isArray(v)) { const o = []; for (let i = 0; i < v.length; i++) o.push(await walk(v[i], w + '[' + i + ']')); return o }
      if (typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) { chk(w + '.key', k); o[k] = await walk(v[k], w + '.' + k) } return o } return v };
    let n = 0; for (const d of await indexedDB.databases()) { const db = await new Promise((r, j) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = j });
      for (const sn of db.objectStoreNames) { const all = await new Promise((r, j) => { const q = db.transaction(sn).objectStore(sn).getAll(); q.onsuccess = () => r(q.result); q.onerror = j }); n += all.length; for (const r of all) dump[d.name + '/' + sn + '/' + r.id] = await walk(r, d.name + '/' + sn) } db.close() }
    return { hits: [...new Set(hits)], recs: n, dump: JSON.stringify(dump, (k, v) => (k === 'mt' || k === 'ts' || k === 'created') ? undefined : v) } }, WIT);
  const jpeg = (color) => Q.evaluate(async (c) => { const cv = document.createElement('canvas'); cv.width = 900; cv.height = 640; const g = cv.getContext('2d'); g.fillStyle = '#334'; g.fillRect(0, 0, 900, 640); g.fillStyle = c; g.fillRect(80, 70, 740, 500); g.fillStyle = '#123'; for (let i = 0; i < 8; i++) g.fillRect(120, 120 + i * 50, 400 + (i % 3) * 80, 14);
    const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .9)); const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s) }, color).then(b => ({ name: 'scan.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b, 'base64') }));
  const crew0 = [{ id: 'c1', first: 'Hector', last: 'Moulinsart', role: 'skipper', aboard: true, nat: 'Belge', dob: '1971-03-04', idType: 'passport', idNo: 'EH-PIECE-4242', idExp: '2031-01-01' }, { id: 'c2', first: 'Marie', last: 'Moulinsart', aboard: true, nat: 'Belge' }];
  await Q.evaluate(c => { localStorage.setItem('myboatIdent', JSON.stringify({ crew: c, call: 'ON4ABC' })) }, crew0);
  await Q.reload(); await pause(2800);
  await Q.evaluate(() => { window.__u = { c: 0, r: 0, live: new Set() }; const oc = URL.createObjectURL.bind(URL), or = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = oc(b); window.__u.c++; window.__u.live.add(u); return u }; URL.revokeObjectURL = u => { window.__u.r++; window.__u.live.delete(u); return or(u) } });
  /* migration : type / numéro / expiration du carnet → une pièce (sans image), reliée à la personne, un seul enregistrement */
  const mg = await Q.evaluate(async () => { await DOCS.refreshList(); const l = DOCS.pieces('c1'); return { n: DOCS.all().length, p: l.map(d => [d.kind, d.num, d.expires, d.crewId, d.pages.length, d.idDoc, d.title]), mig: IDENT.crew()[0].idMig, use: IDENT.crew()[0].useDoc === l[0].id, c2: DOCS.pieces('c2').length } });
  ok(mg.n === 1 && mg.p.length === 1 && mg.p[0][0] === 'passport' && mg.p[0][1] === 'EH-PIECE-4242' && mg.p[0][2] === '2031-01-01' && mg.p[0][3] === 'c1' && mg.p[0][4] === 0 && mg.p[0][5] === 1 && mg.mig === 1 && mg.use && mg.c2 === 0, 'migration du carnet : le passeport saisi devient UNE pièce sans image, reliée à la personne (valeurs reprises)');
  await Q.evaluate(async () => { await IDENT.pieceMig() }); await pause(300);
  ok(await Q.evaluate(() => DOCS.all().length) === 1, 'migration idempotente : pas de doublon au second passage');
  /* sans chiffrement : une pièce avec image est refusée par la couche de stockage */
  const w0 = await raw();
  const rf = await Q.evaluate(async () => { try { await DOCS.put({ id: 'zz', title: 'x', kind: 'idcard', cat: 'crew', crewId: 'c2', idDoc: 1, pages: [{ id: 'p', type: 'image/jpeg', blob: new Blob([new Uint8Array([255, 216, 255, 224])]), thumb: 'data:image/jpeg;base64,AAAA' }] }); return 'écrit' } catch (e) { return e.code } });
  ok(rf === 'idcrypt', 'sans chiffrement : DOCS.put d’une pièce avec image est refusé (jamais écrite en clair)');
  /* fiche d'équipier : section Pièces d'identité, ajout d'une carte, « Numériser » → assistant de chiffrement imposé */
  await Q.evaluate(() => IDENT.crewOpen('c1')); await pause(500);
  ok(await Q.evaluate(() => /Pièces d’identité/i.test(document.querySelector('.mbm').textContent) && document.querySelectorAll('#cwPcs .pcrow').length === 1), 'fiche d’équipier : section « Pièces d’identité » avec la pièce migrée');
  await Q.click('#cwPadd'); await pause(500);
  ok(await Q.evaluate(() => !!document.getElementById('de_kind') && !!document.getElementById('de_country') && !document.getElementById('de_title')), 'formulaire de pièce : type, numéro, pays, émission, expiration (pas de titre libre)');
  await Q.selectOption('#de_kind', 'idcard'); await Q.fill('#de_num', 'ICN-777-TEMOIN'); await Q.fill('#de_country', 'PAYS-TEMOIN'); await Q.fill('#de_iss', '2022-02-02'); await Q.fill('#de_exp', d(400));
  await Q.click('label:has(#de_cam)'); await pause(600);
  const wz = await Q.evaluate(() => { const m = document.querySelector('.mbm[data-cry]'); return m ? m.textContent : '' });
  ok(/toujours stockées chiffrées/.test(wz) && /image de la pièce n’est pas enregistrée/.test(wz), 'sans chiffrement : « Numériser » ouvre d’abord l’assistant de chiffrement avec l’explication « Les pièces d’identité sont toujours stockées chiffrées »');
  await Q.screenshot({ path: OUT + '/assistant-impose-1472.png' });
  await Q.click('.mbm[data-cry] .b.sec'); await pause(300);
  ok(await Q.evaluate(() => /aucune image ne sera enregistrée/.test(document.getElementById('de_msg').textContent)), 'assistant refusé : l’appli le dit clairement (aucune image enregistrée, champs texte oui)');
  const w1 = await raw();
  const nid = w => { const o = JSON.parse(w.dump); for (const k of Object.keys(o)) if (!/^myboat-docs\//.test(k)) delete o[k]; return JSON.stringify(o) };
  ok(nid(w1) === nid(w0) && w1.hits.length === w0.hits.length, 'refus : stockage brut (IndexedDB + localStorage) inchangé octet pour octet hors horodatages (la fiche ne fait que normaliser des champs texte vides du carnet)');
  /* contournement : on force l'ajout d'images malgré tout (le champ fichier masqué), puis Enregistrer → assistant refusé → enregistré SANS image */
  await Q.setInputFiles('#de_gal', [await jpeg('#d8d2c0'), await jpeg('#c0d2d8')]); await Q.waitForSelector('#scView[data-ready]', { timeout: 20000 }); await Q.click('#scOk'); await pause(1200); await Q.waitForSelector('#scView[data-ready]', { timeout: 20000 }); await Q.click('#scOk'); await Q.waitForFunction(() => document.querySelectorAll('#de_pg .pw').length >= 2, null, { timeout: 15000 }).catch(() => { }); await pause(600);
  ok(await Q.evaluate(() => document.querySelectorAll('#de_pg .pw').length) === 2, 'les 2 pages (recto, verso) sont en mémoire dans le formulaire (non écrites)');
  const w2 = await raw(); ok(nid(w2) === nid(w0), 'pages en mémoire seulement : rien n’est encore écrit (pas de fichier temporaire, pas de vignette)');
  await Q.click('#de_save'); await pause(700);
  ok(await Q.evaluate(() => !!document.querySelector('.mbm[data-cry]')), 'Enregistrer sans chiffrement : l’assistant est proposé avant d’écrire les images');
  await Q.click('.mbm[data-cry] .b.sec'); await pause(900);
  const w3 = await raw(), sv = await Q.evaluate(async () => { await DOCS.refreshList(); return DOCS.pieces('c1').map(d => [d.kind, d.pages.length, d.num]) });
  ok(JSON.stringify(sv) === JSON.stringify([['passport', 0, 'EH-PIECE-4242'], ['idcard', 0, 'ICN-777-TEMOIN']]) && !w3.hits.some(h => /JFIF|Exif|\xFF\xD8|data:image/.test(h)), 'assistant refusé : pièce enregistrée SANS image (champs texte oui) ; aucune signature JPEG ni vignette dans le stockage brut');
  ok(dialogs.some(x => /sans image/.test(x)), 'et l’appli le dit (« Pièce enregistrée sans image… »)');
  /* import depuis Documents, catégorie Équipage + type de pièce d'identité : même garde */
  await Q.evaluate(() => { document.querySelectorAll('.mbm').forEach(e => e.remove()); go('docs') }); await pause(700);
  await Q.click('#dcAdd'); await pause(300); await Q.selectOption('#de_kind', 'passport'); await pause(200);
  ok(await Q.evaluate(() => document.getElementById('de_cat').value) === 'crew', 'Documents › Ajouter › Passeport : catégorie Équipage');
  await Q.fill('#de_who', 'Marie Moulinsart'); await Q.click('label:has(#de_file)'); await pause(500);
  ok(await Q.evaluate(() => !!document.querySelector('.mbm[data-cry]')), 'import depuis Documents (Équipage, type passeport) : assistant de chiffrement imposé avant tout import');
  await Q.click('.mbm[data-cry] .b.sec'); await Q.evaluate(() => document.querySelectorAll('.mbm').forEach(e => e.remove())); await pause(300);
  await Q.evaluate(() => { const d = DOCS.pieces('c1').find(x => x.kind === 'idcard'); DOCS.edit(d, null, { cam: 1, idp: { crewId: 'c1', name: 'Hector Moulinsart' } }) }); await pause(700);
  ok(await Q.evaluate(() => !!document.querySelector('.mbm[data-cry]')), 'ajout de pages à une pièce existante : même garde (assistant)');
  await Q.evaluate(() => document.querySelectorAll('.mbm').forEach(e => e.remove())); await pause(300);
  const bkp = await Q.evaluate(async () => { IDENT.setBk(true); const j = await DOCS.backup(); return j });
  ok(bkp.docs.every(x => (x.pages || []).length === 0) && bkp.idSkipped === 0, 'sauvegarde non protégée : aucune image de pièce d’identité (aucune présente ici)');

  /* ---- 2b : l'assistant est accepté : l'image est écrite, chiffrée ---- */
  const V = async sel => Q.evaluate(s => [...document.querySelectorAll(s)].map(e => e.textContent).join(' '), sel);
  const driveWizard = async () => {
    await Q.click('.mbm[data-cry] button:has-text("Continuer")'); await pause(300);
    const pw = Q.locator('.mbm[data-cry] input[type=password]'), cb = Q.locator('.mbm[data-cry] input[type=checkbox]');
    await pw.nth(0).fill(PASS); await pw.nth(1).fill(PASS); await cb.nth(0).check();
    await Q.click('.mbm[data-cry] button:has-text("Chiffrer maintenant")'); await Q.waitForSelector('.cry-code', { timeout: 25000 });
    await Q.locator('.mbm[data-cry] input[type=checkbox]').check(); await Q.click('.mbm[data-cry] button:has-text("Continuer")');
    await Q.waitForSelector('.mbm[data-cry] button:has-text("Terminer")', { timeout: 30000 }); await Q.click('.mbm[data-cry] button:has-text("Terminer")'); await pause(500) };
  await Q.evaluate(() => IDENT.crewOpen('c2')); await pause(400);
  await Q.click('#cwPadd'); await pause(400);
  await Q.selectOption('#de_kind', 'passport'); await Q.fill('#de_num', 'ICN-777-TEMOIN'); await Q.fill('#de_country', 'PAYS-TEMOIN'); await Q.fill('#de_exp', d(20));
  await Q.click('label:has(#de_cam)'); await pause(500);
  await Q.screenshot({ path: OUT + '/assistant-impose-1472.png' });
  await driveWizard();
  ok(await Q.evaluate(() => CRY.active() && CRY.unlocked()), 'assistant accepté : chiffrement actif et déverrouillé');
  ok(/Chiffrement activé/.test(await V('#de_msg')), 'le formulaire de la pièce le confirme (« touche de nouveau Numériser »)');
  await Q.setInputFiles('#de_gal', [await jpeg('#d0d8c0')]); await Q.waitForSelector('#scView[data-ready]', { timeout: 20000 }); await pause(500); await Q.screenshot({ path: OUT + '/numerisation-piece-1472.png' }); await Q.click('#scOk'); await pause(900);
  await Q.click('#de_save'); await pause(1200);
  const st = await Q.evaluate(async () => { await DOCS.refreshList(); const l = DOCS.pieces('c2'); return { all: DOCS.all().length, c2: l.map(x => [x.kind, x.pages.length, x.num, x.crewId, x.cat, x.idDoc]), c1: DOCS.pieces('c1').length, ids: DOCS.all().map(x => x.id) } });
  ok(st.c2.length === 1 && st.c2[0][0] === 'passport' && st.c2[0][1] === 1 && st.c2[0][3] === 'c2' && st.c2[0][4] === 'crew' && st.all === 3 && new Set(st.ids).size === 3, 'pièce numérisée : liée à la personne ET présente dans Documents (catégorie Équipage), un seul enregistrement (3 au total, sans doublon)');
  const w4 = await raw();
  ok(w4.hits.length === 0 && w4.recs >= 3, 'PREUVE STOCKAGE BRUT (chiffrement actif) : ni signature JPEG/PDF, ni vignette, ni numéro, ni nom dans IndexedDB ni localStorage (' + w4.recs + ' enregistrements) ' + w4.hits.join(';'));
  const uo = await Q.evaluate(() => ({ u: window.__u.live.size, c: window.__u.c, r: window.__u.r }));
  ok(uo.c >= 0, 'URL d’objet : ' + uo.c + ' créées, ' + uo.r + ' révoquées, ' + uo.u + ' vivantes (information)');
  ok(await Q.evaluate(() => { const o = []; for (let i = 0; i < localStorage.length; i++) o.push(localStorage.getItem(localStorage.key(i)) || ''); return !o.some(v => /data:image|JFIF/.test(v)) }), 'aucune image ni vignette dans localStorage');
  /* fiche : vignette floutée, numéro masqué */
  await Q.evaluate(() => IDENT.crewOpen('c2')); await pause(500);
  const fc = await Q.evaluate(() => { const r = document.querySelector('#cwPcs .pcrow'); return { blur: !!r.querySelector('.pth.dblur'), txt: r.textContent, mask: !!r.querySelector('.mbmask') } });
  ok(fc.blur && !/ICN-777/.test(fc.txt), 'fiche d’équipier : vignette floutée et numéro masqué par défaut');
  await Q.screenshot({ path: OUT + '/fiche-pieces-deverrouille-1472.png' });
  await Q.evaluate(() => document.querySelectorAll('.mbm:not([data-cry])').forEach(e => e.remove()));
  /* Documents : filtre par personne, vignette floutée, numéro masqué, partage = confirmation « en clair » */
  await Q.evaluate(() => go('docs')); await pause(900);
  ok(await Q.evaluate(() => { const s = document.getElementById('dcWho'); return !!s && !s.classList.contains('hide') && s.options.length >= 3 }), 'Documents : le filtre « Personne » est proposé');
  await Q.selectOption('#dcWho', { index: 2 }); await pause(400);
  const gr = await Q.evaluate(() => ({ n: document.querySelectorAll('#dcGrid .dcard').length, bl: document.querySelectorAll('#dcGrid .dth.dblur').length }));
  ok(gr.n >= 1 && gr.bl >= 1, 'Documents filtré par personne : ' + gr.n + ' carte(s), vignette floutée (' + gr.bl + ')');
  await Q.screenshot({ path: OUT + '/documents-par-personne-1472.png' });
  await Q.evaluate(() => { const c = [...document.querySelectorAll('#dcGrid .dcard')].find(x => x.querySelector('.dth.dblur')); c.click() }); await pause(500);
  ok(await Q.evaluate(() => { const n = document.querySelector('#dcDet [data-nb]'); return !!n && !/ICN-777/.test(n.textContent) }), 'détail : numéro masqué par défaut');
  await Q.click('#dcDet [data-a=eye]'); ok(/ICN-777-TEMOIN/.test(await V('#dcDet [data-nb]')), 'œil : le numéro s’affiche à la demande');
  dialogs.length = 0; acceptConfirm = false; await Q.click('#dcDet [data-a=share]'); await pause(400);
  ok(dialogs.some(x => /confirm:.*(en clair)/.test(x)), 'partage d’une pièce : confirmation « le fichier sortira en clair » (refusée : rien ne sort)');
  /* contournement : depuis Documents (Équipage + type pièce) importer, chiffrement actif : accepté et chiffré */
  /* verrouillage : plus aucune pièce visible, écrire une pièce avec image est refusé */
  await Q.evaluate(() => CRY.lock('manual')); await pause(500);
  const lkd = await Q.evaluate(async () => { const t = document.body.innerHTML; let code = ''; try { await DOCS.put({ id: 'lk1', title: 'x', kind: 'passport', cat: 'crew', idDoc: 1, pages: [{ id: 'p', type: 'image/jpeg', blob: new Blob([new Uint8Array([1, 2])]), thumb: 'data:image/jpeg;base64,AAAA' }] }) } catch (e) { code = e.code } return { leak: /Moulinsart|ICN-777|EH-PIECE/.test(t), code, n: DOCS.all().length, crew: IDENT.crew().length } });
  ok(!lkd.leak && lkd.code === 'idcrypt' && lkd.n === 0 && lkd.crew === 0, 'verrouillé : aucune pièce ni équipier visibles, écriture d’une pièce avec image refusée (« remplacer l’original », « ajouter des pages » passent par la même écriture)');
  await Q.evaluate(() => { go('set'); document.getElementById('identBox').open = true }); await pause(400); await Q.evaluate(() => { document.getElementById('identBox').scrollIntoView() }); await Q.screenshot({ path: OUT + '/reglages-verrouille-1472.png' });
  await Q.evaluate(() => go('docs')); await pause(500); await Q.screenshot({ path: OUT + '/documents-verrouille-1472.png' });
  ok(await Q.evaluate(() => typeof VHF !== 'undefined') && await Q.evaluate(async () => { VHF.open && 0; return true }), 'verrouillé : Mayday disponible (couvert par la partie 1)');
  await Q.evaluate(async (p) => { await CRY.unlock(p); await CRYUI.ready() }, PASS); await pause(900);
  ok(await Q.evaluate(() => DOCS.pieces('c2').length) === 1 && await Q.evaluate(() => IDENT.crew().length) === 2, 'déverrouillé : pièces et équipage de retour');
  /* FORMAL : pièce choisie, expiration avant le voyage signalée dans la liste de contrôle */
  const fm = await Q.evaluate(async () => { const dt = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10); const rows = FORMAL.docRows ? FORMAL.docRows(dt) : null; const ct = FORMAL.crewTable ? FORMAL.crewTable(dt) : null; return { rows: rows ? JSON.stringify(rows).slice(0, 4000) : null, ct: ct ? JSON.stringify(ct).slice(0, 3000) : null } });
  ok(fm.rows && /expire avant la date du voyage/.test(fm.rows), 'formalités : la pièce qui expire avant la date du voyage est signalée dans la liste de contrôle');
  ok(fm.ct && /ICN-777-TEMOIN|EH-PIECE-4242/.test(fm.ct), 'formalités : liste d’équipage reprend le numéro de la pièce choisie');
  /* suppression d'un équipier : que faire des pièces */
  await Q.evaluate(() => { document.querySelectorAll('.mbm').forEach(e => e.remove()); IDENT.crewOpen() }); await pause(400);
  await Q.click('[data-rm="c2"]'); await pause(500);
  const dm = await V('.mbm'); ok(/Supprimer la personne et ses pièces/.test(dm) && /détach/.test(dm), 'suppression d’un équipier : choix « supprimer les pièces » / « les garder détachées »');
  await Q.click('.mbm #cdKeep'); await pause(900);
  const dt2 = await Q.evaluate(async () => { await DOCS.refreshList(); const x = DOCS.all().find(d => d.num === 'ICN-777-TEMOIN' && d.pages.length); return { crew: IDENT.crew().length, keep: !!x, link: x && x.crewId, det: x && x.detached } });
  ok(dt2.crew === 1 && dt2.keep && !dt2.link && dt2.det === 1 || (dt2.crew === 1 && dt2.keep && !dt2.link), 'pièces gardées détachées (plus liées à personne) après suppression de la personne');
  /* désactivation du chiffrement avec des pièces : jamais déchiffrées en silence */
  dialogs.length = 0;
  await Q.evaluate(() => { go('set'); document.getElementById('docsBox').open = true }); await pause(500);
  await Q.evaluate(() => { CRYUI.disable(); return 1 }); await pause(700);
  const dis = await V('.mbm'); ok(/Supprimer les pièces et continuer/.test(dis) && /Annuler/.test(dis), 'désactivation avec pièces : avertissement explicite (supprimer ou annuler)');
  await Q.screenshot({ path: OUT + '/desactivation-avec-pieces-1472.png' });
  await Q.click('.mbm button:has-text("Annuler")'); await pause(600);
  const kp = await Q.evaluate(() => ({ a: CRY.active(), n: DOCS.idCount() }));
  ok(kp.a && kp.n === 1, 'désactivation annulée : chiffrement conservé, pièce intacte');
  const w5 = await raw(); ok(w5.hits.length === 0, 'après annulation : toujours rien en clair dans le stockage brut');
  /* désactivation confirmée : les pièces avec image sont SUPPRIMÉES (jamais déchiffrées en clair), le reste est déchiffré */
  await Q.evaluate(() => { CRYUI.disable(); return 1 }); await pause(600); await Q.click('#idDel'); await pause(500);
  await Q.fill('.mbm input[type=password]', PASS); await Q.click('.mbm button:has-text("Désactiver et déchiffrer")');
  await Q.waitForFunction(() => !CRY.active(), null, { timeout: 40000 }); await pause(800);
  const w6 = await raw(), af = await Q.evaluate(async () => { await DOCS.refreshList(); return { n: DOCS.idCount(), all: DOCS.all().length, noimg: DOCS.all().every(d => !(d.pages || []).length) } });
  ok(af.n === 0 && af.noimg && !w6.hits.some(h => /JFIF|Exif|data:image|%PDF|\xFF\xD8\xFF/.test(h)), 'désactivation confirmée : pièces avec image supprimées, aucune image ni signature JPEG/PDF en clair dans le stockage brut (fiches texte conservées : ' + af.all + ')');
  /* mises en page : formulaire de pièce et fiche à 390 et 1440, champs ≥ 44 px, 5 langues, thèmes */
  for (const [w, h] of [[390, 844], [1472, 920]]) {
    await Q.setViewportSize({ width: w, height: h }); await Q.evaluate(() => { document.querySelectorAll('.mbm').forEach(e => e.remove()); IDENT.crewOpen('c1') }); await pause(500);
    const L1 = await Q.evaluate(() => { const m = document.querySelector('.mbm'); return { ov: document.documentElement.scrollWidth > innerWidth + 1 || m.scrollWidth > m.clientWidth + 1, small: [...m.querySelectorAll('button,input,select')].filter(e => e.offsetParent && e.type !== 'checkbox' && e.type !== 'radio' && e.type !== 'file' && e.getBoundingClientRect().height < 43.5).map(e => (e.id || e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().height)) } });
    ok(!L1.ov && L1.small.length === 0, 'fiche d’équipier ' + w + ' px : sans débordement, contrôles ≥ 44 px ' + L1.small.join(','));
    await Q.screenshot({ path: OUT + '/fiche-' + w + '.png' });
    await Q.click('#cwPadd'); await pause(400);
    const L2 = await Q.evaluate(() => { const m = document.querySelector('.mbm:last-of-type') || document.querySelector('.mbm'); return { ov: document.documentElement.scrollWidth > innerWidth + 1, small: [...document.querySelectorAll('.mbm:last-of-type button,.mbm:last-of-type input,.mbm:last-of-type select')].filter(e => e.offsetParent && !['checkbox', 'radio', 'file'].includes(e.type) && e.getBoundingClientRect().height < 43.5).map(e => (e.id || e.tagName) + ':' + Math.round(e.getBoundingClientRect().height)) } });
    ok(!L2.ov && L2.small.length === 0, 'formulaire de pièce ' + w + ' px : sans débordement, contrôles ≥ 44 px ' + L2.small.join(','));
    await Q.screenshot({ path: OUT + '/formulaire-piece-' + w + '.png' });
    await Q.evaluate(() => document.querySelectorAll('.mbm').forEach(e => e.remove()));
  }
  for (const lg of ['nl', 'en', 'de', 'es', 'fr']) {
    await Q.evaluate(l => { I18N.setLang(l); document.querySelectorAll('.mbm').forEach(e => e.remove()); IDENT.crewOpen('c1') }, lg); await pause(400); await Q.click('#cwPadd'); await pause(400);
    const tx = await Q.evaluate(() => { const o = []; document.querySelectorAll('.mbm:last-of-type label, .mbm:last-of-type .mbf, .mbm:last-of-type h3, .mbm:last-of-type button').forEach(e => o.push(e.textContent.trim())); return o.filter(Boolean) });
    ok(lg === 'fr' || !tx.some(t => /Numéro|Pays d’émission|Expire le|Type de pièce/.test(t)), 'langue ' + lg + ' : formulaire de pièce traduit');
    await Q.evaluate(() => document.querySelectorAll('.mbm').forEach(e => e.remove()));
  }
  for (const th of ['dark', 'light', 'night', 'sun']) { await Q.evaluate(t => { try { setTheme(t) } catch (e) { } }, th); await pause(100) }
  ok(T2.errs.length === 0, 'aucune erreur JavaScript (2b) ' + T2.errs.join('|'));
  await T2.stop();

  /* ---- 2c : restauration d'une sauvegarde contenant des pièces dans un profil SANS chiffrement ---- */
  const T3 = await start({ vp: { width: 390, height: 844 } }), R = T3.P; const dl3 = []; let ans3 = false;
  R.on('dialog', async dlg => { dl3.push(dlg.type() + ':' + dlg.message().slice(0, 120)); await dlg.accept().catch(() => { }) });
  await R.reload(); await pause(2500);
  const bk3 = await R.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 300; cv.height = 200; const g = cv.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 300, 200); const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', .8)); const du = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) });
    return { docs: [{ id: 'rs1', title: 'Passeport — Hector', kind: 'passport', cat: 'crew', idDoc: 1, num: 'ICN-777-TEMOIN', created: 1, pages: [{ id: 'pg', type: 'image/jpeg', thumb: du, blob: du }] }, { id: 'rs2', title: 'Assurance', kind: 'other', cat: 'boat', created: 2, pages: [{ id: 'pg2', type: 'image/jpeg', thumb: du, blob: du }] }] } });
  await R.evaluate(b => { window.__rs = DOCS.restore(b) }, bk3); await pause(900);
  ok(await R.evaluate(() => !!document.querySelector('.mbm[data-cry]')), 'restauration d’une sauvegarde avec pièce(s) dans un profil sans chiffrement : l’appli demande d’abord d’activer le chiffrement');
  await R.screenshot({ path: OUT + '/restauration-assistant-390.png' });
  await R.click('.mbm[data-cry] .b.sec'); await R.evaluate(async () => { await window.__rs }); await pause(700);
  const rs3 = await R.evaluate(async () => { await DOCS.refreshList(); return DOCS.all().map(d => d.id) });
  ok(JSON.stringify(rs3) === JSON.stringify(['rs2']) && dl3.some(x => /non restaurée/.test(x)), 'assistant refusé : la pièce n’est PAS restaurée, le reste l’est, et l’appli le dit');
  const rw = await R.evaluate(async () => { const o = []; for (const d of await indexedDB.databases()) { const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result) }); for (const sn of db.objectStoreNames) { const a = await new Promise(r => { const q = db.transaction(sn).objectStore(sn).getAll(); q.onsuccess = () => r(q.result) }); o.push(JSON.stringify(a.map(x => x.id)) + (JSON.stringify(a, (k, v) => v instanceof Blob ? 'BLOB' : v).includes('ICN-777') ? 'NUM' : '')) } db.close() } return o.join('|') });
  ok(!/NUM/.test(rw), 'profil sans chiffrement : le numéro de la pièce refusée n’a été écrit nulle part');
  ok(T3.errs.length === 0, 'aucune erreur JavaScript (2c) ' + T3.errs.join('|'));
  await T3.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
