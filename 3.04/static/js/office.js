/**
 * Sri Sai Enterprises — Office Team Portal (Version 3.04)
 * Engineering, Architecture & Management Project Workspace
 */
const API = '/api';
const STAFF_ROLES = ['admin', 'architect', 'engineer', 'management'];
const STAGES = [
  'Client Intake Submitted',
  'Sketch & Document Review',
  'Drafting',
  'PreDCR Scrutiny',
  'AutoDCR Submission',
  'Site Inspection',
  'NOC Clearance',
  'Approved'
];

let allProjects = [];
let allLeads = [];

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function toast(msg) {
  const el = document.getElementById('toast-notice');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 3500);
}

async function api(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

document.addEventListener('DOMContentLoaded', () => {
  const loginView = document.getElementById('office-login-view');
  const workspace = document.getElementById('office-workspace');
  const nav = document.getElementById('office-nav');
  const loginMsg = document.getElementById('office-login-msg');

  function setStaffSession(user) {
    if (user && STAFF_ROLES.includes(user.role)) {
      loginView.style.display = 'none';
      workspace.style.display = 'block';
      nav.style.display = 'flex';
      document.getElementById('office-staff-name').textContent = user.name;
      document.getElementById('office-staff-role').textContent = user.role;
      document.getElementById('office-staff-email').textContent = `(${user.email})`;
      loadAll();
    } else {
      loginView.style.display = 'block';
      workspace.style.display = 'none';
      nav.style.display = 'none';
    }
  }

  // Check existing session
  api('/auth/me')
    .then(r => setStaffSession(r.authenticated ? r.user : null))
    .catch(() => setStaffSession(null));

  // Staff Login
  document.getElementById('office-login-form')?.addEventListener('submit', async () => {
    const email = document.getElementById('office-email').value.trim();
    const password = document.getElementById('office-password').value;
    const btn = document.getElementById('btn-office-login');
    btn.disabled = true;
    loginMsg.style.display = 'none';
    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      if (!STAFF_ROLES.includes(res.user?.role)) {
        await api('/auth/logout', { method: 'POST' });
        throw new Error('This account is a client account. Staff role required for Office Portal.');
      }
      setStaffSession(res.user);
      toast('Signed in to Office Portal');
    } catch (e) {
      loginMsg.className = 'api-result-banner error';
      loginMsg.textContent = e.message;
      loginMsg.style.display = 'block';
    } finally {
      btn.disabled = false;
    }
  });

  // Logout
  document.getElementById('btn-office-logout')?.addEventListener('click', async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setStaffSession(null);
  });

  // Refresh
  document.getElementById('btn-office-refresh')?.addEventListener('click', loadAll);

  // Tab switching
  document.querySelectorAll('[data-office-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = btn.getAttribute('data-office-tab');
      document.querySelectorAll('[data-office-tab]').forEach(b => b.classList.toggle('active', b === btn));
      ['projects', 'leads', 'team'].forEach(name => {
        const el = document.getElementById(`office-tab-${name}`);
        if (el) el.style.display = name === t ? 'block' : 'none';
      });
    });
  });

  // Filters
  document.getElementById('office-proj-search')?.addEventListener('input', renderProjects);
  document.getElementById('office-proj-stage-filter')?.addEventListener('change', renderProjects);
  document.getElementById('office-lead-filter')?.addEventListener('change', renderLeads);

  // Add Team Member
  document.getElementById('office-add-member-form')?.addEventListener('submit', async () => {
    const msgEl = document.getElementById('office-team-msg');
    msgEl.style.display = 'none';
    try {
      const res = await api('/admin/team', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('team-name').value.trim(),
          email: document.getElementById('team-email').value.trim(),
          phone: document.getElementById('team-phone').value.trim(),
          role: document.getElementById('team-role').value,
          password: document.getElementById('team-password').value
        })
      });
      msgEl.className = 'api-result-banner success';
      msgEl.textContent = res.message;
      msgEl.style.display = 'block';
      document.getElementById('office-add-member-form').reset();
      loadTeam();
    } catch (e) {
      msgEl.className = 'api-result-banner error';
      msgEl.textContent = e.message;
      msgEl.style.display = 'block';
    }
  });
});

