/**
 * VOST+ — Espace Utilisateur (Suivi de lecture & Temps de visionnage)
 */
(async function () {
  let currentAuth = await window.VostUI.initCommonUI();
  const root = document.getElementById('profile-root');
  let historyItems = [];

  function formatDateTime(isoStr) {
    if (!isoStr) return '—';
    try {
      return new Date(isoStr).toLocaleString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return '—';
    }
  }

  function renderLocked() {
    if (!root) return;
    root.innerHTML = `
      <div class="lock-card" style="margin: 24px auto;">
        <div class="lock-icon-wrap" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </div>
        <h1 class="lock-title">Espace membre privé</h1>
        <p class="lock-message">
          Connectez-vous pour consulter votre suivi de lecture, votre temps de visionnage et gérer votre historique.
        </p>
        <button id="btn-profile-login" class="btn-primary" type="button">
          Se connecter
        </button>
      </div>
    `;

    const loginBtn = document.getElementById('btn-profile-login');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => window.VostUI.openLoginModal());
    }
  }

  function renderProfileView() {
    if (!root || !currentAuth || !currentAuth.isLoggedIn) return;

    const displayName =
      (currentAuth.profile && currentAuth.profile.display_name) ||
      (currentAuth.user && currentAuth.user.email) ||
      'Membre';
    const email =
      (currentAuth.profile && currentAuth.profile.email) ||
      (currentAuth.user && currentAuth.user.email) ||
      '';

    const totalSeconds = historyItems.reduce((acc, item) => acc + Number(item.watched_seconds || 0), 0);
    const totalTitles = historyItems.length;
    const latestEntry = historyItems[0] || null;
    const latestTitle =
      latestEntry && latestEntry.media ? latestEntry.media.title : 'Aucune lecture récente';

    root.innerHTML = `
      <div class="admin-header-bar">
        <div>
          <h1 class="page-title" style="margin-bottom: 4px;">Mon Espace Membre</h1>
          <p style="color: var(--text-secondary); font-size: 0.9rem;">
            Connecté en tant que <strong>${window.VostUI.escapeHtml(displayName)}</strong> (${window.VostUI.escapeHtml(email)})
          </p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a href="./catalogue.html" class="btn-secondary">Parcourir le catalogue</a>
          <button id="btn-clear-watch-history" class="btn-danger" type="button" ${totalTitles === 0 ? 'disabled style="opacity:0.45; cursor:not-allowed;"' : ''}>
            Effacer tout mon suivi
          </button>
        </div>
      </div>

      <div class="profile-stats-grid">
        <div class="profile-stat-card">
          <span class="profile-stat-label">Temps de visionnage total</span>
          <strong class="profile-stat-value">${window.VostUI.formatWatchDuration(totalSeconds)}</strong>
        </div>
        <div class="profile-stat-card">
          <span class="profile-stat-label">Titres dans votre suivi</span>
          <strong class="profile-stat-value">${totalTitles}</strong>
        </div>
        <div class="profile-stat-card">
          <span class="profile-stat-label">Dernier titre visionné</span>
          <strong class="profile-stat-value profile-stat-text">${window.VostUI.escapeHtml(latestTitle)}</strong>
        </div>
      </div>

      <section class="admin-card">
        <div class="admin-card-title">
          <span>Suivi de lecture (${totalTitles})</span>
        </div>

        ${
          totalTitles === 0
            ? `
              <div class="empty-state" style="border:none; padding: 36px 16px;">
                <h3>Votre suivi de lecture est vide</h3>
                <p>Lancez un film ou une série pour voir apparaître ici votre progression et votre temps de visionnage.</p>
                <a href="./catalogue.html" class="btn-primary" style="margin-top: 16px;">Découvrir le catalogue</a>
              </div>
            `
            : `
              <div class="watch-history-list">
                ${historyItems
                  .map((entry) => {
                    const media = entry.media || {};
                    const safeId = window.VostUI.escapeHtml(entry.id);
                    const mediaId = encodeURIComponent(entry.media_id);
                    const poster = window.VostUI.sanitizeImageUrl(media.poster_url);
                    const title = media.title || 'Titre indisponible';
                    const typeLabel = window.VostUI.formatTypeLabel(media.type);
                    const progressParts = [typeLabel];

                    if (media.language) progressParts.push(media.language);
                    if (entry.last_season_number && entry.last_episode_number) {
                      progressParts.push(`Saison ${entry.last_season_number} • Épisode ${entry.last_episode_number}`);
                    }
                    if (entry.last_server_name) {
                      progressParts.push(entry.last_server_name);
                    }

                    return `
                      <article class="watch-history-item" data-entry-id="${safeId}">
                        <a href="./watch.html?id=${mediaId}" class="watch-history-poster-link">
                          <img src="${poster}" alt="${window.VostUI.escapeHtml(title)}" class="watch-history-poster" />
                        </a>
                        <div class="watch-history-info">
                          <a href="./watch.html?id=${mediaId}" class="watch-history-title">${window.VostUI.escapeHtml(title)}</a>
                          <div class="watch-history-meta">${window.VostUI.escapeHtml(progressParts.join(' • '))}</div>
                          <div class="watch-history-submeta">
                            <span>Temps de visionnage : <strong>${window.VostUI.formatWatchDuration(entry.watched_seconds)}</strong></span>
                            <span>•</span>
                            <span>Dernière lecture : ${window.VostUI.escapeHtml(formatDateTime(entry.last_watched_at))}</span>
                          </div>
                        </div>
                        <div class="watch-history-actions">
                          <a href="./watch.html?id=${mediaId}" class="btn-primary" style="padding: 8px 16px; font-size: 0.82rem;">Reprendre</a>
                          <button type="button" class="btn-danger btn-delete-history-entry" data-id="${safeId}" data-title="${window.VostUI.escapeHtml(title)}">Supprimer</button>
                        </div>
                      </article>
                    `;
                  })
                  .join('')}
              </div>
            `
        }
      </section>
    `;

    const clearBtn = document.getElementById('btn-clear-watch-history');
    if (clearBtn) {
      clearBtn.addEventListener('click', async () => {
        if (!historyItems.length) return;
        if (
          !window.confirm(
            'Effacer intégralement votre suivi de lecture et remettre votre temps de visionnage à zéro ?'
          )
        ) {
          return;
        }
        try {
          await window.VostAPI.clearWatchHistory();
          historyItems = [];
          renderProfileView();
          window.VostUI.showToast('Votre suivi de lecture a été effacé.', 'success');
        } catch (err) {
          console.error('Erreur suppression suivi complet:', err);
          window.VostUI.showToast(err.message || 'Impossible de supprimer le suivi.', 'error');
        }
      });
    }

    root.querySelectorAll('.btn-delete-history-entry').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const entryId = btn.dataset.id;
        const title = btn.dataset.title || 'ce titre';
        if (!window.confirm(`Supprimer "${title}" de votre suivi de lecture ?`)) return;

        try {
          await window.VostAPI.deleteWatchHistoryEntry(entryId);
          historyItems = historyItems.filter((item) => item.id !== entryId);
          renderProfileView();
          window.VostUI.showToast(`"${title}" retiré de votre suivi.`, 'success');
        } catch (err) {
          console.error('Erreur suppression entrée suivi:', err);
          window.VostUI.showToast(err.message || 'Erreur lors de la suppression.', 'error');
        }
      });
    });
  }

  async function loadAndRender() {
    if (!currentAuth || !currentAuth.isLoggedIn) {
      historyItems = [];
      renderLocked();
      return;
    }

    try {
      historyItems = await window.VostAPI.fetchWatchHistory();
      renderProfileView();
    } catch (err) {
      console.error('Erreur chargement espace utilisateur:', err);
      if (root) {
        root.innerHTML = `
          <div class="lock-card" style="margin: 24px auto;">
            <h2 class="lock-title">Suivi indisponible</h2>
            <p class="lock-message">${window.VostUI.escapeHtml(err.message || 'Exécutez le script SQL de migration v2 sur Supabase pour activer le suivi.')}</p>
          </div>
        `;
      }
    }
  }

  window.addEventListener('vost:auth-changed', async (e) => {
    currentAuth = e.detail;
    await loadAndRender();
  });

  await loadAndRender();
})();
