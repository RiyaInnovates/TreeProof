(function initDashboard() {
  const statusEl = document.getElementById('dashboard-status');
  const tbodyEl = document.getElementById('dashboard-trees-body');
  const filterStatusEl = document.getElementById('filter-status');
  const filterSearchEl = document.getElementById('filter-search');

  let allTrees = [];
  let displayRows = [];

  function extractTreesList(source) {
    if (!source) return [];
    if (Array.isArray(source)) return source;
    if (Array.isArray(source.trees)) return source.trees;
    if (Array.isArray(source.items)) return source.items;
    if (Array.isArray(source.records)) return source.records;
    if (source.data && Array.isArray(source.data.trees)) return source.data.trees;
    if (source.data && Array.isArray(source.data.items)) return source.data.items;
    return [];
  }

  async function fetchTreesFallback() {
    if (window.TreeProofAPI && typeof TreeProofAPI.getTrees === 'function') {
      const res = await TreeProofAPI.getTrees();
      return extractTreesList(res);
    }
    const resp = await fetch('/api/trees');
    if (!resp.ok) return [];
    const json = await resp.json().catch(() => ({}));
    return extractTreesList(json);
  }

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

  function getTreeId(tree) {
    return String(tree.treeId || tree.id || '').trim();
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

  function groupTreesIntoRows(trees) {
    const rows = [];

    for (const tree of trees) {
      const org = getOrganizationLabel(tree);
      const id = getTreeId(tree);
      const species = tree.species || '--';
      const location = tree.locationText || tree.location || '--';
      const plantedDate = tree.plantedDate || tree.plantationDate || '--';
      const status = normalizeStatus(tree.currentCondition || tree.condition || tree.status || 'Alive');
      const isOverdue = Boolean(tree.isOverdue);

      const batchKey = [org, species, location, plantedDate, status].join('||').toLowerCase();
      const prevRow = rows[rows.length - 1];

      if (prevRow && prevRow.batchKey === batchKey) {
        prevRow.trees.push(tree);
        if (id) prevRow.ids.push(id);
        prevRow.isOverdue = prevRow.isOverdue || isOverdue;
      } else {
        rows.push({
          rowId: `row-${rows.length}`,
          batchKey,
          org,
          species,
          location,
          plantedDate,
          status,
          isOverdue,
          trees: [tree],
          ids: id ? [id] : []
        });
      }
    }

    return rows.map((row) => {
      const count = row.trees.length;
      let idDisplay = '--';
      if (count === 1) {
        idDisplay = row.ids[0] || '--';
      } else if (row.ids.length >= 2) {
        idDisplay = `${row.ids[0]} – ${row.ids[row.ids.length - 1]} (${count})`;
      } else {
        idDisplay = `${count} trees`;
      }

      return { ...row, idDisplay };
    });
  }

  function ensureBatchModal() {
    let modal = document.getElementById('batch-ids-modal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'batch-ids-modal';
    modal.style.cssText = [
      'display:none',
      'position:fixed',
      'inset:0',
      'background:rgba(0,0,0,0.45)',
      'z-index:999',
      'align-items:center',
      'justify-content:center',
      'padding:1rem'
    ].join(';');

    modal.innerHTML = `
      <div class="card" style="max-width:600px;width:100%;max-height:80vh;overflow:auto;position:relative;margin:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:0.75rem;">
          <h3 id="batch-modal-title" style="margin:0;">Tree IDs</h3>
          <button type="button" id="batch-modal-close" class="btn btn-secondary btn-sm">Close</button>
        </div>
        <p id="batch-modal-meta" class="hint" style="margin-top:0;"></p>
        <div id="batch-modal-list" style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-top:0.75rem;"></div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'batch-modal-close') {
        modal.style.display = 'none';
      }
    });

    return modal;
  }

  window.openBatchView = function openBatchView(rowId) {
    const row = displayRows.find((r) => r.rowId === rowId);
    if (!row) return;

    if (row.trees.length === 1 && row.ids[0]) {
      window.location.href = `tree.html?id=${encodeURIComponent(row.ids[0])}`;
      return;
    }

    const modal = ensureBatchModal();
    document.getElementById('batch-modal-title').textContent =
      `${row.species} — ${row.org} (${row.trees.length} trees)`;
    document.getElementById('batch-modal-meta').textContent =
      `Location: ${row.location} · Planted: ${row.plantedDate} · Status: ${row.status}`;

    const listEl = document.getElementById('batch-modal-list');
    if (row.ids.length) {
      listEl.innerHTML = row.ids
        .map(
          (id) =>
            `<a class="btn btn-secondary btn-sm" href="tree.html?id=${encodeURIComponent(id)}">${escapeText(id)}</a>`
        )
        .join('');
    } else {
      listEl.innerHTML = `<span class="hint">${row.trees.length} trees registered in this batch.</span>`;
    }

    modal.style.display = 'flex';
  };

  function renderTreesTable() {
    if (!tbodyEl) return;

    const statusFilter = filterStatusEl ? filterStatusEl.value : 'ALL';
    const query = filterSearchEl ? filterSearchEl.value.trim().toLowerCase() : '';

    const filtered = displayRows.filter((row) => {
      if (statusFilter === 'OVERDUE' && !row.isOverdue) return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'OVERDUE' && row.status !== statusFilter) return false;

      if (!query) return true;
      const haystack = [
        row.org,
        row.idDisplay,
        row.ids.join(' '),
        row.species,
        row.location,
        row.plantedDate
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });

    if (!filtered.length) {
      tbodyEl.innerHTML = '<tr><td colspan="7" class="hint">No trees match the current filter.</td></tr>';
      return;
    }

    tbodyEl.innerHTML = filtered
      .map(
        (row) => `
          <tr>
            <td>${escapeText(row.org)}</td>
            <td><strong>${escapeText(row.idDisplay)}</strong></td>
            <td>${escapeText(row.species)}</td>
            <td>${escapeText(row.location)}</td>
            <td>${escapeText(row.plantedDate)}</td>
            <td>${getStatusBadge(row.status, row.isOverdue)}</td>
            <td>
              <button type="button" class="btn btn-secondary btn-sm" onclick="openBatchView('${escapeText(row.rowId)}')">View</button>
            </td>
          </tr>
        `
      )
      .join('');
  }

  async function loadDashboard() {
    try {
      const data = await TreeProofAPI.getDashboard();
      const kpis = data.kpis || {};
      let trees = extractTreesList(data);

      if (!trees.length) {
        trees = await fetchTreesFallback();
      }

      allTrees = trees;
      displayRows = groupTreesIntoRows(allTrees);

      document.getElementById('kpi-total').textContent = kpis.totalTrees ?? allTrees.length;
      document.getElementById('kpi-alive').textContent = kpis.aliveCount ?? 0;
      document.getElementById('kpi-attention').textContent = kpis.needsAttentionCount ?? 0;
      document.getElementById('kpi-overdue').textContent = kpis.overdueCount ?? 0;
      document.getElementById('kpi-dead').textContent = kpis.deadCount ?? 0;
      document.getElementById('kpi-survival').textContent = `${kpis.survivalRate ?? 0}%`;

      renderTreesTable();
    } catch (err) {
      if (statusEl) {
        statusEl.innerHTML = `<div class="alert alert-error">Failed to load dashboard data: ${escapeText(err.message)}</div>`;
      }
      if (tbodyEl) {
        tbodyEl.innerHTML = '<tr><td colspan="7" class="hint">Unable to load tree records.</td></tr>';
      }
    }
  }

  if (filterStatusEl) filterStatusEl.addEventListener('change', renderTreesTable);
  if (filterSearchEl) filterSearchEl.addEventListener('input', renderTreesTable);

  loadDashboard();
})();