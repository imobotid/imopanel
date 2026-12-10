require("./runtime-hook");
const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { spawn, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const AdmZip = require('adm-zip');

const app = express();
app.use((req,res,next)=>{require("./resource-monitor").handle(req,res).then(h=>{if(!h)next();}).catch(next);});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// app.use(express.json()); already declared top

// ==========================================
// PALING ATAS RUTE API / LOGIN (HARDCODED)
// ==========================================
app.post(["/api/login", "/api/auth/login", "/login"], (req, res) => {
    const { username, password } = req.body;
    try {
        const fs = require("fs");
        const path = require("path");
        const dataPath = path.join(__dirname, "data.json");
        const raw = fs.readFileSync(dataPath, "utf8");
        const data = JSON.parse(raw);
        const user = data.users.find(u => u.username === username && u.password === password);
        if (!user) {
            return res.status(401).json({ success: false, error: "Username atau password salah" });
        }
        if (isUserExpired(user)) {
            return res.status(403).json({ success: false, error: "Masa aktif akun Anda telah habis (Expired). Hubungi Admin." });
        }
        return res.json({
            ok: true,
            success: true,
            token: "tok_" + user.id,
            user: {
                id: user.id,
                username: user.username,
                role: user.role,
                allowedServers: user.allowedServers || []
            }
        });
    } catch (e) {
        return res.status(500).json({ success: false, error: e.message });
    }
});
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

const PORT = 3050;
const DATA_FILE = path.join(__dirname, 'data.json');
const SERVERS_DIR = path.join(__dirname, 'servers');

app.use(express.json());
app.post(["/api/login","/api/auth/login","/login"],(req,res)=>{const {username,password}=req.body||{};const db=JSON.parse(fs.readFileSync("/root/imopanel/data.json","utf8"));const u=(db.users||[]).find(x=>x.username===username&&x.password===password);if(!u)return res.status(401).json({ok:false,success:false,message:"Username atau password salah"});if(isUserExpired(u))return res.status(403).json({ok:false,success:false,message:"Masa aktif akun Anda telah habis (Expired)."});res.json({ok:true,success:true,token:"tok_"+u.id,user:{id:u.id,username:u.username,role:u.role,allowedServers:u.allowedServers||[]}});});

app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({ dest: path.join(__dirname, 'temp_uploads') });

// activeServers Map: serverId -> { process, config, startTime, status, manualStopped }
const activeServers = new Map();
// logBuffer Map: serverId -> array of string logs (last 200 lines)
const logBuffer = {};


function isUserExpired(u) {
    if (!u || u.role === 'admin') return false;
    if (!u.expiresAt) return false;
    return Date.now() > Number(u.expiresAt);
}

function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const raw = fs.readFileSync(DATA_FILE, 'utf8');
            const data = JSON.parse(raw);
            if (!data.users || !Array.isArray(data.users)) {
                data.users = [
                    { id: "usr_admin", username: "admin", password: "admin1628", role: "admin", allowedServers: [] }
                ];
            } else {
                data.users.forEach(u => {
                    if (!u.id) u.id = 'usr_' + Math.random().toString(36).substring(2, 9);
                    if (!u.role) u.role = u.username === 'admin' ? 'admin' : 'user';
                    if (!u.allowedServers) u.allowedServers = [];
                });
            }
            if (data.servers) {
                data.servers.forEach(srv => {
                    if (!srv.startup || srv.startup.trim() === '') {
                        srv.startup = 'node index.js';
                    }
                    if (!srv.owner) srv.owner = 'admin';
                });
            }
            return data;
        }
    } catch (e) {
        console.error('Error loading data.json:', e);
    }
    return {
        users: [
            { id: "usr_admin", username: "admin", password: "admin1628", role: "admin", allowedServers: [] }
        ],
        nodes: [
            { id: "Dieng-Node-01", name: "Dieng-Node-01", ip: "127.0.0.1", ram_total: 3500, disk_total: 10000, status: "Online" }
        ],
        ports: [25566, 25567, 25568, 25569, 25570],
        settings: { panelName: "ImoPanel Pterodactyl", fqdn: "panel.domainanda.com" },
        servers: []
    };
}

function saveData(data) {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {
        console.error('Error saving data.json:', e);
    }
}

function getAllChildPids(pid) {
    try {
        const output = execSync(`pgrep -P ${pid}`).toString().trim();
        if (!output) return [pid];
        let pids = [pid];
        const childPids = output.split('\n').map(p => parseInt(p.trim())).filter(p => !isNaN(p));
        for (const cp of childPids) {
            pids = pids.concat(getAllChildPids(cp));
        }
        return pids;
    } catch (e) {
        return [pid];
    }
}

function getProcessStats(pid) {
    try {
        const pids = getAllChildPids(pid);
        if (pids.length === 0) return { cpu: 0, rssMb: 0 };

        let totalRssKb = 0;
        let totalCpu = 0;

        for (const p of pids) {
            try {
                const rss = execSync(`ps -o rss= -p ${p}`).toString().trim();
                if (rss) totalRssKb += parseInt(rss) || 0;
            } catch (err) {}

            try {
                const cpu = execSync(`ps -o %cpu= -p ${p}`).toString().trim();
                if (cpu) totalCpu += parseFloat(cpu) || 0;
            } catch (err) {}
        }

        return {
            cpu: parseFloat(totalCpu.toFixed(1)),
            rssMb: parseFloat((totalRssKb / 1024).toFixed(2))
        };
    } catch (e) {
        return { cpu: 0, rssMb: 0 };
    }
}

