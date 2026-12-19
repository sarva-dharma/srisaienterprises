/**
 * Sri Sai Enterprises (ಶ್ರೀ ಸಾಯಿ ಎಂಟರ್ ಪ್ರೈಸಸ್) - Version 3.04
 * Dynamic SPA + Client Portal + Bylaw/Fee Estimator
 */

document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initSearchAndFilter();
  initEnquiryForm();
  initDynamicBackend();
  initSanctionEstimator();
  initClientPortal();
});

const API_BASE = '/api';

async function apiFetch(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      signal: controller.signal,
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeoutId);
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatINR(amount) {
  const num = Number(amount) || 0;
  return '₹' + Math.round(num).toLocaleString('en-IN');
}

/**
 * 1. TAB ROUTING & NAVIGATION
 */
function initTabs() {
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  function switchTab(targetId, updateHash = true) {
    if (!targetId) targetId = 'services';
    targetId = targetId.replace('#', '');

    const targetSection = document.getElementById(targetId);
    if (!targetSection) return;

    // Update tab buttons
    tabButtons.forEach(btn => {
      const btnTarget = btn.getAttribute('data-tab');
      if (btnTarget === targetId) {
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
      } else {
        btn.classList.remove('active');
        btn.setAttribute('aria-selected', 'false');
      }
    });

    // Update content visibility
    tabContents.forEach(section => {
      if (section.id === targetId) {
        section.classList.add('active');
      } else {
        section.classList.remove('active');
      }
    });

    // Update browser URL hash without jump
    if (updateHash && window.location.hash !== `#${targetId}`) {
      history.pushState(null, '', `#${targetId}`);
    }

    // Scroll to top of main content on tab change
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Attach click listener to tab buttons
  tabButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const target = btn.getAttribute('data-tab');
      switchTab(target);
    });
  });

  // Handle browser back/forward or deep links
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash || '#services';
    switchTab(hash, false);
  });

  // Initial tab based on URL hash
  const initialHash = window.location.hash || '#services';
  switchTab(initialHash, false);

  // Expose switchTab globally for inline tile buttons
  window.switchTab = switchTab;
}

/**
 * 2. SERVICE SEARCH & CATEGORY FILTERING
 */
function initSearchAndFilter() {
  const searchInput = document.getElementById('service-search');
  const filterChips = document.querySelectorAll('.filter-chip');
  const serviceTiles = document.querySelectorAll('.service-tile');
  const noResultsBox = document.getElementById('no-services-match');

  let activeCategory = 'all';
  let searchQuery = '';

  function applyFilters() {
    let visibleCount = 0;

    serviceTiles.forEach(tile => {
      const tileCategory = tile.getAttribute('data-category') || '';
      const tileSearchText = (tile.getAttribute('data-keywords') + ' ' + tile.innerText).toLowerCase();

      const matchesCategory = (activeCategory === 'all' || tileCategory.includes(activeCategory));
      const matchesSearch = (!searchQuery || tileSearchText.includes(searchQuery.toLowerCase().trim()));

      if (matchesCategory && matchesSearch) {
        tile.style.display = 'flex';
        visibleCount++;
      } else {
        tile.style.display = 'none';
      }
    });

    if (noResultsBox) {
      noResultsBox.style.display = visibleCount === 0 ? 'block' : 'none';
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      applyFilters();
    });
  }

  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      filterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeCategory = chip.getAttribute('data-filter') || 'all';
      applyFilters();
    });
  });

  // Expose scenario selection helper
  window.selectCustomerScenario = function(serviceName) {
    if (window.switchTab) {
      window.switchTab('services');
    }

    // Reset search and filters to ensure tile is visible
    const searchInput = document.getElementById('service-search');
    if (searchInput) {
      searchInput.value = '';
    }
    const filterChips = document.querySelectorAll('.filter-chip');
    filterChips.forEach(c => {
      if (c.getAttribute('data-filter') === 'all') {
        c.classList.add('active');
      } else {
        c.classList.remove('active');
      }
    });
    activeCategory = 'all';
    searchQuery = '';
    applyFilters();

    // Scroll to and highlight tile
    setTimeout(() => {
      const enquireBtn = document.querySelector(`.btn-tile-enquire[data-service="${serviceName}"]`);
      if (enquireBtn) {
        const tile = enquireBtn.closest('.service-tile');
        if (tile) {
          tile.scrollIntoView({ behavior: 'smooth', block: 'center' });
          tile.style.transition = 'all 0.3s ease';
          tile.style.boxShadow = '0 0 0 3px #b91c1c, 0 10px 25px rgba(185, 28, 28, 0.25)';
          tile.style.transform = 'translateY(-6px)';
          setTimeout(() => {
            tile.style.boxShadow = '';
            tile.style.transform = '';
          }, 3000);
          showToast(`Showing: ${serviceName}`);
        }
      }
    }, 150);
  };
}

