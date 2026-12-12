-- ============================================================================
-- VOST+ — Script de migration incrémentale (SANS PERTE DE DONNÉES)
-- Aucun DROP TABLE : utilise uniquement ALTER TABLE ... ADD COLUMN IF NOT EXISTS
-- et CREATE TABLE IF NOT EXISTS.
-- À copier-coller et exécuter dans Supabase > SQL Editor.
-- ============================================================================

-- ============================================================================
-- 1. NOTES / AVERTISSEMENTS LECTEUR (Films, Séries & Épisodes)
-- ============================================================================

ALTER TABLE public.media
    ADD COLUMN IF NOT EXISTS player_note TEXT NOT NULL DEFAULT '';

ALTER TABLE public.series_episodes
    ADD COLUMN IF NOT EXISTS episode_note TEXT NOT NULL DEFAULT '';

-- ============================================================================
-- 2. SYSTÈME DE NOTATION SUR 5 ÉTOILES (media_ratings + cache sur media)
-- ============================================================================

ALTER TABLE public.media
    ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.media_ratings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    media_id UUID NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (media_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_media_ratings_media ON public.media_ratings(media_id);
CREATE INDEX IF NOT EXISTS idx_media_ratings_user ON public.media_ratings(user_id);

DROP TRIGGER IF EXISTS trg_media_ratings_updated_at ON public.media_ratings;
CREATE TRIGGER trg_media_ratings_updated_at
    BEFORE UPDATE ON public.media_ratings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Recalcul automatique de la moyenne et du nombre de votes sur public.media
CREATE OR REPLACE FUNCTION public.recompute_media_rating_stats()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_media_id UUID;
BEGIN
    v_media_id := COALESCE(NEW.media_id, OLD.media_id);

    UPDATE public.media m
    SET
        rating_avg = COALESCE((
            SELECT ROUND(AVG(r.rating)::numeric, 2)
            FROM public.media_ratings r
            WHERE r.media_id = v_media_id
        ), 0),
        rating_count = COALESCE((
            SELECT COUNT(*)::integer
            FROM public.media_ratings r
            WHERE r.media_id = v_media_id
        ), 0)
    WHERE m.id = v_media_id;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recompute_media_rating_stats ON public.media_ratings;
CREATE TRIGGER trg_recompute_media_rating_stats
    AFTER INSERT OR UPDATE OR DELETE ON public.media_ratings
    FOR EACH ROW EXECUTE FUNCTION public.recompute_media_rating_stats();

ALTER TABLE public.media_ratings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.media_ratings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_ratings TO authenticated;

DROP POLICY IF EXISTS "Lecture de sa propre note ou admin" ON public.media_ratings;
CREATE POLICY "Lecture de sa propre note ou admin"
    ON public.media_ratings FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Insertion de sa propre note" ON public.media_ratings;
CREATE POLICY "Insertion de sa propre note"
    ON public.media_ratings FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Mise à jour de sa propre note" ON public.media_ratings;
CREATE POLICY "Mise à jour de sa propre note"
    ON public.media_ratings FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Suppression de sa propre note ou admin" ON public.media_ratings;
CREATE POLICY "Suppression de sa propre note ou admin"
    ON public.media_ratings FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id OR public.is_admin());

-- ============================================================================
-- 3. PARAMÈTRES GLOBAUX & BANDEAU D'ANNONCE SOUS LE HÉROS (settings)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_settings_updated_at ON public.settings;
CREATE TRIGGER trg_settings_updated_at
    BEFORE UPDATE ON public.settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.settings TO authenticated;

DROP POLICY IF EXISTS "Lecture publique des paramètres" ON public.settings;
CREATE POLICY "Lecture publique des paramètres"
    ON public.settings FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Gestion paramètres réservée aux admins" ON public.settings;
CREATE POLICY "Gestion paramètres réservée aux admins"
    ON public.settings FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

