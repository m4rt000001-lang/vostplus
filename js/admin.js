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
  const mediaPlayerNoteInput = document.getElementById('media-player-note');
  const mediaTmdbIdInput = document.getElementById('media-tmdb-id');
  const mediaTmdbRatingInput = document.getElementById('media-tmdb-rating');
  const mediaTmdbVotesInput = document.getElementById('media-tmdb-votes');
  const mediaTmdbReviewInput = document.getElementById('media-tmdb-review');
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

  // Éléments DOM Bandeau & Taxonomies (Onglet 2)
  const bannerForm = document.getElementById('banner-settings-form');
  const bannerTextInput = document.getElementById('banner-text');

  const addCategoryForm = document.getElementById('add-category-form');
  const newCategoryNameInput = document.getElementById('new-category-name');
  const adminCategoriesListEl = document.getElementById('admin-categories-list');
  const adminCategoriesCountEl = document.getElementById('admin-categories-count');

  const addFranchiseForm = document.getElementById('add-franchise-form');
  const newFranchiseNameInput = document.getElementById('new-franchise-name');
  const newFranchiseLogoInput = document.getElementById('new-franchise-logo');
  const adminFranchisesListEl = document.getElementById('admin-franchises-list');
  const adminFranchisesCountEl = document.getElementById('admin-franchises-count');

  // Éléments DOM Comptes (Onglet 3)
  const createUserForm = document.getElementById('create-user-form');
  const usersTbody = document.getElementById('admin-users-tbody');
  const usersCountEl = document.getElementById('admin-users-count');

  let catalogItems = [];
  let usersList = [];
  let categoriesList = [];
  let franchisesList = [];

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
  function renderTaxonomyPills(selectedCats = null, selectedFrans = null) {
    const catBox = document.getElementById('admin-categories-box');
    const franBox = document.getElementById('admin-franchises-box');

    const prevCats =
      selectedCats ||
      Array.from(document.querySelectorAll('input[name="categories"]:checked')).map((cb) => cb.value);
    const prevFrans =
      selectedFrans ||
      Array.from(document.querySelectorAll('input[name="franchises"]:checked')).map((cb) => cb.value);

    if (catBox) {
      catBox.innerHTML = categoriesList.length
        ? categoriesList
            .map(
              (cat) => `
              <label class="pill-checkbox">
                <input type="checkbox" name="categories" value="${window.VostUI.escapeHtml(cat.name)}" ${prevCats.includes(cat.name) ? 'checked' : ''} />
                <span>${window.VostUI.escapeHtml(cat.name)}</span>
              </label>
            `
            )
            .join('')
        : '<span style="color:var(--text-muted); font-size:0.82rem;">Aucune catégorie créée.</span>';
    }

    if (franBox) {
      franBox.innerHTML = franchisesList.length
        ? franchisesList
            .map((fran) => {
              const logo = window.VostUI.sanitizeImageUrl(fran.logo_url);
              return `
                <label class="pill-checkbox">
                  <input type="checkbox" name="franchises" value="${window.VostUI.escapeHtml(fran.name)}" ${prevFrans.includes(fran.name) ? 'checked' : ''} />
                  ${logo ? `<img src="${window.VostUI.escapeHtml(logo)}" alt="" class="franchise-logo-mini" />` : ''}
                  <span>${window.VostUI.escapeHtml(fran.name)}</span>
                </label>
              `;
            })
            .join('')
        : '<span style="color:var(--text-muted); font-size:0.82rem;">Aucune franchise créée.</span>';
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
  // IMPORTANT : désactiver les champs de la section masquée pour éviter
  // que la validation HTML5 bloque silencieusement le bouton "Enregistrer".
  // ========================================================================
  function toggleSourceMode() {
    const isSerie = mediaTypeSelect.value === 'serie';
    filmSourcesSection.classList.toggle('hidden', isSerie);
    seriesEpisodesSection.classList.toggle('hidden', !isSerie);

    filmSourcesSection.querySelectorAll('input').forEach((inp) => {
      inp.disabled = isSerie;
    });
    seriesEpisodesSection.querySelectorAll('input').forEach((inp) => {
      inp.disabled = !isSerie;
    });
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
    const epNote = epData.episode_note || '';
    const sources =
      Array.isArray(epData.sources) && epData.sources.length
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
      <div class="form-group">
        <label class="form-label">Note / Information lecteur pour cet épisode (optionnel)</label>
        <input type="text" class="form-input ep-note-input" placeholder="Ex: Nécessite un VPN, VOSTFR incrustée..." value="${window.VostUI.escapeHtml(epNote)}" />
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
      toggleSourceMode();
    });

    block.querySelector('.btn-remove-episode').addEventListener('click', () => block.remove());
    return block;
  }

  btnAddFilmSource.addEventListener('click', () => {
    const nextNum = filmSourcesList.children.length + 1;
    filmSourcesList.appendChild(createSourceRowElement(`Lecteur ${nextNum}`, ''));
    toggleSourceMode();
  });

  btnAddEpisode.addEventListener('click', () => {
    seriesEpisodesList.appendChild(createEpisodeBlockElement());
    toggleSourceMode();
  });

  function resetMediaForm() {
    mediaForm.reset();
    mediaIdInput.value = '';
    mediaYearInput.value = 2026;
    mediaIsNewInput.checked = true;
    mediaFeaturedInput.checked = false;
    if (mediaPlayerNoteInput) mediaPlayerNoteInput.value = '';
    if (mediaTmdbIdInput) mediaTmdbIdInput.value = '';
    if (mediaTmdbRatingInput) mediaTmdbRatingInput.value = '';
    if (mediaTmdbVotesInput) mediaTmdbVotesInput.value = '';
    if (mediaTmdbReviewInput) mediaTmdbReviewInput.value = '';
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
      const title = mediaTitleInput.value.trim();
      const releaseYear = Number(mediaYearInput.value);
      const durationInfo = mediaDurationInput.value.trim();
      const posterUrl = mediaPosterInput.value.trim();

      if (!title) throw new Error('Le titre est obligatoire.');
      if (!Number.isInteger(releaseYear) || releaseYear < 1900 || releaseYear > 2100) {
        throw new Error('Année de sortie invalide (entre 1900 et 2100).');
      }
      if (!durationInfo) throw new Error('La durée / info est obligatoire.');
      if (!posterUrl) throw new Error("L'URL de l'image verticale est obligatoire.");

      const categories = Array.from(document.querySelectorAll('input[name="categories"]:checked')).map(
        (cb) => cb.value
      );
      const franchises = Array.from(document.querySelectorAll('input[name="franchises"]:checked')).map(
        (cb) => cb.value
      );

      let tmdbRatingVal = null;
      if (mediaTmdbRatingInput && mediaTmdbRatingInput.value.trim() !== '') {
        tmdbRatingVal = Number(mediaTmdbRatingInput.value);
        if (Number.isNaN(tmdbRatingVal) || tmdbRatingVal < 0 || tmdbRatingVal > 10) {
          throw new Error('La note TMDB doit être comprise entre 0 et 10.');
        }
        tmdbRatingVal = Math.round(tmdbRatingVal * 10) / 10;
      }

      let tmdbVotesVal = 0;
      if (mediaTmdbVotesInput && mediaTmdbVotesInput.value.trim() !== '') {
        tmdbVotesVal = Number(mediaTmdbVotesInput.value);
        if (!Number.isInteger(tmdbVotesVal) || tmdbVotesVal < 0) {
          throw new Error('Le nombre de votes TMDB doit être un entier positif.');
        }
      }

      const mediaPayload = {
        title,
        type,
        language: mediaLangSelect.value,
        release_year: releaseYear,
        duration_info: durationInfo,
        synopsis: mediaSynopsisInput.value.trim(),
        player_note: mediaPlayerNoteInput ? mediaPlayerNoteInput.value.trim() : '',
        tmdb_id: mediaTmdbIdInput ? mediaTmdbIdInput.value.trim() : '',
        tmdb_rating: tmdbRatingVal,
        tmdb_vote_count: tmdbVotesVal,
        tmdb_review: mediaTmdbReviewInput ? mediaTmdbReviewInput.value.trim() : '',
        poster_url: posterUrl,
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
          } else if (name || url) {
            throw new Error('Complétez le nom et l’URL de chaque lecteur du film.');
          }
        });
      }

      const seriesEpisodes = [];
      if (type === 'serie') {
        const episodeBlocks = seriesEpisodesList.querySelectorAll('.episode-block');
        episodeBlocks.forEach((block, epIdx) => {
          const season_number = Number(block.querySelector('.ep-season-input').value);
          const episode_number = Number(block.querySelector('.ep-number-input').value);
          const episode_title = block.querySelector('.ep-title-input').value.trim();
          const episode_note = block.querySelector('.ep-note-input')
            ? block.querySelector('.ep-note-input').value.trim()
            : '';

          if (!Number.isInteger(season_number) || season_number < 1) {
            throw new Error(`Numéro de saison invalide pour le bloc épisode #${epIdx + 1}.`);
          }
          if (!Number.isInteger(episode_number) || episode_number < 1) {
            throw new Error(`Numéro d'épisode invalide pour le bloc épisode #${epIdx + 1}.`);
          }

          const sources = [];
          block.querySelectorAll('.source-row').forEach((row) => {
            const name = row.querySelector('.source-name-input').value.trim();
            const url = row.querySelector('.source-url-input').value.trim();
            if (name && url) {
              if (!window.VostUI.sanitizeIframeUrl(url)) {
                throw new Error(
                  `URL iframe invalide (${url}) dans Saison ${season_number} Épisode ${episode_number}. Utilisez http:// ou https://.`
                );
              }
              sources.push({ server_name: name, iframe_url: url });
            } else if (name || url) {
              throw new Error(
                `Complétez le nom et l'URL de chaque lecteur dans Saison ${season_number} Épisode ${episode_number}.`
              );
            }
          });

          seriesEpisodes.push({
            season_number,
            episode_number,
            episode_title,
            episode_note,
            sources
          });
        });
      }

      const isEdit = Boolean(mediaIdInput.value);
      await window.VostAPI.saveMediaWithSources({
        id: mediaIdInput.value || null,
        mediaPayload,
        filmSources,
        seriesEpisodes
      });

      window.VostUI.invalidateSearchCache();
      window.VostUI.showToast(
        isEdit ? 'Contenu mis à jour avec succès.' : 'Contenu ajouté au catalogue !',
        'success'
      );

      resetMediaForm();
      await loadCatalogTable();
    } catch (err) {
      console.error('Erreur sauvegarde média (Film/Série) :', err);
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
          console.error('Erreur suppression média :', err);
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
    if (mediaPlayerNoteInput) mediaPlayerNoteInput.value = item.player_note || '';
    if (mediaTmdbIdInput) mediaTmdbIdInput.value = item.tmdb_id || '';
    if (mediaTmdbRatingInput) {
      mediaTmdbRatingInput.value =
        item.tmdb_rating !== null && item.tmdb_rating !== undefined ? item.tmdb_rating : '';
    }
    if (mediaTmdbVotesInput) {
      mediaTmdbVotesInput.value = item.tmdb_vote_count ? item.tmdb_vote_count : '';
    }
    if (mediaTmdbReviewInput) mediaTmdbReviewInput.value = item.tmdb_review || '';
    mediaPosterInput.value = item.poster_url || '';
    mediaBackdropInput.value = item.backdrop_url || '';

    updateImagePreview(item.poster_url, posterPreview);
    updateImagePreview(item.backdrop_url, backdropPreview);

    const cats = Array.isArray(item.categories) ? item.categories : [];
    const frans = Array.isArray(item.franchises) ? item.franchises : [];
    renderTaxonomyPills(cats, frans);

    mediaFormHeading.textContent = `Modifier : ${item.title}`;
    btnCancelEdit.classList.remove('hidden');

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
      console.error('Erreur chargement lecteurs existants :', err);
      window.VostUI.showToast('Impossible de charger les lecteurs existants.', 'error');
    }

    toggleSourceMode();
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
  // ONGLET 2 : BANDEAU HÉROS & GESTION DYNAMIQUE CATÉGORIES / FRANCHISES
  // ========================================================================
  async function loadBannerSettings() {
    try {
      const val = await window.VostAPI.fetchSetting('hero_banner');
      if (val && bannerTextInput) {
        bannerTextInput.value = val.text || '';
      }
    } catch (err) {
      console.error('Erreur chargement bandeau:', err);
    }
  }

  if (bannerForm) {
    bannerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('btn-save-banner');
      const nextText = bannerTextInput.value.trim();
      if (!nextText) {
        window.VostUI.showToast('Le texte du bandeau persistant est obligatoire.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Enregistrement...';
      try {
        await window.VostAPI.saveSetting('hero_banner', {
          enabled: true,
          text: nextText
        });
        window.VostUI.renderPersistentBanner(nextText);
        window.VostUI.showToast('Bandeau persistant mis à jour.', 'success');
      } catch (err) {
        console.error('Erreur sauvegarde bandeau:', err);
        window.VostUI.showToast(err.message || 'Erreur lors de la sauvegarde du bandeau.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Enregistrer le bandeau';
      }
    });
  }

  function renderAdminCategories() {
    if (adminCategoriesCountEl) adminCategoriesCountEl.textContent = String(categoriesList.length);
    if (!adminCategoriesListEl) return;

    if (!categoriesList.length) {
      adminCategoriesListEl.innerHTML =
        '<p style="color:var(--text-muted); font-size:0.84rem;">Aucune catégorie.</p>';
      return;
    }

    adminCategoriesListEl.innerHTML = categoriesList
      .map(
        (cat) => `
        <div class="taxonomy-item-row" data-cat-id="${window.VostUI.escapeHtml(cat.id)}">
          <span style="flex:1; font-weight:600; font-size:0.88rem;">${window.VostUI.escapeHtml(cat.name)}</span>
          <button type="button" class="btn-secondary btn-rename-cat" data-id="${window.VostUI.escapeHtml(cat.id)}" data-name="${window.VostUI.escapeHtml(cat.name)}" style="padding:5px 10px; font-size:0.76rem;">Renommer</button>
          <button type="button" class="btn-danger btn-delete-cat" data-id="${window.VostUI.escapeHtml(cat.id)}" data-name="${window.VostUI.escapeHtml(cat.name)}" style="padding:5px 10px; font-size:0.76rem;">Supprimer</button>
        </div>
      `
      )
      .join('');

    adminCategoriesListEl.querySelectorAll('.btn-rename-cat').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextName = window.prompt('Nouveau nom pour la catégorie :', btn.dataset.name);
        if (!nextName || nextName.trim() === btn.dataset.name) return;
        try {
          await window.VostAPI.renameCategory(btn.dataset.id, nextName.trim());
          window.VostUI.showToast('Catégorie renommée.', 'success');
          await reloadTaxonomies();
          await loadCatalogTable();
        } catch (err) {
          console.error('Erreur renommage catégorie:', err);
          window.VostUI.showToast(err.message || 'Erreur lors du renommage.', 'error');
        }
      });
    });

    adminCategoriesListEl.querySelectorAll('.btn-delete-cat').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`Supprimer la catégorie "${btn.dataset.name}" ? Elle sera retirée des fiches associées.`)) {
          return;
        }
        try {
          await window.VostAPI.deleteCategory(btn.dataset.id);
          window.VostUI.showToast('Catégorie supprimée.', 'success');
          await reloadTaxonomies();
          await loadCatalogTable();
        } catch (err) {
          console.error('Erreur suppression catégorie:', err);
          window.VostUI.showToast(err.message || 'Erreur lors de la suppression.', 'error');
        }
      });
    });
  }

  function renderAdminFranchises() {
    if (adminFranchisesCountEl) adminFranchisesCountEl.textContent = String(franchisesList.length);
    if (!adminFranchisesListEl) return;

    if (!franchisesList.length) {
      adminFranchisesListEl.innerHTML =
        '<p style="color:var(--text-muted); font-size:0.84rem;">Aucune franchise.</p>';
      return;
    }

    adminFranchisesListEl.innerHTML = franchisesList
      .map((fran) => {
        const logo = window.VostUI.sanitizeImageUrl(fran.logo_url);
        return `
          <div class="taxonomy-item-row" data-fran-id="${window.VostUI.escapeHtml(fran.id)}">
            ${logo ? `<img src="${window.VostUI.escapeHtml(logo)}" alt="" class="franchise-logo-mini" style="width:22px;height:22px;" />` : ''}
            <span style="flex:1; font-weight:600; font-size:0.88rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${window.VostUI.escapeHtml(fran.name)}</span>
            <button type="button" class="btn-secondary btn-edit-fran" data-id="${window.VostUI.escapeHtml(fran.id)}" data-name="${window.VostUI.escapeHtml(fran.name)}" data-logo="${window.VostUI.escapeHtml(fran.logo_url || '')}" style="padding:5px 10px; font-size:0.76rem;">Modifier</button>
            <button type="button" class="btn-danger btn-delete-fran" data-id="${window.VostUI.escapeHtml(fran.id)}" data-name="${window.VostUI.escapeHtml(fran.name)}" style="padding:5px 10px; font-size:0.76rem;">Supprimer</button>
          </div>
        `;
      })
      .join('');

    adminFranchisesListEl.querySelectorAll('.btn-edit-fran').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextName = window.prompt('Nouveau nom pour la franchise :', btn.dataset.name);
        if (!nextName || !nextName.trim()) return;
        const nextLogo = window.prompt(
          'URL du logo/icône (laissez vide pour aucun) :',
          btn.dataset.logo || ''
        );
        if (nextLogo === null) return;
        try {
          await window.VostAPI.updateFranchise(btn.dataset.id, nextName.trim(), nextLogo.trim());
          window.VostUI.showToast('Franchise mise à jour.', 'success');
          await reloadTaxonomies();
          await loadCatalogTable();
        } catch (err) {
          console.error('Erreur mise à jour franchise:', err);
          window.VostUI.showToast(err.message || 'Erreur lors de la mise à jour.', 'error');
        }
      });
    });

    adminFranchisesListEl.querySelectorAll('.btn-delete-fran').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm(`Supprimer la franchise "${btn.dataset.name}" ? Elle sera retirée des fiches associées.`)) {
          return;
        }
        try {
          await window.VostAPI.deleteFranchise(btn.dataset.id);
          window.VostUI.showToast('Franchise supprimée.', 'success');
          await reloadTaxonomies();
          await loadCatalogTable();
        } catch (err) {
          console.error('Erreur suppression franchise:', err);
          window.VostUI.showToast(err.message || 'Erreur lors de la suppression.', 'error');
        }
      });
    });
  }

  async function reloadTaxonomies() {
    [categoriesList, franchisesList] = await Promise.all([
      window.VostAPI.fetchCategories(),
      window.VostAPI.fetchFranchises()
    ]);
    renderTaxonomyPills();
    renderAdminCategories();
    renderAdminFranchises();
  }

  if (addCategoryForm) {
    addCategoryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = newCategoryNameInput.value.trim();
      if (!name) return;
      try {
        await window.VostAPI.createCategory(name);
        newCategoryNameInput.value = '';
        window.VostUI.showToast(`Catégorie "${name}" ajoutée.`, 'success');
        await reloadTaxonomies();
      } catch (err) {
        console.error('Erreur ajout catégorie:', err);
        window.VostUI.showToast(err.message || "Erreur lors de l'ajout.", 'error');
      }
    });
  }

  if (addFranchiseForm) {
    addFranchiseForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = newFranchiseNameInput.value.trim();
      const logoUrl = newFranchiseLogoInput.value.trim();
      if (!name) return;
      try {
        await window.VostAPI.createFranchise(name, logoUrl);
        newFranchiseNameInput.value = '';
        newFranchiseLogoInput.value = '';
        window.VostUI.showToast(`Franchise "${name}" ajoutée.`, 'success');
        await reloadTaxonomies();
      } catch (err) {
        console.error('Erreur ajout franchise:', err);
        window.VostUI.showToast(err.message || "Erreur lors de l'ajout.", 'error');
      }
    });
  }

  // ========================================================================
  // ONGLET 3 : GESTION DES COMPTES UTILISATEURS (PRIVÉ)
  // ========================================================================
  function renderUsersTable() {
    if (usersCountEl) usersCountEl.textContent = String(usersList.length);

    if (!usersList.length) {
      usersTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">Aucun compte trouvé.</td></tr>`;
      return;
    }

    const myId = auth.user ? auth.user.id : '';

    usersTbody.innerHTML = usersList
      .map((u) => {
        const isSelf = u.id === myId;
        const created = u.created_at ? new Date(u.created_at).toLocaleDateString('fr-FR') : '—';
        const statusHtml = u.must_set_password
          ? '<span class="status-pill pending">Mot de passe à définir</span>'
          : '<span class="status-pill active">Actif</span>';

        return `
          <tr>
            <td style="font-weight:600;">${window.VostUI.escapeHtml(u.display_name || '—')} ${isSelf ? '<span style="color:var(--accent); font-size:0.75rem;">(Vous)</span>' : ''}</td>
            <td>${window.VostUI.escapeHtml(u.email)}</td>
            <td>${statusHtml}</td>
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
                  : `<div class="table-actions">
                       ${
                         u.must_set_password
                           ? `<button type="button" class="btn-secondary btn-resend-invite" data-email="${window.VostUI.escapeHtml(u.email)}" style="padding:6px 10px; font-size:0.76rem;">Renvoyer lien</button>`
                           : ''
                       }
                       <button type="button" class="btn-danger btn-revoke-user" data-id="${window.VostUI.escapeHtml(u.id)}" data-email="${window.VostUI.escapeHtml(u.email)}">Révoquer</button>
                     </div>`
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

    usersTbody.querySelectorAll('.btn-resend-invite').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const email = btn.dataset.email;
        btn.disabled = true;
        try {
          await window.VostAPI.sendFirstLoginLink(email);
          window.VostUI.showToast(`Lien de première connexion envoyé à ${email}.`, 'success');
        } catch (err) {
          window.VostUI.showToast(err.message || "Erreur lors de l'envoi du lien.", 'error');
        } finally {
          btn.disabled = false;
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

    btn.disabled = true;
    btn.textContent = 'Création...';

    try {
      const result = await window.VostAPI.createInvitedUser(email);
      if (result.emailSent) {
        window.VostUI.showToast(
          `Compte créé pour ${email}. Un e-mail pour définir son mot de passe a été envoyé.`,
          'success'
        );
      } else {
        window.VostUI.showToast(
          `Compte créé pour ${email}, mais e-mail non envoyé (${result.emailError}). L'utilisateur peut utiliser "Première connexion".`,
          'info'
        );
      }
      createUserForm.reset();
      await loadUsersTable();
    } catch (err) {
      console.error('Erreur création compte:', err);
      window.VostUI.showToast(err.message || 'Erreur lors de la création du compte.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Ajouter & envoyer le lien';
    }
  });

  // Initialisation Admin
  await reloadTaxonomies();
  resetMediaForm();
  await Promise.all([loadCatalogTable(), loadUsersTable(), loadBannerSettings()]);
})();
