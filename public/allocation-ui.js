(function () {
  let lastSnapshot = '';

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function ensureAllocationPanel() {
    if (typeof currentUser === 'undefined' || !currentUser || currentUser.role !== 'admin') {
      const old = document.getElementById('imopanel-allocation-card');
      if (old) old.remove();
      return;
    }

    const container =
      document.getElementById('page-nodes') ||
      document.getElementById('page-admin') ||
      document.getElementById('page-settings') ||
      document.getElementById('page-dashboard') ||
      document.querySelector('main');
    if (!container) return;

    let card = document.getElementById('imopanel-allocation-card');
    if (!card) {
      card = document.createElement('div');
      card.id = 'imopanel-allocation-card';
      card.style.cssText = 'margin-top:16px;padding:16px;border-radius:12px;background:#111827;border:1px solid #1f2937;color:#f3f4f6;';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div>
            <div style="font-weight:700;font-size:15px;">Manajemen Allocation IP & Port (Admin)</div>
            <div style="font-size:12px;color:#9ca3af;">Tambah port tunggal atau rentang (mis. 7777 atau 7777-7785), buka firewall otomatis, dan pasang ke server.</div>
          </div>
          <button id="alloc-refresh-btn" type="button" style="padding:6px 12px;border-radius:8px;border:1px solid #374151;background:#1f2937;color:#e5e7eb;font-size:12px;cursor:pointer;">Refresh</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-bottom:10px;">
          <input id="alloc-ip-input" type="text" placeholder="IP Address (otomatis IP VPS)"
            style="padding:9px 11px;border-radius:8px;border:1px solid #374151;background:#030712;color:#fff;font-size:13px;" />
          <input id="alloc-ports-input" type="text" placeholder="Port / Rentang (7777 atau 7777-7780)"
            style="padding:9px 11px;border-radius:8px;border:1px solid #374151;background:#030712;color:#fff;font-size:13px;" />
          <input id="alloc-alias-input" type="text" placeholder="Catatan / Label (opsional)"
            style="padding:9px 11px;border-radius:8px;border:1px solid #374151;background:#030712;color:#fff;font-size:13px;" />
          <select id="alloc-target-srv" style="padding:9px 11px;border-radius:8px;border:1px solid #374151;background:#030712;color:#fff;font-size:13px;">
            <option value="">-- Biarkan Available --</option>
          </select>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <label style="font-size:12px;color:#d1d5db;display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="alloc-ufw-check" type="checkbox" checked /> Buka port otomatis di Firewall (UFW TCP/UDP)
          </label>
          <button id="alloc-add-btn" type="button"
            style="padding:9px 16px;border-radius:8px;border:none;background:#2563eb;color:#fff;font-weight:600;font-size:13px;cursor:pointer;">
            + Tambah Allocation
          </button>
        </div>

        <div id="alloc-msg" style="font-size:12px;margin-bottom:10px;color:#93c5fd;"></div>

        <div style="overflow-x:auto;border:1px solid #1f2937;border-radius:8px;">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left;">
            <thead>
              <tr style="background:#0f172a;color:#9ca3af;border-bottom:1px solid #1f2937;">
                <th style="padding:9px 10px;">IP : Port</th>
                <th style="padding:9px 10px;">Catatan</th>
                <th style="padding:9px 10px;">Dipakai Oleh Server</th>
                <th style="padding:9px 10px;">Status</th>
                <th style="padding:9px 10px;text-align:right;">Aksi</th>
              </tr>
            </thead>
            <tbody id="alloc-table-body">
              <tr><td colspan="5" style="padding:12px;color:#6b7280;">Memuat daftar allocation...</td></tr>
            </tbody>
          </table>
        </div>
      `;

      const fqdnCard = document.getElementById('imopanel-fqdn-card');
      if (fqdnCard && fqdnCard.parentNode === container) {
        container.insertBefore(card, fqdnCard);
      } else {
        container.appendChild(card);
      }

      card.querySelector('#alloc-refresh-btn').addEventListener('click', () => loadAllocations(true));
      card.querySelector('#alloc-add-btn').addEventListener('click', async () => {
        const msg = card.querySelector('#alloc-msg');
        const ip = card.querySelector('#alloc-ip-input').value.trim();
        const ports = card.querySelector('#alloc-ports-input').value.trim();
        const alias = card.querySelector('#alloc-alias-input').value.trim();
        const serverId = card.querySelector('#alloc-target-srv').value;
        const autoFirewall = card.querySelector('#alloc-ufw-check').checked;

        if (!ports) {
          msg.style.color = '#f87171';
          msg.textContent = 'Isi nomor port atau rentang port terlebih dahulu (contoh: 7777 atau 7777-7780).';
          return;
        }
        msg.style.color = '#93c5fd';
        msg.textContent = 'Menambahkan allocation...';

        try {
          const uid = currentUser.id || currentUser.username;
          const r = await fetch('/api/allocations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-user-id': uid },
            body: JSON.stringify({ ip, ports, alias, serverId, autoFirewall })
          });
          const d = await r.json();
          if (!r.ok) {
            msg.style.color = '#f87171';
            msg.textContent = d.error || 'Gagal menambahkan allocation.';
            return;
          }
          msg.style.color = '#34d399';
          msg.textContent = d.message;
          card.querySelector('#alloc-ports-input').value = '';
          card.querySelector('#alloc-alias-input').value = '';
          loadAllocations(true);
        } catch (e) {
          msg.style.color = '#f87171';
          msg.textContent = 'Gagal terhubung ke server panel.';
        }
      });
    }
    return card;
  }

  async function allocAction(url, method, body) {
    const uid = currentUser.id || currentUser.username;
    const msg = document.getElementById('alloc-msg');
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-user-id': uid },
      body: body ? JSON.stringify(body) : undefined
    });
    const d = await r.json();
    if (msg) {
      msg.style.color = r.ok ? '#34d399' : '#f87171';
      msg.textContent = d.message || d.error || '';
    }
    loadAllocations(true);
  }

  async function loadAllocations(force) {
    const card = ensureAllocationPanel();
    if (!card) return;
    try {
      const uid = currentUser.id || currentUser.username;
      const r = await fetch('/api/allocations', { headers: { 'x-user-id': uid } });
      if (!r.ok) return;
      const data = await r.json();
      if (!data.isAdmin) return;

      const snap = JSON.stringify(data);
      if (!force && snap === lastSnapshot) return;
      lastSnapshot = snap;

      const ipInput = card.querySelector('#alloc-ip-input');
      if (ipInput && !ipInput.value && data.defaultIp) ipInput.value = data.defaultIp;

      const targetSelect = card.querySelector('#alloc-target-srv');
      if (targetSelect && document.activeElement !== targetSelect) {
        const prevVal = targetSelect.value;
        targetSelect.innerHTML = '<option value="">-- Biarkan Available --</option>' +
          (data.servers || []).map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.id)})</option>`).join('');
        targetSelect.value = prevVal;
      }

      const tbody = card.querySelector('#alloc-table-body');
      const allocs = data.allocations || [];
      if (!allocs.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="padding:12px;color:#6b7280;">Belum ada allocation. Tambahkan port di atas.</td></tr>';
        return;
      }

      tbody.innerHTML = allocs.map(a => {
        const serverOptions = '<option value="">-- Available (Lepas) --</option>' +
          (data.servers || []).map(s => `<option value="${escapeHtml(s.id)}" ${a.serverId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('');

        const badge = a.serverId
          ? (a.isPrimary
              ? '<span style="padding:2px 8px;border-radius:999px;background:#065f46;color:#6ee7b7;font-weight:600;font-size:11px;">PRIMARY</span>'
              : '<span style="padding:2px 8px;border-radius:999px;background:#1e3a8a;color:#93c5fd;font-weight:600;font-size:11px;">ASSIGNED</span>')
          : '<span style="padding:2px 8px;border-radius:999px;background:#374151;color:#d1d5db;font-size:11px;">AVAILABLE</span>';

        const actionBtns = a.serverId
          ? (!a.isPrimary
              ? `<button data-act="primary" data-id="${escapeHtml(a.id)}" style="padding:4px 8px;border-radius:6px;border:1px solid #2563eb;background:#1e3a8a;color:#fff;font-size:11px;cursor:pointer;">Jadikan Primary</button>`
              : '<span style="color:#6b7280;font-size:11px;">Aktif</span>')
          : `<button data-act="delete" data-id="${escapeHtml(a.id)}" style="padding:4px 8px;border-radius:6px;border:1px solid #991b1b;background:#7f1d1d;color:#fecaca;font-size:11px;cursor:pointer;">Hapus</button>`;

        return `
          <tr style="border-bottom:1px solid #1f2937;">
            <td style="padding:8px 10px;font-family:monospace;font-weight:600;color:#f9fafb;">${escapeHtml(a.ip)}:${escapeHtml(a.port)}</td>
            <td style="padding:8px 10px;color:#9ca3af;">${escapeHtml(a.alias || '-')}</td>
            <td style="padding:8px 10px;">
              <select data-assign-id="${escapeHtml(a.id)}" style="padding:4px 8px;border-radius:6px;border:1px solid #374151;background:#030712;color:#e5e7eb;font-size:12px;">
                ${serverOptions}
              </select>
            </td>
            <td style="padding:8px 10px;">${badge}</td>
            <td style="padding:8px 10px;text-align:right;">${actionBtns}</td>
          </tr>
        `;
      }).join('');

      tbody.querySelectorAll('select[data-assign-id]').forEach(sel => {
        sel.addEventListener('change', () => {
          allocAction(`/api/allocations/${encodeURIComponent(sel.dataset.assignId)}/assign`, 'POST', { serverId: sel.value });
        });
      });

      tbody.querySelectorAll('button[data-act="primary"]').forEach(btn => {
        btn.addEventListener('click', () => {
          allocAction(`/api/allocations/${encodeURIComponent(btn.dataset.id)}/primary`, 'POST');
        });
      });

      tbody.querySelectorAll('button[data-act="delete"]').forEach(btn => {
        btn.addEventListener('click', () => {
          allocAction(`/api/allocations/${encodeURIComponent(btn.dataset.id)}`, 'DELETE');
        });
      });
    } catch (e) {}
  }

  setInterval(() => loadAllocations(false), 3000);
})();
