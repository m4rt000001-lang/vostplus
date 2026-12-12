/**
 * VOST+ — Espace Administrateur (admin.html)
 * Accès strictement réservé aux comptes role = 'admin'.
 */
(async function () {
  const auth = await window.VostUI.initCommonUI();

  // Redirection immédiate si non connecté ou non administrateur
  if (!auth.isLoggedIn || !auth.isAdmin) {
    window.location.replace('./index.html');
    return;
  }

  const adminMain = document.getElementById('admin-main');
  if (adminMain) adminMain.classList.remove('hidden');

  const cfg = window.VOST_CONFIG || {};
  const allCategories = [...(cfg.PRIMARY_CATEGORIES || []), ...(cfg.EXTRA_CATEGORIES || [])];
  const allFranchises = [...(cfg.PRIMARY_FRANCHISES || []), ...(cfg.EXTRA_FRANCHISES || [])];

  // Éléments DOM Formulaire Média
  const mediaForm = document.getElementById('media-form');
  const mediaFormHeading = document.getElementById('media-form-heading');
  const btnCancelEdit = document.getElementById('btn-cancel-edit');
  const mediaIdInput = document.getElementById('media-id');
  const mediaTitleInput = document.getElementById('media-title');
  const mediaTypeSelect = document.getElementById('media-type');
  const mediaLangSelect = document.getElementById('media-language');
  const mediaYearInput = document.getElementById('media-year');
  const mediaDurationInput = document.getElementById('media-duration');
  const mediaFeaturedInput = document.getElementById('media-featured');
  const mediaIsNewInput = document.getElementById('media-is-new');
  const mediaSynopsisInput = document.getElementById('media-synopsis');
  const mediaPosterInput = document.getElementById('media-poster-url');
  const mediaBackdropInput = document.getElementById('media-backdrop-url');
  const posterPreview = document.getElementById('poster-preview');
  const backdropPreview = document.getElementById('backdrop-preview');

  const filmSourcesSection = document.getElementById('film-sources-section');
  const filmSourcesList = document.getElementById('film-sources-list');
  const btnAddFilmSource = document.getElementById('btn-add-film-source');

  const seriesEpisodesSection = document.getElementById('series-episodes-section');
  const seriesEpisodesList = document.getElementById('series-episodes-list');
  const btnAddEpisode = document.getElementById('btn-add-episode');

  const catalogSearchInput = document.getElementById('admin-catalog-search');
  const mediaTbody = document.getElementById('admin-media-tbody');
  const mediaCountEl = document.getElementById('admin-media-count');

  const createUserForm = document.getElementById('create-user-form');
  const usersTbody = document.getElementById('admin-users-tbody');
  const usersCountEl = document.getElementById('admin-users-count');

  let catalogItems = [];
  let usersList = [];

  // ========================================================================
  // ONGLETS
  // ========================================================================
  document.querySelectorAll('.admin-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      document.querySelectorAll('.admin-tab-panel').forEach((p) => p.classList.add('hidden'));

      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const targetPanel = document.getElementById(btn.dataset.tab);
      if (targetPanel) targetPanel.classList.remove('hidden');
    });
  });

  // ========================================================================
  // CHECKBOXES CATÉGORIES & FRANCHISES + APERÇUS TMDB
  // ========================================================================
  function renderTaxonomyPills() {
    const catBox = document.getElementById('admin-categories-box');
    const franBox = document.getElementById('admin-franchises-box');

    if (catBox) {
      catBox.innerHTML = allCategories
        .map(
          (cat) => `
          <label class="pill-checkbox">
            <input type="checkbox" name="categories" value="${window.VostUI.escapeHtml(cat)}" />
            <span>${window.VostUI.escapeHtml(cat)}</span>
          </label>
        `
        )
        .join('');
    }

    if (franBox) {
      franBox.innerHTML = allFranchises
        .map(
          (fran) => `
          <label class="pill-checkbox">
            <input type="checkbox" name="franchises" value="${window.VostUI.escapeHtml(fran)}" />
            <span>${window.VostUI.escapeHtml(fran)}</span>
          </label>
        `
        )
        .join('');
    }
  }

  function updateImagePreview(url, container) {
    if (!container) return;
    const safe = window.VostUI.sanitizeImageUrl(url);
    if (!safe) {
      container.innerHTML = 'Aperçu';
      return;
    }
    container.innerHTML = `<img src="${window.VostUI.escapeHtml(safe)}" alt="Aperçu" onerror="this.parentNode.textContent='Erreur URL';" />`;
  }

  mediaPosterInput.addEventListener('input', (e) => updateImagePreview(e.target.value, posterPreview));
  mediaBackdropInput.addEventListener('input', (e) => updateImagePreview(e.target.value, backdropPreview));

  // ========================================================================
  // GESTION DYNAMIQUE LECTEURS FILM & ÉPISODES SÉRIE
  // ========================================================================
  function toggleSourceMode() {
    const isSerie = mediaTypeSelect.value === 'serie';
    filmSourcesSection.classList.toggle('hidden', isSerie);
    seriesEpisodesSection.classList.toggle('hidden', !isSerie);
  }

  mediaTypeSelect.addEventListener('change', toggleSourceMode);

  function createSourceRowElement(serverName = '', iframeUrl = '') {
    const row = document.createElement('div');
    row.className = 'source-row';
    row.innerHTML = `
      <input type="text" class="form-input source-name-input" placeholder="Nom (ex: Lecteur 1)" value="${window.VostUI.escapeHtml(serverName)}" required />
      <input type="url" class="form-input source-url-input" placeholder="URL de l'iframe (https://...)" value="${window.VostUI.escapeHtml(iframeUrl)}" required />
      <button type="button" class="btn-danger btn-remove-row">Retirer</button>
    `;
    row.querySelector('.btn-remove-row').addEventListener('click', () => row.remove());
    return row;
  }

  function createEpisodeBlockElement(epData = {}) {
    const block = document.createElement('div');
    block.className = 'episode-block';

    const seasonNum = epData.season_number || 1;
    const episodeNum = epData.episode_number || seriesEpisodesList.children.length + 1;
    const epTitle = epData.episode_title || '';
    const sources = Array.isArray(epData.sources) && epData.sources.length
      ? epData.sources
      : [{ server_name: 'Lecteur 1', iframe_url: '' }];

    block.innerHTML = `
      <div class="episode-block-header">
        <div class="form-group">
          <label class="form-label">Saison</label>
          <input type="number" min="1" class="form-input ep-season-input" value="${seasonNum}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Épisode</label>
          <input type="number" min="1" class="form-input ep-number-input" value="${episodeNum}" required />
        </div>
        <div class="form-group">
          <label class="form-label">Titre de l'épisode (optionnel)</label>
          <input type="text" class="form-input ep-title-input" placeholder="Ex: Pilote" value="${window.VostUI.escapeHtml(epTitle)}" />
        </div>
        <button type="button" class="btn-danger btn-remove-episode">Supprimer épisode</button>
      </div>
      <div class="dynamic-list ep-sources-list"></div>
      <div>
        <button type="button" class="btn-secondary btn-add-ep-source" style="font-size:0.8rem; padding:6px 12px;">+ Ajouter un lecteur à cet épisode</button>
      </div>
    `;

    const epSourcesList = block.querySelector('.ep-sources-list');
    sources.forEach((src) => {
      epSourcesList.appendChild(createSourceRowElement(src.server_name, src.iframe_url));
    });

    block.querySelector('.btn-add-ep-source').addEventListener('click', () => {
      const nextNum = epSourcesList.children.length + 1;
      epSourcesList.appendChild(createSourceRowElement(`Lecteur ${nextNum}`, ''));
    });

    block.querySelector('.btn-remove-episode').addEventListener('click', () => block.remove());
    return block;
  }

  btnAddFilmSource.addEventListener('click', () => {
    const nextNum = filmSourcesList.children.length + 1;
    filmSourcesList.appendChild(createSourceRowElement(`Lecteur ${nextNum}`, ''));
  });

  btnAddEpisode.addEventListener('click', () => {
    seriesEpisodesList.appendChild(createEpisodeBlockElement());
  });

  function resetMediaForm() {
    mediaForm.reset();
    mediaIdInput.value = '';
    mediaYearInput.value = 2026;
    mediaIsNewInput.checked = true;
    mediaFeaturedInput.checked = false;
    mediaFormHeading.textContent = 'Ajouter un film ou une série';
    btnCancelEdit.classList.add('hidden');

    document.querySelectorAll('input[name="categories"], input[name="franchises"]').forEach((cb) => {
      cb.checked = false;
    });

    updateImagePreview('', posterPreview);
    updateImagePreview('', backdropPreview);

    filmSourcesList.innerHTML = '';
    filmSourcesList.appendChild(createSourceRowElement('Lecteur 1', ''));

    seriesEpisodesList.innerHTML = '';
    toggleSourceMode();
  }

  btnCancelEdit.addEventListener('click', resetMediaForm);

  // ========================================================================
  // SOUMISSION FORMULAIRE FILM / SÉRIE
  // ========================================================================
  mediaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('btn-save-media');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Enregistrement...';

    try {
      const type = mediaTypeSelect.value;
      const categories = Array.from(document.querySelectorAll('input[name="categories"]:checked')).map(
        (cb) => cb.value
      );
      const franchises = Array.from(document.querySelectorAll('input[name="franchises"]:checked')).map(
        (cb) => cb.value
      );

      const mediaPayload = {
        title: mediaTitleInput.value.trim(),
        type,
        language: mediaLangSelect.value,
        release_year: Number(mediaYearInput.value),
        duration_info: mediaDurationInput.value.trim(),
        synopsis: mediaSynopsisInput.value.trim(),
        poster_url: mediaPosterInput.value.trim(),
        backdrop_url: mediaBackdropInput.value.trim(),
        is_featured: mediaFeaturedInput.checked,
        is_new: mediaIsNewInput.checked,
        categories,
        franchises
      };

      const filmSources = [];
      if (type === 'film') {
        filmSourcesList.querySelectorAll('.source-row').forEach((row) => {
          const name = row.querySelector('.source-name-input').value.trim();
          const url = row.querySelector('.source-url-input').value.trim();
          if (name && url) {
            if (!window.VostUI.sanitizeIframeUrl(url)) {
              throw new Error(`URL iframe invalide (${url}). Utilisez http:// ou https://.`);
            }
            filmSources.push({ server_name: name, iframe_url: url });
          }
        });
      }

      const seriesEpisodes = [];
      if (type === 'serie') {
        seriesEpisodesList.querySelectorAll('.episode-block').forEach((block) => {
          const season_number = Number(block.querySelector('.ep-season-input').value);
          const episode_number = Number(block.querySelector('.ep-number-input').value);
          const episode_title = block.querySelector('.ep-title-input').value.trim();
          const sources = [];

          block.querySelectorAll('.source-row').forEach((row) => {
            const name = row.querySelector('.source-name-input').value.trim();
            const url = row.querySelector('.source-url-input').value.trim();
            if (name && url) {
              if (!window.VostUI.sanitizeIframeUrl(url)) {
                throw new Error(`URL iframe invalide (${url}). Utilisez http:// ou https://.`);
              }
              sources.push({ server_name: name, iframe_url: url });
            }
          });

          seriesEpisodes.push({ season_number, episode_number, episode_title, sources });
        });
      }

      await window.VostAPI.saveMediaWithSources({
        id: mediaIdInput.value || null,
        mediaPayload,
        filmSources,
        seriesEpisodes
      });

      window.VostUI.invalidateSearchCache();
      window.VostUI.showToast(
        mediaIdInput.value ? 'Contenu mis à jour avec succès.' : 'Contenu ajouté au catalogue !',
        'success'
      );

      resetMediaForm();
      await loadCatalogTable();
    } catch (err) {
      console.error('Erreur sauvegarde média:', err);
      window.VostUI.showToast(err.message || 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Enregistrer dans le catalogue';
    }
  });

  // ========================================================================
  // TABLEAU CATALOGUE EXISTANT
  // ========================================================================
  function renderCatalogTable(filterText = '') {
    const q = filterText.trim().toLowerCase();
    const rows = q
      ? catalogItems.filter((m) => String(m.title || '').toLowerCase().includes(q))
      : catalogItems;

    if (mediaCountEl) mediaCountEl.textContent = String(rows.length);

    if (!rows.length) {
      mediaTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:24px;">Aucun titre trouvé.</td></tr>`;
      return;
    }

    mediaTbody.innerHTML = rows
      .map(
        (m) => `
        <tr>
          <td><img class="table-thumb" src="${window.VostUI.sanitizeImageUrl(m.poster_url)}" alt="${window.VostUI.escapeHtml(m.title)}" /></td>
          <td>
            <div style="font-weight:600;">${window.VostUI.escapeHtml(m.title)}</div>
            <div style="font-size:0.75rem; color:var(--text-muted);">${window.VostUI.escapeHtml(m.duration_info)}</div>
          </td>
          <td>${window.VostUI.formatTypeLabel(m.type)}</td>
          <td>${window.VostUI.escapeHtml(m.language)}</td>
          <td>${window.VostUI.escapeHtml(m.release_year)}</td>
          <td>${m.is_featured ? '<span class="dropdown-user-role">Oui</span>' : '—'}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="btn-secondary btn-edit-media" data-id="${window.VostUI.escapeHtml(m.id)}" style="padding:6px 12px; font-size:0.78rem;">Modifier</button>
              <button type="button" class="btn-danger btn-delete-media" data-id="${window.VostUI.escapeHtml(m.id)}" data-title="${window.VostUI.escapeHtml(m.title)}">Supprimer</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');

    mediaTbody.querySelectorAll('.btn-edit-media').forEach((btn) => {
      btn.addEventListener('click', () => loadMediaIntoForm(btn.dataset.id));
    });

    mediaTbody.querySelectorAll('.btn-delete-media').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const title = btn.dataset.title;
        if (!window.confirm(`Supprimer définitivement "${title}" et tous ses lecteurs ?`)) return;
        try {
          await window.VostAPI.deleteMedia(btn.dataset.id);
          window.VostUI.invalidateSearchCache();
          window.VostUI.showToast('Contenu supprimé.', 'success');
          if (mediaIdInput.value === btn.dataset.id) resetMediaForm();
          await loadCatalogTable();
        } catch (err) {
          window.VostUI.showToast(err.message || 'Erreur lors de la suppression.', 'error');
        }
      });
    });
  }

  async function loadMediaIntoForm(mediaId) {
    const item = catalogItems.find((m) => m.id === mediaId);
    if (!item) return;

    mediaIdInput.value = item.id;
    mediaTitleInput.value = item.title || '';
    mediaTypeSelect.value = item.type || 'film';
    mediaLangSelect.value = item.language || 'ENG';
    mediaYearInput.value = item.release_year || 2026;
    mediaDurationInput.value = item.duration_info || '';
    mediaFeaturedInput.checked = Boolean(item.is_featured);
    mediaIsNewInput.checked = Boolean(item.is_new);
    mediaSynopsisInput.value = item.synopsis || '';
    mediaPosterInput.value = item.poster_url || '';
    mediaBackdropInput.value = item.backdrop_url || '';

    updateImagePreview(item.poster_url, posterPreview);
    updateImagePreview(item.backdrop_url, backdropPreview);

    const cats = Array.isArray(item.categories) ? item.categories : [];
    const frans = Array.isArray(item.franchises) ? item.franchises : [];

    document.querySelectorAll('input[name="categories"]').forEach((cb) => {
      cb.checked = cats.includes(cb.value);
    });
    document.querySelectorAll('input[name="franchises"]').forEach((cb) => {
      cb.checked = frans.includes(cb.value);
    });

    mediaFormHeading.textContent = `Modifier : ${item.title}`;
    btnCancelEdit.classList.remove('hidden');
    toggleSourceMode();

    filmSourcesList.innerHTML = '';
    seriesEpisodesList.innerHTML = '';

    try {
      if (item.type === 'film') {
        const sources = await window.VostAPI.fetchFilmSources(item.id);
        if (sources.length) {
          sources.forEach((s) => filmSourcesList.appendChild(createSourceRowElement(s.server_name, s.iframe_url)));
        } else {
          filmSourcesList.appendChild(createSourceRowElement('Lecteur 1', ''));
        }
      } else {
        const episodes = await window.VostAPI.fetchSeriesEpisodesWithSources(item.id);
        if (episodes.length) {
          episodes.forEach((ep) => seriesEpisodesList.appendChild(createEpisodeBlockElement(ep)));
        }
      }
    } catch (err) {
      window.VostUI.showToast('Impossible de charger les lecteurs existants.', 'error');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadCatalogTable() {
    catalogItems = await window.VostAPI.fetchPublicMedia();
    renderCatalogTable(catalogSearchInput ? catalogSearchInput.value : '');
  }

  if (catalogSearchInput) {
    catalogSearchInput.addEventListener('input', (e) => {
      renderCatalogTable(e.target.value);
    });
  }

  // ========================================================================
  // ONGLET 2 : GESTION DES COMPTES UTILISATEURS (PRIVÉ)
  // ========================================================================
  function renderUsersTable() {
    if (usersCountEl) usersCountEl.textContent = String(usersList.length);

    if (!usersList.length) {
      usersTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">Aucun compte trouvé.</td></tr>`;
      return;
    }

    const myId = auth.user ? auth.user.id : '';

    usersTbody.innerHTML = usersList
      .map((u) => {
        const isSelf = u.id === myId;
        const created = u.created_at ? new Date(u.created_at).toLocaleDateString('fr-FR') : '—';
        return `
          <tr>
            <td style="font-weight:600;">${window.VostUI.escapeHtml(u.display_name || '—')} ${isSelf ? '<span style="color:var(--accent); font-size:0.75rem;">(Vous)</span>' : ''}</td>
            <td>${window.VostUI.escapeHtml(u.email)}</td>
            <td>
              <select class="form-select user-role-select" data-user-id="${window.VostUI.escapeHtml(u.id)}" style="width:auto; padding:5px 10px; font-size:0.8rem;" ${isSelf ? 'disabled' : ''}>
                <option value="user" ${u.role === 'user' ? 'selected' : ''}>Utilisateur</option>
                <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrateur</option>
              </select>
            </td>
            <td style="color:var(--text-secondary);">${created}</td>
            <td>
              ${
                isSelf
                  ? '<span style="color:var(--text-muted); font-size:0.78rem;">Session active</span>'
                  : `<button type="button" class="btn-danger btn-revoke-user" data-id="${window.VostUI.escapeHtml(u.id)}" data-email="${window.VostUI.escapeHtml(u.email)}">Révoquer</button>`
              }
            </td>
          </tr>
        `;
      })
      .join('');

    usersTbody.querySelectorAll('.user-role-select').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await window.VostAPI.updateUserRole(sel.dataset.userId, sel.value);
          window.VostUI.showToast('Rôle mis à jour.', 'success');
          await loadUsersTable();
        } catch (err) {
          window.VostUI.showToast(err.message || 'Erreur mise à jour rôle.', 'error');
          await loadUsersTable();
        }
      });
    });

    usersTbody.querySelectorAll('.btn-revoke-user').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`Révoquer et supprimer définitivement le compte "${btn.dataset.email}" ?`)) return;
        try {
          await window.VostAPI.deleteUserAccount(btn.dataset.id);
          window.VostUI.showToast('Compte révoqué.', 'success');
          await loadUsersTable();
        } catch (err) {
          window.VostUI.showToast(err.message || 'Erreur lors de la révocation.', 'error');
        }
      });
    });
  }

  async function loadUsersTable() {
    try {
      usersList = await window.VostAPI.fetchProfiles();
      renderUsersTable();
    } catch (err) {
      console.error('Erreur chargement comptes:', err);
      window.VostUI.showToast('Impossible de charger les comptes.', 'error');
    }
  }

  createUserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-create-user');
    const email = document.getElementById('new-user-email').value.trim();
    const password = document.getElementById('new-user-password').value;
    const displayName = document.getElementById('new-user-name').value.trim();
    const role = document.getElementById('new-user-role').value;

    btn.disabled = true;
    btn.textContent = 'Création...';

    try {
      await window.VostAPI.createUserAccount({ email, password, role, displayName });
      window.VostUI.showToast(`Compte créé pour ${email} (${role}).`, 'success');
      createUserForm.reset();
      await loadUsersTable();
    } catch (err) {
      console.error('Erreur création compte:', err);
      window.VostUI.showToast(err.message || 'Erreur lors de la création du compte.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Créer le compte';
    }
  });

  // Initialisation Admin
  renderTaxonomyPills();
  resetMediaForm();
  await Promise.all([loadCatalogTable(), loadUsersTable()]);
})();
