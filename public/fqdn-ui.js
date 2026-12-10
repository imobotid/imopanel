(function () {
  let latestFqdn = null;
  const emojiRegex = /[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}]/gu;

  function stripEmojisInDom(root) {
    const walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement) continue;
      const tag = node.parentElement.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'INPUT') continue;
      if (node.parentElement.id === 'terminal-output') continue;
      if (emojiRegex.test(node.nodeValue)) {
        node.nodeValue = node.nodeValue.replace(emojiRegex, '').replace(/\s{2,}/g, ' ');
      }
    }
  }

  function replacePanelAddressText(info) {
    if (!info) return;
    const targetDisplay = info.mode === 'domain' ? info.domain : 'localhost:3050';
    const targetUrl = info.mode === 'domain' ? info.url : 'http://localhost:3050';
    const ipEsc = info.ip.replace(/\./g, '\\.');
    const oldHostRegex = /(?:https?:\/\/)?(?:pterodactyl[e]?\.izjtanzala\.web\.id|localhost:3050|[a-zA-Z0-9.-]+:3050)/gi;
    const ipPortRegex = new RegExp('(?:https?:\\/\\/)?' + ipEsc + ':3050', 'gi');

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement) continue;
      const tag = node.parentElement.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'INPUT') continue;
      if (node.parentElement.closest('#imopanel-fqdn-card')) continue;

      const txt = node.nodeValue;
      let updated = txt
        .replace(/https?:\/\/pterodactyl[e]?\.izjtanzala\.web\.id/gi, targetUrl)
        .replace(/pterodactyl[e]?\.izjtanzala\.web\.id/gi, targetDisplay)
        .replace(ipPortRegex, (m) => (m.startsWith('http') ? targetUrl : targetDisplay))
        .replace(oldHostRegex, (m) => (m.startsWith('http') ? targetUrl : targetDisplay));

      if (updated !== txt) node.nodeValue = updated;
    }

    document.querySelectorAll('input[readonly], input[disabled]').forEach(inp => {
      if (inp.closest('#imopanel-fqdn-card')) return;
      if (inp.value && (/pterodactyl[e]?\.izjtanzala\.web\.id/i.test(inp.value) || inp.value.includes(':3050'))) {
        inp.value = inp.value.startsWith('http') ? targetUrl : targetDisplay;
      }
    });
  }

  function enforceAdminOnlyVpsBox() {
    if (typeof currentUser === 'undefined' || !currentUser) return;
    const isAdmin = currentUser.role === 'admin';

    const explicitSelectors = [
      '#vps-info-card', '#node-info-card', '#system-specs-card',
      '#vps-specs', '#node-specs', '#host-info', '.vps-box', '.node-box'
    ];
    explicitSelectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        el.style.display = isAdmin ? '' : 'none';
      });
    });

    const detailPage = document.getElementById('page-server-detail');
    const vpsKeywords = [
      'spesifikasi vps', 'spesifikasi node', 'info vps', 'info node',
      'kapasitas vps', 'node box', 'cpu core', 'vcpu', 'host system',
      'total core', 'node fqdn', 'lokasi & node'
    ];

    document.querySelectorAll('div, section, article').forEach(el => {
      if (el.id === 'imopanel-fqdn-card' || el.closest('#imopanel-fqdn-card')) return;
      if (detailPage && (el === detailPage || detailPage.contains(el))) return;
      if (el.id === 'page-dashboard' || el.id === 'app' || el.tagName === 'BODY') return;

      if (el.children.length === 0 || el.children.length > 12) return;
      const text = (el.innerText || '').toLowerCase();
      if (text.length > 650) return;

      const hasVpsSpec = vpsKeywords.some(kw => text.includes(kw)) ||
        (/\b\d+\s*core\b/i.test(text) && (text.includes('ram') || text.includes('disk') || text.includes('vps') || text.includes('node')));

      if (hasVpsSpec) {
        if (!isAdmin) {
          if (el.dataset.adminOnlyBox !== '1') {
            el.dataset.adminOnlyBox = '1';
            el.dataset.prevDisplay = el.style.display || '';
          }
          el.style.display = 'none';
        } else if (el.dataset.adminOnlyBox === '1') {
          el.style.display = el.dataset.prevDisplay || '';
        }
      }
    });
  }

  function ensureFqdnCard(info) {
    if (typeof currentUser === 'undefined' || !currentUser || currentUser.role !== 'admin') {
      const existing = document.getElementById('imopanel-fqdn-card');
      if (existing) existing.remove();
      return;
    }
    const hostContainer =
      document.getElementById('page-settings') ||
      document.getElementById('page-admin') ||
      document.getElementById('page-nodes') ||
      document.getElementById('page-dashboard') ||
      document.querySelector('main');
    if (!hostContainer) return;

    let card = document.getElementById('imopanel-fqdn-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'imopanel-fqdn-card';
      card.style.cssText = 'margin-top:16px;padding:16px;border-radius:12px;background:#111827;border:1px solid #1f2937;color:#f3f4f6;';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
          <div>
            <div style="font-weight:700;font-size:15px;">Pengaturan Domain & FQDN Panel (Admin)</div>
            <div style="font-size:12px;color:#9ca3af;">Tautkan domain (SSL otomatis) atau gunakan mode Localhost / IP jika belum punya domain.</div>
          </div>
          <span id="fqdn-mode-badge" style="font-size:12px;padding:4px 10px;border-radius:999px;background:#1e3a8a;color:#93c5fd;font-weight:600;"></span>
        </div>
        <div style="font-size:13px;margin-bottom:10px;color:#d1d5db;">
          FQDN Aktif: <strong id="fqdn-active-text" style="color:#34d399;"></strong>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input id="fqdn-domain-input" type="text" placeholder="Contoh: panel.domainanda.com (kosongkan = localhost)"
            style="flex:1;min-width:220px;padding:9px 12px;border-radius:8px;border:1px solid #374151;background:#030712;color:#fff;font-size:13px;" />
          <button id="fqdn-save-btn" type="button"
            style="padding:9px 14px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">
            Simpan Domain
          </button>
          <button id="fqdn-local-btn" type="button"
            style="padding:9px 14px;border-radius:8px;border:1px solid #374151;background:#1f2937;color:#e5e7eb;font-weight:600;font-size:13px;cursor:pointer;">
            Pakai Localhost
          </button>
        </div>
        <div id="fqdn-feedback" style="margin-top:8px;font-size:12px;color:#93c5fd;"></div>
      `;
      hostContainer.appendChild(card);

      const input = card.querySelector('#fqdn-domain-input');
      const feedback = card.querySelector('#fqdn-feedback');

      async function saveFqdn(domainVal) {
        feedback.textContent = 'Menyimpan konfigurasi FQDN...';
        try {
          const uid = currentUser.id || currentUser.username;
          const res = await fetch('/api/fqdn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-id': uid },
            body: JSON.stringify({ domain: domainVal })
          });
          const data = await res.json();
          if (!res.ok) {
            feedback.style.color = '#f87171';
            feedback.textContent = data.error || 'Gagal menyimpan FQDN.';
            return;
          }
          feedback.style.color = '#34d399';
          feedback.textContent = data.message || 'FQDN diperbarui.';
          latestFqdn = data;
          renderAll(data);
        } catch (e) {
          feedback.style.color = '#f87171';
          feedback.textContent = 'Terjadi kesalahan koneksi saat menyimpan.';
        }
      }

      card.querySelector('#fqdn-save-btn').addEventListener('click', () => saveFqdn(input.value));
      card.querySelector('#fqdn-local-btn').addEventListener('click', () => {
        input.value = '';
        saveFqdn('');
      });
    }

    const badge = card.querySelector('#fqdn-mode-badge');
    const activeText = card.querySelector('#fqdn-active-text');
    const input = card.querySelector('#fqdn-domain-input');
    if (badge) badge.textContent = info.mode === 'domain' ? 'Mode Domain (HTTPS)' : 'Mode Localhost / IP';
    if (activeText) activeText.textContent = info.mode === 'domain' ? `${info.fqdn} (${info.url})` : `${info.fqdn} (${info.ipUrl})`;
    if (input && document.activeElement !== input && !input.value && info.domain) {
      input.value = info.domain;
    }
  }

  function renderAll(info) {
    stripEmojisInDom(document.body);
    if (info) {
      replacePanelAddressText(info);
      ensureFqdnCard(info);
    }
    enforceAdminOnlyVpsBox();
  }

  async function syncFqdn() {
    try {
      const r = await fetch('/api/fqdn');
      if (!r.ok) return;
      latestFqdn = await r.json();
      renderAll(latestFqdn);
    } catch (e) {}
  }

  setInterval(() => renderAll(latestFqdn), 800);
  syncFqdn();
  setInterval(syncFqdn, 15000);
})();