async function loadAll() {
  await Promise.all([loadMetrics(), loadProjects(), loadLeads(), loadTeam()]);
}

async function loadMetrics() {
  try {
    const m = await api('/admin/metrics');
    document.getElementById('kpi-active').textContent = m.active_projects;
    document.getElementById('kpi-approved').textContent = m.approved_projects;
    document.getElementById('kpi-new-leads').textContent = m.new_leads;
    document.getElementById('kpi-total-leads').textContent = m.total_leads;
  } catch {}
}

async function loadProjects() {
  try {
    const res = await api('/admin/projects');
    allProjects = res.projects || [];
    renderProjects();
  } catch (e) {
    document.getElementById('office-projects-container').innerHTML = `<p style="color:var(--primary-red)">${esc(e.message)}</p>`;
  }
}

function renderProjects() {
  const q = (document.getElementById('office-proj-search')?.value || '').toLowerCase().trim();
  const stageFilter = document.getElementById('office-proj-stage-filter')?.value || '';
  const container = document.getElementById('office-projects-container');

  const filtered = allProjects.filter(p => {
    const hay = `${p.reference_no} ${p.client_name} ${p.title} ${p.plot_location}`.toLowerCase();
    return (!q || hay.includes(q)) && (!stageFilter || p.current_stage === stageFilter);
  });

  if (filtered.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted);">No matching projects found.</p>';
    return;
  }

  container.innerHTML = filtered.map(p => {
    const docs = (p.documents || []).map(d =>
      `<a class="portal-doc-link" href="/api/client/documents/${d.id}/download" target="_blank">📎 ${esc(d.title)} (${esc(d.file_size_display || '')})</a>`
    ).join('');
    const stageOpts = STAGES.map(s => `<option value="${esc(s)}" ${s === p.current_stage ? 'selected' : ''}>${esc(s)}</option>`).join('');

    return `
      <div class="office-project-card" data-proj-id="${p.id}">
        <div class="portal-project-top">
          <div>
            <strong style="font-size:1.05rem;">${esc(p.title)}</strong>
            <div style="font-size:0.84rem; color:var(--text-muted);">
              Ref: <code>${esc(p.reference_no)}</code> &bull; Client: <strong>${esc(p.client_name)}</strong> &bull; ${esc(p.plot_location)} (${esc(p.authority)})
            </div>
          </div>
          <span class="portal-stage-badge">${esc(p.current_stage)} (${p.completion_percent || 0}%)</span>
        </div>
        <div style="font-size:0.875rem; color:var(--text-dark); margin-top:0.35rem;">${esc(p.remarks || '')}</div>
        ${docs ? `<div style="margin-top:0.4rem;">${docs}</div>` : ''}

        <div class="office-controls-row">
          <div>
            <label class="form-label" style="font-size:0.75rem;">File / GBA Number</label>
            <input type="text" class="form-input proj-ref-input" value="${esc(p.reference_no || '')}" placeholder="e.g. GBA-2026-1042">
          </div>
          <div>
            <label class="form-label" style="font-size:0.75rem;">Stage</label>
            <select class="form-select proj-stage-sel">${stageOpts}</select>
          </div>
          <div>
            <label class="form-label" style="font-size:0.75rem;">Assigned Engineer / Architect</label>
            <input type="text" class="form-input proj-arch-input" value="${esc(p.assigned_architect || '')}" placeholder="e.g. Er. Prasanna Kumar">
          </div>
          <div>
            <label class="form-label" style="font-size:0.75rem;">Update Note</label>
            <input type="text" class="form-input proj-note-input" placeholder="Status remark for team & client...">
          </div>
          <button type="button" class="btn-submit-api btn-save-stage">Save Update</button>
        </div>

        <div class="office-upload-row">
          <input type="text" class="form-input doc-title-input" style="max-width:220px;" placeholder="Drawing / Sanction Title">
          <select class="form-select doc-type-sel" style="max-width:160px;">
            <option value="CAD_DWG">CAD / PreDCR</option>
            <option value="SANCTION_CERT">Sanction Order</option>
            <option value="NOC">NOC Clearance</option>
            <option value="OTHER">Other File</option>
          </select>
          <input type="file" class="form-input doc-file-input" style="max-width:240px;">
          <button type="button" class="ai-chip btn-upload-doc">⬆ Upload to Client</button>
        </div>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.btn-save-stage').forEach(btn => {
    btn.addEventListener('click', async () => {
      const card = btn.closest('.office-project-card');
      const pid = card.getAttribute('data-proj-id');
      btn.disabled = true;
      try {
        await api(`/admin/projects/${pid}/stage`, {
          method: 'PATCH',
          body: JSON.stringify({
            reference_no: card.querySelector('.proj-ref-input').value.trim(),
            stage: card.querySelector('.proj-stage-sel').value,
            assigned_architect: card.querySelector('.proj-arch-input').value.trim(),
            remarks: card.querySelector('.proj-note-input').value.trim()
          })
        });
        toast('✅ Project updated!');
        loadAll();
      } catch (e) {
        toast(e.message);
      } finally {
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('.btn-upload-doc').forEach(btn => {
    btn.addEventListener('click', async () => {
      const card = btn.closest('.office-project-card');
      const pid = card.getAttribute('data-proj-id');
      const fileInput = card.querySelector('.doc-file-input');
      const title = card.querySelector('.doc-title-input').value.trim();
      const docType = card.querySelector('.doc-type-sel').value;
      if (!fileInput.files || !fileInput.files[0]) {
        toast('Choose a file first.');
        return;
      }
      const fd = new FormData();
      fd.append('file', fileInput.files[0]);
      fd.append('title', title || fileInput.files[0].name);
      fd.append('doc_type', docType);
      btn.disabled = true;
      try {
        const resp = await fetch(`${API}/admin/projects/${pid}/documents`, { method: 'POST', body: fd });
        const d = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(d.error || 'Upload failed');
        toast('✅ Document uploaded!');
        loadProjects();
      } catch (e) {
        toast(e.message);
      } finally {
        btn.disabled = false;
      }
    });
  });
}

async function loadLeads() {
  try {
    const res = await api('/admin/leads');
    allLeads = res.leads || [];
    renderLeads();
  } catch {}
}

function renderLeads() {
  const f = document.getElementById('office-lead-filter')?.value || '';
  const container = document.getElementById('office-leads-container');
  const items = allLeads.filter(l => !f || l.status === f);
  if (items.length === 0) {
    container.innerHTML = '<p style="color:var(--text-muted);">No enquiries found.</p>';
    return;
  }
  container.innerHTML = items.map(l => `
    <div class="office-project-card" data-lead-id="${l.id}">
      <div class="portal-project-top">
        <div>
          <strong>${esc(l.full_name)}</strong> &bull; <a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>
          <div style="font-size:0.84rem; color:var(--text-muted);">${esc(l.service_title)} &bull; ${esc(l.plot_location)} &bull; ${esc(l.plot_dimensions)}</div>
        </div>
        <select class="form-select lead-status-sel" style="max-width:150px;">
          ${['new', 'contacted', 'converted', 'closed'].map(s => `<option value="${s}" ${s === l.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <div style="font-size:0.85rem; margin-top:0.3rem;">${esc(l.message || '')}</div>
    </div>
  `).join('');

  container.querySelectorAll('.lead-status-sel').forEach(sel => {
    sel.addEventListener('change', async () => {
      const lid = sel.closest('.office-project-card').getAttribute('data-lead-id');
      try {
        await api(`/admin/leads/${lid}`, { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
        toast('Lead status updated');
        loadMetrics();
      } catch (e) {
        toast(e.message);
      }
    });
  });
}

async function loadTeam() {
  const el = document.getElementById('office-team-list');
  if (!el) return;
  try {
    const res = await api('/admin/team');
    const members = res.members || [];
    el.innerHTML = members.length
      ? members.map(m => `<div style="padding:0.5rem 0; border-bottom:1px solid var(--border-color);"><strong>${esc(m.name)}</strong> <span class="office-badge-role">${esc(m.role)}</span> &bull; ${esc(m.email)}</div>`).join('')
      : '<p style="color:var(--text-muted);">No staff accounts yet.</p>';
  } catch {}
}