INSERT INTO public.settings (key, value)
VALUES (
    'hero_banner',
    '{"enabled": false, "text": "Bienvenue sur VOST+ — Catalogue privé de référencement."}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- 4. GESTION DYNAMIQUE DES CATÉGORIES & FRANCHISES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.franchises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,
    logo_url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.franchises ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.categories, public.franchises TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.categories, public.franchises TO authenticated;

DROP POLICY IF EXISTS "Lecture publique des catégories" ON public.categories;
CREATE POLICY "Lecture publique des catégories"
    ON public.categories FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Gestion catégories réservée aux admins" ON public.categories;
CREATE POLICY "Gestion catégories réservée aux admins"
    ON public.categories FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Lecture publique des franchises" ON public.franchises;
CREATE POLICY "Lecture publique des franchises"
    ON public.franchises FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Gestion franchises réservée aux admins" ON public.franchises;
CREATE POLICY "Gestion franchises réservée aux admins"
    ON public.franchises FOR ALL
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- Fonctions RPC atomiques pour renommer / supprimer tout en mettant à jour public.media
CREATE OR REPLACE FUNCTION public.admin_rename_category(p_id UUID, p_new_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_name TEXT;
    v_clean_name TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    v_clean_name := TRIM(COALESCE(p_new_name, ''));
    IF v_clean_name = '' THEN
        RAISE EXCEPTION 'Le nom de la catégorie ne peut pas être vide.';
    END IF;

    SELECT name INTO v_old_name FROM public.categories WHERE id = p_id;
    IF v_old_name IS NULL THEN
        RAISE EXCEPTION 'Catégorie introuvable.';
    END IF;

    UPDATE public.categories SET name = v_clean_name WHERE id = p_id;

    IF v_old_name <> v_clean_name THEN
        UPDATE public.media
        SET categories = array_replace(categories, v_old_name, v_clean_name)
        WHERE v_old_name = ANY(categories);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_category(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_name TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    SELECT name INTO v_old_name FROM public.categories WHERE id = p_id;
    IF v_old_name IS NULL THEN
        RETURN;
    END IF;

    DELETE FROM public.categories WHERE id = p_id;

    UPDATE public.media
    SET categories = array_remove(categories, v_old_name)
    WHERE v_old_name = ANY(categories);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_franchise(p_id UUID, p_new_name TEXT, p_logo_url TEXT DEFAULT '')
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_name TEXT;
    v_clean_name TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    v_clean_name := TRIM(COALESCE(p_new_name, ''));
    IF v_clean_name = '' THEN
        RAISE EXCEPTION 'Le nom de la franchise ne peut pas être vide.';
    END IF;

    SELECT name INTO v_old_name FROM public.franchises WHERE id = p_id;
    IF v_old_name IS NULL THEN
        RAISE EXCEPTION 'Franchise introuvable.';
    END IF;

    UPDATE public.franchises
    SET name = v_clean_name,
        logo_url = TRIM(COALESCE(p_logo_url, ''))
    WHERE id = p_id;

    IF v_old_name <> v_clean_name THEN
        UPDATE public.media
        SET franchises = array_replace(franchises, v_old_name, v_clean_name)
        WHERE v_old_name = ANY(franchises);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_franchise(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_name TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Accès refusé : privilèges administrateur requis.';
    END IF;

    SELECT name INTO v_old_name FROM public.franchises WHERE id = p_id;
    IF v_old_name IS NULL THEN
        RETURN;
    END IF;

    DELETE FROM public.franchises WHERE id = p_id;

    UPDATE public.media
    SET franchises = array_remove(franchises, v_old_name)
    WHERE v_old_name = ANY(franchises);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_rename_category(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_rename_category(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_delete_category(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_category(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_franchise(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_franchise(UUID, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_delete_franchise(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_franchise(UUID) TO authenticated;

-- Pré-remplissage idempotent des catégories et franchises par défaut
INSERT INTO public.categories (name, sort_order) VALUES
    ('Comédie', 1),
    ('Drame', 2),
    ('Action', 3),
    ('Aventure', 4),
    ('Thriller', 5),
    ('Animation', 6),
    ('Horreur', 7),
    ('Crime', 8),
    ('Science-Fiction', 9),
    ('Fantastique', 10),
    ('Historique', 11),
    ('Romance', 12),
    ('Documentaire', 13),
    ('Mystère', 14),
    ('Biographie', 15),
    ('Guerre', 16)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.franchises (name, logo_url, sort_order) VALUES
    ('Marvel', '', 1),
    ('DC', '', 2),
    ('Star Wars', '', 3),
    ('Disney', '', 4),
    ('Pixar', '', 5),
    ('Netflix', '', 6),
    ('Apple TV+', '', 7),
    ('HBO', '', 8),
    ('Prime Video', '', 9),
    ('A24', '', 10)
ON CONFLICT (name) DO NOTHING;
