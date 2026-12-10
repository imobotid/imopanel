/* __imoBridgeGuard */
(function () {
  let bData = null;
  function ensureCard() {
    const net = document.getElementById('subpage-network');
    if (!net || document.getElementById('imo-bridge-card')) return;
    const div = document.createElement('div');
    div.id = 'imo-bridge-card';
    div.className = 'bg-[#0f172a] border border-slate-800 p-5 space-y-4 mt-4';
    div.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3"><div><h3 class="text-sm font-bold text-white">Koneksi Antar-Server (1 VPS Bridge)</h3><p class="text-xs text-slate-400">Hubungkan Bot Discord pendaftaran dengan server GTA SA:MP atau bot lain di VPS ini.</p></div><button type="button" id="btn-gen-bridge" class="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-3 py-1.5 text-xs">+ Pasang imobridge.js</button></div><div class="bg-slate-950 border border-slate-800 p-3 text-xs font-mono space-y-1"><div class="text-slate-400">URL Lokal: <span class="text-blue-400">http://127.0.0.1:3050/api/bridge</span></div><div class="text-slate-400 flex items-center justify-between"><span>Bridge Key: <span id="imo-bkey" class="text-emerald-400">-</span></span><button type="button" id="btn-copy-bkey" class="bg-slate-800 text-slate-200 px-2 py-0.5 text-[11px]">Salin Key</button></div></div><div id="imo-bservers" class="space-y-2 text-xs font-mono"></div>';
    net.appendChild(div);
    document.getElementById('btn-copy-bkey').onclick = () => { if (bData && bData.bridgeKey && navigator.clipboard) { navigator.clipboard.writeText(bData.bridgeKey); if (typeof showToast === 'function') showToast('Bridge Key disalin'); } };
    document.getElementById('btn-gen-bridge').onclick = installHelper;
  }
  async function refreshBridge() {
    ensureCard();
    if (!document.getElementById('imo-bkey')) return;
    try {
      const uid = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.id || currentUser.username) : '';
      const r = await fetch('/api/bridge/info', { headers: { 'x-user-id': uid } });
      bData = await r.json();
      document.getElementById('imo-bkey').textContent = bData.bridgeKey || '-';
      document.getElementById('imo-bservers').innerHTML = (bData.servers || []).map(s => '<div class="bg-slate-950 border border-slate-800 p-2.5 flex justify-between gap-2"><span class="text-white font-bold">' + s.name + ' <span class="text-blue-400">(' + s.id + ')</span></span><span class="text-slate-400 truncate">' + s.dir + '</span></div>').join('');
    } catch (e) {}
  }

  async function installHelper() {
    if (typeof currentServerId === 'undefined' || !currentServerId) return;
    if (!bData) await refreshBridge();
    const key = (bData && bData.bridgeKey) || '';
    const code = 'const URL="http://127.0.0.1:3050/api/bridge",KEY="' + key + '";\nasync function req(p,b){const r=await fetch(URL+p,{method:"POST",headers:{"Content-Type":"application/json","x-bridge-key":KEY},body:JSON.stringify(b)});return r.json();}\nmodule.exports={writeFile:(target,filePath,content,append=false)=>req("/write-file",{target,filePath,content,append}),readFile:(target,filePath)=>req("/read-file",{target,filePath}),sendCommand:(target,command)=>req("/command",{target,command})};';
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.id || currentUser.username) : '';
    const r = await fetch('/api/servers/' + currentServerId + '/files/content', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-id': uid }, body: JSON.stringify({ path: 'imobridge.js', content: code }) });
    const d = await r.json();
    if (d.success && typeof showToast === 'function') showToast('File imobridge.js berhasil dibuat!');
  }

  setInterval(() => { const net = document.getElementById('subpage-network'); if (net && !net.classList.contains('hidden')) refreshBridge(); }, 2000);
})();
