/**
 * Sri Sai Enterprises (ಶ್ರೀ ಸಾಯಿ ಎಂಟರ್ ಪ್ರೈಸಸ್) - Version 2.04
 * Clean, lightweight, interactable JavaScript logic
 */

document.addEventListener('DOMContentLoaded', () => {
  initTabs();
  initSearchAndFilter();
  initEnquiryForm();
  initDynamicBackend();
  initSanctionEstimator();
  initAiAssistant();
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
 * 7. USER-ENABLED OLLAMA AI ASSISTANT & PLOT AUTO-FILL
 */
function initAiAssistant() {
  const statusPill = document.getElementById('ai-status-pill');
  const chatForm = document.getElementById('ai-chat-form');
  const chatInput = document.getElementById('ai-chat-input');
  const chatMessages = document.getElementById('ai-chat-messages');
  const btnSend = document.getElementById('btn-ai-send');
  const chips = document.querySelectorAll('.ai-chip');
  const autofillInput = document.getElementById('ai-plot-text');
  const btnAutofill = document.getElementById('btn-ai-autofill');

  const history = [];

  if (statusPill) {
    apiFetch('/assistant/status')
      .then(res => {
        if (res.online) {
          statusPill.textContent = `● AI Online (${res.model})`;
          statusPill.classList.add('online');
        } else {
          statusPill.textContent = 'AI Standby';
        }
      })
      .catch(() => {
        statusPill.textContent = 'Standalone Mode';
      });
  }

  function appendMsg(role, text) {
    if (!chatMessages) return;
    const div = document.createElement('div');
    div.className = `ai-msg ${role}`;
    div.innerHTML = role === 'assistant'
      ? `<strong>Sri Sai AI:</strong> ${escapeHtml(text)}`
      : escapeHtml(text);
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function sendQuestion(question) {
    const q = question.trim();
    if (!q || !btnSend) return;

    appendMsg('user', q);
    if (chatInput) chatInput.value = '';
    const orig = btnSend.innerHTML;
    btnSend.disabled = true;
    btnSend.innerHTML = '<span>Thinking...</span>';

    try {
      const res = await apiFetch('/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: q, history, mode: 'qa' })
      });
      const reply = res.reply || 'Please call 94480 54185 for assistance.';
      appendMsg('assistant', reply);
      history.push({ role: 'user', content: q }, { role: 'assistant', content: reply });
    } catch (err) {
      appendMsg('assistant', 'AI service is currently unavailable. Please call 94480 54185 or use the Enquiry form.');
    } finally {
      btnSend.disabled = false;
      btnSend.innerHTML = orig;
    }
  }

  if (chatForm && chatInput) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      sendQuestion(chatInput.value);
    });
  }

  chips.forEach(chip => {
    chip.addEventListener('click', () => {
      const q = chip.getAttribute('data-q') || chip.textContent;
      sendQuestion(q);
    });
  });

  if (btnAutofill && autofillInput) {
    btnAutofill.addEventListener('click', async () => {
      const text = autofillInput.value.trim();
      if (!text) {
        showToast('Describe your plot first (e.g. 30x40 in Whitefield, G+2).');
        autofillInput.focus();
        return;
      }

      const orig = btnAutofill.innerHTML;
      btnAutofill.disabled = true;
      btnAutofill.innerHTML = '<span>⏳ Parsing...</span>';

      try {
        const res = await apiFetch('/assistant', {
          method: 'POST',
          body: JSON.stringify({ message: text, mode: 'extract' })
        });
        const p = res.extracted || {};
        if (p.locality_id && document.getElementById('calc-locality')) {
          document.getElementById('calc-locality').value = p.locality_id;
        }
        if (p.plot_width && document.getElementById('calc-width')) {
          document.getElementById('calc-width').value = p.plot_width;
        }
        if (p.plot_length && document.getElementById('calc-length')) {
          document.getElementById('calc-length').value = p.plot_length;
        }
        if (p.road_width && document.getElementById('calc-road')) {
          document.getElementById('calc-road').value = p.road_width;
        }
        if (p.floors && document.getElementById('calc-floors')) {
          document.getElementById('calc-floors').value = String(Math.min(5, Math.max(1, parseInt(p.floors, 10) || 3)));
        }
        if (p.building_type && document.getElementById('calc-building-type')) {
          document.getElementById('calc-building-type').value = p.building_type;
        }
        if (typeof p.has_b_khata === 'boolean' && document.getElementById('calc-b-khata')) {
          document.getElementById('calc-b-khata').checked = p.has_b_khata;
        }
        showToast('✨ Plot details filled! Running estimator...');
        document.getElementById('btn-run-estimator')?.click();
      } catch {
        showToast('Could not auto-fill from text — please adjust the fields manually.');
      } finally {
        btnAutofill.disabled = false;
        btnAutofill.innerHTML = orig;
      }
    });
  }
}
