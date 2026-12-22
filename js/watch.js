/**
 * VOST+ — Page Lecteur style Anime-Sama (watch.html)
 * VERROUILLAGE STRICT : aucune requête vers les tables de liens vidéo
 * et aucun élément de lecteur dans le DOM tant que l'utilisateur n'est pas connecté.
 */
(async function () {
  let currentAuth = await window.VostUI.initCommonUI();

  const urlParams = new URLSearchParams(window.location.search);
  const mediaId = urlParams.get('id');

  const bannerBg = document.getElementById('watch-banner-bg');
  const headerContent = document.getElementById('watch-header-content');
  const playerRoot = document.getElementById('player-root');

  let currentMedia = null;
  let filmSources = [];
  let episodesList = [];
  let activeSeason = 1;
  let activeEpisodeId = null;
  let activeServerIndex = 0;

  let watchProgress = null;
  let hasActivePlayer = false;
  let totalTrackedSeconds = 0;
  let pendingWatchSeconds = 0;
  let lastRecordedContextKey = '';
  let currentWatchContext = null;
  let watchTimerId = null;

  function renderPlayerNoteBanner(notes) {
    const cleanNotes = (notes || []).map((n) => String(n || '').trim()).filter(Boolean);
    if (!cleanNotes.length) return '';

    return `
      <div class="player-note-banner" role="note">
        <svg class="player-note-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
        </svg>
        <div class="player-note-content">
          <span class="player-note-label">Information lecteur :</span>
          <span>${cleanNotes.map((n) => window.VostUI.escapeHtml(n)).join(' — ')}</span>
        </div>
      </div>
    `;
  }

  function renderMediaHeader(media) {
    document.title = `VOST+ — ${media.title}`;
    const bgUrl = window.VostUI.sanitizeImageUrl(media.backdrop_url || media.poster_url);
    const posterUrl = window.VostUI.sanitizeImageUrl(media.poster_url);

    if (bannerBg && bgUrl) {
      bannerBg.style.backgroundImage = `url("${bgUrl}")`;
    }

    const categories = Array.isArray(media.categories) ? media.categories : [];
    const franchises = Array.isArray(media.franchises) ? media.franchises : [];

    const categoryTagsHtml = categories
      .map(
        (cat) =>
          `<a href="./catalogue.html?category=${encodeURIComponent(cat)}" class="tag-link">${window.VostUI.escapeHtml(cat)}</a>`
      )
      .join('');

    const franchiseTagsHtml = franchises
      .map(
        (fran) =>
          `<a href="./catalogue.html?franchise=${encodeURIComponent(fran)}" class="tag-link" style="border-color:rgba(233,30,99,0.35); color:#FF80AB;">${window.VostUI.escapeHtml(fran)}</a>`
      )
      .join('');

    const tmdbHasScore =
      media.tmdb_rating !== null && media.tmdb_rating !== undefined && media.tmdb_rating !== '';
    const tmdbScoreNum = tmdbHasScore ? Number(media.tmdb_rating) : null;
    const tmdbScoreDisplay =
      tmdbScoreNum !== null && !Number.isNaN(tmdbScoreNum) && tmdbScoreNum > 0
        ? `${tmdbScoreNum.toFixed(1)}/10`
        : null;
    const tmdbVotes = Number(media.tmdb_vote_count || 0);
    const tmdbVotesLabel =
      tmdbVotes > 0 ? `(${tmdbVotes.toLocaleString('fr-FR')} vote${tmdbVotes > 1 ? 's' : ''})` : '';
    const tmdbReview = String(media.tmdb_review || '').trim();
    const tmdbUrl = window.VostUI.buildTmdbUrl(media.tmdb_id, media.type);

    const tmdbSectionHtml =
      tmdbScoreDisplay || tmdbReview || tmdbUrl
        ? `
          <div class="watch-tmdb-box">
            <div class="watch-tmdb-header">
              <span class="tmdb-pill">TMDB</span>
              ${
                tmdbScoreDisplay
                  ? `<span class="tmdb-score"><span class="rating-summary-star">★</span> ${window.VostUI.escapeHtml(tmdbScoreDisplay)}</span>`
                  : `<span class="tmdb-score-muted">Données TMDB</span>`
              }
              ${tmdbVotesLabel ? `<span class="rating-votes-count">${window.VostUI.escapeHtml(tmdbVotesLabel)}</span>` : ''}
              ${
                tmdbUrl
                  ? `<a href="${window.VostUI.escapeHtml(tmdbUrl)}" target="_blank" rel="noopener noreferrer" class="tmdb-ext-link">Voir sur TMDB ↗</a>`
                  : ''
              }
            </div>
            ${
              tmdbReview
                ? `<blockquote class="tmdb-review-quote">${window.VostUI.escapeHtml(tmdbReview)}</blockquote>`
                : ''
            }
          </div>
        `
        : '';

    headerContent.innerHTML = `
      <img class="watch-poster" src="${posterUrl}" alt="${window.VostUI.escapeHtml(media.title)}" />
      <div>
        <h1 class="watch-info-title">${window.VostUI.escapeHtml(media.title)}</h1>
        <div class="watch-badges">
          <span class="info-badge accent">${window.VostUI.escapeHtml(window.VostUI.formatLanguageLabel(media.language))} (${window.VostUI.escapeHtml(media.language)})</span>
          <span class="info-badge">${window.VostUI.formatTypeLabel(media.type)}</span>
          <span class="info-badge">${window.VostUI.escapeHtml(media.release_year)}</span>
          <span class="info-badge">${window.VostUI.escapeHtml(media.duration_info)}</span>
        </div>
        ${
          categoryTagsHtml || franchiseTagsHtml
            ? `<div class="watch-tags">${categoryTagsHtml}${franchiseTagsHtml}</div>`
            : ''
        }
        <p class="watch-synopsis">${window.VostUI.escapeHtml(media.synopsis || 'Aucun synopsis renseigné.')}</p>
        ${tmdbSectionHtml}
      </div>
    `;
  }

  function flushWatchTime(forceKeepalive = false) {
    if (!currentWatchContext || !currentAuth || !currentAuth.isLoggedIn) return;
    if (pendingWatchSeconds <= 0) return;

    const addSec = pendingWatchSeconds;
    pendingWatchSeconds = 0;

    if (forceKeepalive && window.VostAPI.recordWatchActivity) {
      window.VostAPI.recordWatchActivity({
        ...currentWatchContext,
        addSeconds: addSec
      });
      return;
    }

    window.VostAPI.recordWatchActivity({
      ...currentWatchContext,
      addSeconds: addSec
    });
  }

  function updateLiveWatchDisplay() {
    const el = document.getElementById('watch-time-live');
    if (el) {
      el.textContent = window.VostUI.formatWatchDuration(totalTrackedSeconds);
    }
  }

  function ensureWatchTimerStarted() {
    if (watchTimerId) return;
    watchTimerId = setInterval(() => {
      if (!hasActivePlayer || !currentAuth || !currentAuth.isLoggedIn) return;
      if (document.visibilityState !== 'visible') return;

      totalTrackedSeconds += 1;
      pendingWatchSeconds += 1;
      updateLiveWatchDisplay();

      if (pendingWatchSeconds >= 20) {
        flushWatchTime(false);
      }
    }, 1000);
  }

  function stopWatchTimer() {
    flushWatchTime(false);
    hasActivePlayer = false;
    currentWatchContext = null;
    lastRecordedContextKey = '';
    if (watchTimerId) {
      clearInterval(watchTimerId);
      watchTimerId = null;
    }
  }

  function syncActiveWatchContext(ctx) {
    currentWatchContext = ctx;
    hasActivePlayer = true;
    ensureWatchTimerStarted();

    const key = `${ctx.mediaId}|${ctx.episodeId || 'film'}|${ctx.serverName || ''}`;
    if (key !== lastRecordedContextKey) {
      lastRecordedContextKey = key;
      const carrySeconds = pendingWatchSeconds;
      pendingWatchSeconds = 0;
      window.VostAPI.recordWatchActivity({
        ...ctx,
        addSeconds: carrySeconds
      });
    }
  }

  function renderLockedBox() {
    // Nettoyage total : aucune trace de sélecteurs ni d'iframe dans le DOM
    playerRoot.innerHTML = `
      <div class="lock-card">
        <div class="lock-icon-wrap" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
        </div>
        <h2 class="lock-title">Contenu réservé aux membres</h2>
        <p class="lock-message">
          Accès privé : Vous devez être connecté avec un compte membre pour accéder aux lecteurs de films et séries.
        </p>
        <button id="btn-watch-login" class="btn-primary" type="button">
          Se connecter
        </button>
      </div>
    `;

    const loginBtn = document.getElementById('btn-watch-login');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => window.VostUI.openLoginModal());
    }
  }

  function renderUnlockedPlayer() {
    if (!currentMedia) return;

    if (currentMedia.type === 'film') {
      if (!filmSources.length) {
        hasActivePlayer = false;
        playerRoot.innerHTML = `
          <div class="anime-player-shell">
            <div class="empty-state" style="border:none; padding:32px 16px;">
              <h3>Aucun lecteur configuré pour ce film</h3>
              <p>L'administrateur n'a pas encore ajouté de source iframe pour ce titre.</p>
            </div>
          </div>
        `;
        return;
      }

      if (activeServerIndex >= filmSources.length) activeServerIndex = 0;
      const activeSource = filmSources[activeServerIndex];
      const safeIframeSrc = window.VostUI.sanitizeIframeUrl(activeSource.iframe_url);

      playerRoot.innerHTML = `
        <div class="anime-player-shell">
          <div class="servers-bar">
            <span class="servers-label">Lecteurs :</span>
            ${filmSources
              .map(
                (src, idx) => `
                <button type="button" class="server-btn ${idx === activeServerIndex ? 'active' : ''}" data-server-idx="${idx}">
                  ${window.VostUI.escapeHtml(src.server_name)}
                </button>
              `
              )
              .join('')}
          </div>

          ${renderPlayerNoteBanner([currentMedia.player_note])}

          <div class="video-frame-container">
            ${
              safeIframeSrc
                ? `<iframe src="${window.VostUI.escapeHtml(safeIframeSrc)}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer" loading="lazy"></iframe>`
                : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);">URL de lecteur invalide.</div>`
            }
          </div>

          <div class="player-notice">
            <span>Source active : <strong>${window.VostUI.escapeHtml(activeSource.server_name)}</strong></span>
            <span>Suivi actif • Temps cumulé : <strong id="watch-time-live">${window.VostUI.formatWatchDuration(totalTrackedSeconds)}</strong> • <a href="./profil.html" style="color:var(--accent); text-decoration:underline;">Mon suivi</a></span>
          </div>
        </div>
      `;

      if (safeIframeSrc) {
        syncActiveWatchContext({
          mediaId: currentMedia.id,
          episodeId: null,
          seasonNumber: null,
          episodeNumber: null,
          serverName: activeSource.server_name
        });
      } else {
        hasActivePlayer = false;
      }

      playerRoot.querySelectorAll('.server-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeServerIndex = Number(btn.dataset.serverIdx);
          renderUnlockedPlayer();
        });
      });
      return;
    }

    // Cas SÉRIE (style Anime-Sama)
    if (!episodesList.length) {
      hasActivePlayer = false;
      playerRoot.innerHTML = `
        <div class="anime-player-shell">
          <div class="empty-state" style="border:none; padding:32px 16px;">
            <h3>Aucun épisode configuré pour cette série</h3>
            <p>L'administrateur n'a pas encore ajouté d'épisodes ou de sources iframe.</p>
          </div>
        </div>
      `;
      return;
    }

    const seasons = Array.from(new Set(episodesList.map((e) => e.season_number))).sort((a, b) => a - b);
    if (!seasons.includes(activeSeason)) activeSeason = seasons[0];

    const seasonEpisodes = episodesList.filter((e) => e.season_number === activeSeason);
    let currentEpIdx = seasonEpisodes.findIndex((e) => e.id === activeEpisodeId);
    if (currentEpIdx === -1) {
      currentEpIdx = 0;
      activeEpisodeId = seasonEpisodes[0].id;
    }
    const activeEp = seasonEpisodes[currentEpIdx];
    const epSources = Array.isArray(activeEp.sources) ? activeEp.sources : [];

    if (activeServerIndex >= epSources.length) activeServerIndex = 0;
    const activeSource = epSources[activeServerIndex] || null;
    const safeIframeSrc = activeSource ? window.VostUI.sanitizeIframeUrl(activeSource.iframe_url) : '';

    playerRoot.innerHTML = `
      <div class="anime-player-shell">
        <!-- Sélecteur de Saison -->
        <div class="seasons-tabs" role="tablist" aria-label="Saisons">
          ${seasons
            .map(
              (s) => `
              <button type="button" class="season-tab-btn ${s === activeSeason ? 'active' : ''}" data-season="${s}">
                Saison ${s}
              </button>
            `
            )
            .join('')}
        </div>

        <!-- Sélecteur d'Épisode -->
        <div class="episode-controls-bar">
          <button id="btn-prev-ep" type="button" class="btn-secondary" ${currentEpIdx <= 0 ? 'disabled' : ''}>
            ‹ Épisode précédent
          </button>

          <select id="episode-select" class="episode-select" aria-label="Sélectionner un épisode">
            ${seasonEpisodes
              .map((ep) => {
                const titleSuffix = ep.episode_title ? ` — ${window.VostUI.escapeHtml(ep.episode_title)}` : '';
                return `<option value="${window.VostUI.escapeHtml(ep.id)}" ${ep.id === activeEp.id ? 'selected' : ''}>Épisode ${ep.episode_number}${titleSuffix}</option>`;
              })
              .join('')}
          </select>

          <button id="btn-next-ep" type="button" class="btn-secondary" ${currentEpIdx >= seasonEpisodes.length - 1 ? 'disabled' : ''}>
            Épisode suivant ›
          </button>
        </div>

        <!-- Sélecteur de Lecteur / Serveur -->
        <div class="servers-bar">
          <span class="servers-label">Lecteurs :</span>
          ${
            epSources.length
              ? epSources
                  .map(
                    (src, idx) => `
                    <button type="button" class="server-btn ${idx === activeServerIndex ? 'active' : ''}" data-server-idx="${idx}">
                      ${window.VostUI.escapeHtml(src.server_name)}
                    </button>
                  `
                  )
                  .join('')
              : '<span style="color:var(--text-muted); font-size:0.85rem;">Aucun lecteur disponible pour cet épisode.</span>'
          }
        </div>

        ${renderPlayerNoteBanner([currentMedia.player_note, activeEp.episode_note])}

        <!-- Zone Player 16:9 -->
        <div class="video-frame-container">
          ${
            safeIframeSrc
              ? `<iframe src="${window.VostUI.escapeHtml(safeIframeSrc)}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" referrerpolicy="no-referrer" loading="lazy"></iframe>`
              : `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);">Aucune source vidéo disponible pour cette sélection.</div>`
          }
        </div>

        <div class="player-notice">
          <span>Saison ${activeSeason} • Épisode ${activeEp.episode_number}${activeSource ? ` • <strong>${window.VostUI.escapeHtml(activeSource.server_name)}</strong>` : ''}</span>
          <span>Suivi actif • Temps cumulé : <strong id="watch-time-live">${window.VostUI.formatWatchDuration(totalTrackedSeconds)}</strong> • <a href="./profil.html" style="color:var(--accent); text-decoration:underline;">Mon suivi</a></span>
        </div>
      </div>
    `;

    if (safeIframeSrc) {
      syncActiveWatchContext({
        mediaId: currentMedia.id,
        episodeId: activeEp.id,
        seasonNumber: activeSeason,
        episodeNumber: activeEp.episode_number,
        serverName: activeSource ? activeSource.server_name : ''
      });
    } else {
      hasActivePlayer = false;
    }

    // Events Saison / Épisode / Serveur
    playerRoot.querySelectorAll('.season-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSeason = Number(btn.dataset.season);
        const firstEp = episodesList.find((e) => e.season_number === activeSeason);
        activeEpisodeId = firstEp ? firstEp.id : null;
        activeServerIndex = 0;
        renderUnlockedPlayer();
      });
    });

    const epSelect = document.getElementById('episode-select');
    if (epSelect) {
      epSelect.addEventListener('change', (e) => {
        activeEpisodeId = e.target.value;
        activeServerIndex = 0;
        renderUnlockedPlayer();
      });
    }

    const prevEpBtn = document.getElementById('btn-prev-ep');
    if (prevEpBtn) {
      prevEpBtn.addEventListener('click', () => {
        if (currentEpIdx > 0) {
          activeEpisodeId = seasonEpisodes[currentEpIdx - 1].id;
          activeServerIndex = 0;
          renderUnlockedPlayer();
        }
      });
    }

    const nextEpBtn = document.getElementById('btn-next-ep');
    if (nextEpBtn) {
      nextEpBtn.addEventListener('click', () => {
        if (currentEpIdx < seasonEpisodes.length - 1) {
          activeEpisodeId = seasonEpisodes[currentEpIdx + 1].id;
          activeServerIndex = 0;
          renderUnlockedPlayer();
        }
      });
    }

    playerRoot.querySelectorAll('.server-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeServerIndex = Number(btn.dataset.serverIdx);
        renderUnlockedPlayer();
      });
    });
  }

  async function syncPlayerZone(authState) {
    if (!currentMedia) return;

    // RÈGLE ABSOLUE : Si déconnecté, zéro requête vers les tables vidéo et zéro DOM lecteur
    if (!authState || !authState.isLoggedIn) {
      stopWatchTimer();
      watchProgress = null;
      totalTrackedSeconds = 0;
      filmSources = [];
      episodesList = [];
      renderLockedBox();
      return;
    }

    playerRoot.innerHTML = `<div class="anime-player-shell" style="text-align:center; padding:36px; color:var(--text-secondary);">Chargement des lecteurs...</div>`;

    try {
      const [sourcesOrEpisodes, progress] = await Promise.all([
        currentMedia.type === 'film'
          ? window.VostAPI.fetchFilmSources(currentMedia.id)
          : window.VostAPI.fetchSeriesEpisodesWithSources(currentMedia.id),
        window.VostAPI.fetchMediaWatchProgress(currentMedia.id)
      ]);

      watchProgress = progress;
      totalTrackedSeconds = progress ? Number(progress.watched_seconds || 0) : 0;

      if (currentMedia.type === 'film') {
        filmSources = sourcesOrEpisodes;
        if (progress && progress.last_server_name) {
          const srvIdx = filmSources.findIndex((s) => s.server_name === progress.last_server_name);
          if (srvIdx >= 0) activeServerIndex = srvIdx;
        }
      } else {
        episodesList = sourcesOrEpisodes;
        if (progress && progress.last_episode_id) {
          const matchedEp = episodesList.find((e) => e.id === progress.last_episode_id);
          if (matchedEp) {
            activeSeason = matchedEp.season_number;
            activeEpisodeId = matchedEp.id;
            if (progress.last_server_name && Array.isArray(matchedEp.sources)) {
              const srvIdx = matchedEp.sources.findIndex((s) => s.server_name === progress.last_server_name);
              if (srvIdx >= 0) activeServerIndex = srvIdx;
            }
          }
        }
      }
      renderUnlockedPlayer();
    } catch (err) {
      console.error('Erreur chargement sources:', err);
      playerRoot.innerHTML = `
        <div class="lock-card">
          <h2 class="lock-title">Impossible de charger les lecteurs</h2>
          <p class="lock-message">${window.VostUI.escapeHtml(err.message || 'Erreur inattendue.')}</p>
        </div>
      `;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushWatchTime(true);
    }
  });

  window.addEventListener('pagehide', () => {
    flushWatchTime(true);
  });

  window.addEventListener('vost:auth-changed', async (e) => {
    currentAuth = e.detail;
    if (currentMedia) renderMediaHeader(currentMedia);
    await syncPlayerZone(currentAuth);
  });

  if (!mediaId) {
    headerContent.innerHTML = `
      <div style="grid-column:1 / -1;">
        <h1 class="watch-info-title">Contenu introuvable</h1>
        <p class="watch-synopsis">Aucun identifiant de film ou série n'a été fourni.</p>
        <a href="./catalogue.html" class="btn-primary" style="margin-top:16px;">Retour au catalogue</a>
      </div>
    `;
    return;
  }

  try {
    currentMedia = await window.VostAPI.fetchMediaById(mediaId);
    if (!currentMedia) {
      headerContent.innerHTML = `
        <div style="grid-column:1 / -1;">
          <h1 class="watch-info-title">Fiche introuvable</h1>
          <p class="watch-synopsis">Ce film ou cette série n'existe pas ou a été supprimé.</p>
          <a href="./catalogue.html" class="btn-primary" style="margin-top:16px;">Retour au catalogue</a>
        </div>
      `;
      return;
    }

    renderMediaHeader(currentMedia);
    await syncPlayerZone(currentAuth);
  } catch (err) {
    console.error('Erreur watch.html:', err);
    window.VostUI.showToast('Erreur lors du chargement de la fiche.', 'error');
  }
})();
