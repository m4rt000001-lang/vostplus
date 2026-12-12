/**
 * VOST+ — Page Accueil (Hero Slider & Carrousels Horizontaux)
 */
(async function () {
  await window.VostUI.initCommonUI();

  const heroBackdrop = document.getElementById('hero-backdrop');
  const heroContent = document.getElementById('hero-content');
  const heroNavControls = document.getElementById('hero-nav-controls');
  const heroDots = document.getElementById('hero-dots');
  const heroPrev = document.getElementById('hero-prev');
  const heroNext = document.getElementById('hero-next');
  const filmsTrack = document.getElementById('films-track');
  const seriesTrack = document.getElementById('series-track');

  let featuredItems = [];
  let currentHeroIdx = 0;
  let heroTimer = null;

  function renderHeroSlide(index) {
    if (!featuredItems.length) {
      heroContent.innerHTML = `
        <h1 class="hero-title">BIENVENUE SUR VOST+</h1>
        <p class="hero-synopsis">Aucun contenu disponible pour le moment. Connectez-vous en tant qu'administrateur pour alimenter le catalogue.</p>
      `;
      return;
    }

    currentHeroIdx = (index + featuredItems.length) % featuredItems.length;
    const item = featuredItems[currentHeroIdx];
    const bgUrl = window.VostUI.sanitizeImageUrl(item.backdrop_url || item.poster_url);

    if (heroBackdrop) {
      heroBackdrop.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : 'none';
    }

    heroContent.innerHTML = `
      <h1 class="hero-title">${window.VostUI.escapeHtml(item.title)}</h1>
      <div class="hero-meta">
        ${item.is_new ? '<span class="badge-new">NEW</span>' : ''}
        <span>${window.VostUI.escapeHtml(item.duration_info)}</span>
        <span>${window.VostUI.escapeHtml(window.VostUI.formatLanguageLabel(item.language))}</span>
        <span>${window.VostUI.escapeHtml(item.release_year)}</span>
      </div>
      <p class="hero-synopsis">${window.VostUI.escapeHtml(item.synopsis || '')}</p>
      <div class="hero-actions">
        <a href="./watch.html?id=${encodeURIComponent(item.id)}" class="btn-primary">
          Regarder maintenant
        </a>
      </div>
    `;

    if (heroDots) {
      heroDots.querySelectorAll('.hero-dot').forEach((dot, idx) => {
        dot.classList.toggle('active', idx === currentHeroIdx);
      });
    }
  }

  function setupHeroSlider(items) {
    const featured = items.filter((m) => m.is_featured);
    featuredItems = featured.length ? featured : items.slice(0, 3);

    if (featuredItems.length > 1 && heroNavControls && heroDots) {
      heroNavControls.classList.remove('hidden');
      heroDots.innerHTML = featuredItems
        .map(
          (_, i) =>
            `<button type="button" class="hero-dot ${i === 0 ? 'active' : ''}" data-hero-index="${i}" aria-label="Slide ${i + 1}"></button>`
        )
        .join('');

      heroDots.querySelectorAll('.hero-dot').forEach((dot) => {
        dot.addEventListener('click', () => {
          renderHeroSlide(Number(dot.dataset.heroIndex));
          restartHeroAuto();
        });
      });

      if (heroPrev) {
        heroPrev.addEventListener('click', () => {
          renderHeroSlide(currentHeroIdx - 1);
          restartHeroAuto();
        });
      }
      if (heroNext) {
        heroNext.addEventListener('click', () => {
          renderHeroSlide(currentHeroIdx + 1);
          restartHeroAuto();
        });
      }

      restartHeroAuto();
      const heroSection = document.getElementById('hero-section');
      if (heroSection) {
        heroSection.addEventListener('mouseenter', () => clearInterval(heroTimer));
        heroSection.addEventListener('mouseleave', restartHeroAuto);
      }
    }

    renderHeroSlide(0);
  }

  function restartHeroAuto() {
    clearInterval(heroTimer);
    if (featuredItems.length > 1) {
      heroTimer = setInterval(() => {
        renderHeroSlide(currentHeroIdx + 1);
      }, 7500);
    }
  }

  function setupCarouselArrows() {
    document.querySelectorAll('.carousel-arrow').forEach((btn) => {
      btn.addEventListener('click', () => {
        const track = document.getElementById(btn.dataset.carouselTarget);
        if (!track) return;
        const dir = Number(btn.dataset.dir || 1);
        const scrollAmount = Math.max(track.clientWidth * 0.78, 300);
        track.scrollBy({ left: dir * scrollAmount, behavior: 'smooth' });
      });
    });
  }

  async function setupAnnouncementBanner() {
    const wrap = document.getElementById('announcement-banner-wrap');
    const textEl = document.getElementById('announcement-banner-text');
    const closeBtn = document.getElementById('btn-close-announcement');
    if (!wrap || !textEl) return;

    try {
      const banner = await window.VostAPI.fetchSetting('hero_banner');
      if (!banner || !banner.enabled || !String(banner.text || '').trim()) {
        wrap.classList.add('hidden');
        return;
      }

      const cleanText = String(banner.text).trim();
      const dismissedText = sessionStorage.getItem('vost_dismissed_banner');
      if (dismissedText === cleanText) {
        wrap.classList.add('hidden');
        return;
      }

      textEl.textContent = cleanText;
      wrap.classList.remove('hidden');

      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          wrap.classList.add('hidden');
          try {
            sessionStorage.setItem('vost_dismissed_banner', cleanText);
          } catch (_) {}
        });
      }
    } catch (err) {
      console.warn('Bandeau accueil ignoré:', err);
    }
  }

  try {
    const [allMedia] = await Promise.all([
      window.VostAPI.fetchPublicMedia(),
      setupAnnouncementBanner()
    ]);
    setupHeroSlider(allMedia);

    const films = allMedia.filter((m) => m.type === 'film').slice(0, 14);
    const series = allMedia.filter((m) => m.type === 'serie').slice(0, 14);

    if (filmsTrack) {
      filmsTrack.innerHTML = films.length
        ? films.map(window.VostUI.renderMediaCard).join('')
        : '<p style="color:var(--text-muted);">Aucun film disponible.</p>';
    }

    if (seriesTrack) {
      seriesTrack.innerHTML = series.length
        ? series.map(window.VostUI.renderMediaCard).join('')
        : '<p style="color:var(--text-muted);">Aucune série disponible.</p>';
    }

    setupCarouselArrows();
  } catch (err) {
    console.error('Erreur accueil VOST+:', err);
    window.VostUI.showToast('Impossible de charger le catalogue.', 'error');
  }
})();
