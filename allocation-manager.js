const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

const ALLOC_FILE = path.join(__dirname, 'allocations.json');
const DATA_FILE = path.join(__dirname, 'data.json');

function getPrimaryIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

function writeJsonAtomic(filePath, obj) {
  const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, filePath);
}

function readAllocations() {
  try {
    if (fs.existsSync(ALLOC_FILE)) {
      const list = JSON.parse(fs.readFileSync(ALLOC_FILE, 'utf8'));
      if (Array.isArray(list)) return list;
    }
  } catch (e) {}
  return [];
}

function saveAllocations(list) {
  writeJsonAtomic(ALLOC_FILE, list);
}

function openFirewallPort(port) {
  const p = Number(port);
  if (!Number.isInteger(p) || p < 1024 || p > 65535) return;
  exec(`ufw allow ${p}/tcp >/dev/null 2>&1; ufw allow ${p}/udp >/dev/null 2>&1`, () => {});
}

function syncSampServerCfgPort(serversDir, srvId, newPort) {
  if (!serversDir || !srvId) return;
  const base = path.join(serversDir, srvId);
  for (const cand of [base, path.join(base, 'diengpride')]) {
    const cfgPath = path.join(cand, 'server.cfg');
    if (fs.existsSync(cfgPath)) {
      try {
        let cfg = fs.readFileSync(cfgPath, 'utf8');
        if (/^port\s+\d+/m.test(cfg)) {
          cfg = cfg.replace(/^port\s+\d+/m, `port ${newPort}`);
        } else {
          cfg += `\nport ${newPort}\n`;
        }
        fs.writeFileSync(cfgPath, cfg);
      } catch (e) {}
    }
  }
}

function bootstrapAllocations(loadData) {
  const ip = getPrimaryIp();
  let allocs = readAllocations();
  const d = loadData();
  const servers = d.servers || [];
  let changed = false;

  // Sinkronkan port yang sudah dipakai server lama agar tidak bentrok
  for (const srv of servers) {
    const ports = new Set();
    if (srv.port) ports.add(Number(srv.port));
    if (srv.primaryPort) ports.add(Number(srv.primaryPort));
    if (Array.isArray(srv.ports)) srv.ports.forEach(p => ports.add(Number(p)));
    if (Array.isArray(srv.allocations)) {
      srv.allocations.forEach(a => ports.add(Number(typeof a === 'object' ? a.port : a)));
    }

    for (const p of ports) {
      if (!Number.isInteger(p) || p <= 0) continue;
      let existing = allocs.find(a => Number(a.port) === p);
      if (!existing) {
        allocs.push({
          id: `alloc_${p}_${Date.now().toString(36).slice(-4)}`,
          ip,
          port: p,
          alias: srv.name || 'Server Existing',
          serverId: srv.id,
          isPrimary: Number(srv.port || srv.primaryPort) === p,
          createdAt: Date.now()
        });
        changed = true;
      } else if (!existing.serverId) {
        existing.serverId = srv.id;
        existing.isPrimary = Number(srv.port || srv.primaryPort) === p;
        changed = true;
      }
    }
  }

  if (changed || !fs.existsSync(ALLOC_FILE)) {
    saveAllocations(allocs);
  }
  return allocs;
}

function parsePortSpec(spec) {
  const result = new Set();
  const parts = String(spec || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const p = Number(part);
      if (p < 1024 || p > 65535) throw new Error(`Port ${p} harus antara 1024 - 65535.`);
      result.add(p);
    } else if (/^(\d+)\s*-\s*(\d+)$/.test(part)) {
      const m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      const start = Number(m[1]);
      const end = Number(m[2]);
      if (start < 1024 || end > 65535 || start > end) {
        throw new Error(`Rentang port ${part} tidak valid (gunakan 1024-65535).`);
      }
      if (end - start > 50) {
        throw new Error(`Maksimal 50 port sekaligus dalam satu rentang (${part}).`);
      }
      for (let p = start; p <= end; p++) result.add(p);
    } else {
      throw new Error(`Format port "${part}" tidak valid. Contoh: 7777 atau 7777-7780`);
    }
  }
  return [...result].sort((a, b) => a - b);
}

function syncServerDataJson(srvId, allocs) {
  if (!fs.existsSync(DATA_FILE) || !srvId) return;
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    const srv = (raw.servers || []).find(s => s.id === srvId);
    if (!srv) return;
    const mine = allocs.filter(a => a.serverId === srvId);
    const primary = mine.find(a => a.isPrimary) || mine[0];
    if (primary) {
      srv.port = Number(primary.port);
      if (Object.prototype.hasOwnProperty.call(srv, 'primaryPort')) srv.primaryPort = Number(primary.port);
    }
    if (Array.isArray(srv.ports)) {
      srv.ports = mine.map(a => Number(a.port));
    }
    if (Array.isArray(srv.allocations)) {
      srv.allocations = mine.map(a => ({ ip: a.ip, port: Number(a.port), primary: !!a.isPrimary }));
    }
    writeJsonAtomic(DATA_FILE, raw);
  } catch (e) {}
}

