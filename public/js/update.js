(function initUpdatePage() {
  const params = new URLSearchParams(window.location.search);
  const preselectedId = params.get('id');

  const form = document.getElementById('update-tree-form');
  const treeSelect = document.getElementById('treeIdSelect');
  const treeHint = document.getElementById('selected-tree-hint');
  const dateInput = document.getElementById('observationDate');
  const conditionSelect = document.getElementById('reportedCondition');
  const nextCheckGroup = document.getElementById('next-check-group');
  const feedbackEl = document.getElementById('update-feedback');
  const submitBtn = document.getElementById('btn-submit-update');

  let treesCache = [];

  if (dateInput && !dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }

  function updateSelectionHint() {
    const selected = treesCache.find((t) => t.treeId === treeSelect.value);
    if (!selected) {
      treeHint.textContent = 'Choose a tree to record a new observation.';
      return;
    }

    if (selected.status === 'reported_dead') {
      treeHint.innerHTML = `<span style="color: var(--danger-ink);"><strong>${TreeProofAPI.escapeHtml(selected.treeId)}</strong> is permanently marked Dead. <a href="tree.html?id=${encodeURIComponent(selected.treeId)}">Register a replacement on its profile</a> instead.</span>`;
      submitBtn.disabled = true;
    } else {
      const overdueNote = selected.isOverdue ? ` · Overdue by ${selected.daysOverdue}d` : '';
      treeHint.textContent = `${selected.species} · ${selected.location} (${TreeProofAPI.formatStatusLabel(selected.status)}${overdueNote})`;
      submitBtn.disabled = false;
    }
  }

  conditionSelect.addEventListener('change', () => {
    nextCheckGroup.style.opacity = conditionSelect.value === 'dead' ? '0.5' : '1';
  });

  treeSelect.addEventListener('change', updateSelectionHint);

  async function loadTreesDropdown() {
    try {
      const { trees } = await TreeProofAPI.getTrees();
      treesCache = trees || [];

      if (!treesCache.length) {
        treeSelect.innerHTML = `<option value="">No trees registered yet</option>`;
        submitBtn.disabled = true;
        return;
      }

      treeSelect.innerHTML = `<option value="">-- Select a Tree ID --</option>`;
      for (const tree of treesCache) {
        const opt = document.createElement('option');
        opt.value = tree.treeId;
        const deadSuffix = tree.status === 'reported_dead' ? ' [DEAD - LOCKED]' : '';
        opt.textContent = `${tree.treeId} — ${tree.species} (${tree.location})${deadSuffix}`;
        treeSelect.appendChild(opt);
      }

      if (preselectedId) {
        treeSelect.value = preselectedId;
      }
      updateSelectionHint();
    } catch (err) {
      feedbackEl.innerHTML = `<div class="alert alert-error">Failed to load trees: ${TreeProofAPI.escapeHtml(err.message)}</div>`;
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedbackEl.innerHTML = '';

    const treeId = treeSelect.value;
    if (!treeId) {
      feedbackEl.innerHTML = `<div class="alert alert-error">Please select a Tree ID.</div>`;
      return;
    }

    if (!form.notes.value.trim()) {
      feedbackEl.innerHTML = `<div class="alert alert-error">Please enter observation notes.</div>`;
      return;
    }

    const payload = {
      observationDate: form.observationDate.value,
      reportedCondition: form.reportedCondition.value,
      evidenceType: form.evidenceType.value,
      submittedBy: form.submittedBy.value,
      nextVerificationDate:
        form.reportedCondition.value === 'dead'
          ? undefined
          : form.nextVerificationDate.value || undefined,
      notes: form.notes.value
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving Observation...';

    try {
      const res = await TreeProofAPI.submitUpdate(treeId, payload);
      const updated = res.tree;

      const deadActionHtml =
        updated.status === 'reported_dead'
          ? `<a class="btn btn-earth btn-sm" href="tree.html?id=${encodeURIComponent(updated.treeId)}">Register Replacement Tree</a>`
          : '';

      feedbackEl.innerHTML = `
        <div class="alert alert-success">
          <strong>${TreeProofAPI.escapeHtml(res.message)}</strong><br />
          Updated Status: ${TreeProofAPI.renderStatusBadge(updated.status)} ·
          Total Timeline Entries: <strong>${updated.timeline.length}</strong>
          <div style="margin-top: 0.65rem; display: flex; flex-wrap: wrap; gap: 0.5rem;">
            <a class="btn btn-primary btn-sm" href="tree.html?id=${encodeURIComponent(updated.treeId)}">View Complete Timeline</a>
            ${deadActionHtml}
            <a class="btn btn-secondary btn-sm" href="dashboard.html">Back to Dashboard</a>
          </div>
        </div>
      `;

      form.notes.value = '';
      await loadTreesDropdown();
      treeSelect.value = treeId;
      updateSelectionHint();
    } catch (err) {
      feedbackEl.innerHTML = `<div class="alert alert-error">${TreeProofAPI.escapeHtml(err.message)}</div>`;
      submitBtn.disabled = false;
    } finally {
      submitBtn.textContent = 'Record Observation';
    }
  });

  loadTreesDropdown();
})();