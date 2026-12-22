/**
 * VOST+ — Client Supabase & Couche d'accès sécurisée aux données
 */
(function () {
  const cfg = window.VOST_CONFIG || {};
  const hasConfig =
    typeof cfg.SUPABASE_URL === 'string' &&
    cfg.SUPABASE_URL.startsWith('https://') &&
    !cfg.SUPABASE_URL.includes('VOTRE-PROJET') &&
    typeof cfg.SUPABASE_ANON_KEY === 'string' &&
    cfg.SUPABASE_ANON_KEY.length > 20 &&
    !cfg.SUPABASE_ANON_KEY.includes('VOTRE_CLE');

  const client =
    hasConfig && window.supabase && typeof window.supabase.createClient === 'function'
      ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        })
      : null;

  let pendingPasswordSetup = false;

  (function detectRecoveryFromUrl() {
    try {
      const hashParams = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
      const searchParams = new URLSearchParams(window.location.search || '');
      const urlType = hashParams.get('type') || searchParams.get('type') || '';
      if (urlType === 'recovery' || urlType === 'invite') {
        pendingPasswordSetup = true;
      }
    } catch (_) {}
  })();

  let cachedAuth = {
    session: null,
    user: null,
    profile: null,
    isLoggedIn: false,
    isAdmin: false,
    needsPasswordSetup: false
  };

  if (client) {
    client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        pendingPasswordSetup = true;
        refreshAuthState().then((freshAuth) => {
          window.dispatchEvent(new CustomEvent('vost:auth-changed', { detail: freshAuth }));
          window.dispatchEvent(new CustomEvent('vost:password-setup-required', { detail: freshAuth }));
        });
      }
    });
  }

  function getAuthRedirectUrl() {
    try {
      return new URL('./index.html', window.location.href).href;
    } catch (_) {
      return window.location.origin;
    }
  }

  async function refreshAuthState() {
    if (!client) {
      cachedAuth = {
        session: null,
        user: null,
        profile: null,
        isLoggedIn: false,
        isAdmin: false,
        needsPasswordSetup: false
      };
      return cachedAuth;
    }

    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr || !sessionData || !sessionData.session) {
      cachedAuth = {
        session: null,
        user: null,
        profile: null,
        isLoggedIn: false,
        isAdmin: false,
        needsPasswordSetup: false
      };
      return cachedAuth;
    }

    const session = sessionData.session;
    const user = session.user;

    let profile = null;
    const { data: profFull, error: profErr } = await client
      .from('profiles')
      .select('id, email, display_name, role, must_set_password, created_at')
      .eq('id', user.id)
      .maybeSingle();

    if (profErr) {
      const { data: profFallback } = await client
        .from('profiles')
        .select('id, email, display_name, role, created_at')
        .eq('id', user.id)
        .maybeSingle();
      profile = profFallback || null;
    } else {
      profile = profFull || null;
    }

    const needsPasswordSetup = Boolean(
      pendingPasswordSetup || (profile && profile.must_set_password)
    );

    cachedAuth = {
      session,
      user,
      profile: profile || {
        id: user.id,
        email: user.email,
        display_name: user.email ? user.email.split('@')[0] : 'Membre',
        role: 'user',
        must_set_password: false
      },
      isLoggedIn: true,
      isAdmin: Boolean(profile && profile.role === 'admin'),
      needsPasswordSetup
    };

    return cachedAuth;
  }

  function getCachedAuth() {
    return cachedAuth;
  }

  async function signIn(email, password) {
    if (!client) {
      throw new Error(
        'Supabase non configuré. Renseignez SUPABASE_URL et SUPABASE_ANON_KEY dans ./js/config.js.'
      );
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: String(email || '').trim().toLowerCase(),
      password: String(password || '')
    });

    if (error) {
      throw new Error('Identifiants invalides ou compte introuvable.');
    }

    await refreshAuthState();
    return data;
  }

  async function signOut() {
    if (client) {
      await client.auth.signOut();
    }
    pendingPasswordSetup = false;
    cachedAuth = {
      session: null,
      user: null,
      profile: null,
      isLoggedIn: false,
      isAdmin: false,
      needsPasswordSetup: false
    };
  }

  /**
   * Lecture des métadonnées publiques uniquement (table public.media).
   * Aucun lien iframe n'est jamais exposé par cette requête.
   */
  async function fetchPublicMedia() {
    if (!client) {
      return [...(window.VOST_DEMO_MEDIA || [])];
    }

    const { data, error } = await client
      .from('media')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }
    return data || [];
  }

  async function fetchMediaById(id) {
    if (!id) return null;
    if (!client) {
      return (window.VOST_DEMO_MEDIA || []).find((item) => item.id === id) || null;
    }

    const { data, error } = await client
      .from('media')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  async function fetchSetting(key) {
    if (!client) {
      if (key === 'hero_banner') {
        return { enabled: false, text: '' };
      }
      return null;
    }

    const { data, error } = await client
      .from('settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      console.warn('Lecture paramètre impossible:', error.message);
      return null;
    }
    return data ? data.value : null;
  }

  async function saveSetting(key, value) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client
      .from('settings')
      .upsert({ key, value }, { onConflict: 'key' });
    if (error) throw error;
  }

  async function fetchCategories() {
    const cfg = window.VOST_CONFIG || {};
    const fallback = [...(cfg.PRIMARY_CATEGORIES || []), ...(cfg.EXTRA_CATEGORIES || [])].map(
      (name, idx) => ({ id: `local-cat-${idx}`, name, sort_order: idx + 1 })
    );

    if (!client) return fallback;

    const { data, error } = await client
      .from('categories')
      .select('id, name, sort_order, created_at')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.warn('Chargement catégories fallback:', error.message);
      return fallback;
    }
    return data || [];
  }

  async function fetchFranchises() {
    const cfg = window.VOST_CONFIG || {};
    const fallback = [...(cfg.PRIMARY_FRANCHISES || []), ...(cfg.EXTRA_FRANCHISES || [])].map(
      (name, idx) => ({ id: `local-fran-${idx}`, name, logo_url: '', sort_order: idx + 1 })
    );

    if (!client) return fallback;

    const { data, error } = await client
      .from('franchises')
      .select('id, name, logo_url, sort_order, created_at')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.warn('Chargement franchises fallback:', error.message);
      return fallback;
    }
    return data || [];
  }

  async function createCategory(name) {
    if (!client) throw new Error('Supabase non configuré.');
    const clean = String(name || '').trim();
    if (!clean) throw new Error('Le nom de la catégorie est requis.');
    const { data, error } = await client
      .from('categories')
      .insert({ name: clean })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async function renameCategory(id, newName) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_rename_category', {
      p_id: id,
      p_new_name: newName
    });
    if (error) throw error;
  }

  async function deleteCategory(id) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_delete_category', { p_id: id });
    if (error) throw error;
  }

  async function createFranchise(name, logoUrl = '') {
    if (!client) throw new Error('Supabase non configuré.');
    const clean = String(name || '').trim();
    if (!clean) throw new Error('Le nom de la franchise est requis.');
    const { data, error } = await client
      .from('franchises')
      .insert({ name: clean, logo_url: String(logoUrl || '').trim() })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async function updateFranchise(id, newName, logoUrl = '') {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_update_franchise', {
      p_id: id,
      p_new_name: newName,
      p_logo_url: logoUrl || ''
    });
    if (error) throw error;
  }

  async function deleteFranchise(id) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_delete_franchise', { p_id: id });
    if (error) throw error;
  }

  async function fetchWatchHistory() {
    if (!client) return [];
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) return [];

    const { data, error } = await client
      .from('watch_history')
      .select(`
        id,
        media_id,
        last_episode_id,
        last_season_number,
        last_episode_number,
        last_server_name,
        watched_seconds,
        last_watched_at,
        media:media_id (
          id,
          title,
          type,
          language,
          release_year,
          duration_info,
          poster_url
        )
      `)
      .eq('user_id', sessionData.session.user.id)
      .order('last_watched_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  async function fetchMediaWatchProgress(mediaId) {
    if (!client || !mediaId) return null;
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) return null;

    const { data, error } = await client
      .from('watch_history')
      .select('id, last_episode_id, last_season_number, last_episode_number, last_server_name, watched_seconds, last_watched_at')
      .eq('user_id', sessionData.session.user.id)
      .eq('media_id', mediaId)
      .maybeSingle();

    if (error) {
      console.warn('Lecture suivi média impossible:', error.message);
      return null;
    }
    return data || null;
  }

  async function recordWatchActivity({
    mediaId,
    episodeId = null,
    seasonNumber = null,
    episodeNumber = null,
    serverName = '',
    addSeconds = 0
  }) {
    if (!client || !mediaId) return;
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) return;

    const { error } = await client.rpc('record_watch_activity', {
      p_media_id: mediaId,
      p_episode_id: episodeId || null,
      p_season_number: seasonNumber || null,
      p_episode_number: episodeNumber || null,
      p_server_name: serverName || '',
      p_add_seconds: Math.max(0, Math.round(Number(addSeconds) || 0))
    });

    if (error) {
      console.warn('Enregistrement suivi lecture impossible:', error.message);
    }
  }

  async function deleteWatchHistoryEntry(entryId) {
    if (!client) throw new Error('Supabase non configuré.');
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) {
      throw new Error('Authentification requise.');
    }

    const { error } = await client
      .from('watch_history')
      .delete()
      .eq('id', entryId)
      .eq('user_id', sessionData.session.user.id);

    if (error) throw error;
  }

  async function clearWatchHistory() {
    if (!client) throw new Error('Supabase non configuré.');
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) {
      throw new Error('Authentification requise.');
    }

    const { error } = await client
      .from('watch_history')
      .delete()
      .eq('user_id', sessionData.session.user.id);

    if (error) throw error;
  }

  /**
   * STRICT : Vérifie l'existence d'une session active avant toute requête
   * vers la table privée film_sources.
   */
  async function fetchFilmSources(mediaId) {
    if (!client) return [];
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) {
      throw new Error('Authentification requise.');
    }

    const { data, error } = await client
      .from('film_sources')
      .select('id, media_id, server_name, iframe_url, sort_order')
      .eq('media_id', mediaId)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data || [];
  }

  /**
   * STRICT : Vérifie l'existence d'une session active avant toute requête
   * vers les tables privées series_episodes et episode_sources.
   */
  async function fetchSeriesEpisodesWithSources(mediaId) {
    if (!client) return [];
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData || !sessionData.session) {
      throw new Error('Authentification requise.');
    }

    const { data: episodes, error: epErr } = await client
      .from('series_episodes')
      .select('*')
      .eq('media_id', mediaId)
      .order('season_number', { ascending: true })
      .order('episode_number', { ascending: true });

    if (epErr) throw epErr;
    if (!episodes || episodes.length === 0) return [];

    const episodeIds = episodes.map((ep) => ep.id);
    const { data: sources, error: srcErr } = await client
      .from('episode_sources')
      .select('id, episode_id, server_name, iframe_url, sort_order')
      .in('episode_id', episodeIds)
      .order('sort_order', { ascending: true });

    if (srcErr) throw srcErr;

    const sourcesByEp = {};
    (sources || []).forEach((s) => {
      if (!sourcesByEp[s.episode_id]) sourcesByEp[s.episode_id] = [];
      sourcesByEp[s.episode_id].push(s);
    });

    return episodes.map((ep) => ({
      ...ep,
      sources: sourcesByEp[ep.id] || []
    }));
  }

  // ========================================================================
  // ADMINISTRATION (Protégé côté serveur par RLS & public.is_admin())
  // ========================================================================

  async function saveMediaWithSources({ id, mediaPayload, filmSources, seriesEpisodes }) {
    if (!client) throw new Error('Supabase non configuré.');

    let savedMediaId = id || null;

    if (savedMediaId) {
      const { error: updErr } = await client
        .from('media')
        .update(mediaPayload)
        .eq('id', savedMediaId);
      if (updErr) throw updErr;
    } else {
      const { data: insData, error: insErr } = await client
        .from('media')
        .insert(mediaPayload)
        .select('id')
        .single();
      if (insErr) throw insErr;
      savedMediaId = insData.id;
    }

    // Nettoyage des anciennes sources avant réinsertion propre
    const { error: delFilmErr } = await client
      .from('film_sources')
      .delete()
      .eq('media_id', savedMediaId);
    if (delFilmErr) throw delFilmErr;

    const { error: delEpErr } = await client
      .from('series_episodes')
      .delete()
      .eq('media_id', savedMediaId);
    if (delEpErr) throw delEpErr;

    if (mediaPayload.type === 'film' && Array.isArray(filmSources) && filmSources.length > 0) {
      const rows = filmSources.map((src, idx) => ({
        media_id: savedMediaId,
        server_name: src.server_name,
        iframe_url: src.iframe_url,
        sort_order: idx
      }));
      const { error: fsErr } = await client.from('film_sources').insert(rows);
      if (fsErr) throw fsErr;
    }

    if (mediaPayload.type === 'serie' && Array.isArray(seriesEpisodes) && seriesEpisodes.length > 0) {
      // Vérification préalable des doublons Saison/Épisode pour éviter une erreur après suppression
      const seenKeys = new Set();
      for (const ep of seriesEpisodes) {
        const key = `${ep.season_number}-${ep.episode_number}`;
        if (seenKeys.has(key)) {
          throw new Error(
            `Doublon détecté : Saison ${ep.season_number} Épisode ${ep.episode_number} apparaît plusieurs fois.`
          );
        }
        seenKeys.add(key);
      }

      for (const ep of seriesEpisodes) {
        const { data: insertedEp, error: epInsErr } = await client
          .from('series_episodes')
          .insert({
            media_id: savedMediaId,
            season_number: ep.season_number,
            episode_number: ep.episode_number,
            episode_title: ep.episode_title || '',
            episode_note: ep.episode_note || ''
          })
          .select('id')
          .single();

        if (epInsErr) throw epInsErr;

        if (Array.isArray(ep.sources) && ep.sources.length > 0) {
          const epSourceRows = ep.sources.map((src, idx) => ({
            episode_id: insertedEp.id,
            server_name: src.server_name,
            iframe_url: src.iframe_url,
            sort_order: idx
          }));
          const { error: esErr } = await client.from('episode_sources').insert(epSourceRows);
          if (esErr) throw esErr;
        }
      }
    }

    return savedMediaId;
  }

  async function deleteMedia(mediaId) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.from('media').delete().eq('id', mediaId);
    if (error) throw error;
  }

  async function fetchProfiles() {
    if (!client) return [];
    const { data, error } = await client
      .from('profiles')
      .select('id, email, display_name, role, must_set_password, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      const { data: fallbackData, error: fallbackErr } = await client
        .from('profiles')
        .select('id, email, display_name, role, created_at')
        .order('created_at', { ascending: false });
      if (fallbackErr) throw fallbackErr;
      return fallbackData || [];
    }
    return data || [];
  }

  async function sendFirstLoginLink(email) {
    if (!client) throw new Error('Supabase non configuré.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Adresse email invalide.');
    }
    const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: getAuthRedirectUrl()
    });
    if (error) throw error;
  }

  async function createInvitedUser(email) {
    if (!client) throw new Error('Supabase non configuré.');
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Adresse email invalide.');
    }

    const { data, error } = await client.rpc('admin_create_invited_user', {
      p_email: cleanEmail
    });
    if (error) throw error;

    let emailSent = true;
    let emailError = '';
    try {
      await sendFirstLoginLink(cleanEmail);
    } catch (mailErr) {
      emailSent = false;
      emailError = mailErr && mailErr.message ? mailErr.message : 'Envoi e-mail indisponible.';
    }

    return {
      user: data,
      emailSent,
      emailError
    };
  }

  async function completePasswordSetup({ password, displayName }) {
    if (!client) throw new Error('Supabase non configuré.');
    const cleanPassword = String(password || '');
    if (cleanPassword.length < 6) {
      throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
    }

    const cleanName = String(displayName || '').trim();
    const updatePayload = { password: cleanPassword };
    if (cleanName) {
      updatePayload.data = { display_name: cleanName };
    }

    const { error: updErr } = await client.auth.updateUser(updatePayload);
    if (updErr) throw updErr;

    const { error: rpcErr } = await client.rpc('complete_first_login', {
      p_display_name: cleanName || null
    });
    if (rpcErr) {
      console.warn('Finalisation profil ignorée:', rpcErr.message);
    }

    pendingPasswordSetup = false;
    try {
      if (window.location.hash && window.history && window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
      }
    } catch (_) {}

    return refreshAuthState();
  }

  async function updateUserRole(userId, role) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_update_user_role', {
      p_user_id: userId,
      p_role: role
    });
    if (error) throw error;
  }

  async function deleteUserAccount(userId) {
    if (!client) throw new Error('Supabase non configuré.');
    const { error } = await client.rpc('admin_delete_user', {
      p_user_id: userId
    });
    if (error) throw error;
  }

  window.VostAPI = {
    isConfigured: () => hasConfig && Boolean(client),
    client,
    refreshAuthState,
    getCachedAuth,
    signIn,
    signOut,
    fetchPublicMedia,
    fetchMediaById,
    fetchFilmSources,
    fetchSeriesEpisodesWithSources,
    fetchSetting,
    saveSetting,
    fetchCategories,
    fetchFranchises,
    createCategory,
    renameCategory,
    deleteCategory,
    createFranchise,
    updateFranchise,
    deleteFranchise,
    fetchWatchHistory,
    fetchMediaWatchProgress,
    recordWatchActivity,
    deleteWatchHistoryEntry,
    clearWatchHistory,
    saveMediaWithSources,
    deleteMedia,
    fetchProfiles,
    createInvitedUser,
    sendFirstLoginLink,
    completePasswordSetup,
    updateUserRole,
    deleteUserAccount
  };
})();