/**
 * 3. INTERACTIVE ENQUIRY FORM & PRE-FILL
 */
function initEnquiryForm() {
  const form = document.getElementById('enquiry-form');
  const serviceDropdown = document.getElementById('enquiry-service');
  const nameInput = document.getElementById('enquiry-name');
  const phoneInput = document.getElementById('enquiry-phone');
  const areaInput = document.getElementById('enquiry-area');
  const plotInput = document.getElementById('enquiry-plot');
  const notesInput = document.getElementById('enquiry-notes');

  const btnSubmitApi = document.getElementById('btn-submit-api');
  const btnSubmitMail = document.getElementById('btn-submit-mail');
  const btnCopyDetails = document.getElementById('btn-copy-details');
  const apiResultBanner = document.getElementById('enquiry-api-result');

  // Service selection from Service Tiles
  const tileEnquireButtons = document.querySelectorAll('.btn-tile-enquire');
  tileEnquireButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const serviceValue = btn.getAttribute('data-service');
      
      // Switch to enquiry tab
      if (window.switchTab) {
        window.switchTab('enquiry');
      }

      // Pre-select service in dropdown
      if (serviceDropdown && serviceValue) {
        serviceDropdown.value = serviceValue;
      }

      // Highlight & focus on form
      setTimeout(() => {
        if (nameInput) {
          nameInput.focus();
        }
      }, 300);
    });
  });

  // Helper to compile enquiry summary
  function getEnquiryDetails() {
    const name = nameInput ? nameInput.value.trim() : '';
    const phone = phoneInput ? phoneInput.value.trim() : '';
    const service = serviceDropdown ? serviceDropdown.options[serviceDropdown.selectedIndex].text : '';
    const area = areaInput ? areaInput.value.trim() : 'Bengaluru';
    const plot = plotInput ? plotInput.value.trim() : 'Not specified';
    const notes = notesInput ? notesInput.value.trim() : '';

    return { name, phone, service, area, plot, notes };
  }

  // Action 0: Submit directly to Flask Backend (/api/leads)
  if (btnSubmitApi) {
    btnSubmitApi.addEventListener('click', async (e) => {
      e.preventDefault();
      const data = getEnquiryDetails();

      if (!data.name) {
        alert('Please enter your Name before submitting.');
        if (nameInput) nameInput.focus();
        return;
      }

      if (!data.phone || data.phone.replace(/\D/g, '').length < 10) {
        alert('Please enter a valid 10-digit Phone Number so we can reach you.');
        if (phoneInput) phoneInput.focus();
        return;
      }

      const origText = btnSubmitApi.innerHTML;
      btnSubmitApi.disabled = true;
      btnSubmitApi.innerHTML = '<span>⏳ Submitting...</span>';
      if (apiResultBanner) {
        apiResultBanner.style.display = 'none';
        apiResultBanner.className = 'api-result-banner';
      }

      try {
        const res = await apiFetch('/leads', {
          method: 'POST',
          body: JSON.stringify({
            full_name: data.name,
            phone: data.phone,
            plot_location: data.area,
            plot_dimensions: data.plot,
            service_title: data.service,
            message: data.notes
          })
        });

        if (apiResultBanner) {
          apiResultBanner.className = 'api-result-banner success';
          apiResultBanner.innerHTML = `✅ ${escapeHtml(res.message || 'Enquiry saved!')} <strong>(Reference #${escapeHtml(res.lead_id)})</strong>`;
          apiResultBanner.style.display = 'block';
        }
        showToast(`✅ Enquiry #${res.lead_id} submitted!`);
        if (form) form.reset();
      } catch (err) {
        if (apiResultBanner) {
          apiResultBanner.className = 'api-result-banner error';
          apiResultBanner.textContent = '⚠️ Live server unreachable right now. Please click "Send via Email" or call 94480 54185 directly.';
          apiResultBanner.style.display = 'block';
        }
        showToast('Live API unavailable — use Email or Call button.');
      } finally {
        btnSubmitApi.disabled = false;
        btnSubmitApi.innerHTML = origText;
      }
    });
  }

  // Action 1: Send via Email Client (mailto)
  if (btnSubmitMail) {
    btnSubmitMail.addEventListener('click', (e) => {
      e.preventDefault();
      const data = getEnquiryDetails();

      if (!data.name) {
        alert('Please enter your Name before sending.');
        if (nameInput) nameInput.focus();
        return;
      }

      if (!data.phone || data.phone.length < 10) {
        alert('Please enter a valid 10-digit Phone Number so we can reach you.');
        if (phoneInput) phoneInput.focus();
        return;
      }

      const subject = encodeURIComponent(`Service Enquiry: ${data.service} - Sri Sai Enterprises`);
      const body = encodeURIComponent(
`Hello Sri Sai Enterprises,

I would like to enquire about your civil drafting & architectural services in Bengaluru.

Details:
------------------------------------------
• Name: ${data.name}
• Phone: ${data.phone}
• Required Service: ${data.service}
• Property Location: ${data.area}
• Plot / Building Size: ${data.plot}
• Additional Requirements / Notes: 
${data.notes || 'None'}
------------------------------------------

Kindly review and let me know the required documents and next steps.

Thank you,
${data.name}
Phone: ${data.phone}`
      );

      // Open email client
      window.location.href = `mailto:smthyagaraj@gmail.com?subject=${subject}&body=${body}`;
      showToast('Opening your email app to send enquiry...');
    });
  }

  // Action 2: Copy Summary to Clipboard
  if (btnCopyDetails) {
    btnCopyDetails.addEventListener('click', (e) => {
      e.preventDefault();
      const data = getEnquiryDetails();

      if (!data.name && !data.phone) {
        alert('Please fill at least your Name and Phone before copying.');
        return;
      }

      const summaryText = 
`--- SRI SAI ENTERPRISES ENQUIRY ---
Name: ${data.name || 'Not provided'}
Phone: ${data.phone || 'Not provided'}
Service: ${data.service}
Location: ${data.area}
Plot Size: ${data.plot}
Notes: ${data.notes || 'None'}
Office Contact: 94480 54185 / 080 23325509 (Gayathrinagar, Bangalore)`;

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(summaryText)
          .then(() => {
            showToast('✅ Enquiry details copied to clipboard!');
          })
          .catch(() => {
            fallbackCopy(summaryText);
          });
      } else {
        fallbackCopy(summaryText);
      }
    });
  }
}