function getFolderSizeMb(folderPath) {
    try {
        if (!fs.existsSync(folderPath)) return 0;
        const output = execSync(`du -sm "${folderPath}"`).toString().trim();
        const parts = output.split(/\s+/);
        return parseFloat(parts[0]) || 0;
    } catch (e) {
        return 0;
    }
}

function pushLogBuffer(serverId, message) {
    if (!logBuffer[serverId]) {
        logBuffer[serverId] = [];
    }
    logBuffer[serverId].push(message);
    if (logBuffer[serverId].length > 200) {
        logBuffer[serverId].shift();
    }
}

function broadcastLog(serverId, message) {
    pushLogBuffer(serverId, message);
    const payload = JSON.stringify({ type: 'log', serverId, message, time: Date.now() });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
        }
    });
}

function startServerInstance(serverId, isAutoResume = false) {
    const data = loadData();
    // Auto-stop expired user servers
    for (const u of (data.users || [])) {
        if (isUserExpired(u) && Array.isArray(u.allowedServers)) {
            for (const sid of u.allowedServers) {
                if (activeServers.has(sid)) {
                    console.log('[ImoPanel] Masa aktif user ' + u.username + ' habis, menghentikan server ' + sid);
                    stopServerInstance(sid, true);
                }
            }
        }
    }
    const srvConfig = data.servers.find(s => s.id === serverId);
    if (!srvConfig) return;

    if (activeServers.has(serverId)) {
        const existing = activeServers.get(serverId);
        if (existing.process && !existing.process.killed) {
            return;
        }
    }

    const serverPath = path.join(SERVERS_DIR, serverId);
    if (!fs.existsSync(serverPath)) {
        fs.mkdirSync(serverPath, { recursive: true });
        const indexPath = path.join(serverPath, 'index.js');
        if (!fs.existsSync(indexPath)) {
            fs.writeFileSync(indexPath, 'console.log("ImoPanel Bot Running..."); setInterval(() => {}, 10000);');
        }
    }

    let startupStr = srvConfig.startup || 'node index.js';
    const parts = startupStr.trim().split(/\s+/);
    let cmd = parts[0];
    let args = parts.slice(1);

    const startTime = Date.now();
    console.log(`[ImoPanel] Starting server ${serverId} (${cmd} ${args.join(' ')})`);

    if (cmd.startsWith('./')) {
        const binPath = path.join(serverPath, cmd.slice(2));
        if (fs.existsSync(binPath)) {
            try { fs.chmodSync(binPath, 0o755); } catch (e) {}
        } else if (cmd === './samp03svr') {
            broadcastLog(serverId, '[ImoPanel] File binary samp03svr belum ditemukan! Silakan upload file server SA:MP (.zip) di File Manager lalu Extract.');
            const freshData = loadData();
            const freshSrv = freshData.servers.find(s => s.id === serverId);
            if (freshSrv) { freshSrv.running = false; saveData(freshData); }
            return;
        }
    }
    const child = spawn(cmd, args, {
        cwd: serverPath,
        shell: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: process.env
    });

    if (srvConfig.cpuLimit && srvConfig.cpuLimit < 100) { try { spawn('cpulimit', ['-p', String(child.pid), '-l', String(srvConfig.cpuLimit), '-z'], { detached: true, stdio: 'ignore' }).unref(); } catch (e) {} }
    const serverState = {
        process: child,
        config: srvConfig,
        startTime: startTime,
        status: 'online',
        manualStopped: false
    };

    activeServers.set(serverId, serverState);

    srvConfig.running = true;
    saveData(data);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (data) => {
        const lines = data.split(/\r?\n/);
        lines.forEach(line => {
            if (line.trim() !== '') {
                const logMsg = `[Server ${serverId}] ${line}`;
                console.log(logMsg);
                pushLogBuffer(serverId, logMsg);
                broadcastLogSimple(serverId, logMsg);
            }
        });
    });

    child.stderr.on('data', (data) => {
        const lines = data.split(/\r?\n/);
        lines.forEach(line => {
            if (line.trim() !== '') {
                const logMsg = `[Server ${serverId} ERR] ${line}`;
                console.error(logMsg);
                pushLogBuffer(serverId, logMsg);
                broadcastLogSimple(serverId, logMsg);
            }
        });
    });

    child.on('exit', (code, signal) => {
        console.log(`[ImoPanel] Server ${serverId} exited with code ${code}, signal ${signal}`);
        const currentState = activeServers.get(serverId);
        
        if (currentState && !currentState.manualStopped && code !== 0) {
            console.log(`[ImoPanel] Bot crash terdeteksi pada ${serverId}, menyalakan ulang otomatis dalam 3 detik...`);
            broadcastLog(serverId, `[ImoPanel] Bot crash terdeteksi, menyalakan ulang otomatis dalam 3 detik...`);
            
            setTimeout(() => {
                const freshData = loadData();
                const freshSrv = freshData.servers.find(s => s.id === serverId);
                if (freshSrv && freshSrv.running) {
                    startServerInstance(serverId, true);
                }
            }, 3000);
        } else {
            const freshData = loadData();
            const freshSrv = freshData.servers.find(s => s.id === serverId);
            if (freshSrv) {
                freshSrv.running = false;
                saveData(freshData);
            }
            if (currentState) {
                currentState.status = 'offline';
            }
        }
    });
}

