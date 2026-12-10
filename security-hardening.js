const fs = require('fs');
const path = require('path');

const loginAttempts = new Map();
const apiHits = new Map();

const BLOCKED_URL_PATTERNS = [
  /\.\./,
  /%2e%2e/i,
  /\0/,
  /\/(data|fqdn|allocations)\.json$/i,
  /\/(server|fqdn-manager|allocation-manager|samp-log-stream|security-hardening)\.js$/i,
  /\/(install|pack-release)\.sh$/i,
  /\.bak/i,
  /\.env/i,
  /\/\.git/i
];

const SENSITIVE_KEYS = new Set([
  'password', 'pass', 'passwd', 'passwordHash',
  'apiKey', 'geminiKey', 'geminiApiKey', 'discordToken',
  'bridgeKey', 'secret', 'jwtSecret', 'privateKey'
]);

function sanitizeJsonOutput(val, isAdmin, depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(item => sanitizeJsonOutput(item, isAdmin, depth + 1));
  if (typeof val !== 'object') return val;

  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (k === 'password' || k === 'pass' || k === 'passwd' || k === 'passwordHash') continue;
    if (!isAdmin && SENSITIVE_KEYS.has(k)) continue;
    out[k] = sanitizeJsonOutput(v, isAdmin, depth + 1);
  }
  return out;
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function hasPathTraversal(obj, depth = 0) {
  if (depth > 6 || !obj) return false;
  if (typeof obj === 'string') {
    return obj.includes('..') || obj.includes('\0');
  }
  if (Array.isArray(obj)) return obj.some(item => hasPathTraversal(item, depth + 1));
  if (typeof obj === 'object') {
    return Object.values(obj).some(v => hasPathTraversal(v, depth + 1));
  }
  return false;
}

module.exports = function mountSecurityHardening(app, SERVERS_DIR, loadData) {
  app.disable('x-powered-by');

  // 1. Security Headers & Anti-Direct-File-Leak
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const rawUrl = decodeURIComponentSafe(req.originalUrl || req.url || '');
    if (BLOCKED_URL_PATTERNS.some(rx => rx.test(rawUrl))) {
      return res.status(403).json({ error: 'Akses ke file sistem ditolak.' });
    }
    next();
  });

  // 2. Rate Limiter API (melindungi dari scraper & flood tanpa mengganggu live console)
  app.use('/api/', (req, res, next) => {
    const ip = getClientIp(req);
    const now = Date.now();
    let rec = apiHits.get(ip);
    if (!rec || now > rec.resetAt) {
      rec = { count: 0, resetAt: now + 60000 };
    }
    rec.count += 1;
    apiHits.set(ip, rec);

    if (rec.count > 260) {
      return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 menit.' });
    }
    next();
  });

  // 3. Anti Brute-Force Login
  app.use(['/api/login', '/api/auth/login'], (req, res, next) => {
    if (req.method !== 'POST') return next();
    const ip = getClientIp(req);
    const now = Date.now();
    const entry = loginAttempts.get(ip);

    if (entry && entry.lockUntil && now < entry.lockUntil) {
      const waitSec = Math.ceil((entry.lockUntil - now) / 1000);
      return res.status(429).json({ error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitSec} detik.` });
    }

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 400 || (body && body.error)) {
        const cur = loginAttempts.get(ip) || { fails: 0, lockUntil: 0 };
        cur.fails += 1;
        if (cur.fails >= 7) {
          cur.lockUntil = Date.now() + 15 * 60 * 1000;
          cur.fails = 0;
        }
        loginAttempts.set(ip, cur);
      } else if (res.statusCode === 200) {
        loginAttempts.delete(ip);
      }
      return origJson(body);
    };
    next();
  });

  // 4. Proteksi Daftar User, File Manager Traversal, & Sanitasi Output JSON
  app.use('/api/', (req, res, next) => {
    const d = loadData();
    const uid = req.headers['x-user-id'] || req.query.userId || '';
    const u = (d.users || []).find(x => x.id === uid || x.username === uid);
    const isAdmin = !!(u && u.role === 'admin');

    // Non-admin dilarang mengambil daftar seluruh akun user
    if (req.path === '/users' && req.method === 'GET' && !isAdmin) {
      return res.status(403).json({ error: 'Hanya Admin yang dapat melihat daftar pengguna.' });
    }

    // Cegah directory traversal (../) di parameter query maupun body file manager
    if (hasPathTraversal(req.query) || hasPathTraversal(req.body)) {
      return res.status(403).json({ error: 'Path file tidak diizinkan.' });
    }

    // Non-admin dilarang mengunduh/membaca file .env rahasia di dalam server
    if (!isAdmin && req.path.includes('/files')) {
      const targetPath = String((req.query && (req.query.path || req.query.file)) || (req.body && (req.body.path || req.body.file)) || '');
      if (/(^|\/)\.env(\.|$)/i.test(targetPath)) {
        return res.status(403).json({ error: 'File kredensial .env hanya dapat diakses oleh Admin.' });
      }
    }

    const origJson = res.json.bind(res);
    res.json = (body) => origJson(sanitizeJsonOutput(body, isAdmin));
    next();
  });

  // Bersihkan memori rate-limit setiap 10 menit
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of apiHits.entries()) if (now > v.resetAt) apiHits.delete(k);
    for (const [k, v] of loginAttempts.entries()) if (v.lockUntil && now > v.lockUntil) loginAttempts.delete(k);
  }, 10 * 60 * 1000).unref();
};

function decodeURIComponentSafe(str) {
  try { return decodeURIComponent(str); } catch { return str; }
}
