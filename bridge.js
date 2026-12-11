const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

module.exports = function mountImoBridge(app, SERVERS_DIR, loadData, saveData) {
  function getKey() {
    const d = loadData();
    if (!d.bridgeKey) {
      d.bridgeKey = 'imo_' + crypto.randomBytes(12).toString('hex');
      saveData(d);
    }
    return d.bridgeKey;
  }

  function safeTarget(target) {
    const d = loadData();
    const q = String(target || '').toLowerCase();
    const srv = (d.servers || []).find(s => s.id === target || String(s.name || '').toLowerCase().includes(q));
    if (!srv) return null;
    return { srv, dir: path.resolve(SERVERS_DIR, srv.id) };
  }

  function authOk(req) {
    const key = getKey();
    if (req.headers['x-bridge-key'] === key) return true;
    const uid = req.headers['x-user-id'] || req.query.userId || '';
    const d = loadData();
    return (d.users || []).some(u => u.id === uid || u.username === uid);
  }
  app.get('/api/bridge/info', (req, res) => {
    if (!authOk(req)) return res.status(403).json({ error: 'Akses ditolak' });
    const d = loadData();
    res.json({
      bridgeUrl: 'http://127.0.0.1:3050/api/bridge',
      bridgeKey: getKey(),
      servers: (d.servers || []).map(s => ({ id: s.id, name: s.name, egg: s.egg || 'nodejs', port: s.port, dir: path.join(SERVERS_DIR, s.id) }))
    });
  });

  app.post('/api/bridge/write-file', (req, res) => {
    if (req.headers['x-bridge-key'] !== getKey()) return res.status(403).json({ error: 'Key salah' });
    const t = safeTarget(req.body.target);
    if (!t) return res.status(404).json({ error: 'Server tujuan tidak ditemukan' });
    const full = path.resolve(t.dir, String(req.body.filePath || ''));
    if (!full.startsWith(t.dir + path.sep)) return res.status(400).json({ error: 'Path tidak valid' });
    fs.mkdirSync(path.dirname(full), { recursive: true });
    if (req.body.append) fs.appendFileSync(full, String(req.body.content || ''));
    else fs.writeFileSync(full, String(req.body.content || ''));
    res.json({ success: true, serverId: t.srv.id });
  });
  app.post('/api/bridge/read-file', (req, res) => {
    if (req.headers['x-bridge-key'] !== getKey()) return res.status(403).json({ error: 'Key salah' });
    const t = safeTarget(req.body.target);
    if (!t) return res.status(404).json({ error: 'Server tujuan tidak ditemukan' });
    const full = path.resolve(t.dir, String(req.body.filePath || ''));
    if (!full.startsWith(t.dir + path.sep) || !fs.existsSync(full)) return res.status(404).json({ error: 'File tidak ada' });
    res.json({ success: true, content: fs.readFileSync(full, 'utf8') });
  });

  app.post('/api/bridge/command', (req, res) => {
    if (req.headers['x-bridge-key'] !== getKey()) return res.status(403).json({ error: 'Key salah' });
    const t = safeTarget(req.body.target);
    if (!t) return res.status(404).json({ error: 'Server tujuan tidak ditemukan' });
    const body = JSON.stringify({ command: String(req.body.command || '') });
    const r = http.request({ hostname: '127.0.0.1', port: 3050, path: '/api/servers/' + t.srv.id + '/command', method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': 'admin', 'Content-Length': Buffer.byteLength(body) } }, () => {});
    r.on('error', () => {}); r.write(body); r.end();
    res.json({ success: true, serverId: t.srv.id });
  });
};
