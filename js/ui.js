/**
 * VOST+ — UI Commune (Header, Recherche live, Profil, Modale Connexion, Footer, Helpers)
 */
(function () {
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeImageUrl(url) {
    const str = String(url || '').trim();
    if (!str) return '';
    if (str.startsWith('https://') || str.startsWith('http://') || str.startsWith('data:image/svg+xml')) {
      return str;
    }
    return '';
  }

  function sanitizeIframeUrl(url) {
    const str = String(url || '').trim();
    if (!str) return '';
    try {
      const parsed = new URL(str);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (_) {
      return '';
    }
    return '';
  }

  function formatLanguageLabel(code) {
    if (code === 'ENG') return 'English';
    if (code === 'ESP') return 'Español';
    if (code === 'FRA') return 'Français';
    return code || '';
  }

  function formatTypeLabel(type) {
    return type === 'serie' ? 'Série' : 'Film';
  }

  function formatRatingAvg(avg) {
    const num = Number(avg || 0);
    return Number.isInteger(num) ? num.toFixed(1) : num.toFixed(1);
  }

  function renderMediaCard(item) {
    const safePoster = sanitizeImageUrl(item.poster_url);
    const safeTitle = escapeHtml(item.title);
    const safeLang = escapeHtml(item.language);
    const typeLabel = formatTypeLabel(item.type);
    const safeDuration = escapeHtml(item.duration_info);
    const safeYear = escapeHtml(item.release_year);
    const ratingCount = Number(item.rating_count || 0);
    const ratingAvg = Number(item.rating_avg || 0);
    const ratingBadgeHtml =
      ratingCount > 0
        ? `<span class="media-rating-badge" title="${ratingAvg.toFixed(1)}/5 (${ratingCount} vote${ratingCount > 1 ? 's' : ''})">★ ${formatRatingAvg(ratingAvg)}</span>`
        : '';

    return `
      <a href="./watch.html?id=${encodeURIComponent(item.id)}" class="media-card" title="${safeTitle} (${safeLang})">
        <div class="media-poster-wrap">
          <img src="${safePoster}" alt="${safeTitle}" loading="lazy" />
          ${ratingBadgeHtml}
        </div>
        <div class="media-card-title">${safeTitle} (${safeLang})</div>
        <div class="media-card-meta">
          <span>${typeLabel}</span>
          <span class="meta-dot">•</span>
          <span class="meta-highlight">${safeDuration}</span>
          <span class="meta-dot">•</span>
          <span class="meta-highlight">${safeYear}</span>
        </div>
      </a>
    `;
  }

  function showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3400);
  }

  const LEGAL_CONTENT = {
    cgu: {
      title: "Conditions d'utilisation",
      body: `<p>VOST+ est une plateforme privée et éducative de référencement et d'indexation de fiches films et séries.</p>
      <p style="margin-top:10px;">L'accès aux lecteurs référencés est strictement réservé aux membres disposant d'un compte créé par l'administrateur. Toute redistribution publique d'identifiants est interdite.</p>`
    },
    mentions: {
      title: 'Mentions Légales',
      body: `<p>Plateforme privée hébergée sous forme de site statique à but éducatif et démonstratif.</p>
      <p style="margin-top:10px;">VOST+ ne stocke ni ne diffuse aucun fichier vidéo sur ses serveurs. Les métadonnées visuelles proviennent d'APIs publiques de référencement.</p>`
    },
    dmca: {
      title: 'Digital Millennium Copyright Act (DMCA)',
      body: `<p>VOST+ n'héberge aucune vidéo. Ce site agit uniquement comme annuaire privé éducatif pointant vers des lecteurs tiers externes.</p>
      <p style="margin-top:10px;">Pour toute réclamation liée au droit d'auteur, veuillez contacter directement la plateforme d'hébergement vidéo concernée ou demander le retrait d'une fiche de référencement auprès de l'administrateur.</p>`
    },
    privacy: {
      title: 'Politique de confidentialité',
      body: `<p>Aucune inscription publique n'est collectée. Seules les adresses email attribuées par l'administrateur sont utilisées pour l'authentification sécurisée via Supabase Auth.</p>
      <p style="margin-top:10px;">Aucune donnée personnelle n'est vendue ou partagée avec des tiers.</p>`
    }
  };

  let searchableMediaCache = null;

  function renderHeaderAndModals() {
    const currentPage = document.body.dataset.page || '';
    const header = document.getElementById('site-header');
    if (header) {
      header.innerHTML = `
        <div class="container header-inner">
          <div class="header-left">
            <a href="./index.html" class="logo" aria-label="Accueil VOST+">VOST<span class="logo-plus">+</span></a>
            <nav id="main-nav" class="main-nav" aria-label="Navigation principale">
              <a href="./index.html" class="nav-link ${currentPage === 'home' ? 'active' : ''}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                <span>Accueil</span>
              </a>
              <a href="./catalogue.html" class="nav-link ${currentPage === 'catalogue' ? 'active' : ''}">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/></svg>
                <span>Catalogue</span>
              </a>
              <span class="nav-link disabled" aria-disabled="true" title="Fonctionnalité bientôt disponible">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
                <span>Sagas</span>
                <span class="badge-soon">Bientôt</span>
              </span>
            </nav>
          </div>

          <div class="header-right">
            <div class="search-wrapper">
              <button id="btn-toggle-search" class="icon-btn" type="button" aria-label="Rechercher un titre" aria-expanded="false">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </button>
              <div id="search-popover" class="search-popover">
                <div class="search-input-box">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6B6B80" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  <input id="global-search-input" type="search" placeholder="Rechercher un film ou une série..." autocomplete="off" />
                </div>
                <div id="global-search-results" class="search-results-list"></div>
              </div>
            </div>

            <div class="profile-menu-container">
              <button id="btn-profile-trigger" class="btn-profile" type="button">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                <span id="profile-btn-label" class="btn-profile-label">Profil (déconnecté)</span>
              </button>
              <div id="profile-dropdown" class="profile-dropdown"></div>
            </div>

            <button id="btn-mobile-menu" class="icon-btn mobile-nav-toggle" type="button" aria-label="Menu">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
          </div>
        </div>
      `;
    }

    const footer = document.getElementById('site-footer');
    if (footer) {
      footer.innerHTML = `
        <div class="container">
          <div class="footer-grid">
            <div class="footer-brand">
              <a href="./index.html" class="logo">VOST<span class="logo-plus">+</span></a>
              <p class="footer-text">
                <strong>VOST+</strong> est un site privé et éducatif de catalogue et de référencement de films et séries. Navigation optimisée et fiches organisées pour faciliter vos recherches.
              </p>
              <p class="footer-text">
                VOST+ n'héberge aucune vidéo et agit uniquement comme annuaire privé éducatif. Pour toute réclamation liée au droit d'auteur, consultez la page DMCA ou contactez la plateforme d'hébergement concernée.
              </p>
              <div class="footer-copy">© 2026 VOST+. Tous droits réservés.</div>
            </div>

            <div class="footer-links-col">
              <h4>À PROPOS</h4>
              <ul class="footer-links-list">
                <li><button type="button" data-legal="cgu">Conditions d'utilisation</button></li>
                <li><button type="button" data-legal="mentions">Mentions Légales</button></li>
                <li><button type="button" data-legal="dmca">Digital Millennium Copyright Act</button></li>
                <li><button type="button" data-legal="privacy">Politique de confidentialité</button></li>
              </ul>
            </div>
          </div>
        </div>
      `;
    }

    if (!document.getElementById('login-modal')) {
      const loginModal = document.createElement('div');
      loginModal.id = 'login-modal';
      loginModal.className = 'modal-backdrop';
      loginModal.setAttribute('role', 'dialog');
      loginModal.setAttribute('aria-modal', 'true');
      loginModal.setAttribute('aria-labelledby', 'login-modal-title');
      loginModal.innerHTML = `
        <div class="modal-box">
          <button id="close-login-modal" class="modal-close" type="button" aria-label="Fermer">✕</button>
          <h2 id="login-modal-title" class="modal-title">Connexion Membre</h2>
          <p class="modal-subtitle">Plateforme privée. Connectez-vous avec les identifiants fournis par l'administrateur.</p>
          <div id="login-error-box" class="form-error hidden"></div>
          <form id="login-form" class="dynamic-list">
            <div class="form-group">
              <label class="form-label" for="login-email">Email</label>
              <input id="login-email" class="form-input" type="email" required autocomplete="email" placeholder="membre@exemple.com" />
            </div>
            <div class="form-group">
              <label class="form-label" for="login-password">Mot de passe</label>
              <input id="login-password" class="form-input" type="password" required autocomplete="current-password" placeholder="••••••••" />
            </div>
            <button id="login-submit-btn" class="btn-primary" type="submit" style="width:100%; margin-top:6px;">
              Se connecter
            </button>
          </form>
        </div>
      `;
      document.body.appendChild(loginModal);
    }

    if (!document.getElementById('legal-modal')) {
      const legalModal = document.createElement('div');
      legalModal.id = 'legal-modal';
      legalModal.className = 'modal-backdrop';
      legalModal.setAttribute('role', 'dialog');
      legalModal.setAttribute('aria-modal', 'true');
      legalModal.innerHTML = `
        <div class="modal-box wide">
          <button id="close-legal-modal" class="modal-close" type="button" aria-label="Fermer">✕</button>
          <h2 id="legal-modal-title" class="modal-title"></h2>
          <div id="legal-modal-body" style="color: var(--text-secondary); font-size: 0.9rem; line-height: 1.65; margin-top: 12px;"></div>
        </div>
      `;
      document.body.appendChild(legalModal);
    }
  }

  function updateProfileUI(authState) {
    const label = document.getElementById('profile-btn-label');
    const dropdown = document.getElementById('profile-dropdown');
    if (!label || !dropdown) return;

    if (!authState || !authState.isLoggedIn) {
      label.textContent = 'Profil (déconnecté)';
      dropdown.innerHTML = '';
      dropdown.classList.remove('open');
      return;
    }

    const displayName =
      (authState.profile && authState.profile.display_name) ||
      (authState.user && authState.user.email) ||
      'Membre';
    const email = (authState.profile && authState.profile.email) || (authState.user && authState.user.email) || '';

    label.textContent = displayName;

    dropdown.innerHTML = `
      <div class="dropdown-user-info">
        <div class="dropdown-user-email">${escapeHtml(email)}</div>
        <span class="dropdown-user-role">${authState.isAdmin ? 'Administrateur' : 'Membre'}</span>
      </div>
      ${
        authState.isAdmin
          ? `<a href="./admin.html" class="dropdown-item">
               <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>
               <span>Espace Admin</span>
             </a>`
          : ''
      }
      <button id="btn-logout-action" class="dropdown-item danger" type="button">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        <span>Se déconnecter</span>
      </button>
    `;

    const logoutBtn = document.getElementById('btn-logout-action');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await window.VostAPI.signOut();
        const freshAuth = await window.VostAPI.refreshAuthState();
        updateProfileUI(freshAuth);
        showToast('Vous avez été déconnecté.', 'info');
        window.dispatchEvent(new CustomEvent('vost:auth-changed', { detail: freshAuth }));
        if (document.body.dataset.page === 'admin') {
          window.location.href = './index.html';
        }
      });
    }
  }

  function openLoginModal() {
    const modal = document.getElementById('login-modal');
    const errBox = document.getElementById('login-error-box');
    if (errBox) {
      errBox.classList.add('hidden');
      errBox.textContent = '';
    }
    if (modal) {
      modal.classList.add('open');
      const emailInput = document.getElementById('login-email');
      if (emailInput) setTimeout(() => emailInput.focus(), 60);
    }
  }

  function closeLoginModal() {
    const modal = document.getElementById('login-modal');
    if (modal) modal.classList.remove('open');
  }

  function bindHeaderEvents() {
    window.addEventListener('scroll', () => {
      const header = document.getElementById('site-header');
      if (!header) return;
      if (window.scrollY > 30) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    });

    const mobileBtn = document.getElementById('btn-mobile-menu');
    const mainNav = document.getElementById('main-nav');
    if (mobileBtn && mainNav) {
      mobileBtn.addEventListener('click', () => {
        mainNav.classList.toggle('open');
      });
    }

    // Search popover
    const searchBtn = document.getElementById('btn-toggle-search');
    const searchPopover = document.getElementById('search-popover');
    const searchInput = document.getElementById('global-search-input');
    const searchResults = document.getElementById('global-search-results');

    async function runSearchFilter(term) {
      if (!searchResults) return;
      const query = String(term || '').trim().toLowerCase();
      if (!query) {
        searchResults.innerHTML = '<div class="search-empty">Tapez un titre pour filtrer instantanément...</div>';
        return;
      }

      if (!searchableMediaCache) {
        try {
          searchableMediaCache = await window.VostAPI.fetchPublicMedia();
        } catch (err) {
          searchResults.innerHTML = '<div class="search-empty">Erreur lors du chargement.</div>';
          return;
        }
      }

      const matches = searchableMediaCache
        .filter((m) => String(m.title || '').toLowerCase().includes(query))
        .slice(0, 8);

      if (matches.length === 0) {
        searchResults.innerHTML = '<div class="search-empty">Aucun résultat trouvé.</div>';
        return;
      }

      searchResults.innerHTML = matches
        .map(
          (m) => `
          <a href="./watch.html?id=${encodeURIComponent(m.id)}" class="search-result-item">
            <img src="${sanitizeImageUrl(m.poster_url)}" alt="${escapeHtml(m.title)}" />
            <div class="search-result-meta">
              <div class="search-result-title">${escapeHtml(m.title)} (${escapeHtml(m.language)})</div>
              <div class="search-result-sub">${formatTypeLabel(m.type)} • ${escapeHtml(m.release_year)}</div>
            </div>
          </a>
        `
        )
        .join('');
    }

    if (searchBtn && searchPopover) {
      searchBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = searchPopover.classList.toggle('open');
        searchBtn.setAttribute('aria-expanded', String(isOpen));
        if (isOpen && searchInput) {
          runSearchFilter(searchInput.value);
          setTimeout(() => searchInput.focus(), 50);
        }
      });

      searchPopover.addEventListener('click', (e) => e.stopPropagation());
    }

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        runSearchFilter(e.target.value);
      });
    }

    // Profile button / dropdown
    const profileBtn = document.getElementById('btn-profile-trigger');
    const profileDropdown = document.getElementById('profile-dropdown');

    if (profileBtn) {
      profileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const auth = window.VostAPI.getCachedAuth();
        if (!auth.isLoggedIn) {
          openLoginModal();
        } else if (profileDropdown) {
          profileDropdown.classList.toggle('open');
        }
      });
    }

    if (profileDropdown) {
      profileDropdown.addEventListener('click', (e) => e.stopPropagation());
    }

    document.addEventListener('click', () => {
      if (searchPopover) searchPopover.classList.remove('open');
      if (profileDropdown) profileDropdown.classList.remove('open');
    });

    // Login Modal Events
    const closeLoginBtn = document.getElementById('close-login-modal');
    const loginModal = document.getElementById('login-modal');
    const loginForm = document.getElementById('login-form');

    if (closeLoginBtn) closeLoginBtn.addEventListener('click', closeLoginModal);
    if (loginModal) {
      loginModal.addEventListener('click', (e) => {
        if (e.target === loginModal) closeLoginModal();
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const errBox = document.getElementById('login-error-box');
        const submitBtn = document.getElementById('login-submit-btn');

        errBox.classList.add('hidden');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Connexion en cours...';

        try {
          await window.VostAPI.signIn(email, password);
          const authState = await window.VostAPI.refreshAuthState();
          updateProfileUI(authState);
          closeLoginModal();
          loginForm.reset();
          showToast('Connexion réussie ! Bienvenue sur VOST+.', 'success');
          window.dispatchEvent(new CustomEvent('vost:auth-changed', { detail: authState }));
        } catch (err) {
          errBox.textContent = err.message || 'Erreur lors de la connexion.';
          errBox.classList.remove('hidden');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Se connecter';
        }
      });
    }

    // Legal modals
    const legalModal = document.getElementById('legal-modal');
    const closeLegalBtn = document.getElementById('close-legal-modal');
    const legalTitle = document.getElementById('legal-modal-title');
    const legalBody = document.getElementById('legal-modal-body');

    document.querySelectorAll('[data-legal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-legal');
        const info = LEGAL_CONTENT[key];
        if (!info || !legalModal) return;
        legalTitle.textContent = info.title;
        legalBody.innerHTML = info.body;
        legalModal.classList.add('open');
      });
    });

    if (closeLegalBtn) {
      closeLegalBtn.addEventListener('click', () => legalModal.classList.remove('open'));
    }
    if (legalModal) {
      legalModal.addEventListener('click', (e) => {
        if (e.target === legalModal) legalModal.classList.remove('open');
      });
    }
  }

  async function initCommonUI() {
    renderHeaderAndModals();
    bindHeaderEvents();
    const authState = await window.VostAPI.refreshAuthState();
    updateProfileUI(authState);
    return authState;
  }

  window.VostUI = {
    escapeHtml,
    sanitizeImageUrl,
    sanitizeIframeUrl,
    formatLanguageLabel,
    formatTypeLabel,
    renderMediaCard,
    showToast,
    openLoginModal,
    closeLoginModal,
    updateProfileUI,
    initCommonUI,
    invalidateSearchCache: () => {
      searchableMediaCache = null;
    }
  };
})();