function broadcastLogSimple(serverId, message) {
    const payload = JSON.stringify({ type: 'log', serverId, message, time: Date.now() });
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
        }
    });
}

function stopServerInstance(serverId, manual = true) {
    if (activeServers.has(serverId)) {
        const state = activeServers.get(serverId);
        state.manualStopped = manual;
        state.status = 'offline';
        if (state.process && !state.process.killed) {
            try {
                const pids = getAllChildPids(state.process.pid);
                for (const p of pids) {
                    try { process.kill(p, 'SIGKILL'); } catch (e) {}
                }
            } catch (e) {
                try { state.process.kill('SIGKILL'); } catch (err) {}
            }
        }
        activeServers.delete(serverId);
    }

    const data = loadData();
    const srv = data.servers.find(s => s.id === serverId);
    if (srv) {
        srv.running = false;
        saveData(data);
    }
}

// PTERODACTYL RBAC & ISOLATION MIDDLEWARE
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/bridge')) return next();
  const uid = req.headers['x-user-id'] || req.query.userId || '';
  const data = loadData();
  const u = (data.users || []).find(x => x.id === uid || x.username === uid);
  const isAdm = u && u.role === 'admin';
  req.panelUser = u || null;
  req.isPanelAdmin = !!isAdm;

  if (req.method === 'GET' && req.path === '/servers' && u && !isAdm) {
    const origJson = res.json.bind(res);
    res.json = (list) => origJson(Array.isArray(list) ? list.filter(s => (u.allowedServers || []).includes(s.id) || s.owner === u.username) : list);
  }
  if (req.method === 'POST' && /^\/servers\/[^/]+\/startup$/.test(req.path) && !isAdm) {
    delete req.body.ram; delete req.body.disk; delete req.body.cpuLimit;
  }
  const adminOnly = (req.method === 'POST' && req.path === '/servers') ||
    (req.method === 'DELETE' && /^\/servers\/[^/]+$/.test(req.path)) ||
    req.path.startsWith('/ports') || /\/ports/.test(req.path) ||
    (req.path.startsWith('/users') && req.method !== 'GET');
  if (adminOnly && !isAdm) return res.status(403).json({ error: 'Khusus Admin: User biasa tidak bisa menambah port' });
  next();
});

require('./bridge')(app, SERVERS_DIR, loadData, saveData);

require("./ptero-plus")(app, SERVERS_DIR, loadData, saveData);

require("./samp-log-stream")(app, SERVERS_DIR, loadData);

require("./fqdn-manager")(app, loadData);

require("./allocation-manager")(app, SERVERS_DIR, loadData);

require("./security-hardening")(app, SERVERS_DIR, loadData);

// REST API AUTH & USERS
app.post('/api/auth/login', (req, res) => {
    const { username, password } = req.body;
    const data = loadData();
    const user = data.users.find(u => u.username === username && u.password === password);
    if (!user) return res.status(401).json({ error: 'Username atau password salah' });
    if (isUserExpired(user)) return res.status(403).json({ error: 'Masa aktif akun Anda telah habis (Expired). Hubungi Admin.' });
    res.json({
        success: true,
        user: {
            id: user.id,
            username: user.username,
            role: user.role,
            allowedServers: user.allowedServers || [],
            expiresAt: user.expiresAt || null
        }
    });
});

app.get('/api/auth/session/:id', (req, res) => {
    const data = loadData();
    const u = (data.users || []).find(x => x.id === req.params.id || x.username === req.params.id);
    if (!u) return res.json({ valid: false, reason: 'Akun tidak ditemukan' });
    if (isUserExpired(u)) return res.json({ valid: false, reason: 'Masa aktif akun Anda telah habis (Expired)' });
    res.json({
        valid: true,
        user: {
            id: u.id,
            username: u.username,
            role: u.role,
            allowedServers: u.allowedServers || [],
            expiresAt: u.expiresAt || null
        }
    });
});

app.get('/api/users', (req, res) => {
    const data = loadData();
    const sanitized = data.users.map(u => ({
        id: u.id,
        username: u.username,
        role: u.role,
        allowedServers: u.allowedServers || [],
        expiresAt: u.expiresAt || null,
        serverNames: (u.allowedServers || []).map(sid => {
            const found = (data.servers || []).find(s => s.id === sid);
            return found ? found.name + ' [' + (found.egg === 'samp' ? 'GTA SA:MP' : 'NODE.JS') + ']' : sid;
        })
    }));
    res.json(sanitized);
});

