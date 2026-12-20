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
  await P.evaluate(async () => { const w = await CRY.prep('voilier amazone ocean bleu', false); CRY.commit(w); await CRYUI.runMigration('on'); await IDENT.save(); });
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
  await P.evaluate(async () => { await CRY.unlock('voilier amazone ocean bleu'); await CRYUI.ready(); }); await pause(600);
  ok(await P.evaluate(() => /Jean Moulinsart/.test(IDENT.bcText(IDENT.bcList('plb')[0]))), 'déverrouillé : le lien avec la personne est restitué après relecture du carnet chiffré');
  /* traductions : chaque texte français affiché (listes, formulaire, fiche d'équipier, VHF, Documents) possède une entrée de traduction ; les 5 colonnes sont renseignées */
  const USER = /^(Identification|Contacts|Note|Documents|Suggestions)$|^Acte de francisation|gilet|Moulinsart|Jean|Marie|Amazone|nouveau|ZZZ|^[A-Z0-9 .:·\-\/()’'«»,;]+$|^\d/;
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
  await T.stop(); console.log(count() + ' vérifications réussies');
})().catch(e => { console.error(e); process.exit(1); });
