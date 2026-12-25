'use strict';
// Carnet de bord : application Mac (Electron). Même appli que sur Android (dossier www),
// plus une liaison TCP directe avec le YDWG-02 (équivalent du plugin natif BoatLink d'Android).
const { app, BrowserWindow, Menu, ipcMain, protocol, net, powerSaveBlocker, shell } = require('electron');
const path = require('path');
const nodeNet = require('net');
const http = require('http');
const { pathToFileURL } = require('url');
const raw = require('./rawsend');

// Renommage en NOROHE (v4.0, après « Sail360 », « MyBoat360 » et « Carnet de bord ») : on garde le dossier de données de l'ancien nom pour ne perdre ni trajets ni réglages.
try { const fs = require('fs'), ad = app.getPath('appData'); for (const n of ['Sail360', 'MyBoat360', 'Carnet de bord', 'carnet-de-bord-mac']) { const p = path.join(ad, n); if (fs.existsSync(p)) { app.setPath('userData', p); break; } } } catch (e) {}

protocol.registerSchemesAsPrivileged([{ scheme: 'carnet', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

let win = null, sock = null, running = false, host = '', port = 0, blocker = null, retry = null, backoff = 1000;
const send = (ch, d) => { try { if (win && !win.isDestroyed()) win.webContents.send(ch, d); } catch (e) {} };
const status = (state, msg) => send('boat:status', { state, msg: msg || '' });
const hex = (b, n) => [...b.subarray(0, Math.min(n || 48, b.length))].map(x => x.toString(16).padStart(2, '0').toUpperCase()).join(' ');

function connectLoop() {
  if (!running) return;
  status('connecting', host + ':' + port);
  let pending = '', out = '', total = 0, first = null, lastStats = 0, lastFlush = 0, lastData = Date.now(), done = false, silent = null, flushT = null;
  const s = new nodeNet.Socket();
  sock = s;
  const flush = () => { if (out) { send('boat:lines', { data: out }); out = ''; } };
  const end = (why) => {
    if (done) return; done = true;
    clearInterval(silent); clearInterval(flushT); flush();
    try { s.destroy(); } catch (e) {}
    if (!running) return;
    status('disconnected', why || 'nouvelle tentative…');
    retry = setTimeout(connectLoop, backoff);
    backoff = Math.min(backoff * 2, 10000);
  };
  s.setTimeout(5000);
  s.once('connect', () => {
    s.setTimeout(0);
    backoff = 1000;
    status('connected', 'local ' + s.localAddress + ':' + s.localPort + ' → ' + s.remoteAddress + ':' + s.remotePort);
    silent = setInterval(() => { if (Date.now() - lastData > 60000) end('bus silencieux depuis 1 min'); }, 5000);
    flushT = setInterval(flush, 200);
  });
  s.on('data', buf => {
    const now = Date.now(); lastData = now; total += buf.length;
    if (!first) first = hex(buf);
    if (now - lastStats > 1000) { lastStats = now; send('boat:stats', { bytes: total, hex: hex(buf), hexFirst: first }); }
    pending += buf.toString('latin1');
    let i;
    while ((i = pending.indexOf('\n')) >= 0) { out += pending.slice(0, i) + '\n'; pending = pending.slice(i + 1); }
    if (pending.length > 16384) pending = '';
    if (out.length > 6000) flush();
  });
  s.on('timeout', () => end('Timeout : boîtier injoignable'));
  s.on('error', e => end((e.code || 'Erreur') + ': ' + e.message));
  s.on('close', () => end('connexion fermée'));
  s.connect(port, host);
}

ipcMain.handle('boat:connect', (e, o) => {
  running = false; clearTimeout(retry); try { sock && sock.destroy(); } catch (x) {}
  host = String(o.host || '192.168.4.1'); port = +o.port || 1456; running = true; backoff = 1000; connectLoop();
});
const allowTx = raw.createLimiter(raw.RATE);
ipcMain.handle('boat:send', (e, text) => raw.sendRaw(sock, text, allowTx));   // émission RAW vers la passerelle (lignes validées, 20 trames/s au plus)
ipcMain.handle('boat:disconnect', () => { running = false; clearTimeout(retry); try { sock && sock.destroy(); } catch (x) {} status('disconnected', 'arrêté'); });
let mbt = null;   // cartes MBTiles de l'utilisateur
const mbtiles = () => mbt || (mbt = require('./mbtiles')(app.getPath('userData'), o => require('electron').dialog.showOpenDialog(win, o)));
ipcMain.handle('mbt:pick', () => mbtiles().pick());
ipcMain.handle('mbt:stat', (e, id) => mbtiles().stat(id));
ipcMain.handle('mbt:read', (e, id, o, l) => mbtiles().read(id, o, l));
ipcMain.handle('mbt:release', (e, id) => mbtiles().release(id));
ipcMain.handle('boat:awake', (e, on) => {
  if (on && blocker == null) blocker = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && blocker != null) { powerSaveBlocker.stop(blocker); blocker = null; }
});
ipcMain.handle('boat:http', (e, h) => new Promise(res => {   // page du boîtier joignable ? (sans CORS)
  const r = http.get({ host: String(h), path: '/', timeout: 4500 }, x => { res({ ok: true, code: x.statusCode }); x.resume(); });
  r.on('timeout', () => { r.destroy(); res({ ok: false, err: 'timeout' }); });
  r.on('error', er => res({ ok: false, err: er.code || er.message }));
}));

// Micro (« Écouter autour de moi ») : accordé à la page de l'appli seule, en audio seul. Jamais la caméra, jamais une page tierce (cadre Windy…).
// Les autres autorisations gardent le comportement d'Electron (inchangé : accordées).
const appPage = u => String(u || '').startsWith('carnet://app');
function microPermissions() {
  const { session, systemPreferences } = require('electron');
  const s = session.defaultSession;
  s.setPermissionRequestHandler((wc, permission, done, d) => {
    if (permission !== 'media') return done(true);
    const types = (d && d.mediaTypes) || [];
    const ok = !!win && wc === win.webContents && appPage(d && d.requestingUrl) && d.isMainFrame !== false && types.length > 0 && types.every(t => t === 'audio');
    if (!ok) return done(false);
    // macOS : sa propre fenêtre d'autorisation (texte NSMicrophoneUsageDescription)
    if (process.platform === 'darwin') return void systemPreferences.askForMediaAccess('microphone').then(done, () => done(false));
    done(true);
  });
  s.setPermissionCheckHandler((wc, permission, origin, d) => permission !== 'media' || (appPage(origin) && !!d && d.mediaType === 'audio'));
}

function createWindow() {
  win = new BrowserWindow({ width: 1200, height: 860, minWidth: 700, minHeight: 600, backgroundColor: '#0A1D2E', title: 'NOROHE',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.loadURL('carnet://app/index.html');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  const root = path.join(__dirname, 'www');
  protocol.handle('carnet', req => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === '/' || p === '') p = '/index.html';
    const f = path.normalize(path.join(root, p));
    if (!f.startsWith(root)) return new Response('interdit', { status: 403 });
    return net.fetch(pathToFileURL(f).toString());
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : [{ label: 'Fichier', submenu: [{ role: 'quit' }] }]), { role: 'editMenu' },
    { label: 'Affichage', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' }]));
  microPermissions();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { running = false; app.quit(); });
