-- ============================================================================
-- VOST+ — Migration SQL incrémentale v2 (SANS PERTE DE DONNÉES)
-- Aucun DROP TABLE / TRUNCATE : uniquement ALTER TABLE ... ADD COLUMN IF NOT EXISTS,
-- CREATE TABLE IF NOT EXISTS et CREATE OR REPLACE FUNCTION.
-- À copier-coller et exécuter dans Supabase Dashboard > SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. DONNÉES / AVIS TMDB SUR public.media
--    (Les anciennes colonnes rating_avg / rating_count et la table media_ratings
--     sont conservées en base pour ne rien écraser, mais ne sont plus affichées.)
-- ============================================================================

ALTER TABLE public.media
    ADD COLUMN IF NOT EXISTS tmdb_id TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS tmdb_rating NUMERIC(3, 1),
    ADD COLUMN IF NOT EXISTS tmdb_vote_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS tmdb_review TEXT NOT NULL DEFAULT '';

-- ============================================================================
-- 2. SUIVI DE LECTURE & TEMPS DE VISIONNAGE (public.watch_history)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.watch_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    media_id UUID NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
    last_episode_id UUID REFERENCES public.series_episodes(id) ON DELETE SET NULL,
    last_season_number INTEGER,
    last_episode_number INTEGER,
    last_server_name TEXT NOT NULL DEFAULT '',
    watched_seconds INTEGER NOT NULL DEFAULT 0 CHECK (watched_seconds >= 0),
    last_watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, media_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_history_user_recent
    ON public.watch_history(user_id, last_watched_at DESC);

CREATE INDEX IF NOT EXISTS idx_watch_history_media
    ON public.watch_history(media_id);

DROP TRIGGER IF EXISTS trg_watch_history_updated_at ON public.watch_history;
CREATE TRIGGER trg_watch_history_updated_at
    BEFORE UPDATE ON public.watch_history
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.watch_history ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.watch_history FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.watch_history TO authenticated;

DROP POLICY IF EXISTS "Lecture de son propre suivi de lecture" ON public.watch_history;
CREATE POLICY "Lecture de son propre suivi de lecture"
    ON public.watch_history FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Insertion de son propre suivi de lecture" ON public.watch_history;
CREATE POLICY "Insertion de son propre suivi de lecture"
    ON public.watch_history FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Mise à jour de son propre suivi de lecture" ON public.watch_history;
CREATE POLICY "Mise à jour de son propre suivi de lecture"
    ON public.watch_history FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Suppression de son propre suivi de lecture" ON public.watch_history;
CREATE POLICY "Suppression de son propre suivi de lecture"
    ON public.watch_history FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- Enregistrement et cumul atomique du suivi & temps de visionnage
