const TreeProofAPI = (() => {
  async function request(url, options = {}) {
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };

    const res = await fetch(url, config);
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }

    if (!res.ok) {
      const message = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }

    return data;
  }

  function getDashboard() {
    return request('/api/dashboard');
  }

  function getTrees(params = {}) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && String(val).trim() !== '' && val !== 'all') {
        searchParams.set(key, String(val).trim());
      }
    });
    const qs = searchParams.toString();
    return request(`/api/trees${qs ? `?${qs}` : ''}`);
  }

  function getTreeById(treeId, { publicOnly = false } = {}) {
    const qs = publicOnly ? '?public=true' : '';
    return request(`/api/trees/${encodeURIComponent(treeId)}${qs}`);
  }

  function registerTree(payload) {
    return request('/api/trees', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  function submitUpdate(treeId, payload) {
    return request(`/api/trees/${encodeURIComponent(treeId)}/updates`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  function registerReplacement(treeId, payload) {
    return request(`/api/trees/${encodeURIComponent(treeId)}/replace`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  function formatStatusLabel(status) {
    switch (status) {
      case 'reported_alive':
        return 'Reported Alive';
      case 'reported_dead':
        return 'Reported Dead';
      case 'needs_attention':
        return 'Needs Attention';
      case 'replacement_registered':
        return 'Replacement Registered';
      default:
        return 'Awaiting Verification';
    }
  }

  function renderStatusBadge(status) {
    const label = formatStatusLabel(status);
    let cls = 'badge-awaiting';
    if (status === 'reported_alive' || status === 'alive') cls = 'badge-alive';
    else if (status === 'reported_dead' || status === 'dead') cls = 'badge-dead';
    else if (status === 'needs_attention') cls = 'badge-attention';
    return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
  }

  function renderEvidenceBadge(evidenceType) {
    if (evidenceType === 'independently_verified') {
      return `<span class="badge badge-verified">Independently Verified</span>`;
    }
    return `<span class="badge badge-evidence">Self-Reported</span>`;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return {
    getDashboard,
    getTrees,
    getTreeById,
    registerTree,
    submitUpdate,
    registerReplacement,
    formatStatusLabel,
    renderStatusBadge,
    renderEvidenceBadge,
    escapeHtml
  };
})();