module.exports = function mountAllocationManager(app, SERVERS_DIR, loadData) {
  bootstrapAllocations(loadData);

  function requireAdmin(req, res) {
    const d = loadData();
    const uid = req.headers['x-user-id'] || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    if (!u || u.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Admin yang dapat mengelola Allocation.' });
      return null;
    }
    return d;
  }

  // Ambil daftar seluruh allocation + daftar server
  app.get('/api/allocations', (req, res) => {
    const d = loadData();
    const uid = req.headers['x-user-id'] || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    const isAdmin = u && u.role === 'admin';

    const allocs = bootstrapAllocations(loadData).sort((a, b) => Number(a.port) - Number(b.port));
    const servers = (d.servers || []).map(s => ({ id: s.id, name: s.name, port: s.port }));

    if (!isAdmin) {
      const allowed = new Set(u ? (u.allowedServers || []) : []);
      const filtered = allocs.filter(a => a.serverId && (allowed.has(a.serverId) || (d.servers || []).some(s => s.id === a.serverId && u && s.owner === u.username)));
      return res.json({ isAdmin: false, defaultIp: getPrimaryIp(), allocations: filtered, servers: [] });
    }

    res.json({ isAdmin: true, defaultIp: getPrimaryIp(), allocations: allocs, servers });
  });

  // Admin: Tambah allocation baru (single port / range port)
  app.post('/api/allocations', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const body = req.body || {};
    const ip = String(body.ip || getPrimaryIp()).trim() || getPrimaryIp();
    const alias = String(body.alias || '').trim().slice(0, 60);
    const assignServerId = String(body.serverId || '').trim() || null;
    const autoFirewall = body.autoFirewall !== false;

    let ports;
    try {
      ports = parsePortSpec(body.ports);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!ports.length) return res.status(400).json({ error: 'Masukkan minimal 1 port.' });

    const allocs = readAllocations();
    const added = [];
    const skipped = [];

    for (const p of ports) {
      if (allocs.some(a => a.ip === ip && Number(a.port) === p)) {
        skipped.push(p);
        continue;
      }
      const hasPrimaryOnTarget = assignServerId && allocs.some(a => a.serverId === assignServerId && a.isPrimary);
      const item = {
        id: `alloc_${p}_${Math.random().toString(36).slice(2, 6)}`,
        ip,
        port: p,
        alias,
        serverId: assignServerId,
        isPrimary: assignServerId ? !hasPrimaryOnTarget : false,
        createdAt: Date.now()
      };
      allocs.push(item);
      added.push(item);
      if (autoFirewall) openFirewallPort(p);
    }

    saveAllocations(allocs);
    if (assignServerId && added.length > 0) {
      syncServerDataJson(assignServerId, allocs);
      const prim = allocs.find(a => a.serverId === assignServerId && a.isPrimary);
      if (prim) syncSampServerCfgPort(SERVERS_DIR, assignServerId, prim.port);
    }

    return res.json({
      ok: true,
      addedCount: added.length,
      skipped,
      message: `${added.length} allocation ditambahkan${skipped.length ? ` (${skipped.length} port sudah ada dilewati)` : ''}.`
    });
  });

  // Admin: Assign / Unassign allocation ke server
  app.post('/api/allocations/:id/assign', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const allocs = readAllocations();
    const item = allocs.find(a => a.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Allocation tidak ditemukan.' });

    const prevServerId = item.serverId;
    const nextServerId = String((req.body && req.body.serverId) || '').trim() || null;

    item.serverId = nextServerId;
    item.isPrimary = false;

    if (prevServerId && prevServerId !== nextServerId) {
      const prevList = allocs.filter(a => a.serverId === prevServerId);
      if (prevList.length > 0 && !prevList.some(a => a.isPrimary)) prevList[0].isPrimary = true;
      syncServerDataJson(prevServerId, allocs);
    }

    if (nextServerId) {
      const nextList = allocs.filter(a => a.serverId === nextServerId);
      if (!nextList.some(a => a.isPrimary)) item.isPrimary = true;
      syncServerDataJson(nextServerId, allocs);
      const prim = nextList.find(a => a.isPrimary);
      if (prim) syncSampServerCfgPort(SERVERS_DIR, nextServerId, prim.port);
    }

    saveAllocations(allocs);
    return res.json({ ok: true, message: nextServerId ? 'Allocation dipasang ke server.' : 'Allocation dilepas (Available).' });
  });

  // Admin: Set Primary Allocation
  app.post('/api/allocations/:id/primary', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const allocs = readAllocations();
    const item = allocs.find(a => a.id === req.params.id);
    if (!item || !item.serverId) return res.status(400).json({ error: 'Allocation harus dipasang ke server terlebih dahulu.' });

    for (const a of allocs) {
      if (a.serverId === item.serverId) a.isPrimary = (a.id === item.id);
    }
    saveAllocations(allocs);
    syncServerDataJson(item.serverId, allocs);
    syncSampServerCfgPort(SERVERS_DIR, item.serverId, item.port);
    return res.json({ ok: true, message: `Port ${item.port} dijadikan Primary Allocation.` });
  });

  // Admin: Hapus allocation yang tidak terpakai
  app.delete('/api/allocations/:id', (req, res) => {
    if (!requireAdmin(req, res)) return;
    const allocs = readAllocations();
    const idx = allocs.findIndex(a => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Allocation tidak ditemukan.' });
    if (allocs[idx].serverId) {
      return res.status(400).json({ error: 'Lepas allocation dari server terlebih dahulu sebelum menghapus.' });
    }
    const removed = allocs.splice(idx, 1)[0];
    saveAllocations(allocs);
    return res.json({ ok: true, message: `Allocation ${removed.ip}:${removed.port} dihapus.` });
  });
};
