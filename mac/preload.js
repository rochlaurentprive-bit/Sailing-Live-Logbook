'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const subs = {};
['lines', 'status', 'stats'].forEach(ev => ipcRenderer.on('boat:' + ev, (e, d) => (subs[ev] || []).forEach(fn => { try { fn(d); } catch (x) {} })));
contextBridge.exposeInMainWorld('carnetMac', {
  platform: 'mac',
  connect: (host, port) => ipcRenderer.invoke('boat:connect', { host, port }),
  disconnect: () => ipcRenderer.invoke('boat:disconnect'),
  send: text => ipcRenderer.invoke('boat:send', text),   // lignes RAW terminées par CRLF ; rejet si invalide / liaison fermée / débit dépassé
  keepAwake: on => ipcRenderer.invoke('boat:awake', !!on),
  http: host => ipcRenderer.invoke('boat:http', host),
  mbt: {
    pick: () => ipcRenderer.invoke('mbt:pick'),
    stat: id => ipcRenderer.invoke('mbt:stat', id),
    read: (id, offset, length) => ipcRenderer.invoke('mbt:read', id, offset, length),
    release: id => ipcRenderer.invoke('mbt:release', id)
  },
  on: (ev, fn) => { (subs[ev] = subs[ev] || []).push(fn); },
  off: () => { for (const k in subs) subs[k] = []; }
});
