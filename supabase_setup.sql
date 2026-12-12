-- ============================================================================
-- VOST+ — Configuration complète Supabase (Tables, RLS, Admin initial, RPC)
-- À copier-coller et exécuter dans Supabase Dashboard > SQL Editor
-- ============================================================================

-- 1. Extensions requises
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- Table des profils utilisateurs (rôles : 'user' ou 'admin')
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table des métadonnées publiques (accessible à tous pour l'affichage du catalogue)
-- Aucun lien iframe n'est stocké ici.
CREATE TABLE IF NOT EXISTS public.media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('film', 'serie')),
    language TEXT NOT NULL CHECK (language IN ('ENG', 'ESP', 'FRA')),
    release_year INTEGER NOT NULL CHECK (release_year >= 1900 AND release_year <= 2100),
    duration_info TEXT NOT NULL, -- Ex: '2h13' ou '12 épisodes'
    synopsis TEXT NOT NULL DEFAULT '',
    poster_url TEXT NOT NULL,     -- Image verticale (ratio 2:3, lien TMDB)
    backdrop_url TEXT NOT NULL DEFAULT '', -- Image horizontale (bannière Héros & watch, lien TMDB)
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_new BOOLEAN NOT NULL DEFAULT TRUE,
    categories TEXT[] NOT NULL DEFAULT '{}',
    franchises TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table PRIVÉE des lecteurs pour les FILMS (strictement verrouillée par RLS)
CREATE TABLE IF NOT EXISTS public.film_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
    server_name TEXT NOT NULL, -- Ex: 'Lecteur 1', 'VidSrc', 'Filemoon'
    iframe_url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table PRIVÉE des épisodes pour les SÉRIES (strictement verrouillée par RLS)
CREATE TABLE IF NOT EXISTS public.series_episodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
    season_number INTEGER NOT NULL CHECK (season_number >= 1),
    episode_number INTEGER NOT NULL CHECK (episode_number >= 1),
    episode_title TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (media_id, season_number, episode_number)
);