app.post('/api/users', (req, res) => {
    const { username, password, role, allowedServers, durationDays } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username dan password wajib diisi' });
    const data = loadData();
    if (data.users.some(u => u.username === username)) return res.status(400).json({ error: 'Username sudah digunakan' });

    const cleanRole = role === 'admin' ? 'admin' : 'user';
    const daysNum = Number(durationDays);
    const expiresAt = (cleanRole !== 'admin' && daysNum > 0) ? (Date.now() + daysNum * 86400000) : null;

    const newUser = {
        id: 'usr_' + Math.random().toString(36).substring(2, 9),
        username: username.trim(),
        password,
        role: cleanRole,
        allowedServers: Array.isArray(allowedServers) ? allowedServers : [],
        expiresAt
    };
    data.users.push(newUser);
    saveData(data);
    res.json({
        success: true,
        user: {
            id: newUser.id,
            username: newUser.username,
            role: newUser.role,
            allowedServers: newUser.allowedServers,
            expiresAt: newUser.expiresAt
        }
    });
});

app.put('/api/users/:id', (req, res) => {
    const userId = req.params.id;
    const { role, allowedServers, password, durationDays } = req.body;
    const data = loadData();
    const user = data.users.find(u => u.id === userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.username === 'admin' && userId === 'usr_admin' && role && role !== 'admin') {
        return res.status(400).json({ error: 'Admin utama tidak boleh diubah rolenya' });
    }
    if (role) user.role = role === 'admin' ? 'admin' : 'user';
    if (Array.isArray(allowedServers)) { user.allowedServers = allowedServers; (data.servers || []).forEach(sv => { if (sv.owner === user.username && !allowedServers.includes(sv.id)) sv.owner = "admin"; }); }
    if (password && password.trim() !== '') user.password = password;
    if (durationDays !== undefined) {
        if (user.role === 'admin' || durationDays === 'permanent' || Number(durationDays) <= 0) {
            user.expiresAt = null;
        } else {
            user.expiresAt = Date.now() + Number(durationDays) * 86400000;
        }
    }
    saveData(data);
    res.json({ success: true });
});

app.delete('/api/users/:id', (req, res) => {
    const userId = req.params.id;
    const data = loadData();
    const user = data.users.find(u => u.id === userId);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.username === 'admin' || userId === 'usr_admin') {
        return res.status(403).json({ error: 'Akun admin utama tidak bisa dihapus' });
    }
    data.users = data.users.filter(u => u.id !== userId);
    saveData(data);
    res.json({ success: true });
});

// REST API SERVERS
app.get('/api/servers', (req, res) => {
    const data = loadData();
    const result = data.servers.map(srv => {
        const active = activeServers.get(srv.id);
        const serverPath = path.join(SERVERS_DIR, srv.id);
        return {
            ...srv,
            status: active && active.status === 'online' ? 'online' : 'offline',
            diskUsed: getFolderSizeMb(serverPath)
        };
    });
    res.json(result);
});

app.post('/api/servers', (req, res) => {
    const { name, egg, startup, ram, disk, cpuLimit, owner, port } = req.body;
    const data = loadData();
    const serverId = 'srv_' + Math.random().toString(36).substring(2, 9);

    const usedPorts = data.servers.map(s => Number(s.port));
    let assignedPort = parseInt(port, 10);
    if (!assignedPort || isNaN(assignedPort) || usedPorts.includes(assignedPort)) {
        const basePorts = data.ports || [25566, 25567, 25568, 25569, 25570];
        assignedPort = basePorts.find(p => !usedPorts.includes(p));
        if (!assignedPort) {
            assignedPort = 25566;
            while (usedPorts.includes(assignedPort)) assignedPort++;
        }
    }

    const serverType = egg === 'samp' ? 'samp' : 'nodejs';
    const defaultCmd = serverType === 'samp' ? './samp03svr' : 'node index.js';
    const finalStartup = (startup && startup.trim() !== '') ? startup.trim() : defaultCmd;
    const serverOwner = (owner && owner.trim() !== '') ? owner.trim() : 'admin';

    const newServer = {
        id: serverId,
        name: (name && name.trim() !== '') ? name.trim() : (serverType === 'samp' ? 'GTA SA:MP Server' : 'WhatsApp Bot'),
        egg: serverType,
        node: 'Dieng-Node-01',
        port: assignedPort,
        ports: [assignedPort],
        ram: parseInt(ram, 10) || (serverType === 'samp' ? 1024 : 512),
        disk: parseInt(disk, 10) || (serverType === 'samp' ? 2500 : 1000),
        cpuLimit: parseInt(cpuLimit, 10) || 100,
        startup: finalStartup,
        owner: serverOwner,
        running: serverType !== 'samp'
    };

    data.servers.push(newServer);

    const userObj = data.users.find(u => u.username === serverOwner || u.id === serverOwner);
    if (userObj) {
        newServer.owner = userObj.username;
        if (!Array.isArray(userObj.allowedServers)) userObj.allowedServers = [];
        if (!userObj.allowedServers.includes(serverId)) {
            userObj.allowedServers.push(serverId);
        }
    }

    saveData(data);

    const serverPath = path.join(SERVERS_DIR, serverId);
    fs.mkdirSync(serverPath, { recursive: true });

    if (serverType === 'samp') {
        const defaultCfg = [
            'echo Executing Server Config...',
            'lanmode 0',
            'rcon_password changeme123',
            'maxplayers 50',
            'port ' + assignedPort,
            'hostname ' + newServer.name,
            'gamemode0 grandlarc 1',
            'filterscripts',
            'announce 0',
            'query 1',
            'chatlogging 0',
            'weburl www.sa-mp.com',
            'onfoot_rate 40',
            'incar_rate 40',
            'weapon_rate 40',
            'stream_distance 300.0',
            'stream_rate 1000',
            'maxnpc 0',
            'logtimeformat [%H:%M:%S]',
            'language Bahasa Indonesia'
        ].join('\n');
        fs.writeFileSync(path.join(serverPath, 'server.cfg'), defaultCfg);
        fs.writeFileSync(path.join(serverPath, 'README_SAMP.txt'), 'Upload paket server SA:MP Linux (.zip berisi samp03svr, gamemodes, plugins, scriptfiles) ke File Manager lalu Extract dan klik Start.\nKoneksi IP: 127.0.0.1:' + assignedPort);
    } else {
        fs.writeFileSync(path.join(serverPath, 'index.js'), 'console.log("Bot Node.js siap dijalankan..."); setInterval(() => {}, 10000);');
        startServerInstance(serverId);
    }

    res.json({ success: true, server: newServer });
});

