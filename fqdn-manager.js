const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');

const FQDN_FILE = path.join(__dirname, 'fqdn.json');

function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return '127.0.0.1';
}

function readFqdnConfig() {
  try {
    if (fs.existsSync(FQDN_FILE)) {
      return JSON.parse(fs.readFileSync(FQDN_FILE, 'utf8'));
    }
  } catch (e) {}
  return { domain: '', protocol: 'http', port: 3050, mode: 'localhost' };
}

function writeFqdnConfig(cfg) {
  fs.writeFileSync(FQDN_FILE, JSON.stringify(cfg, null, 2));
}

function syncDataJsonFqdn(fqdnValue) {
  const dataPath = path.join(__dirname, 'data.json');
  if (!fs.existsSync(dataPath)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
    let changed = false;

    function walk(obj) {
      if (!obj || typeof obj !== 'object') return;
      for (const key of Object.keys(obj)) {
        const val = obj[key];
        if (typeof val === 'string') {
          if (/pterodactyl[e]?\.izjtanzala\.web\.id/i.test(val)) {
            obj[key] = val.replace(/pterodactyl[e]?\.izjtanzala\.web\.id/gi, fqdnValue);
            changed = true;
          } else if (['fqdn', 'nodeFqdn', 'panelFqdn', 'panelUrl', 'domain'].includes(key) && val !== fqdnValue) {
            obj[key] = val.startsWith('http') ? (fqdnValue.includes(':') ? `http://${fqdnValue}` : `https://${fqdnValue}`) : fqdnValue;
            changed = true;
          }
        } else if (typeof val === 'object') {
          walk(val);
        }
      }
    }

    walk(raw);
    if (changed) fs.writeFileSync(dataPath, JSON.stringify(raw, null, 2));
  } catch (e) {}
}

function buildStatusPayload() {
  const cfg = readFqdnConfig();
  const ip = getLocalIp();
  const port = cfg.port || 3050;
  const domain = (cfg.domain || '').trim();
  const hasDomain = domain.length > 0 && cfg.mode === 'domain';
  return {
    domain,
    mode: hasDomain ? 'domain' : 'localhost',
    fqdn: hasDomain ? domain : `localhost:${port}`,
    url: hasDomain ? `${cfg.protocol || 'https'}://${domain}` : `http://localhost:${port}`,
    ipUrl: `http://${ip}:${port}`,
    localUrl: `http://localhost:${port}`,
    ip,
    port
  };
}

function stripHostSpecsForNonAdmin(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if (Array.isArray(payload)) return payload.map(stripHostSpecsForNonAdmin);
  const hostOnlyKeys = new Set([
    'cpuCores', 'totalCores', 'coreCount', 'cpuModel', 'cpuBrand',
    'totalHostRam', 'totalHostDisk', 'hostRam', 'hostDisk',
    'osInfo', 'kernel', 'arch', 'hostname', 'nodeSpecs', 'vpsSpecs'
  ]);
  const copy = {};
  for (const [k, v] of Object.entries(payload)) {
    if (hostOnlyKeys.has(k)) continue;
    copy[k] = (v && typeof v === 'object') ? stripHostSpecsForNonAdmin(v) : v;
  }
  return copy;
}

module.exports = function mountFqdnManager(app, loadData) {
  const initial = buildStatusPayload();
  syncDataJsonFqdn(initial.fqdn);

  // Lindungi endpoint info VPS / Node / System agar spesifikasi core & host hanya bisa diakses Admin
  app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    if (p.startsWith('/api/login') || p.startsWith('/api/auth') || p === '/api/fqdn') return next();

    const d = loadData();
    const uid = req.headers['x-user-id'] || req.query.userId || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    const isAdmin = u && u.role === 'admin';
    if (isAdmin) return next();

    if (/^\/api\/(system|host|vps|node|nodes|hardware|specs)/.test(p)) {
      return res.status(403).json({ error: 'Informasi spesifikasi VPS hanya tersedia untuk Admin.' });
    }

    if (p.startsWith('/api/')) {
      const origJson = res.json.bind(res);
      res.json = (body) => origJson(stripHostSpecsForNonAdmin(body));
    }
    next();
  });

  app.get('/api/fqdn', (req, res) => {
    res.json(buildStatusPayload());
  });

  app.post('/api/fqdn', (req, res) => {
    const d = loadData();
    const uid = req.headers['x-user-id'] || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    if (!u || u.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya Admin yang dapat mengubah FQDN panel.' });
    }

    let rawDomain = String((req.body && req.body.domain) || '').trim().toLowerCase();
    rawDomain = rawDomain.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').trim();

    if (!rawDomain) {
      writeFqdnConfig({ domain: '', protocol: 'http', port: 3050, mode: 'localhost' });
      syncDataJsonFqdn('localhost:3050');
      return res.json({
        ok: true,
        message: 'Panel beralih ke mode Localhost / IP (http://localhost:3050).',
        ...buildStatusPayload()
      });
    }

    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(rawDomain)) {
      return res.status(400).json({ error: 'Format domain tidak valid. Contoh: panel.domainkamu.com' });
    }

    writeFqdnConfig({ domain: rawDomain, protocol: 'https', port: 3050, mode: 'domain' });
    syncDataJsonFqdn(rawDomain);

    const nginxConf = `server {
    listen 80;
    server_name ${rawDomain};
    client_max_body_size 500M;

    location / {
        proxy_pass http://127.0.0.1:3050;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }
}
`;

    if (fs.existsSync('/etc/nginx/sites-available')) {
      try {
        fs.writeFileSync(`/etc/nginx/sites-available/${rawDomain}`, nginxConf);
        const enabledLink = `/etc/nginx/sites-enabled/${rawDomain}`;
        if (!fs.existsSync(enabledLink)) {
          fs.symlinkSync(`/etc/nginx/sites-available/${rawDomain}`, enabledLink);
        }
        exec(`nginx -t && systemctl reload nginx && certbot --nginx -d ${rawDomain} --non-interactive --agree-tos --register-unsafely-without-email --redirect`, () => {});
      } catch (e) {}
    }

    return res.json({
      ok: true,
      message: `FQDN diperbarui ke ${rawDomain}. SSL otomatis diaktifkan jika DNS sudah mengarah ke VPS.`,
      ...buildStatusPayload()
    });
  });
};
