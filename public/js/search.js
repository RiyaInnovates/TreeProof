(function initPublicSearch() {
  const form = document.getElementById('public-search-form');
  const input = document.getElementById('public-tree-id');
  const resultEl = document.getElementById('public-search-result');
  const searchBtn = document.getElementById('btn-public-search');

  async function lookupTree(rawId) {
    const cleaned = String(rawId || '').trim().toUpperCase();
    input.value = cleaned;

    if (!cleaned) return;

    searchBtn.disabled = true;
    searchBtn.textContent = 'Searching...';
    resultEl.innerHTML = `<div class="card"><p class="hint">Fetching public record for ${TreeProofAPI.escapeHtml(cleaned)}...</p></div>`;

    try {
      const { tree } = await TreeProofAPI.getTreeById(cleaned, { publicOnly: true });

      const overdueBanner = tree.isOverdue
        ? `<div class="alert alert-warn"><strong>Verification Overdue (${tree.daysOverdue} days):</strong> Scheduled check was due on ${TreeProofAPI.escapeHtml(tree.nextVerificationDate)}.</div>`
        : '';

      const sortedTimeline = [...tree.timeline].sort((a, b) =>
        a.observationDate.localeCompare(b.observationDate)
      );

      const timelineHtml = sortedTimeline
        .map(
          (entry) => `
          <div class="timeline-item">
            <div class="timeline-meta">
              <strong>${TreeProofAPI.escapeHtml(entry.observationDate)}</strong>
              ${TreeProofAPI.renderStatusBadge(entry.reportedCondition)}
              ${TreeProofAPI.renderEvidenceBadge(entry.evidenceType)}
            </div>
            <div>${TreeProofAPI.escapeHtml(entry.notes || 'No notes provided.')}</div>
          </div>
        `
        )
        .join('');

      resultEl.innerHTML = `
        ${overdueBanner}
        <div class="card" style="margin-bottom: 1.25rem;">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; margin-bottom: 1rem;">
            <div>
              <h2 style="margin: 0;">${TreeProofAPI.escapeHtml(tree.treeId)} · ${TreeProofAPI.escapeHtml(tree.species)}</h2>
              <div class="hint">${TreeProofAPI.escapeHtml(tree.location)} · ${TreeProofAPI.escapeHtml(tree.organisation)}</div>
            </div>
            <div>${TreeProofAPI.renderStatusBadge(tree.status)}</div>
          </div>

          <div class="grid-2">
            <div>
              <p style="margin: 0.3rem 0;"><strong>Plantation Date:</strong> ${TreeProofAPI.escapeHtml(tree.plantationDate)}</p>
              <p style="margin: 0.3rem 0;"><strong>Caretaker:</strong> ${TreeProofAPI.escapeHtml(tree.caretaker.name)} <span class="hint">(Contact hidden on public view)</span></p>
              <p style="margin: 0.3rem 0;"><strong>Next Verification:</strong> ${tree.nextVerificationDate ? TreeProofAPI.escapeHtml(tree.nextVerificationDate) : 'Closed (Dead)'}</p>
            </div>
            <div>
              <p style="margin: 0.3rem 0;"><strong>Replaces Tree:</strong> ${
                tree.replacesTreeId
                  ? `<a href="#" class="inline-lookup" data-id="${TreeProofAPI.escapeHtml(tree.replacesTreeId)}">${TreeProofAPI.escapeHtml(tree.replacesTreeId)}</a>`
                  : 'None'
              }</p>
              <p style="margin: 0.3rem 0;"><strong>Replaced By:</strong> ${
                tree.replacedByTreeId
                  ? `<a href="#" class="inline-lookup" data-id="${TreeProofAPI.escapeHtml(tree.replacedByTreeId)}">${TreeProofAPI.escapeHtml(tree.replacedByTreeId)}</a>`
                  : 'None'
              }</p>
              <p style="margin: 0.3rem 0;"><a href="tree.html?id=${encodeURIComponent(tree.treeId)}">Open Full Internal Profile →</a></p>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 style="margin-top: 0;">Public Observation Timeline (${sortedTimeline.length})</h3>
          <div class="timeline">${timelineHtml}</div>
        </div>
      `;

      resultEl.querySelectorAll('.inline-lookup').forEach((link) => {
        link.addEventListener('click', (ev) => {
          ev.preventDefault();
          lookupTree(link.dataset.id);
        });
      });
    } catch (err) {
      resultEl.innerHTML = `<div class="alert alert-error">${TreeProofAPI.escapeHtml(err.message)}</div>`;
    } finally {
      searchBtn.disabled = false;
      searchBtn.textContent = 'Search Record';
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    lookupTree(input.value);
  });

  document.querySelectorAll('.sample-id-btn').forEach((btn) => {
    btn.addEventListener('click', () => lookupTree(btn.dataset.id));
  });

  const initialId = new URLSearchParams(window.location.search).get('id');
  if (initialId) {
    lookupTree(initialId);
  }
})();