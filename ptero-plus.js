const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const { execSync } = require('child_process');

let cachedIp = null;
function detectVpsIp() {
  if (cachedIp) return cachedIp;
  try {
    const out = execSync('curl -4 -s --max-time 2 https://api.ipify.org || hostname -I', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const ip = out.split(/\s+/).find(x => /^\d+\.\d+\.\d+\.\d+$/.test(x) && !x.startsWith('127.') && !x.startsWith('10.') && !x.startsWith('172.16.'));
    if (ip) { cachedIp = ip; return ip; }
  } catch (e) {}
  const nets = os.networkInterfaces();
  for (const k of Object.keys(nets)) {
    for (const n of nets[k]) { if (n.family === 'IPv4' && !n.internal) { cachedIp = n.address; return n.address; } }
  }
  return '127.0.0.1';
}
module.exports = function mountPteroPlus(app, SERVERS_DIR, loadData, saveData) {
  const BACKUPS_DIR = path.join(__dirname, 'backups');
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });

  function getUser(req) {
    const uid = req.headers['x-user-id'] || req.query.userId || '';
    return (loadData().users || []).find(u => u.id === uid || u.username === uid) || null;
  }

  function logAct(actor, action, detail) {
    try {
      const d = loadData();
      if (!Array.isArray(d.activities)) d.activities = [];
      d.activities.unshift({ time: Date.now(), actor: actor || 'system', action, detail });
      if (d.activities.length > 50) d.activities = d.activities.slice(0, 50);
      saveData(d);
    } catch (e) {}
  }

  app.get('/api/node-info', (req, res) => { const u = getUser(req); if (!u || u.role !== "admin") return res.status(403).json({ error: "Khusus Admin" }); 
    const d = loadData();
    let disk = '-';
    try { disk = execSync("df -h / | awk 'NR==2{print $3\" / \"$2\" (\"$5\")\"}'").toString().trim(); } catch (e) {}
    res.json({ ip: detectVpsIp(), hostname: os.hostname(), cpuCores: os.cpus().length, totalRamMb: Math.round(os.totalmem() / 1048576), freeRamMb: Math.round(os.freemem() / 1048576), diskUsage: disk, uptimeHours: (os.uptime() / 3600).toFixed(1), serverCount: (d.servers || []).length, userCount: (d.users || []).length });
  });

  app.get('/api/activity', (req, res) => { const u = getUser(req); if (!u || u.role !== "admin") return res.status(403).json({ error: "Khusus Admin" });  res.json(loadData().activities || []); });
  app.get('/api/servers/:id/backups', (req, res) => {
    const dir = path.join(BACKUPS_DIR, req.params.id);
    if (!fs.existsSync(dir)) return res.json([]);
    res.json(fs.readdirSync(dir).filter(f => f.endsWith('.zip')).map(f => { const st = fs.statSync(path.join(dir, f)); return { name: f, sizeMb: (st.size / 1048576).toFixed(2), createdAt: st.mtimeMs }; }).sort((a, b) => b.createdAt - a.createdAt));
  });

  app.post('/api/servers/:id/backups', (req, res) => {
    const srvDir = path.join(SERVERS_DIR, req.params.id);
    if (!fs.existsSync(srvDir)) return res.status(404).json({ error: 'Folder server tidak ada' });
    const bDir = path.join(BACKUPS_DIR, req.params.id); fs.mkdirSync(bDir, { recursive: true });
    const fname = 'backup-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.zip';
    try {
      execSync(`cd "${srvDir}" && zip -r "${path.join(bDir, fname)}" . -x "node_modules/*" >/dev/null 2>&1`);
      const u = getUser(req); logAct(u ? u.username : 'user', 'Buat Backup', req.params.id + ' (' + fname + ')');
      res.json({ success: true, name: fname });
    } catch (e) { res.status(500).json({ error: 'Gagal membuat backup' }); }
  });

  app.get('/api/servers/:id/backups/:name/download', (req, res) => {
    const fp = path.join(BACKUPS_DIR, req.params.id, path.basename(req.params.name));
    if (!fs.existsSync(fp)) return res.status(404).send('Tidak ditemukan');
    res.download(fp);
  });

  app.post('/api/servers/:id/backups/:name/restore', (req, res) => {
    const srvDir = path.join(SERVERS_DIR, req.params.id), fp = path.join(BACKUPS_DIR, req.params.id, path.basename(req.params.name));
    if (!fs.existsSync(fp)) return res.status(404).json({ error: 'Backup tidak ditemukan' });
    try {
      execSync(`unzip -o "${fp}" -d "${srvDir}" >/dev/null 2>&1 && chmod +x "${srvDir}"/samp03svr 2>/dev/null || true`);
      const u = getUser(req); logAct(u ? u.username : 'user', 'Pulihkan Backup', req.params.id);
      res.json({ success: true });
    } catch (e) { res.status(500).json({ error: 'Gagal memulihkan backup' }); }
  });

  app.delete('/api/servers/:id/backups/:name', (req, res) => {
    const fp = path.join(BACKUPS_DIR, req.params.id, path.basename(req.params.name));
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    res.json({ success: true });
  });
  app.get('/api/servers/:id/schedules', (req, res) => { const s = (loadData().servers || []).find(x => x.id === req.params.id); res.json((s && s.schedules) || []); });
  app.post('/api/servers/:id/schedules', (req, res) => {
    const d = loadData(), s = (d.servers || []).find(x => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'Server tidak ada' });
    if (!Array.isArray(s.schedules)) s.schedules = [];
    const mins = Math.max(5, parseInt(req.body.everyMinutes, 10) || 60);
    s.schedules.push({ id: 'sch_' + Date.now().toString(36), action: req.body.action === 'command' ? 'command' : 'restart', command: String(req.body.command || ''), everyMinutes: mins, nextRun: Date.now() + mins * 60000 });
    saveData(d); res.json({ success: true });
  });
  app.delete('/api/servers/:id/schedules/:sid', (req, res) => {
    const d = loadData(), s = (d.servers || []).find(x => x.id === req.params.id);
    if (s && Array.isArray(s.schedules)) { s.schedules = s.schedules.filter(x => x.id !== req.params.sid); saveData(d); }
    res.json({ success: true });
  });

  app.get('/api/servers/:id/quick-config', (req, res) => {
    const s = (loadData().servers || []).find(x => x.id === req.params.id);
    if (!s) return res.status(404).json({ error: 'Server tidak ada' });
    const dir = path.join(SERVERS_DIR, s.id), isSamp = s.egg === 'samp' || fs.existsSync(path.join(dir, 'server.cfg'));
    const file = isSamp ? 'server.cfg' : '.env', fp = path.join(dir, file);
    res.json({ file, content: fs.existsSync(fp) ? fs.readFileSync(fp, 'utf8') : '' });
  });
  app.post('/api/servers/:id/quick-config', (req, res) => {
    const dir = path.join(SERVERS_DIR, req.params.id), file = req.body.file === 'server.cfg' ? 'server.cfg' : '.env';
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, file), String(req.body.content || ''));
    res.json({ success: true });
  });

  app.post('/api/panel/export', (req, res) => {
    const u = getUser(req);
    if (!u || u.role !== 'admin') return res.status(403).json({ error: 'Khusus Admin' });
    const out = '/tmp/imopanel-pterodactyl.zip';
    const ex = req.body.includeServers ? '-x "imopanel/node_modules/*" "imopanel/*.bak*" "imopanel/public/*.bak*" "imopanel/backups/*"' : '-x "imopanel/node_modules/*" "imopanel/*.bak*" "imopanel/public/*.bak*" "imopanel/backups/*" "imopanel/servers/*"';
    try {
      execSync(`rm -f ${out} && cd /root && zip -r ${out} imopanel ${ex} >/dev/null 2>&1`);
      logAct(u.username, 'Unduh Arsip Panel', req.body.includeServers ? 'Full + Server' : 'Panel Utama');
      res.download(out, 'imopanel-pterodactyl.zip');
    } catch (e) { res.status(500).json({ error: 'Gagal membuat ZIP' }); }
  });

  setInterval(() => {
    try {
      const d = loadData(); let chg = false; const now = Date.now();
      for (const s of (d.servers || [])) {
        for (const sc of (s.schedules || [])) {
          if (now >= Number(sc.nextRun || 0)) {
            sc.nextRun = now + (sc.everyMinutes || 60) * 60000; chg = true;
            const ep = sc.action === 'command' ? `/api/servers/${s.id}/command` : `/api/servers/${s.id}/restart`;
            const body = JSON.stringify({ command: sc.command || '' });
            const r = http.request({ hostname: '127.0.0.1', port: 3050, path: ep, method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': 'admin', 'Content-Length': Buffer.byteLength(body) } }, () => {});
            r.on('error', () => {}); r.write(body); r.end();
          }
        }
      }
      if (chg) saveData(d);
    } catch (e) {}
  }, 30000);
};