/**
 * 4. TOAST NOTIFICATION HELPER
 */
function showToast(message) {
  let toast = document.getElementById('toast-notice');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast-notice';
    toast.className = 'toast-notice';
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 4000);
}

function fallbackCopy(text) {
  const tempInput = document.createElement('textarea');
  tempInput.value = text;
  document.body.appendChild(tempInput);
  tempInput.select();
  document.execCommand('copy');
  document.body.removeChild(tempInput);
  showToast('✅ Enquiry details copied to clipboard!');
}

/**
 * 5. DYNAMIC BACKEND HYDRATION (Jurisdictions, Blogs, Health)
 */
async function initDynamicBackend() {
  const statusPill = document.getElementById('backend-status-pill');
  const localitySelect = document.getElementById('calc-locality');
  const blogsSection = document.getElementById('dynamic-blogs-section');
  const blogsGrid = document.getElementById('dynamic-blogs-grid');

  try {
    await apiFetch('/health');
    if (statusPill) {
      statusPill.textContent = '● Live API Connected';
      statusPill.classList.add('online');
    }
  } catch {
    if (statusPill) {
      statusPill.textContent = 'Standalone Mode';
    }
    return;
  }

  // Load live Bengaluru localities
  if (localitySelect) {
    try {
      const data = await apiFetch('/jurisdictions');
      if (Array.isArray(data.localities) && data.localities.length > 0) {
        localitySelect.innerHTML = data.localities.map(loc =>
          `<option value="${escapeHtml(loc.id)}">${escapeHtml(loc.name)} (${escapeHtml(loc.primary_authority)})</option>`
        ).join('');
      }
    } catch {
      // Keep fallback options
    }
  }

  // Load published zoning updates / blogs
  if (blogsSection && blogsGrid) {
    try {
      const data = await apiFetch('/blogs');
      if (Array.isArray(data.blogs) && data.blogs.length > 0) {
        blogsGrid.innerHTML = data.blogs.slice(0, 3).map(b => `
          <article class="blog-mini-card">
            <h4>${escapeHtml(b.title)}</h4>
            <p>${escapeHtml(b.summary || (b.content || '').slice(0, 140))}</p>
          </article>
        `).join('');
        blogsSection.style.display = 'block';
      }
    } catch {
      // Leave hidden if unavailable
    }
  }
}

