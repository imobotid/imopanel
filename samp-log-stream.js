const fs = require('fs');
const path = require('path');

function isSampServerDir(srvDir) {
  if (!fs.existsSync(srvDir)) return false;
  const check = (dir) =>
    fs.existsSync(path.join(dir, 'samp03svr')) ||
    fs.existsSync(path.join(dir, 'server.cfg'));
  if (check(srvDir)) return true;
  try {
    for (const sub of fs.readdirSync(srvDir)) {
      const subDir = path.join(srvDir, sub);
      if (fs.statSync(subDir).isDirectory() && sub !== 'node_modules' && check(subDir)) {
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function findSampLog(srvDir) {
  if (!isSampServerDir(srvDir)) return null;
  const candidates = [];
  const pRoot = path.join(srvDir, 'server_log.txt');
  if (fs.existsSync(pRoot) && fs.statSync(pRoot).isFile()) candidates.push(pRoot);
  try {
    for (const sub of fs.readdirSync(srvDir)) {
      const subDir = path.join(srvDir, sub);
      if (fs.statSync(subDir).isDirectory() && sub !== 'node_modules') {
        const pSub = path.join(subDir, 'server_log.txt');
        if (fs.existsSync(pSub) && fs.statSync(pSub).isFile()) candidates.push(pSub);
      }
    }
  } catch (e) {}
  if (!candidates.length) return null;
  candidates.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return candidates[0];
}

module.exports = function mountSampLogStream(app, SERVERS_DIR, loadData) {
  app.get('/api/servers/:id/samp-log', (req, res) => {
    const d = loadData();
    const srv = (d.servers || []).find(s => s.id === req.params.id);
    if (!srv) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const uid = req.headers['x-user-id'] || req.query.userId || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    if (u && u.role !== 'admin' && !(u.allowedServers || []).includes(srv.id) && srv.owner !== u.username) {
      return res.status(403).json({ error: 'Akses ditolak' });
    }

    const logPath = findSampLog(path.join(SERVERS_DIR, srv.id));
    if (!logPath) {
      return res.json({ hasLogFile: false, offset: 0, chunk: '' });
    }

    const size = fs.statSync(logPath).size;
    const isInit = req.query.init === '1';
    let reqOffset = parseInt(req.query.offset, 10);
    if (isNaN(reqOffset) || reqOffset < 0) reqOffset = 0;

    if (isInit) {
      const start = Math.max(0, size - 32768);
      const len = size - start;
      let chunk = '';
      if (len > 0) {
        const fd = fs.openSync(logPath, 'r');
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, start);
        fs.closeSync(fd);
        chunk = buf.toString('utf8');
        if (start > 0) {
          const nl = chunk.indexOf('\n');
          if (nl !== -1) chunk = chunk.slice(nl + 1);
        }
      }
      return res.json({ hasLogFile: true, reset: true, offset: size, chunk });
    }

    if (size < reqOffset) {
      const fd = fs.openSync(logPath, 'r');
      const buf = Buffer.alloc(size);
      if (size > 0) fs.readSync(fd, buf, 0, size, 0);
      fs.closeSync(fd);
      return res.json({ hasLogFile: true, reset: true, offset: size, chunk: buf.toString('utf8') });
    }

    if (size === reqOffset) {
      return res.json({ hasLogFile: true, reset: false, offset: size, chunk: '' });
    }

    const len = Math.min(size - reqOffset, 65536);
    const fd = fs.openSync(logPath, 'r');
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, reqOffset);
    fs.closeSync(fd);
    return res.json({ hasLogFile: true, reset: false, offset: reqOffset + len, chunk: buf.toString('utf8') });
  });
};
