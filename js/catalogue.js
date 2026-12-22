/**
 * VOST+ — Page Catalogue (Filtres cumulables temps réel, Tri, Grille 4 cols & Pagination)
 */
(async function () {
  await window.VostUI.initCommonUI();

  const cfg = window.VOST_CONFIG || {};
  const PAGE_SIZE = 12;

  const state = {
    allMedia: [],
    dynamicCategories: [],
    dynamicFranchises: [],
    types: new Set(),
    languages: new Set(),
    categories: new Set(),
    franchises: new Set(),
    sort: 'recent',
    page: 1,
    showMoreCategories: false,
    showMoreFranchises: false
  };

  // Lire paramètres initiaux depuis l'URL (?type=film, ?category=..., ?franchise=...)
  const urlParams = new URLSearchParams(window.location.search);
  const initType = urlParams.get('type');
  if (initType === 'film' || initType === 'serie') state.types.add(initType);

  const initLang = urlParams.get('language');
  if (initLang) state.languages.add(initLang.toUpperCase());

  const initCat = urlParams.get('category');
  if (initCat) state.categories.add(initCat);

  const initFranchise = urlParams.get('franchise');
  if (initFranchise) state.franchises.add(initFranchise);

  const sortSelect = document.getElementById('sort-select');
  const resetBtn = document.getElementById('btn-reset-filters');
  const gridEl = document.getElementById('catalogue-grid');
  const paginationEl = document.getElementById('pagination-bar');
  const moreCatBtn = document.getElementById('btn-more-categories');
  const moreFranBtn = document.getElementById('btn-more-franchises');

  function getTaxonomyGroups(dynamicList, mediaField, primaryLimit) {
    const map = new Map();
    (dynamicList || []).forEach((item) => {
      if (item && item.name) {
        map.set(item.name, { name: item.name, logo_url: item.logo_url || '' });
      }
    });
    state.allMedia.forEach((m) => {
      (m[mediaField] || []).forEach((val) => {
        if (val && !map.has(val)) {
          map.set(val, { name: val, logo_url: '' });
        }
      });
    });
    const all = Array.from(map.values());
    return {
      primary: all.slice(0, primaryLimit),
      extras: all.slice(primaryLimit)
    };
  }

  function countOccurrences(field, value) {
    return state.allMedia.filter((m) => {
      if (field === 'type') return m.type === value;
      if (field === 'language') return m.language === value;
      return Array.isArray(m[field]) && m[field].includes(value);
    }).length;
  }

  function renderFilterSidebar() {
    // Type de média
    const typeBox = document.getElementById('filter-type');
    if (typeBox) {
      const types = [
        { val: 'film', label: 'Film' },
        { val: 'serie', label: 'Série' }
      ];
      typeBox.innerHTML = types
        .map(
          (t) => `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter="types" value="${t.val}" ${state.types.has(t.val) ? 'checked' : ''} />
              <span>${t.label}</span>
            </span>
            <span class="filter-count">${countOccurrences('type', t.val)}</span>
          </label>
        `
        )
        .join('');
    }

    // Langue
    const langBox = document.getElementById('filter-language');
    if (langBox) {
      langBox.innerHTML = (cfg.LANGUAGES || [])
        .map(
          (l) => `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter="languages" value="${l.code}" ${state.languages.has(l.code) ? 'checked' : ''} />
              <span>${window.VostUI.escapeHtml(l.label)}</span>
            </span>
            <span class="filter-count">${countOccurrences('language', l.code)}</span>
          </label>
        `
        )
        .join('');
    }

    // Catégories (dynamiques depuis Supabase)
    const catBox = document.getElementById('filter-categories');
    const catTax = getTaxonomyGroups(state.dynamicCategories, 'categories', 8);
    if (catBox) {
      const finalCats = state.showMoreCategories ? [...catTax.primary, ...catTax.extras] : catTax.primary;

      catBox.innerHTML = finalCats
        .map(
          (c) => `
          <label class="filter-option">
            <span class="filter-option-left">
              <input type="checkbox" data-filter="categories" value="${window.VostUI.escapeHtml(c.name)}" ${state.categories.has(c.name) ? 'checked' : ''} />
              <span>${window.VostUI.escapeHtml(c.name)}</span>
            </span>
            <span class="filter-count">${countOccurrences('categories', c.name)}</span>
          </label>
        `
        )
        .join('');

      if (moreCatBtn) {
        if (catTax.extras.length > 0) {
          moreCatBtn.classList.remove('hidden');
          moreCatBtn.textContent = state.showMoreCategories
            ? '- moins de détails'
            : `+ de détails (${catTax.extras.length})`;
        } else {
          moreCatBtn.classList.add('hidden');
        }
      }
    }

    // Franchises (dynamiques depuis Supabase avec logo optionnel)
    const franBox = document.getElementById('filter-franchises');
    const franTax = getTaxonomyGroups(state.dynamicFranchises, 'franchises', 6);
    if (franBox) {
      const finalFrans = state.showMoreFranchises ? [...franTax.primary, ...franTax.extras] : franTax.primary;

      franBox.innerHTML = finalFrans
        .map((f) => {
          const logo = window.VostUI.sanitizeImageUrl(f.logo_url);
          return `
            <label class="filter-option">
              <span class="filter-option-left">
                <input type="checkbox" data-filter="franchises" value="${window.VostUI.escapeHtml(f.name)}" ${state.franchises.has(f.name) ? 'checked' : ''} />
                ${logo ? `<img src="${window.VostUI.escapeHtml(logo)}" alt="" class="franchise-logo-mini" />` : ''}
                <span>${window.VostUI.escapeHtml(f.name)}</span>
              </span>
              <span class="filter-count">${countOccurrences('franchises', f.name)}</span>
            </label>
          `;
        })
        .join('');

      if (moreFranBtn) {
        if (franTax.extras.length > 0) {
          moreFranBtn.classList.remove('hidden');
          moreFranBtn.textContent = state.showMoreFranchises
            ? '- moins de détails'
            : `+ de détails (${franTax.extras.length})`;
        } else {
          moreFranBtn.classList.add('hidden');
        }
      }
    }

    // Bind checkboxes
    document.querySelectorAll('.filters-sidebar input[type="checkbox"]').forEach((input) => {
      input.addEventListener('change', () => {
        const group = input.dataset.filter;
        const val = input.value;
        if (input.checked) {
          state[group].add(val);
        } else {
          state[group].delete(val);
        }
        state.page = 1;
        applyFiltersAndRender();
      });
    });
  }

  function getFilteredAndSorted() {
    const filtered = state.allMedia.filter((item) => {
      if (state.types.size > 0 && !state.types.has(item.type)) return false;
      if (state.languages.size > 0 && !state.languages.has(item.language)) return false;

      if (state.categories.size > 0) {
        const itemCats = Array.isArray(item.categories) ? item.categories : [];
        const hasAllOrAny = Array.from(state.categories).every((cat) => itemCats.includes(cat));
        if (!hasAllOrAny) return false;
      }

      if (state.franchises.size > 0) {
        const itemFrans = Array.isArray(item.franchises) ? item.franchises : [];
        const matchesFran = Array.from(state.franchises).some((fran) => itemFrans.includes(fran));
        if (!matchesFran) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (state.sort === 'alpha') {
        return String(a.title || '').localeCompare(String(b.title || ''), 'fr', { sensitivity: 'base' });
      }
      if (state.sort === 'year') {
        return Number(b.release_year || 0) - Number(a.release_year || 0);
      }
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

    return filtered;
  }

  function renderPagination(totalItems) {
    if (!paginationEl) return;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;

    if (totalItems <= PAGE_SIZE) {
      paginationEl.classList.add('hidden');
      paginationEl.innerHTML = '';
      return;
    }

    paginationEl.classList.remove('hidden');

    const pages = [];
    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= state.page - 2 && i <= state.page + 2)
      ) {
        pages.push(i);
      } else if (pages[pages.length - 1] !== '...') {
        pages.push('...');
      }
    }

    paginationEl.innerHTML = `
      <div style="display:flex; align-items:center; gap:4px;">
        <button class="pagination-nav-btn" type="button" data-page="1" ${state.page === 1 ? 'disabled' : ''} aria-label="Première page">«</button>
        <button class="pagination-nav-btn" type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>‹ Page précédente</button>
      </div>

      <div class="pagination-numbers">
        ${pages
          .map((p) =>
            p === '...'
              ? `<span style="color:var(--text-muted); padding:0 4px;">…</span>`
              : `<button class="page-num-btn ${p === state.page ? 'active' : ''}" type="button" data-page="${p}">${p}</button>`
          )
          .join('')}
      </div>

      <div style="display:flex; align-items:center; gap:4px;">
        <button class="pagination-nav-btn" type="button" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''}>Page suivante ›</button>
        <button class="pagination-nav-btn" type="button" data-page="${totalPages}" ${state.page === totalPages ? 'disabled' : ''} aria-label="Dernière page">»</button>
      </div>
    `;

    paginationEl.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.page);
        if (!Number.isNaN(nextPage) && nextPage >= 1 && nextPage <= totalPages) {
          state.page = nextPage;
          applyFiltersAndRender();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  }

  function applyFiltersAndRender() {
    const items = getFilteredAndSorted();
    const start = (state.page - 1) * PAGE_SIZE;
    const pagedItems = items.slice(start, start + PAGE_SIZE);

    if (gridEl) {
      if (pagedItems.length === 0) {
        gridEl.innerHTML = `
          <div class="empty-state">
            <h3>Aucun titre ne correspond à ces filtres</h3>
            <p>Essayez de retirer certains critères ou réinitialisez les filtres.</p>
          </div>
        `;
      } else {
        gridEl.innerHTML = pagedItems.map(window.VostUI.renderMediaCard).join('');
      }
    }

    renderPagination(items.length);
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      applyFiltersAndRender();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state.types.clear();
      state.languages.clear();
      state.categories.clear();
      state.franchises.clear();
      state.sort = 'recent';
      state.page = 1;
      if (sortSelect) sortSelect.value = 'recent';
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, '', './catalogue.html');
      }
      renderFilterSidebar();
      applyFiltersAndRender();
    });
  }

  if (moreCatBtn) {
    moreCatBtn.addEventListener('click', () => {
      state.showMoreCategories = !state.showMoreCategories;
      renderFilterSidebar();
    });
  }

  if (moreFranBtn) {
    moreFranBtn.addEventListener('click', () => {
      state.showMoreFranchises = !state.showMoreFranchises;
      renderFilterSidebar();
    });
  }

  try {
    const [media, cats, frans] = await Promise.all([
      window.VostAPI.fetchPublicMedia(),
      window.VostAPI.fetchCategories(),
      window.VostAPI.fetchFranchises()
    ]);
    state.allMedia = media;
    state.dynamicCategories = cats;
    state.dynamicFranchises = frans;

    if (initCat) {
      const catGroups = getTaxonomyGroups(state.dynamicCategories, 'categories', 8);
      if (catGroups.extras.some((c) => c.name === initCat)) {
        state.showMoreCategories = true;
      }
    }
    if (initFranchise) {
      const franGroups = getTaxonomyGroups(state.dynamicFranchises, 'franchises', 6);
      if (franGroups.extras.some((f) => f.name === initFranchise)) {
        state.showMoreFranchises = true;
      }
    }

    renderFilterSidebar();
    applyFiltersAndRender();
  } catch (err) {
    console.error('Erreur catalogue:', err);
    window.VostUI.showToast('Impossible de charger le catalogue.', 'error');
  }
})();