// REST API PORT ALLOCATIONS
function getListeningPortsSet() {
    const listening = new Set();
    try {
        const out = execSync('ss -tuln 2>/dev/null || true').toString();
        for (const line of out.split('\n')) {
            const m = line.match(/:(\d+)\s+/);
            if (m) listening.add(Number(m[1]));
        }
    } catch (e) {}
    return listening;
}

function openFirewallPortSafe(portNum) {
    try {
        const ufwStatus = execSync('ufw status 2>/dev/null || true').toString();
        if (ufwStatus.includes('Status: active')) {
            execSync(`ufw allow ${portNum}/tcp >/dev/null 2>&1 || true`);
            execSync(`ufw allow ${portNum}/udp >/dev/null 2>&1 || true`);
        }
    } catch (e) {}
}

app.use(['/api/ports', '/api/servers/:id/ports'], (req, res, next) => {
  const uid = req.headers['x-user-id'] || req.query.userId || '';
  const u = (loadData().users || []).find(x => x.id === uid || x.username === uid);
  if (!u || u.role !== 'admin') return res.status(403).json({ error: 'Khusus Admin: User biasa tidak bisa menambah port' });
  next();
});

app.get('/api/ports', (req, res) => {
    const data = loadData();
    if (!Array.isArray(data.ports)) data.ports = [25566, 25567, 25568, 25569, 25570];
    const allPortsSet = new Set(data.ports.map(Number));
    for (const s of (data.servers || [])) {
        if (s.port) allPortsSet.add(Number(s.port));
        if (Array.isArray(s.ports)) s.ports.forEach(p => allPortsSet.add(Number(p)));
    }
    const listeningSet = getListeningPortsSet();
    const sortedPorts = Array.from(allPortsSet).filter(p => p > 0).sort((a, b) => a - b);

    const allocations = sortedPorts.map(port => {
        let assignedServer = null;
        let isPrimary = false;
        for (const s of (data.servers || [])) {
            if (Number(s.port) === port) {
                assignedServer = { id: s.id, name: s.name, egg: s.egg || 'nodejs', owner: s.owner || 'admin' };
                isPrimary = true;
                break;
            }
            if (Array.isArray(s.ports) && s.ports.map(Number).includes(port)) {
                assignedServer = { id: s.id, name: s.name, egg: s.egg || 'nodejs', owner: s.owner || 'admin' };
                isPrimary = false;
                break;
            }
        }
        return { port, assignedServer, isPrimary, listening: listeningSet.has(port) };
    });

    res.json({ ports: sortedPorts, allocations });
});

app.post('/api/ports', (req, res) => {
    const { portInput } = req.body;
    if (!portInput) return res.status(400).json({ error: 'Nomor port wajib diisi' });
    const raw = String(portInput).trim();
    const toAdd = [];

    if (raw.includes('-')) {
        const [a, b] = raw.split('-').map(x => parseInt(x.trim(), 10));
        if (!a || !b || a < 1024 || b > 65535 || a > b || (b - a) > 50) {
            return res.status(400).json({ error: 'Rentang port tidak valid (1024-65535, maks 50 port)' });
        }
        for (let p = a; p <= b; p++) toAdd.push(p);
    } else {
        const p = parseInt(raw, 10);
        if (!p || p < 1024 || p > 65535) return res.status(400).json({ error: 'Nomor port harus antara 1024 - 65535' });
        toAdd.push(p);
    }

    const data = loadData();
    if (!Array.isArray(data.ports)) data.ports = [];
    let addedCount = 0;
    for (const p of toAdd) {
        if (!data.ports.includes(p)) {
            data.ports.push(p);
            addedCount++;
        }
        openFirewallPortSafe(p);
    }
    data.ports.sort((a, b) => a - b);
    saveData(data);
    res.json({ success: true, addedCount, ports: data.ports });
});

