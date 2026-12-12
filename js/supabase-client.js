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
            detectSessionInUrl: false
          }
        })
      : null;

  let cachedAuth = {
    session: null,
    user: null,
    profile: null,
    isLoggedIn: false,
    isAdmin: false
  };

  async function refreshAuthState() {
    if (!client) {
      cachedAuth = { session: null, user: null, profile: null, isLoggedIn: false, isAdmin: false };
      return cachedAuth;
    }

    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    if (sessionErr || !sessionData || !sessionData.session) {
      cachedAuth = { session: null, user: null, profile: null, isLoggedIn: false, isAdmin: false };
      return cachedAuth;
    }

    const session = sessionData.session;
    const user = session.user;

    const { data: profile } = await client
      .from('profiles')
      .select('id, email, display_name, role, created_at')
      .eq('id', user.id)
      .maybeSingle();

    cachedAuth = {
      session,
      user,
      profile: profile || {
        id: user.id,
        email: user.email,
        display_name: user.email ? user.email.split('@')[0] : 'Membre',
        role: 'user'
      },
      isLoggedIn: true,
      isAdmin: Boolean(profile && profile.role === 'admin')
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
    cachedAuth = { session: null, user: null, profile: null, isLoggedIn: false, isAdmin: false };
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
      .select(
        'id, title, type, language, release_year, duration_info, synopsis, poster_url, backdrop_url, is_featured, is_new, categories, franchises, created_at'
      )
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
      .select(
        'id, title, type, language, release_year, duration_info, synopsis, poster_url, backdrop_url, is_featured, is_new, categories, franchises, created_at'
      )
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data;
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
      .select('id, media_id, season_number, episode_number, episode_title')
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
      for (const ep of seriesEpisodes) {
        const { data: insertedEp, error: epInsErr } = await client
          .from('series_episodes')
          .insert({
            media_id: savedMediaId,
            season_number: ep.season_number,
            episode_number: ep.episode_number,
            episode_title: ep.episode_title || ''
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
      .select('id, email, display_name, role, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  }

  async function createUserAccount({ email, password, role, displayName }) {
    if (!client) throw new Error('Supabase non configuré.');
    const { data, error } = await client.rpc('admin_create_user', {
      p_email: email,
      p_password: password,
      p_role: role,
      p_display_name: displayName || null
    });
    if (error) throw error;
    return data;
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
    saveMediaWithSources,
    deleteMedia,
    fetchProfiles,
    createUserAccount,
    updateUserRole,
    deleteUserAccount
  };
})();
