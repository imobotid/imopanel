(function () {
  let vpsIp = null;
  function uidHeader() {
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.id || currentUser.username) : '';
    return { 'Content-Type': 'application/json', 'x-user-id': uid };
  }

  function syncIpText() {
    if (!vpsIp || vpsIp === '127.0.0.1') return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let n; while ((n = w.nextNode())) { if (n.nodeValue && n.nodeValue.includes('127.0.0.1')) n.nodeValue = n.nodeValue.replace(/103\.119\.237\.114/g, vpsIp); }
  }

  let loadingNodeCard = false;
  async function initNodeCard() {
    if (loadingNodeCard || typeof currentUser === 'undefined' || !currentUser || currentUser.role !== 'admin') return;
    loadingNodeCard = true;
    try {
      const r = await fetch('/api/node-info', { headers: uidHeader() }); if (!r.ok) { loadingNodeCard = false; return; } const info = await r.json();
      vpsIp = info.ip; syncIpText();
      const page = document.getElementById('page-nodes');
      if (!page || document.getElementById('ptero-node-overview')) return;
      const box = document.createElement('div');
      box.id = 'ptero-node-overview';
      box.className = 'bg-[#0f172a] border border-slate-800 p-5 shadow-lg space-y-4';
      box.innerHTML = `<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3"><div><h3 class="text-base font-bold text-white">Node VPS & Migrasi Panel</h3><p class="text-xs text-slate-400">IP Otomatis: <span class="text-emerald-400 font-mono font-bold">${info.ip}</span> • ${info.hostname}</p></div><div class="flex flex-wrap gap-2"><button type="button" onclick="window.exportImoZip(false)" class="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-3 py-1.5 text-xs">Unduh ZIP Panel</button><button type="button" onclick="window.exportImoZip(true)" class="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-3 py-1.5 text-xs">Unduh ZIP Full + Server</button></div></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono"><div class="bg-slate-950 border border-slate-800 p-3"><div class="text-slate-400">CPU</div><div class="text-white font-bold mt-1">${info.cpuCores} Core</div></div><div class="bg-slate-950 border border-slate-800 p-3"><div class="text-slate-400">RAM Total</div><div class="text-white font-bold mt-1">${info.totalRamMb} MB</div></div><div class="bg-slate-950 border border-slate-800 p-3"><div class="text-slate-400">Disk Root</div><div class="text-white font-bold mt-1">${info.diskUsage}</div></div><div class="bg-slate-950 border border-slate-800 p-3"><div class="text-slate-400">Uptime</div><div class="text-white font-bold mt-1">${info.uptimeHours} Jam</div></div></div>`;
      page.insertBefore(box, page.firstChild);
    } catch (e) {} finally { loadingNodeCard = false; }
  }

  window.exportImoZip = async function (includeServers) {
    if (typeof showToast === 'function') showToast('Menyiapkan arsip ZIP...');
    const r = await fetch('/api/panel/export', { method: 'POST', headers: uidHeader(), body: JSON.stringify({ includeServers }) });
    if (!r.ok) { if (typeof showToast === 'function') showToast('Gagal membuat arsip', 'error'); return; }
    const blob = await r.blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = includeServers ? 'imopanel-full-vps.zip' : 'imopanel-core.zip'; a.click();
  };
  function mountServerSubtabs() {
    const startupBtn = document.getElementById('subtab-btn-startup');
    const startupPage = document.getElementById('subpage-startup');
    if (!startupBtn || !startupPage || document.getElementById('subtab-btn-backups')) return;

    const bar = startupBtn.parentElement;
    ['backups:fa-box-archive:Backup', 'schedules:fa-clock:Jadwal'].forEach(item => {
      const [key, ico, lbl] = item.split(':');
      const b = document.createElement('button');
      b.id = 'subtab-btn-' + key;
      b.className = 'px-4 py-2 text-xs sm:text-sm font-semibold text-slate-400 hover:text-white flex items-center space-x-2 whitespace-nowrap';
      b.innerHTML = `<i class="fa-solid ${ico}"></i><span>${lbl}</span>`;
      b.onclick = () => window.switchServerSubTab(key);
      bar.insertBefore(b, startupBtn);
    });

    const bPage = document.createElement('div');
    bPage.id = 'subpage-backups'; bPage.className = 'hidden space-y-4';
    bPage.innerHTML = '<div class="bg-[#0f172a] border border-slate-800 p-5 space-y-4"><div class="flex items-center justify-between border-b border-slate-800 pb-3"><div><h3 class="text-sm font-bold text-white">Backup & Snapshot Server</h3><p class="text-xs text-slate-400">Simpan cadangan file server sebelum mengubah script atau pindah VPS.</p></div><button type="button" onclick="window.createServerBackup()" class="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-3.5 py-1.5 text-xs">+ Buat Backup</button></div><div id="server-backups-list" class="space-y-2 text-xs font-mono"></div></div>';
    startupPage.parentElement.insertBefore(bPage, startupPage);

    const sPage = document.createElement('div');
    sPage.id = 'subpage-schedules'; sPage.className = 'hidden space-y-4';
    sPage.innerHTML = '<div class="bg-[#0f172a] border border-slate-800 p-5 space-y-4"><div class="border-b border-slate-800 pb-3"><h3 class="text-sm font-bold text-white">Jadwal Otomatis (Schedules)</h3><p class="text-xs text-slate-400">Jalankan restart otomatis atau perintah konsol berkala.</p></div><form onsubmit="return window.addServerSchedule(event)" class="flex flex-wrap gap-2"><select id="sch-action" class="bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white"><option value="restart">Mulai Ulang (Restart)</option><option value="command">Kirim Perintah Konsol</option></select><input type="text" id="sch-cmd" placeholder="Perintah (jika pilih perintah)" class="flex-1 min-w-[150px] bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white"><input type="number" id="sch-mins" value="360" min="5" class="w-24 bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white" title="Interval Menit"><button type="submit" class="bg-emerald-600 text-white font-semibold px-3.5 py-1.5 text-xs">+ Tambah Jadwal</button></form><div id="server-schedules-list" class="space-y-2 text-xs font-mono"></div></div>';
    startupPage.parentElement.insertBefore(sPage, startupPage);
  }
  window.loadServerBackups = async function () {
    const el = document.getElementById('server-backups-list'); if (!el || !currentServerId) return;
    const r = await fetch(`/api/servers/${currentServerId}/backups`, { headers: uidHeader() }), list = await r.json();
    el.innerHTML = list.length ? list.map(b => `<div class="bg-slate-950 border border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"><div><span class="text-white font-bold">${b.name}</span> <span class="text-slate-400">(${b.sizeMb} MB)</span></div><div class="space-x-1.5"><a href="/api/servers/${currentServerId}/backups/${encodeURIComponent(b.name)}/download" class="bg-slate-800 text-slate-200 px-2.5 py-1">Unduh</a><button onclick="window.restoreServerBackup('${b.name}')" class="bg-amber-600 text-white px-2.5 py-1">Pulihkan</button><button onclick="window.deleteServerBackup('${b.name}')" class="bg-rose-950 text-rose-300 border border-rose-800 px-2.5 py-1">Hapus</button></div></div>`).join('') : '<div class="text-slate-500 p-4 text-center">Belum ada backup untuk server ini.</div>';
  };
  window.createServerBackup = async function () { showToast('Membuat backup ZIP...'); const r = await fetch(`/api/servers/${currentServerId}/backups`, { method: 'POST', headers: uidHeader() }), d = await r.json(); if (d.success) { showToast('Backup selesai!'); loadServerBackups(); } else showToast(d.error || 'Gagal', 'error'); };
  window.restoreServerBackup = async function (n) { if (!confirm('Timpa file server dengan ' + n + '?')) return; const r = await fetch(`/api/servers/${currentServerId}/backups/${encodeURIComponent(n)}/restore`, { method: 'POST', headers: uidHeader() }), d = await r.json(); if (d.success) showToast('Backup dipulihkan!'); };
  window.deleteServerBackup = async function (n) { if (!confirm('Hapus ' + n + '?')) return; await fetch(`/api/servers/${currentServerId}/backups/${encodeURIComponent(n)}`, { method: 'DELETE', headers: uidHeader() }); loadServerBackups(); };

  window.loadServerSchedules = async function () {
    const el = document.getElementById('server-schedules-list'); if (!el || !currentServerId) return;
    const r = await fetch(`/api/servers/${currentServerId}/schedules`, { headers: uidHeader() }), list = await r.json();
    el.innerHTML = list.length ? list.map(s => `<div class="bg-slate-950 border border-slate-800 p-3 flex items-center justify-between"><div><span class="text-blue-400 font-bold uppercase">${s.action}</span> setiap <span class="text-white">${s.everyMinutes} menit</span> ${s.command ? '(' + s.command + ')' : ''}</div><button onclick="window.delServerSchedule('${s.id}')" class="text-rose-400 px-2 py-0.5 border border-rose-800">Hapus</button></div>`).join('') : '<div class="text-slate-500 p-4 text-center">Belum ada jadwal otomatis.</div>';
  };
  window.addServerSchedule = async function (e) { e.preventDefault(); await fetch(`/api/servers/${currentServerId}/schedules`, { method: 'POST', headers: uidHeader(), body: JSON.stringify({ action: document.getElementById('sch-action').value, command: document.getElementById('sch-cmd').value, everyMinutes: document.getElementById('sch-mins').value }) }); showToast('Jadwal ditambahkan'); loadServerSchedules(); return false; };
  window.delServerSchedule = async function (sid) { await fetch(`/api/servers/${currentServerId}/schedules/${sid}`, { method: 'DELETE', headers: uidHeader() }); loadServerSchedules(); };
  async function loadQuickConfig() {
    const sp = document.getElementById('subpage-startup'); if (!sp || !currentServerId) return;
    let box = document.getElementById('quick-cfg-box');
    if (!box) {
      box = document.createElement('div'); box.id = 'quick-cfg-box';
      box.className = 'bg-[#0f172a] border border-slate-800 p-5 space-y-3 mt-4';
      box.innerHTML = '<div class="flex items-center justify-between border-b border-slate-800 pb-2.5"><h3 class="text-sm font-bold text-white">Konfigurasi Cepat (<span id="qcfg-fname">server.cfg / .env</span>)</h3><button type="button" onclick="window.saveQuickConfig()" class="bg-blue-600 hover:bg-blue-500 text-white font-semibold px-3.5 py-1.5 text-xs">Simpan Konfigurasi</button></div><textarea id="qcfg-text" rows="8" class="w-full bg-slate-950 border border-slate-800 p-3 font-mono text-xs text-slate-200 focus:outline-none"></textarea>';
      sp.appendChild(box);
    }
    const r = await fetch(`/api/servers/${currentServerId}/quick-config`, { headers: uidHeader() }), d = await r.json();
    document.getElementById('qcfg-fname').textContent = d.file || '.env';
    document.getElementById('qcfg-text').value = d.content || '';
  }
  window.saveQuickConfig = async function () {
    const file = document.getElementById('qcfg-fname').textContent, content = document.getElementById('qcfg-text').value;
    const r = await fetch(`/api/servers/${currentServerId}/quick-config`, { method: 'POST', headers: uidHeader(), body: JSON.stringify({ file, content }) }), d = await r.json();
    if (d.success) showToast('File ' + file + ' tersimpan!');
  };

  setTimeout(() => {
    mountServerSubtabs(); initNodeCard();
    const origSub = window.switchServerSubTab;
    window.switchServerSubTab = function (sub) {
      ['subpage-backups', 'subpage-schedules'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); });
      const off = 'px-4 py-2 text-xs sm:text-sm font-semibold text-slate-400 hover:text-white flex items-center space-x-2 whitespace-nowrap';
      const on = 'px-4 py-2 text-xs sm:text-sm font-semibold bg-blue-600 text-white flex items-center space-x-2 whitespace-nowrap';
      ['subtab-btn-backups', 'subtab-btn-schedules'].forEach(id => { const e = document.getElementById(id); if (e) e.className = off; });
      if (sub === 'backups' || sub === 'schedules') {
        ['subpage-console', 'subpage-files', 'subpage-network', 'subpage-startup'].forEach(id => { const e = document.getElementById(id); if (e) e.classList.add('hidden'); });
        ['subtab-btn-console', 'subtab-btn-files', 'subtab-btn-network', 'subtab-btn-startup'].forEach(id => { const e = document.getElementById(id); if (e) e.className = off; });
        document.getElementById('subpage-' + sub).classList.remove('hidden');
        document.getElementById('subtab-btn-' + sub).className = on;
        if (sub === 'backups') window.loadServerBackups();
        if (sub === 'schedules') window.loadServerSchedules();
      } else { if (origSub) origSub(sub); if (sub === 'startup') loadQuickConfig(); }
    };
    setInterval(syncIpText, 2000);

  function enforceNodesAdminOnly() {
    const isAdm = typeof currentUser !== "undefined" && currentUser && currentUser.role === "admin";
    const tabBtn = document.getElementById("tab-btn-nodes");
    const pageNodes = document.getElementById("page-nodes");
    const overview = document.getElementById("ptero-node-overview");
    if (!isAdm) {
      if (tabBtn) tabBtn.style.display = "none";
      if (pageNodes) pageNodes.classList.add("hidden");
      if (overview) overview.remove();
    } else if (!overview && pageNodes) {
      initNodeCard();
    }
  }
  setInterval(enforceNodesAdminOnly, 1000);

  }, 400);
})();
