(function initRegister() {
  const form = document.getElementById('register-tree-form');
  const feedbackEl = document.getElementById('register-feedback');
  const submitBtn = document.getElementById('btn-submit-tree');
  const plantedDateInput = document.getElementById('plantedDate');

  if (plantedDateInput && !plantedDateInput.value) {
    plantedDateInput.value = new Date().toISOString().slice(0, 10);
  }

  function showAlert(type, html) {
    if (!feedbackEl) return;
    feedbackEl.innerHTML = `<div class="alert alert-${type}">${html}</div>`;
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

  async function postTreeDirect(payload) {
    const res = await fetch('/api/trees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || data.message || `Request failed (${res.status})`);
    }
    return data.tree || data;
  }

  async function submitSingleTree(payload) {
    if (window.TreeProofAPI) {
      const apiFn =
        typeof TreeProofAPI.createTree === 'function'
          ? TreeProofAPI.createTree.bind(TreeProofAPI)
          : typeof TreeProofAPI.registerTree === 'function'
          ? TreeProofAPI.registerTree.bind(TreeProofAPI)
          : typeof TreeProofAPI.addTree === 'function'
          ? TreeProofAPI.addTree.bind(TreeProofAPI)
          : null;

      if (apiFn) {
        try {
          return await apiFn(payload);
        } catch (err) {
          if (/organisation name is required/i.test(err.message)) {
            return await postTreeDirect(payload);
          }
          throw err;
        }
      }
    }

    return postTreeDirect(payload);
  }

  if (!form) return;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    feedbackEl.innerHTML = '';

    const plantationDate = form.plantedDate.value;
    const location = form.locationText.value.trim();
    const orgName = form.organisationName.value.trim();
    const caretakerName = form.caretakerName.value.trim();
    const caretakerContact = form.caretakerContact.value.trim() || undefined;
    const condition = form.condition && form.condition.value ? form.condition.value : 'Alive';
    const nextVerificationDate = form.nextVerificationDate.value || undefined;

    const rawQty = parseInt(form.quantity ? form.quantity.value : '1', 10);
    const quantity = Number.isFinite(rawQty) && rawQty > 0 ? Math.min(rawQty, 500) : 1;

    const payload = {
      species: form.species.value.trim(),
      plantationDate,
      plantedDate: plantationDate,
      location,
      locationText: location,
      caretakerName,
      organisationName: orgName,
      organizationName: orgName,
      orgName,
      organisation: orgName,
      organization: orgName,
      caretakerContact,
      condition,
      initialCondition: condition,
      status: condition,
      nextVerificationDate
    };

    if (!payload.species || !payload.plantationDate || !payload.location || !payload.caretakerName || !orgName) {
      showAlert('error', 'Please fill in Tree Species, Plantation Date, Location, Caretaker Name, and Organisation Name.');
      return;
    }

    submitBtn.disabled = true;
    const createdIds = [];

    try {
      for (let i = 0; i < quantity; i++) {
        submitBtn.textContent = quantity > 1 ? `Registering (${i + 1}/${quantity})...` : 'Registering...';
        const created = await submitSingleTree(payload);
        const record = created.tree || created;
        const treeId = record.treeId || record.id || 'New Tree';
        createdIds.push(treeId);
      }

      if (createdIds.length === 1) {
        const onlyId = createdIds[0];
        showAlert(
          'success',
          `Tree registered successfully with ID <strong>${escapeText(onlyId)}</strong>. ` +
          `<a href="tree.html?id=${encodeURIComponent(onlyId)}">Open Tree Record →</a>`
        );
      } else {
        const firstId = createdIds[0];
        const lastId = createdIds[createdIds.length - 1];
        showAlert(
          'success',
          `<strong>${createdIds.length}</strong> trees registered (<strong>${escapeText(firstId)}</strong> to <strong>${escapeText(lastId)}</strong>). ` +
          `<a href="dashboard.html">View All on Dashboard →</a>`
        );
      }

      form.reset();
      if (form.condition) form.condition.value = 'Alive';
      if (form.quantity) form.quantity.value = '1';
      if (plantedDateInput) {
        plantedDateInput.value = new Date().toISOString().slice(0, 10);
      }
    } catch (err) {
      const partialNote = createdIds.length
        ? ` (${createdIds.length} tree(s) saved before the error: ${createdIds.map(escapeText).join(', ')})`
        : '';
      showAlert('error', `Could not register tree: ${escapeText(err.message)}${partialNote}`);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Register Tree';
    }
  });
})();