(function () {
  function enforcePortAdminOnly() {
    const isAdm = typeof currentUser !== 'undefined' && currentUser && currentUser.role === 'admin';
    const form = document.getElementById('server-add-port-form');
    if (form) {
      form.style.display = isAdm ? 'flex' : 'none';
      if (!isAdm) form.querySelectorAll('input,button').forEach(el => el.disabled = true);
    }
    const net = document.getElementById('subpage-network');
    if (net && !isAdm && !document.getElementById('user-port-readonly-note')) {
      const p = document.createElement('p');
      p.id = 'user-port-readonly-note';
      p.className = 'text-xs text-amber-400 bg-amber-950/40 border border-amber-800/60 px-3 py-2';
      p.textContent = 'Penambahan dan pengaturan port hanya dapat dilakukan oleh Admin.';
      const box = net.firstElementChild;
      if (box) box.insertBefore(p, box.children[1] || null);
    }
  }
  setInterval(enforcePortAdminOnly, 1000);
  function getUploadBox() {
    let box = document.getElementById('realtime-upload-box');
    if (box) return box;
    const filesPage = document.getElementById('subpage-files');
    if (!filesPage) return null;
    box = document.createElement('div');
    box.id = 'realtime-upload-box';
    box.className = 'bg-[#0f172a] border border-blue-500/40 p-4 shadow-lg space-y-2';
    box.innerHTML = '<div class="flex items-center justify-between text-xs"><span id="up-title" class="font-semibold text-white truncate">Mengunggah file...</span><span id="up-pct" class="font-mono font-bold text-blue-400">0%</span></div><div class="w-full bg-slate-950 h-2.5 border border-slate-800 overflow-hidden"><div id="up-bar" class="bg-blue-500 h-full transition-all duration-150" style="width:0%"></div></div><div class="flex items-center justify-between text-[11px] font-mono text-slate-400"><span id="up-bytes">0 KB / 0 KB</span><span id="up-speed">Menghitung...</span></div>';
    filesPage.insertBefore(box, filesPage.firstChild);
    return box;
  }

  function fmtSize(b) {
    if (b >= 1048576) return (b / 1048576).toFixed(2) + ' MB';
    return (b / 1024).toFixed(1) + ' KB';
  }
  window.handleFileUpload = function (inp) {
    if (!inp || !inp.files || !inp.files.length || typeof currentServerId === 'undefined' || !currentServerId) return;
    const files = Array.from(inp.files), fd = new FormData();
    files.forEach(f => fd.append('files', f));
    fd.append('path', typeof currentSubPath !== 'undefined' ? currentSubPath : '');

    const box = getUploadBox(), label = files.length === 1 ? files[0].name : files.length + ' file dipilih';
    if (box) {
      box.classList.remove('hidden');
      document.getElementById('up-title').textContent = 'Mengunggah: ' + label;
      document.getElementById('up-pct').textContent = '0%';
      document.getElementById('up-bar').style.width = '0%';
      document.getElementById('up-bar').className = 'bg-blue-500 h-full transition-all duration-150';
      document.getElementById('up-bytes').textContent = 'Memulai unggahan...';
      document.getElementById('up-speed').textContent = '';
    }

    const xhr = new XMLHttpRequest(), t0 = Date.now();
    const uid = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.id || currentUser.username) : '';
    xhr.open('POST', '/api/servers/' + currentServerId + '/files/upload', true);
    xhr.setRequestHeader('x-user-id', uid);

    xhr.upload.onprogress = function (ev) {
      if (!ev.lengthComputable || !box) return;
      const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
      const sec = Math.max(0.2, (Date.now() - t0) / 1000);
      document.getElementById('up-pct').textContent = pct + '%';
      document.getElementById('up-bar').style.width = pct + '%';
      document.getElementById('up-bytes').textContent = fmtSize(ev.loaded) + ' / ' + fmtSize(ev.total);
      document.getElementById('up-speed').textContent = pct >= 100 ? 'Menyimpan di VPS...' : fmtSize(ev.loaded / sec) + '/s';
    };
    xhr.onload = function () {
      inp.value = '';
      let ok = false;
      try { ok = JSON.parse(xhr.responseText).success; } catch (e) {}
      if (ok) {
        if (box) {
          document.getElementById('up-title').textContent = 'Selesai: ' + label;
          document.getElementById('up-bar').className = 'bg-emerald-500 h-full transition-all duration-150';
          document.getElementById('up-speed').textContent = 'Tersimpan';
          setTimeout(() => box.classList.add('hidden'), 2500);
        }
        if (typeof showToast === 'function') showToast('Unggahan selesai!');
        if (typeof fetchFiles === 'function') fetchFiles(typeof currentSubPath !== 'undefined' ? currentSubPath : '');
      } else {
        if (box) box.classList.add('hidden');
        if (typeof showToast === 'function') showToast('Gagal mengunggah file', 'error');
      }
    };

    xhr.onerror = function () {
      inp.value = '';
      if (box) box.classList.add('hidden');
      if (typeof showToast === 'function') showToast('Koneksi terputus saat mengunggah', 'error');
    };
    xhr.send(fd);
  };
})();