/**
 * 6. LIVE SANCTION BYLAW & SCRUTINY FEE ESTIMATOR
 */
function initSanctionEstimator() {
  const btnRun = document.getElementById('btn-run-estimator');
  const resultsBox = document.getElementById('calc-results');
  if (!btnRun || !resultsBox) return;

  btnRun.addEventListener('click', async () => {
    const localityEl = document.getElementById('calc-locality');
    const locality_id = localityEl ? localityEl.value : 'whitefield';
    const localityLabel = localityEl ? localityEl.options[localityEl.selectedIndex].text : locality_id;
    const plot_width = parseFloat(document.getElementById('calc-width')?.value || '30');
    const plot_length = parseFloat(document.getElementById('calc-length')?.value || '40');
    const road_width = parseFloat(document.getElementById('calc-road')?.value || '30');
    const floors = parseInt(document.getElementById('calc-floors')?.value || '3', 10);
    const building_type = document.getElementById('calc-building-type')?.value || 'Residential';
    const has_b_khata = Boolean(document.getElementById('calc-b-khata')?.checked);

    const origHtml = btnRun.innerHTML;
    btnRun.disabled = true;
    btnRun.innerHTML = '<span>⏳ Calculating...</span>';

    let bylawData = null;
    let feeData = null;
    let isLive = true;

    try {
      [bylawData, feeData] = await Promise.all([
        apiFetch('/jurisdictions/check', {
          method: 'POST',
          body: JSON.stringify({ locality_id, plot_width, plot_length, road_width, building_type })
        }),
        apiFetch('/calculator/estimate', {
          method: 'POST',
          body: JSON.stringify({ locality_id, plot_width, plot_length, floors, has_b_khata })
        })
      ]);
    } catch {
      isLive = false;
      const plotArea = plot_width * plot_length;
      const builtup = plotArea * 0.75 * floors;
      const scrutiny = Math.round(builtup * 3.5 + 2500);
      const cess = Math.round(builtup * 1.8);
      const betterment = has_b_khata ? Math.round(plotArea * 250) : 0;
      const cad = Math.round(Math.max(18000, builtup * 8.5));
      const liaison = Math.round(Math.max(25000, builtup * 10));
      bylawData = {
        authority: localityLabel,
        nambike_nakshe_eligible: plotArea <= 4000 && building_type === 'Residential',
        far_allowed: road_width >= 40 ? '2.25' : '1.75',
        summary: 'Estimated using standard Bengaluru municipal norms (offline fallback).'
      };
      feeData = {
        plot_area_sqft: plotArea,
        builtup_area_sqft: builtup,
        breakdown: {
          municipal_scrutiny_fee: scrutiny,
          statutory_cess_rwh: cess,
          betterment_levy: betterment,
          autodcr_drafting_fee: cad,
          architect_liaisoning_fee: liaison
        },
        total_estimated: scrutiny + cess + betterment + cad + liaison,
        turnaround_estimate: '14-21 Business Days (Sakala SLA)'
      };
    } finally {
      btnRun.disabled = false;
      btnRun.innerHTML = origHtml;
    }

    const b = feeData.breakdown || {};
    const authority = bylawData.primary_authority || bylawData.authority || localityLabel;
    const nambike = bylawData.nambike_nakshe_eligible ?? bylawData.nambike_nakshe_active;

    resultsBox.innerHTML = `
      <div class="estimator-results-grid">
        <div class="estimator-panel">
          <h4>🏛️ Bylaw &amp; Authority Assessment ${isLive ? '' : '(Offline Estimate)'}</h4>
          <div class="estimator-kv"><span>Authority</span><strong>${escapeHtml(authority)}</strong></div>
          <div class="estimator-kv"><span>Plot Area</span><strong>${escapeHtml(feeData.plot_area_sqft)} sq.ft</strong></div>
          <div class="estimator-kv"><span>Est. Built-up (${floors} Floors)</span><strong>${escapeHtml(Math.round(feeData.builtup_area_sqft))} sq.ft</strong></div>
          <div class="estimator-kv"><span>Nambike Nakshe</span><strong>${nambike ? '✅ Eligible' : 'Standard BPAS'}</strong></div>
          ${bylawData.far_allowed ? `<div class="estimator-kv"><span>Permissible FAR</span><strong>${escapeHtml(bylawData.far_allowed)}</strong></div>` : ''}
          ${bylawData.turnaround_estimate || feeData.turnaround_estimate ? `<div class="estimator-kv"><span>Turnaround</span><strong>${escapeHtml(feeData.turnaround_estimate)}</strong></div>` : ''}
        </div>
        <div class="estimator-panel">
          <h4>💰 Estimated Sanction &amp; Drafting Fees</h4>
          <div class="estimator-kv"><span>Municipal Scrutiny Fee</span><strong>${formatINR(b.municipal_scrutiny_fee)}</strong></div>
          <div class="estimator-kv"><span>Statutory Cess &amp; RWH</span><strong>${formatINR(b.statutory_cess_rwh)}</strong></div>
          <div class="estimator-kv"><span>Betterment Levy</span><strong>${formatINR(b.betterment_levy)}</strong></div>
          <div class="estimator-kv"><span>AutoDCR / PreDCR CAD</span><strong>${formatINR(b.autodcr_drafting_fee)}</strong></div>
          <div class="estimator-kv"><span>Architect Liaisoning</span><strong>${formatINR(b.architect_liaisoning_fee)}</strong></div>
          <div class="estimator-kv estimator-total"><span>Total Estimated</span><span>${formatINR(feeData.total_estimated)}</span></div>
        </div>
      </div>
      <div style="margin-top: 1rem; display: flex; justify-content: flex-end;">
        <button type="button" id="btn-prefill-from-calc" class="btn-tile-enquire">
          <span>Enquire With This Estimate →</span>
        </button>
      </div>
    `;
    resultsBox.style.display = 'block';

    const prefillBtn = document.getElementById('btn-prefill-from-calc');
    if (prefillBtn) {
      prefillBtn.addEventListener('click', () => {
        if (window.switchTab) window.switchTab('enquiry');
        const areaEl = document.getElementById('enquiry-area');
        const plotEl = document.getElementById('enquiry-plot');
        const notesEl = document.getElementById('enquiry-notes');
        if (areaEl) areaEl.value = localityLabel;
        if (plotEl) plotEl.value = `${plot_width}x${plot_length} ft (${floors} floors, ${road_width} ft road)`;
        if (notesEl) {
          notesEl.value = `Estimator Summary: ${building_type}, Authority: ${authority}, Total Est: ${formatINR(feeData.total_estimated)}${has_b_khata ? ' (incl. B-Khata betterment)' : ''}.`;
        }
        showToast('Estimate details copied to Enquiry Form!');
      });
    }
  });
}

