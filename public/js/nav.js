(function initNav() {
  const currentPage = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();

  function renderHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;

    const links = [
      { href: 'index.html', label: 'Home' },
      { href: 'dashboard.html', label: 'Dashboard' },
      { href: 'register.html', label: 'Register Tree' },
      { href: 'search.html', label: 'Search ID' }
    ];

    const navHtml = links
      .map((item) => {
        const activeClass = currentPage === item.href.toLowerCase() ? ' active' : '';
        return `<a class="nav-link${activeClass}" href="${item.href}">${item.label}</a>`;
      })
      .join('');

    header.innerHTML = `
      <div class="container nav-inner">
        <a class="brand-logo" href="index.html">
          <span class="brand-mark" aria-hidden="true">TP</span>
          <span>TreeProof</span>
        </a>
        <nav class="nav-links" aria-label="Primary navigation">
          ${navHtml}
        </nav>
      </div>
    `;
  }

  function renderFooter() {
    const footer = document.getElementById('site-footer');
    if (!footer) return;

    footer.innerHTML = `
      <div class="container footer-inner">
        <div>TreeProof — Every Tree Has a Story. Every Survival Counts.</div>
        <div class="hint">HTML5 · CSS3 · Vanilla JS · Node.js &amp; Express · JSON Persistence</div>
      </div>
    `;
  }

  renderHeader();
  renderFooter();
})();