app.delete('/api/ports/:port', (req, res) => {
    const portNum = parseInt(req.params.port, 10);
    const data = loadData();
    const inUse = (data.servers || []).some(s => Number(s.port) === portNum || (Array.isArray(s.ports) && s.ports.map(Number).includes(portNum)));
    if (inUse) return res.status(400).json({ error: 'Port sedang dipakai oleh server' });
    data.ports = (data.ports || []).filter(p => Number(p) !== portNum);
    saveData(data);
    res.json({ success: true });
});

app.post('/api/servers/:id/ports', (req, res) => {
    const serverId = req.params.id;
    const { port, makePrimary } = req.body;
    const portNum = parseInt(port, 10);
    if (!portNum || portNum < 1024 || portNum > 65535) return res.status(400).json({ error: 'Nomor port tidak valid (1024 - 65535)' });

    const data = loadData();
    const targetSrv = data.servers.find(s => s.id === serverId);
    if (!targetSrv) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const conflictSrv = data.servers.find(s => s.id !== serverId && (Number(s.port) === portNum || (Array.isArray(s.ports) && s.ports.map(Number).includes(portNum))));
    if (conflictSrv) return res.status(400).json({ error: `Port ${portNum} sudah dipakai oleh server "${conflictSrv.name}"` });

    if (!Array.isArray(data.ports)) data.ports = [];
    if (!data.ports.includes(portNum)) {
        data.ports.push(portNum);
        data.ports.sort((a, b) => a - b);
    }

    if (!Array.isArray(targetSrv.ports)) targetSrv.ports = targetSrv.port ? [Number(targetSrv.port)] : [];
    if (!targetSrv.ports.map(Number).includes(portNum)) targetSrv.ports.push(portNum);

    if (makePrimary || !targetSrv.port) {
        targetSrv.port = portNum;
        const cfgPath = path.join(SERVERS_DIR, serverId, 'server.cfg');
        if (fs.existsSync(cfgPath)) {
            try {
                let cfg = fs.readFileSync(cfgPath, 'utf8');
                cfg = /^port\s+\d+/m.test(cfg) ? cfg.replace(/^port\s+\d+/m, 'port ' + portNum) : (cfg + '\nport ' + portNum + '\n');
                fs.writeFileSync(cfgPath, cfg);
            } catch (e) {}
        }
    }

    openFirewallPortSafe(portNum);
    saveData(data);
    res.json({ success: true, server: targetSrv });
});

app.post('/api/servers/:id/ports/primary', (req, res) => {
    const serverId = req.params.id;
    const portNum = parseInt(req.body.port, 10);
    const data = loadData();
    const targetSrv = data.servers.find(s => s.id === serverId);
    if (!targetSrv) return res.status(404).json({ error: 'Server tidak ditemukan' });

    if (!Array.isArray(targetSrv.ports)) targetSrv.ports = [];
    if (!targetSrv.ports.map(Number).includes(portNum)) targetSrv.ports.push(portNum);
    targetSrv.port = portNum;

    const cfgPath = path.join(SERVERS_DIR, serverId, 'server.cfg');
    if (fs.existsSync(cfgPath)) {
        try {
            let cfg = fs.readFileSync(cfgPath, 'utf8');
            cfg = /^port\s+\d+/m.test(cfg) ? cfg.replace(/^port\s+\d+/m, 'port ' + portNum) : (cfg + '\nport ' + portNum + '\n');
            fs.writeFileSync(cfgPath, cfg);
        } catch (e) {}
    }

    saveData(data);
    res.json({ success: true, server: targetSrv });
});

app.delete('/api/servers/:id/ports/:port', (req, res) => {
    const serverId = req.params.id;
    const portNum = parseInt(req.params.port, 10);
    const data = loadData();
    const targetSrv = data.servers.find(s => s.id === serverId);
    if (!targetSrv) return res.status(404).json({ error: 'Server tidak ditemukan' });
    if (Number(targetSrv.port) === portNum) return res.status(400).json({ error: 'Primary Port tidak bisa dihapus langsung' });
    targetSrv.ports = (targetSrv.ports || []).filter(p => Number(p) !== portNum);
    saveData(data);
    res.json({ success: true, server: targetSrv });
});

app.post('/api/servers/:id/start', (req, res) => {
    const serverId = req.params.id;
    const data = loadData();
    const srv = data.servers.find(s => s.id === serverId);
    if (!srv) return res.status(404).json({ error: 'Server not found' });

    srv.running = true;
    saveData(data);
    startServerInstance(serverId);
    res.json({ success: true });
});

app.post('/api/servers/:id/stop', (req, res) => {
    const serverId = req.params.id;
    stopServerInstance(serverId, true);
    res.json({ success: true });
});

app.post('/api/servers/:id/restart', (req, res) => {
    const serverId = req.params.id;
    stopServerInstance(serverId, true);
    setTimeout(() => {
        const data = loadData();
        const srv = data.servers.find(s => s.id === serverId);
        if (srv) {
            srv.running = true;
            saveData(data);
            startServerInstance(serverId);
        }
    }, 1000);
    res.json({ success: true });
});

