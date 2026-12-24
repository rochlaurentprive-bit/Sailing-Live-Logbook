'use strict';
/* Cartes MBTiles de l'utilisateur (Mac et Windows) : lecture par morceaux, seulement pour les fichiers qu'il a choisis. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
module.exports = function (userData, showOpenDialog) {
  const listFile = path.join(userData, 'mbtiles-fichiers.json'), open = new Map();
  let files = {};
  try { files = JSON.parse(fs.readFileSync(listFile, 'utf8')) || {}; } catch (e) {}
  const save = () => fs.writeFileSync(listFile, JSON.stringify(files));
  const handle = async id => {
    if (!Object.prototype.hasOwnProperty.call(files, id)) throw new Error('fichier inconnu');
    if (!open.has(id)) open.set(id, fs.promises.open(files[id], 'r').catch(e => { open.delete(id); throw e; }));
    return open.get(id);
  };
  return {
    async pick() {
      const r = await showOpenDialog({ properties: ['openFile'], filters: [{ name: 'MBTiles', extensions: ['mbtiles'] }] });
      if (r.canceled || !r.filePaths[0]) return null;
      const f = r.filePaths[0], id = crypto.createHash('sha256').update(f).digest('hex').slice(0, 16);
      files[id] = f; save();
      return { id, name: path.basename(f) };
    },
    async stat(id) { const h = await handle(String(id)); return { size: (await h.stat()).size }; },
    async read(id, offset, length) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(length) || length < 0 || length > 1048576) throw new Error('lecture refusée');
      const h = await handle(String(id)), b = Buffer.alloc(length);
      let n = 0;
      while (n < length) { const { bytesRead } = await h.read(b, n, length - n, offset + n); if (!bytesRead) break; n += bytesRead; }
      return b.subarray(0, n);
    },
    async release(id) {
      const p = open.get(String(id)); open.delete(String(id));
      if (p) try { await (await p).close(); } catch (e) {}
      delete files[String(id)]; save();
    }
  };
};
