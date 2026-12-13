(function initTreeDetail() {
  const params = new URLSearchParams(window.location.search);
  const treeId = params.get('id');

  const titleEl = document.getElementById('tree-title');
  const subtitleEl = document.getElementById('tree-subtitle');
  const updateLinkEl = document.getElementById('link-update-tree');
  const alertsEl = document.getElementById('tree-alerts');
  const contentEl = document.getElementById('tree-profile-content');

  function escapeText(str) {
    if (window.TreeProofAPI && typeof TreeProofAPI.escapeHtml === 'function') {
      return TreeProofAPI.escapeHtml(str);
    }
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeStatus(rawStatus) {
    const cleaned = String(rawStatus || 'Alive')
      .replace(/[_-]+/g, ' ')
      .trim()
      .toLowerCase();

    if (
      !cleaned ||
      cleaned === 'alive' ||
      cleaned === 'reported alive' ||
      cleaned === 'awaiting verification'
    ) {
      return 'Alive';
    }
    if (cleaned === 'dead' || cleaned === 'reported dead') return 'Dead';
    if (cleaned === 'needs attention') return 'Needs Attention';
    return String(rawStatus).replace(/[_-]+/g, ' ').trim();
  }

  function getStatusBadge(status, isOverdue) {
    let cls = 'badge-alive';
    if (status === 'Dead') cls = 'badge-dead';
    else if (status === 'Needs Attention') cls = 'badge-attention';

    const overdueHtml = isOverdue
      ? ' <span class="badge badge-overdue">Overdue</span>'
      : '';

    return `<span class="badge ${cls}">${escapeText(status)}</span>${overdueHtml}`;
  }

  function getOrganizationLabel(tree) {
    return (
      tree.organisationName ||
      tree.organizationName ||
      tree.organisation ||
      tree.organization ||
      (typeof tree.organisation === 'object' ? tree.organisation?.name : '') ||
      (typeof tree.organization === 'object' ? tree.organization?.name : '') ||
      tree.orgName ||
      tree.org ||
      '--'
    );
  }

  function showAlert(type, message) {
    if (!alertsEl) return;
    alertsEl.innerHTML = `<div class="alert alert-${type}">${escapeText(message)}</div>`;
  }

  function renderTimelineHtml(timeline) {
    const items = Array.isArray(timeline) ? timeline : [];
    if (!items.length) {
      return '<p class="hint" style="margin:0.5rem 0 0;">No observation updates recorded yet.</p>';
    }

    const sorted = [...items].sort((a, b) =>
      String(b.observationDate || '').localeCompare(String(a.observationDate || ''))
    );

    return sorted
      .map((item) => {
        const condLabel = normalizeStatus(item.reportedCondition || 'Alive');
        const dateStr = item.observationDate || '--';
        const notesStr = item.notes || '';
        const byStr = item.submittedBy || '';
        const evidenceStr = item.evidenceType
          ? String(item.evidenceType).replace(/[_-]+/g, ' ')
          : '';

        return `
          <div style="padding:0.75rem 0;border-bottom:1px solid #e5e7eb;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem;">
              <strong>${escapeText(dateStr)}</strong>
              ${getStatusBadge(condLabel, false)}
              ${byStr ? `<span class="hint">by ${escapeText(byStr)}</span>` : ''}
              ${evidenceStr ? `<span class="hint">· ${escapeText(evidenceStr)}</span>` : ''}
            </div>
            ${notesStr ? `<p style="margin:0.35rem 0 0;">${escapeText(notesStr)}</p>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function renderTreeProfile(tree) {
    const id = tree.treeId || tree.id || treeId || '--';
    const org = getOrganizationLabel(tree);
    const species = tree.species || '--';
    const location = tree.locationText || tree.location || '--';
    const plantedDate = tree.plantedDate || tree.plantationDate || '--';
    const status = normalizeStatus(
      tree.currentCondition || tree.condition || tree.status || 'Alive'
    );
    const caretakerName =
      typeof tree.caretaker === 'object' ? tree.caretaker?.name : tree.caretakerName;
    const caretakerContact =
      typeof tree.caretaker === 'object' ? tree.caretaker?.contact : tree.caretakerContact;
    const nextCheck = tree.nextVerificationDate || '--';

    if (updateLinkEl && id && id !== '--') {
      updateLinkEl.href = `update.html?id=${encodeURIComponent(id)}`;
    }

    if (titleEl) {
      titleEl.textContent = `${id} — ${species}`;
    }
    if (subtitleEl) {
      subtitleEl.textContent = `${org} · ${location}`;
    }

    if (contentEl) {
      contentEl.innerHTML = `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
            <h2 style="margin:0;">Tree Overview</h2>
            <div>${getStatusBadge(status, Boolean(tree.isOverdue))}</div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0.75rem;margin-top:1rem;">
            <div><span class="hint">Tree ID</span><div><strong>${escapeText(id)}</strong></div></div>
            <div><span class="hint">Species</span><div>${escapeText(species)}</div></div>
            <div><span class="hint">Organisation</span><div>${escapeText(org)}</div></div>
            <div><span class="hint">Location</span><div>${escapeText(location)}</div></div>
            <div><span class="hint">Planted Date</span><div>${escapeText(plantedDate)}</div></div>
            <div><span class="hint">Next Verification</span><div>${escapeText(nextCheck)}</div></div>
            <div><span class="hint">Caretaker</span><div>${escapeText(caretakerName || '--')}</div></div>
            <div><span class="hint">Contact</span><div>${escapeText(caretakerContact || '--')}</div></div>
          </div>
        </div>

        <div class="card" style="margin-top:1rem;">
          <h2 style="margin-top:0;">Observation &amp; Survival History</h2>
          ${renderTimelineHtml(tree.timeline)}
        </div>
      `;
    }
  }

  async function loadTree() {
    if (!treeId) {
      if (updateLinkEl) updateLinkEl.href = 'update.html';
      showAlert('error', 'No tree ID provided in the URL.');
      if (contentEl) {
        contentEl.innerHTML =
          '<div class="card"><p class="hint">Select a tree from the <a href="dashboard.html">Dashboard</a> to view its profile.</p></div>';
      }
      return;
    }

    if (updateLinkEl) {
      updateLinkEl.href = `update.html?id=${encodeURIComponent(treeId)}`;
    }

    try {
      let data;
      if (window.TreeProofAPI && typeof TreeProofAPI.getTree === 'function') {
        data = await TreeProofAPI.getTree(treeId);
      } else if (window.TreeProofAPI && typeof TreeProofAPI.getTreeById === 'function') {
        data = await TreeProofAPI.getTreeById(treeId);
      } else {
        const res = await fetch(`/api/trees/${encodeURIComponent(treeId)}`);
        data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Failed to load tree (${res.status})`);
        }
      }

      const tree = data.tree || data;
      renderTreeProfile(tree);
    } catch (err) {
      showAlert('error', err.message || 'Unable to load tree record.');
      if (contentEl) {
        contentEl.innerHTML =
          '<div class="card"><p class="hint">Could not display tree profile.</p></div>';
      }
    }
  }

  loadTree();
})();