-- Table PRIVÉE des lecteurs pour chaque ÉPISODE de série (strictement verrouillée par RLS)
CREATE TABLE IF NOT EXISTS public.episode_sources (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    episode_id UUID NOT NULL REFERENCES public.series_episodes(id) ON DELETE CASCADE,
    server_name TEXT NOT NULL,
    iframe_url TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index de performance
CREATE INDEX IF NOT EXISTS idx_media_type ON public.media(type);
CREATE INDEX IF NOT EXISTS idx_media_created_at ON public.media(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_featured ON public.media(is_featured) WHERE is_featured = TRUE;
CREATE INDEX IF NOT EXISTS idx_media_categories ON public.media USING GIN(categories);
CREATE INDEX IF NOT EXISTS idx_media_franchises ON public.media USING GIN(franchises);
CREATE INDEX IF NOT EXISTS idx_film_sources_media ON public.film_sources(media_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_series_episodes_lookup ON public.series_episodes(media_id, season_number, episode_number);
CREATE INDEX IF NOT EXISTS idx_episode_sources_ep ON public.episode_sources(episode_id, sort_order);

-- ============================================================================
-- 3. TRIGGERS DE MISE À JOUR & SYNCHRONISATION PROFILS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_media_updated_at ON public.media;
CREATE TRIGGER trg_media_updated_at
    BEFORE UPDATE ON public.media
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Trigger sûr : tout utilisateur ajouté dans auth.users reçoit le rôle 'user' par défaut.
-- (Le rôle 'admin' n'est jamais lu depuis user_metadata pour éviter toute élévation de privilège.)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, display_name, role)
    VALUES (
        NEW.id,
        LOWER(NEW.email),
        COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'display_name'), ''), split_part(NEW.email, '@', 1)),
        'user'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. FONCTIONS DE SÉCURITÉ & ADMINISTRATION (RPC)
-- ============================================================================

-- Vérifie si l'utilisateur courant est administrateur
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

-- Crée un nouveau compte membre ou admin sans déconnecter l'admin actuel
-- Fonctionne même lorsque l'inscription publique est désactivée dans Supabase Auth.
CREATE OR REPLACE FUNCTION public.admin_create_user(
    p_email TEXT,
    p_password TEXT,
    p_role TEXT DEFAULT 'user',
    p_display_name TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
    v_user_id UUID;
    v_clean_email TEXT;
    v_clean_role TEXT;
    v_display TEXT;
    v_encrypted_pw TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
    v_clean_role := LOWER(TRIM(COALESCE(p_role, 'user')));

    IF v_clean_email = '' OR position('@' IN v_clean_email) = 0 THEN
        RAISE EXCEPTION 'Adresse email invalide.';
    END IF;

    IF LENGTH(COALESCE(p_password, '')) < 6 THEN
        RAISE EXCEPTION 'Le mot de passe doit contenir au moins 6 caractères.';
    END IF;

    IF v_clean_role NOT IN ('user', 'admin') THEN
        RAISE EXCEPTION 'Rôle invalide (user ou admin attendu).';
    END IF;

    IF EXISTS (SELECT 1 FROM auth.users WHERE LOWER(email) = v_clean_email) THEN
        RAISE EXCEPTION 'Un compte existe déjà avec cet email.';
    END IF;

    v_user_id := gen_random_uuid();
    v_display := COALESCE(NULLIF(TRIM(p_display_name), ''), split_part(v_clean_email, '@', 1));
    v_encrypted_pw := extensions.crypt(p_password, extensions.gen_salt('bf'));

    INSERT INTO auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        v_user_id,
        'authenticated',
        'authenticated',
        v_clean_email,
        v_encrypted_pw,
        NOW(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('display_name', v_display),
        NOW(),
        NOW(),
        '',
        '',
        '',
        ''
    );

    INSERT INTO auth.identities (
        id,
        user_id,
        provider_id,
        identity_data,
        provider,
        last_sign_in_at,
        created_at,
        updated_at
    ) VALUES (
        gen_random_uuid(),
        v_user_id,
        v_user_id::text,
        jsonb_build_object(
            'sub', v_user_id::text,
            'email', v_clean_email,
            'email_verified', true,
            'phone_verified', false
        ),
        'email',
        NOW(),
        NOW(),
        NOW()
    );

    INSERT INTO public.profiles (id, email, display_name, role)
    VALUES (v_user_id, v_clean_email, v_display, v_clean_role)
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            display_name = EXCLUDED.display_name,
            role = EXCLUDED.role;

    RETURN jsonb_build_object(
        'id', v_user_id,
        'email', v_clean_email,
        'display_name', v_display,
        'role', v_clean_role
    );
END;
$$;

-- Met à jour le rôle d'un utilisateur (admin uniquement)
CREATE OR REPLACE FUNCTION public.admin_update_user_role(
    p_user_id UUID,
    p_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    IF p_role NOT IN ('user', 'admin') THEN
        RAISE EXCEPTION 'Rôle invalide.';
    END IF;

    IF p_user_id = auth.uid() AND p_role <> 'admin' THEN
        RAISE EXCEPTION 'Vous ne pouvez pas retirer vos propres droits administrateur.';
    END IF;

    UPDATE public.profiles
    SET role = p_role
    WHERE id = p_user_id;
END;
$$;

-- Supprime/révoque un compte utilisateur (admin uniquement)
CREATE OR REPLACE FUNCTION public.admin_delete_user(
    p_user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    IF p_user_id = auth.uid() THEN
        RAISE EXCEPTION 'Vous ne pouvez pas supprimer votre propre compte administrateur.';
    END IF;

    DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

-- Permissions d'exécution sur les RPC
REVOKE ALL ON FUNCTION public.admin_create_user(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_user(TEXT, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_user_role(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_role(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_delete_user(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(UUID) TO authenticated;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) & DROITS D'ACCÈS STRICTS
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.film_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.series_episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episode_sources ENABLE ROW LEVEL SECURITY;

-- Défense en profondeur : révoquer tout accès anonyme sur les tables privées
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.film_sources FROM anon;
REVOKE ALL ON public.series_episodes FROM anon;
REVOKE ALL ON public.episode_sources FROM anon;

GRANT SELECT ON public.media TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.media TO authenticated;

GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.film_sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.series_episodes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.episode_sources TO authenticated;

-- Politiques PROFILES
DROP POLICY IF EXISTS "Lecture profil personnel ou admin" ON public.profiles;
CREATE POLICY "Lecture profil personnel ou admin"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Modification profils réservée aux admins" ON public.profiles;
CREATE POLICY "Modification profils réservée aux admins"
    ON public.profiles FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Politiques MEDIA (métadonnées publiques lisibles par tous, écriture admin uniquement)
DROP POLICY IF EXISTS "Lecture publique des métadonnées media" ON public.media;
CREATE POLICY "Lecture publique des métadonnées media"
    ON public.media FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Gestion media réservée aux admins" ON public.media;
CREATE POLICY "Gestion media réservée aux admins"
    ON public.media FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Mise à jour media réservée aux admins" ON public.media;
CREATE POLICY "Mise à jour media réservée aux admins"
    ON public.media FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Suppression media réservée aux admins" ON public.media;
CREATE POLICY "Suppression media réservée aux admins"
    ON public.media FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- Politiques FILM_SOURCES (ZÉRO accès si non connecté)
DROP POLICY IF EXISTS "Lecture lecteurs films réservée aux membres connectés" ON public.film_sources;
CREATE POLICY "Lecture lecteurs films réservée aux membres connectés"
    ON public.film_sources FOR SELECT
    TO authenticated
    USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Écriture lecteurs films réservée aux admins" ON public.film_sources;
CREATE POLICY "Écriture lecteurs films réservée aux admins"
    ON public.film_sources FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Politiques SERIES_EPISODES (ZÉRO accès si non connecté)
DROP POLICY IF EXISTS "Lecture épisodes réservée aux membres connectés" ON public.series_episodes;
CREATE POLICY "Lecture épisodes réservée aux membres connectés"
    ON public.series_episodes FOR SELECT
    TO authenticated
    USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Écriture épisodes réservée aux admins" ON public.series_episodes;
CREATE POLICY "Écriture épisodes réservée aux admins"
    ON public.series_episodes FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Politiques EPISODE_SOURCES (ZÉRO accès si non connecté)
DROP POLICY IF EXISTS "Lecture lecteurs épisodes réservée aux membres connectés" ON public.episode_sources;
CREATE POLICY "Lecture lecteurs épisodes réservée aux membres connectés"
    ON public.episode_sources FOR SELECT
    TO authenticated
    USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Écriture lecteurs épisodes réservée aux admins" ON public.episode_sources;
CREATE POLICY "Écriture lecteurs épisodes réservée aux admins"
    ON public.episode_sources FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- ============================================================================
-- 6. INSERTION DU PREMIER COMPTE ADMINISTRATEUR
-- ⚠️ MODIFIEZ L'EMAIL ET LE MOT DE PASSE CI-DESSOUS AVANT EXÉCUTION !
-- ============================================================================

DO $$
DECLARE
    v_admin_email TEXT := 'admin@vostplus.local';
    v_admin_password TEXT := 'VostPlusAdmin2026!';
    v_admin_name TEXT := 'Administrateur';
    v_admin_id UUID;
BEGIN
    SELECT id INTO v_admin_id
    FROM auth.users
    WHERE LOWER(email) = LOWER(v_admin_email);

    IF v_admin_id IS NULL THEN
        v_admin_id := gen_random_uuid();

        INSERT INTO auth.users (
            instance_id,
            id,
            aud,
            role,
            email,
            encrypted_password,
            email_confirmed_at,
            raw_app_meta_data,
            raw_user_meta_data,
            created_at,
            updated_at,
            confirmation_token,
            email_change,
            email_change_token_new,
            recovery_token
        ) VALUES (
            '00000000-0000-0000-0000-000000000000',
            v_admin_id,
            'authenticated',
            'authenticated',
            LOWER(v_admin_email),
            extensions.crypt(v_admin_password, extensions.gen_salt('bf')),
            NOW(),
            '{"provider":"email","providers":["email"]}'::jsonb,
            jsonb_build_object('display_name', v_admin_name),
            NOW(),
            NOW(),
            '',
            '',
            '',
            ''
        );

        INSERT INTO auth.identities (
            id,
            user_id,
            provider_id,
            identity_data,
            provider,
            last_sign_in_at,
            created_at,
            updated_at
        ) VALUES (
            gen_random_uuid(),
            v_admin_id,
            v_admin_id::text,
            jsonb_build_object(
                'sub', v_admin_id::text,
                'email', LOWER(v_admin_email),
                'email_verified', true,
                'phone_verified', false
            ),
            'email',
            NOW(),
            NOW(),
            NOW()
        );
    END IF;

    INSERT INTO public.profiles (id, email, display_name, role)
    VALUES (v_admin_id, LOWER(v_admin_email), v_admin_name, 'admin')
    ON CONFLICT (id) DO UPDATE
        SET role = 'admin',
            display_name = EXCLUDED.display_name;
END;
$$;
