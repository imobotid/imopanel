(function () {
  let trackedId = null;
  let byteOffset = 0;
  let initialized = false;
  let busy = false;

  async function pollSampLog() {
    if (busy) return;
    const detail = document.getElementById('page-server-detail');
    const subConsole = document.getElementById('subpage-console');
    const term = document.getElementById('terminal-output');
    if (!detail || detail.classList.contains('hidden') || !subConsole || subConsole.classList.contains('hidden') || !term) return;
    if (typeof currentServerId === 'undefined' || !currentServerId) return;

    if (trackedId !== currentServerId) {
      trackedId = currentServerId;
      byteOffset = 0;
      initialized = false;
    }

    busy = true;
    try {
      const uid = (typeof currentUser !== 'undefined' && currentUser) ? (currentUser.id || currentUser.username) : '';
      const q = !initialized ? 'init=1' : ('offset=' + byteOffset);
      const r = await fetch('/api/servers/' + encodeURIComponent(currentServerId) + '/samp-log?' + q, {
        headers: { 'x-user-id': uid }
      });
      if (!r.ok) return;
      const d = await r.json();
      if (!d.hasLogFile) {
        initialized = true;
        return;
      }

      const cleanChunk = (d.chunk || '').replace(/\r\n/g, '\n');
      if (!initialized || d.reset) {
        term.textContent = cleanChunk || '[ImoPanel] Menunggu log server_log.txt...\n';
        term.scrollTop = term.scrollHeight;
      } else if (cleanChunk.length > 0) {
        const nearBottom = (term.scrollHeight - term.scrollTop - term.clientHeight) < 90;
        term.textContent += cleanChunk;
        if (nearBottom) term.scrollTop = term.scrollHeight;
      }
      byteOffset = Number(d.offset) || 0;
      initialized = true;
    } catch (e) {
    } finally {
      busy = false;
    }
  }

  setInterval(pollSampLog, 700);
})();