CREATE OR REPLACE FUNCTION public.record_watch_activity(
    p_media_id UUID,
    p_episode_id UUID DEFAULT NULL,
    p_season_number INTEGER DEFAULT NULL,
    p_episode_number INTEGER DEFAULT NULL,
    p_server_name TEXT DEFAULT '',
    p_add_seconds INTEGER DEFAULT 0
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_safe_seconds INTEGER;
    v_clean_server TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    v_safe_seconds := GREATEST(0, LEAST(COALESCE(p_add_seconds, 0), 300));
    v_clean_server := TRIM(COALESCE(p_server_name, ''));

    INSERT INTO public.watch_history (
        user_id,
        media_id,
        last_episode_id,
        last_season_number,
        last_episode_number,
        last_server_name,
        watched_seconds,
        last_watched_at
    ) VALUES (
        v_user_id,
        p_media_id,
        p_episode_id,
        p_season_number,
        p_episode_number,
        v_clean_server,
        v_safe_seconds,
        NOW()
    )
    ON CONFLICT (user_id, media_id) DO UPDATE
        SET last_episode_id = COALESCE(EXCLUDED.last_episode_id, public.watch_history.last_episode_id),
            last_season_number = COALESCE(EXCLUDED.last_season_number, public.watch_history.last_season_number),
            last_episode_number = COALESCE(EXCLUDED.last_episode_number, public.watch_history.last_episode_number),
            last_server_name = CASE
                WHEN EXCLUDED.last_server_name <> '' THEN EXCLUDED.last_server_name
                ELSE public.watch_history.last_server_name
            END,
            watched_seconds = public.watch_history.watched_seconds + EXCLUDED.watched_seconds,
            last_watched_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION public.record_watch_activity(UUID, UUID, INTEGER, INTEGER, TEXT, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_watch_activity(UUID, UUID, INTEGER, INTEGER, TEXT, INTEGER) TO authenticated;

-- ============================================================================
-- 3. BANDEAU PERSISTANT NON SUPPRIMABLE (settings.hero_banner)
-- ============================================================================

INSERT INTO public.settings (key, value)
VALUES (
    'hero_banner',
    '{"enabled": true, "text": "Bienvenue sur VOST+ — Plateforme privée et éducative de référencement."}'::jsonb
)
ON CONFLICT (key) DO UPDATE
    SET value = jsonb_set(
        COALESCE(public.settings.value, '{}'::jsonb),
        '{enabled}',
        'true'::jsonb,
        true
    );

-- ============================================================================
-- 4. INVITATION UTILISATEUR PAR EMAIL UNIQUEMENT (Option B : SQL + Supabase Auth)
-- ============================================================================

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS must_set_password BOOLEAN NOT NULL DEFAULT FALSE;

-- Crée un compte membre à partir de son email uniquement (aucun mot de passe saisi par l'admin).
-- Le compte reçoit un hash aléatoire inconnu ; l'utilisateur définit son mot de passe
-- lors de sa première connexion via le lien email Supabase (resetPasswordForEmail + updateUser).
CREATE OR REPLACE FUNCTION public.admin_create_invited_user(
    p_email TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
    v_user_id UUID;
    v_clean_email TEXT;
    v_display TEXT;
    v_random_pw TEXT;
    v_encrypted_pw TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    v_clean_email := LOWER(TRIM(COALESCE(p_email, '')));
    IF v_clean_email = '' OR position('@' IN v_clean_email) = 0 THEN
        RAISE EXCEPTION 'Adresse email invalide.';
    END IF;

    IF EXISTS (SELECT 1 FROM auth.users WHERE LOWER(email) = v_clean_email) THEN
        RAISE EXCEPTION 'Un compte existe déjà avec cet email.';
    END IF;

    v_user_id := gen_random_uuid();
    v_display := split_part(v_clean_email, '@', 1);
    v_random_pw := encode(extensions.gen_random_bytes(32), 'hex');
    v_encrypted_pw := extensions.crypt(v_random_pw, extensions.gen_salt('bf'));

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
        jsonb_build_object('display_name', v_display, 'must_set_password', true),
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

    INSERT INTO public.profiles (id, email, display_name, role, must_set_password)
    VALUES (v_user_id, v_clean_email, v_display, 'user', TRUE)
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            display_name = EXCLUDED.display_name,
            role = 'user',
            must_set_password = TRUE;

    RETURN jsonb_build_object(
        'id', v_user_id,
        'email', v_clean_email,
        'display_name', v_display,
        'role', 'user',
        'must_set_password', true
    );
END;
$$;

-- Marque la première connexion comme finalisée après définition du mot de passe
CREATE OR REPLACE FUNCTION public.complete_first_login(
    p_display_name TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_clean_name TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise.';
    END IF;

    v_clean_name := NULLIF(TRIM(COALESCE(p_display_name, '')), '');

    UPDATE public.profiles
    SET must_set_password = FALSE,
        display_name = COALESCE(v_clean_name, display_name)
    WHERE id = v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_invited_user(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_invited_user(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.complete_first_login(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_first_login(TEXT) TO authenticated;