/**
 * 7. CLIENT PORTAL (Register, Login, Project Setup + Sketch Upload)
 */
function initClientPortal() {
  const authView = document.getElementById('portal-auth-view');
  const dashView = document.getElementById('portal-dashboard-view');
  if (!authView || !dashView) return;

  const tabReg = document.getElementById('tab-auth-register');
  const tabLogin = document.getElementById('tab-auth-login');
  const regForm = document.getElementById('portal-register-form');
  const loginForm = document.getElementById('portal-login-form');
  const authMsg = document.getElementById('portal-auth-msg');
  const userNameEl = document.getElementById('portal-user-name');
  const userEmailEl = document.getElementById('portal-user-email');
  const btnLogout = document.getElementById('btn-portal-logout');
  const projectForm = document.getElementById('client-project-form');
  const projectMsg = document.getElementById('portal-project-msg');
  const projectsList = document.getElementById('client-projects-list');
  const btnRefresh = document.getElementById('btn-refresh-projects');

  function showBanner(el, ok, text) {
    if (!el) return;
    el.className = `api-result-banner ${ok ? 'success' : 'error'}`;
    el.textContent = text;
    el.style.display = 'block';
  }

  function setLoggedIn(user) {
    if (user) {
      authView.style.display = 'none';
      dashView.style.display = 'block';
      if (userNameEl) userNameEl.textContent = `Welcome, ${user.name}`;
      if (userEmailEl) {
        userEmailEl.textContent = user.phone ? `(Mobile: ${user.phone})` : `(${user.email})`;
      }
      loadMyProjects();
    } else {
      authView.style.display = 'block';
      dashView.style.display = 'none';
    }
  }

  async function loadMyProjects() {
    if (!projectsList) return;
    projectsList.innerHTML = '<p style="color: var(--text-muted); margin: 0;">Loading your projects...</p>';
    try {
      const res = await apiFetch('/client/projects');
      const items = res.projects || [];
      if (items.length === 0) {
        projectsList.innerHTML = '<p style="color: var(--text-muted); margin: 0;">No projects submitted yet. Use the form above to start your first project!</p>';
        return;
      }
      projectsList.innerHTML = items.map(p => {
        const docs = (p.documents || []).map(d =>
          `<a class="portal-doc-link" href="/api/client/documents/${d.id}/download" target="_blank">📎 ${escapeHtml(d.title)} (${escapeHtml(d.file_size_display || '')})</a>`
        ).join('');
        return `
          <div class="portal-project-item">
            <div class="portal-project-top">
              <div>
                <strong>${escapeHtml(p.title)}</strong>
                <div style="font-size: 0.82rem; color: var(--text-muted);">Ref: <code>${escapeHtml(p.reference_no)}</code> &bull; ${escapeHtml(p.plot_location)} &bull; ${escapeHtml(p.authority)}</div>
              </div>
              <span class="portal-stage-badge">${escapeHtml(p.current_stage)}</span>
            </div>
            <div style="font-size: 0.875rem; color: var(--text-dark);">${escapeHtml(p.remarks || '')}</div>
            ${docs ? `<div>${docs}</div>` : ''}
          </div>
        `;
      }).join('');
    } catch {
      projectsList.innerHTML = '<p style="color: var(--primary-red); margin: 0;">Could not load projects right now.</p>';
    }
  }

  // Toggle Register / Login tabs
  tabReg?.addEventListener('click', () => {
    tabReg.classList.add('active');
    tabLogin?.classList.remove('active');
    if (regForm) regForm.style.display = 'block';
    if (loginForm) loginForm.style.display = 'none';
    if (authMsg) authMsg.style.display = 'none';
  });

  tabLogin?.addEventListener('click', () => {
    tabLogin.classList.add('active');
    tabReg?.classList.remove('active');
    if (loginForm) loginForm.style.display = 'block';
    if (regForm) regForm.style.display = 'none';
    if (authMsg) authMsg.style.display = 'none';
  });

  // Check existing session on load
  apiFetch('/auth/me')
    .then(res => setLoggedIn(res.authenticated ? res.user : null))
    .catch(() => setLoggedIn(null));

  // Passwordless Quick Start (Name + Mobile)
  regForm?.addEventListener('submit', async () => {
    const name = document.getElementById('reg-name')?.value.trim();
    const phone = document.getElementById('reg-phone')?.value.trim();
    const btn = document.getElementById('btn-register-submit');
    if (!name || !phone || phone.replace(/\D/g, '').length < 10) {
      showBanner(authMsg, false, 'Please enter your Full Name and a valid 10-digit Mobile Number.');
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const res = await apiFetch('/auth/client-start', {
        method: 'POST',
        body: JSON.stringify({ name, phone })
      });
      showToast('✅ Welcome! You can now submit your project.');
      setLoggedIn(res.user);
    } catch (err) {
      showBanner(authMsg, false, err.message || 'Could not start session.');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Returning Client Login (Mobile + File/GBA Number)
  loginForm?.addEventListener('submit', async () => {
    const phone = document.getElementById('login-phone')?.value.trim();
    const file_no = document.getElementById('login-file-no')?.value.trim();
    const btn = document.getElementById('btn-login-submit');
    if (!phone || phone.replace(/\D/g, '').length < 10 || !file_no) {
      showBanner(authMsg, false, 'Please enter your 10-digit Mobile Number and File / GBA Number.');
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const res = await apiFetch('/auth/client-login', {
        method: 'POST',
        body: JSON.stringify({ phone, file_no })
      });
      showToast('✅ Signed in!');
      setLoggedIn(res.user);
    } catch (err) {
      showBanner(authMsg, false, err.message || 'Mobile or File / GBA Number did not match.');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // Logout
  btnLogout?.addEventListener('click', async () => {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setLoggedIn(null);
    showToast('Logged out.');
  });

  // Refresh projects
  btnRefresh?.addEventListener('click', loadMyProjects);

  // Submit new project + sketch (multipart/form-data)
  projectForm?.addEventListener('submit', async () => {
    const btn = document.getElementById('btn-submit-project');
    const fd = new FormData();
    fd.append('project_type', document.getElementById('proj-type')?.value || 'Fresh New Building Sanction');
    fd.append('plot_location', document.getElementById('proj-location')?.value.trim() || '');
    fd.append('authority', document.getElementById('proj-authority')?.value || 'BBMP / GBA');
    fd.append('khata_type', document.getElementById('proj-khata')?.value || 'A-Khata');
    fd.append('plot_width', document.getElementById('proj-width')?.value || '30');
    fd.append('plot_length', document.getElementById('proj-length')?.value || '40');
    fd.append('road_width', document.getElementById('proj-road')?.value || '30');
    fd.append('floors', document.getElementById('proj-floors')?.value || '3');
    fd.append('survey_no', document.getElementById('proj-survey')?.value.trim() || '');
    fd.append('description', document.getElementById('proj-description')?.value.trim() || '');

    const sketchInput = document.getElementById('proj-sketch');
    if (sketchInput && sketchInput.files && sketchInput.files[0]) {
      fd.append('sketch', sketchInput.files[0]);
    }

    if (btn) btn.disabled = true;
    try {
      const resp = await fetch(`${API_BASE}/client/projects`, { method: 'POST', body: fd });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);
      const ref = data.project?.reference_no || '';
      showBanner(projectMsg, true, `✅ ${data.message} — Save your File Number (${ref}) to log back in anytime with your Mobile Number.`);
      showToast(`✅ Project submitted! File No: ${ref}`);
      projectForm.reset();
      loadMyProjects();
    } catch (err) {
      showBanner(projectMsg, false, err.message || 'Could not submit project.');
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}