app.post('/api/servers/:id/startup', (req, res) => {
  const { startup, egg, ram, disk, cpuLimit } = req.body;
  const data = loadData(), s = data.servers.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Server not found' });
  if (egg) s.egg = egg === 'samp' ? 'samp' : 'nodejs';
  if (startup !== undefined) s.startup = startup.trim() || (s.egg === 'samp' ? './samp03svr' : 'node index.js');
  if (ram !== undefined && ram !== '') s.ram = parseInt(ram, 10) || s.ram || 512;
  if (disk !== undefined && disk !== '') s.disk = parseInt(disk, 10) || s.disk || 1000;
  if (cpuLimit !== undefined && cpuLimit !== '') s.cpuLimit = parseInt(cpuLimit, 10) || s.cpuLimit || 100;
  saveData(data); res.json({ success: true });
});

app.post('/api/servers/:id/kill', (req, res) => {
  const data = loadData(), s = data.servers.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Server not found' });
  
  s.running = false; saveData(data); res.json({ success: true });
});

app.post('/api/servers/:id/command', (req, res) => {
    const serverId = req.params.id;
    const { command } = req.body;
    const active = activeServers.get(serverId);
    if (active && active.process && active.process.stdin) {
        try {
            const cmdStr = (command !== undefined && command !== null) ? String(command) : '';
            active.process.stdin.write(cmdStr + '\n');
            const echoMsg = `[Console Input] ${cmdStr}`;
            pushLogBuffer(serverId, echoMsg);
            broadcastLogSimple(serverId, echoMsg);
            res.json({ success: true });
        } catch (e) {
            res.status(500).json({ error: 'Failed to write to stdin' });
        }
    } else {
        res.status(400).json({ error: 'Server is not running' });
    }
});

// Endpoint untuk mengambil log buffer terakhir saat client membuka server / reconnect
app.get('/api/servers/:id/logs', (req, res) => {
    const serverId = req.params.id;
    const logs = logBuffer[serverId] || [];
    res.json({ logs });
});

app.post('/api/servers/:id/npm-install', (req, res) => {
    const serverId = req.params.id;
    const serverPath = path.join(SERVERS_DIR, serverId);
    if (!fs.existsSync(serverPath)) return res.status(404).json({ error: 'Server path not found' });

    broadcastLog(serverId, '[ImoPanel] Menjalankan npm install di direktori server...');
    const npmProc = spawn('npm', ['install'], { cwd: serverPath, shell: true });

    npmProc.stdout.on('data', (d) => broadcastLog(serverId, `[npm] ${d.toString().trim()}`));
    npmProc.stderr.on('data', (d) => broadcastLog(serverId, `[npm ERR] ${d.toString().trim()}`));
    npmProc.on('exit', (code) => broadcastLog(serverId, `[ImoPanel] npm install selesai dengan kode ${code}`));

    res.json({ success: true });
});

app.delete('/api/servers/:id', (req, res) => {
    const serverId = req.params.id;
    stopServerInstance(serverId, true);

    const data = loadData();
    data.servers = data.servers.filter(s => s.id !== serverId);
    // remove from allowedServers in users
    data.users.forEach(u => {
        if (u.allowedServers) {
            u.allowedServers = u.allowedServers.filter(id => id !== serverId);
        }
    });
    saveData(data);
    delete logBuffer[serverId];

    const serverPath = path.join(SERVERS_DIR, serverId);
    if (fs.existsSync(serverPath)) {
        try { execSync(`rm -rf "${serverPath}"`); } catch (e) {}
    }

    res.json({ success: true });
});

// FILE MANAGER API
app.get('/api/servers/:id/files', (req, res) => {
    const serverId = req.params.id;
    const subPath = req.query.path || '';
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, subPath);

    if (!targetPath.startsWith(serverPath)) {
        return res.status(403).json({ error: 'Access denied' });
    }

    if (!fs.existsSync(targetPath)) {
        return res.json([]);
    }

    try {
        const items = fs.readdirSync(targetPath, { withFileTypes: true });
        const result = items.map(item => {
            const itemPath = path.join(targetPath, item.name);
            const stats = fs.statSync(itemPath);
            return {
                name: item.name,
                isDirectory: item.isDirectory(),
                size: stats.size,
                mtime: stats.mtime
            };
        });
        res.json(result);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/servers/:id/files/content', (req, res) => {
    const serverId = req.params.id;
    const filePath = req.query.path || '';
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, filePath);

    if (!targetPath.startsWith(serverPath) || !fs.existsSync(targetPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        const content = fs.readFileSync(targetPath, 'utf8');
        res.json({ content });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/servers/:id/files/content', (req, res) => {
    const serverId = req.params.id;
    const { path: filePath, content } = req.body;
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, filePath);

    if (!targetPath.startsWith(serverPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, content, 'utf8');
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/servers/:id/files/folder', (req, res) => {
    const serverId = req.params.id;
    const { path: folderPath } = req.body;
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, folderPath);

    if (!targetPath.startsWith(serverPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        fs.mkdirSync(targetPath, { recursive: true });
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/servers/:id/files/upload', upload.array('files'), (req, res) => {
    const serverId = req.params.id;
    const subPath = req.body.path || '';
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, subPath);

    if (!targetPath.startsWith(serverPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        fs.mkdirSync(targetPath, { recursive: true });
        if (req.files) {
            for (const file of req.files) {
                const destPath = path.join(targetPath, file.originalname);
                fs.renameSync(file.path, destPath);
            }
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/servers/:id/files/download', (req, res) => {
    const serverId = req.params.id;
    const filePath = req.query.path || '';
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, filePath);

    if (!targetPath.startsWith(serverPath) || !fs.existsSync(targetPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    res.download(targetPath);
});

app.delete('/api/servers/:id/files', (req, res) => {
    const serverId = req.params.id;
    const filePath = req.query.path || '';
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetPath = path.resolve(serverPath, filePath);

    if (!targetPath.startsWith(serverPath) || targetPath === serverPath) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        if (fs.existsSync(targetPath)) {
            execSync(`rm -rf "${targetPath}"`);
        }
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/servers/:id/files/extract', (req, res) => {
    const serverId = req.params.id;
    const { path: zipFilePath, currentPath } = req.body;
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetZip = path.resolve(serverPath, zipFilePath);

    if (!targetZip.startsWith(serverPath) || !fs.existsSync(targetZip)) {
        return res.status(400).json({ error: 'Invalid zip file' });
    }

    try {
        const extractDir = path.dirname(targetZip);
        const zip = new AdmZip(targetZip);
        zip.extractAllTo(extractDir, true);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/servers/:id/files/archive', (req, res) => {
    const serverId = req.params.id;
    const { paths, currentPath } = req.body;
    const serverPath = path.join(SERVERS_DIR, serverId);
    const targetDir = path.resolve(serverPath, currentPath || '');

    if (!targetDir.startsWith(serverPath)) {
        return res.status(403).json({ error: 'Invalid path' });
    }

    try {
        const zip = new AdmZip();
        for (const p of paths) {
            const fullP = path.resolve(serverPath, p);
            if (fullP.startsWith(serverPath) && fs.existsSync(fullP)) {
                const stats = fs.statSync(fullP);
                if (stats.isDirectory()) {
                    zip.addLocalFolder(fullP, path.basename(fullP));
                } else {
                    zip.addLocalFile(fullP);
                }
            }
        }
        const archiveName = `archive_${Date.now()}.zip`;
        const outPath = path.join(targetDir, archiveName);
        zip.writeZip(outPath);
        res.json({ success: true, archiveName });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// WebSocket stats broadcast, ping/pong every 15s, and command input handling
wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            if (data.type === 'ping') {
                ws.send(JSON.stringify({ type: 'pong', clientTime: data.clientTime, serverTime: Date.now() }));
            } else if (data.type === 'command') {
                const { serverId, command } = data;
                const active = activeServers.get(serverId);
                if (active && active.process && active.process.stdin) {
                    const cmdStr = (command !== undefined && command !== null) ? String(command) : '';
                    active.process.stdin.write(cmdStr + '\n');
                    const echoMsg = `[Console Input] ${cmdStr}`;
                    pushLogBuffer(serverId, echoMsg);
                    broadcastLogSimple(serverId, echoMsg);
                }
            }
        } catch (e) {}
    });
});

// Ping interval every 15 seconds to prevent Nginx timeout
setInterval(() => {
    wss.clients.forEach(ws => {
        if (ws.isAlive === false) return ws.terminate();
        ws.isAlive = false;
        try { ws.ping(() => {}); } catch (e) {}
    });
}, 15000);

setInterval(() => {
    const data = loadData();
    
    for (const srv of data.servers) {
        const serverId = srv.id;
        const active = activeServers.get(serverId);
        const serverPath = path.join(SERVERS_DIR, serverId);

        let status = 'offline';
        let uptime = 0;
        let cpuPercent = 0;
        let ramUsedMb = 0;
        let ramLimitMb = srv.ram || 512;
        let cpuLimit = srv.cpuLimit || 100;
        let diskUsedMb = getFolderSizeMb(serverPath);
        let diskLimitMb = srv.disk || 1000;

        if (active && active.process && !active.process.killed) {
            status = 'online';
            uptime = Math.floor((Date.now() - active.startTime) / 1000);
            
            const stats = getProcessStats(active.process.pid);
            cpuPercent = stats.cpu;
            ramUsedMb = stats.rssMb;
        }

        const ramPercent = ramLimitMb > 0 ? parseFloat(((ramUsedMb / ramLimitMb) * 100).toFixed(1)) : 0;
        const diskPercent = diskLimitMb > 0 ? parseFloat(((diskUsedMb / diskLimitMb) * 100).toFixed(1)) : 0;

        const statsPacket = JSON.stringify({
            type: 'stats',
            serverId,
            status,
            uptime,
            cpuPercent,
            cpuLimit,
            ramUsedMb,
            ramLimitMb,
            ramPercent,
            diskUsedMb,
            diskLimitMb,
            diskPercent,
            serverTime: Date.now()
        });

        wss.clients.forEach(client => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(statsPacket);
            }
        });
    }
}, 1000);

function autoResumeServers() {
    console.log('[ImoPanel] Memeriksa dan memulihkan bot berstatus running...');
    const data = loadData();
    for (const srv of data.servers) {
        if (srv.running) {
            console.log(`[ImoPanel] Auto-resume bot: ${srv.id} (${srv.name})`);
            startServerInstance(srv.id, true);
        }
    }
}

server.listen(PORT, () => {
    console.log(`[ImoPanel] Server berjalan di http://localhost:${PORT}`);
    autoResumeServers();
});
