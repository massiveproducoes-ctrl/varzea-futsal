-- ============================================================================
-- CONSOLIDATED MIGRATION: BLOCOS 1, 2, 3 + HARDENING + QUICK WINS
-- (Idempotent & Non-Destructive)
--   - Bloco 0 (005): Bento Mosaic + likes (content_type, card_size, is_live, likes_count)
--   - Bloco 1 (006): Safe Profile Radar (monitored_profiles)
--   - Bloco 2 (007): Social Repost Kit (moments.social_caption)
--   - Bloco 3 (008): Tournaments Expansion, Standings & Documentary Archives
--   - Bloco 4 (009): Canonical URL Dedup Index & tournament-archives Bucket
--   - Bloco 5 (010): Engagement Quick Wins (moments.reactions + atomic RPC)
-- Safe to run once in Supabase SQL Editor — preserves all existing data.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- BLOCO 0 (005): Bento Mosaic (content_type, card_size, is_live) + likes_count
--   Ausente em produção em 2026-11-28 — sem ele, aprovar vídeo falha (PGRST204 content_type).
-- ----------------------------------------------------------------------------
-- 1. Add Bento layout, live broadcast flag and likes counter columns to public.moments
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS content_type TEXT NOT NULL DEFAULT 'reel'
    CHECK (content_type IN ('reel', 'highlight', 'photo', 'carousel', 'live', 'promo')),
  ADD COLUMN IF NOT EXISTS card_size TEXT NOT NULL DEFAULT '9:16'
    CHECK (card_size IN ('9:16', '16:9', '1:1', '3:4')),
  ADD COLUMN IF NOT EXISTS likes_count INTEGER NOT NULL DEFAULT 0
    CHECK (likes_count >= 0),
  ADD COLUMN IF NOT EXISTS is_live BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Partial index for fast conditional LIVE card lookup on Home
CREATE INDEX IF NOT EXISTS idx_moments_live_active
  ON public.moments (is_live, published_at DESC)
  WHERE is_available = TRUE AND is_live = TRUE;

-- 3. Atomic likes increment helper RPC (avoids race conditions under concurrent likes)
CREATE OR REPLACE FUNCTION public.increment_moment_likes(p_moment_id UUID)
RETURNS TABLE (id UUID, likes_count INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.moments m
  SET likes_count = COALESCE(m.likes_count, 0) + 1
  WHERE m.id = p_moment_id
    AND m.is_available = TRUE
  RETURNING m.id, m.likes_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- BLOCO 1 (006): Safe Profile Radar — public.monitored_profiles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.monitored_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform TEXT NOT NULL CHECK (platform IN ('instagram', 'youtube')),
  handle_or_url TEXT NOT NULL UNIQUE CHECK (char_length(trim(handle_or_url)) >= 2),
  label TEXT NOT NULL CHECK (char_length(trim(label)) >= 2),
  category_hint TEXT NOT NULL DEFAULT 'Gols',
  priority TEXT NOT NULL DEFAULT 'matchday' CHECK (priority IN ('matchday', 'daily')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_checked_at TIMESTAMPTZ,
  last_status TEXT CHECK (last_status IS NULL OR last_status IN ('ok', 'cookie_expired', 'error')),
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_monitored_profiles_active_priority
  ON public.monitored_profiles (is_active, priority, last_checked_at NULLS FIRST);

DROP TRIGGER IF EXISTS trg_monitored_profiles_updated_at ON public.monitored_profiles;
CREATE TRIGGER trg_monitored_profiles_updated_at
  BEFORE UPDATE ON public.monitored_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.monitored_profiles ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- BLOCO 2 (007): Social Repost Kit — public.moments.social_caption
-- ----------------------------------------------------------------------------
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS social_caption TEXT;

-- ----------------------------------------------------------------------------
-- BLOCO 3 (008): Tournaments Expansion, Standings & Documentary Archives
-- ----------------------------------------------------------------------------
ALTER TABLE public.tournaments
  DROP CONSTRAINT IF EXISTS tournaments_status_check;

ALTER TABLE public.tournaments
  ADD CONSTRAINT tournaments_status_check
    CHECK (status IN ('scheduled', 'upcoming', 'ongoing', 'finished', 'archived'));

ALTER TABLE public.tournaments
  ALTER COLUMN start_date DROP NOT NULL,
  ALTER COLUMN state_code SET DEFAULT 'PA';

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS season_year INTEGER,
  ADD COLUMN IF NOT EXISTS cover_url TEXT,
  ADD COLUMN IF NOT EXISTS champion_team TEXT,
  ADD COLUMN IF NOT EXISTS runner_up_team TEXT;

UPDATE public.tournaments
SET season_year = COALESCE(
  season_year,
  CASE WHEN edition ~ '^\d{4}$' THEN edition::INTEGER ELSE NULL END,
  EXTRACT(YEAR FROM start_date)::INTEGER
)
WHERE season_year IS NULL;

CREATE TABLE IF NOT EXISTS public.tournament_standings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL DEFAULT 'Classificação Geral',
  position INTEGER NOT NULL DEFAULT 1 CHECK (position >= 1),
  team_name TEXT NOT NULL CHECK (char_length(trim(team_name)) >= 1),
  played INTEGER NOT NULL DEFAULT 0 CHECK (played >= 0),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  goals_for INTEGER NOT NULL DEFAULT 0 CHECK (goals_for >= 0),
  goals_against INTEGER NOT NULL DEFAULT 0 CHECK (goals_against >= 0),
  goal_diff INTEGER NOT NULL DEFAULT 0,
  points INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tournament_standings_tournament
  ON public.tournament_standings (tournament_id, group_name, position ASC);

DROP TRIGGER IF EXISTS trg_tournament_standings_updated_at ON public.tournament_standings;
CREATE TRIGGER trg_tournament_standings_updated_at
  BEFORE UPDATE ON public.tournament_standings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tournament_standings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_tournament_standings" ON public.tournament_standings;
CREATE POLICY "public_read_tournament_standings"
  ON public.tournament_standings
  FOR SELECT
  USING (TRUE);

CREATE TABLE IF NOT EXISTS public.tournament_archives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL DEFAULT 'document'
    CHECK (doc_type IN ('scoresheet', 'photo', 'document', 'story')),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  media_url TEXT,
  source_credit TEXT,
  notes TEXT,
  recorded_year INTEGER CHECK (recorded_year IS NULL OR (recorded_year >= 1950 AND recorded_year <= 2100)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tournament_archives_tournament
  ON public.tournament_archives (tournament_id, recorded_year DESC NULLS LAST, created_at DESC);

ALTER TABLE public.tournament_archives ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_tournament_archives" ON public.tournament_archives;
CREATE POLICY "public_read_tournament_archives"
  ON public.tournament_archives
  FOR SELECT
  USING (TRUE);

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL;

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- BLOCO 4 (009): Dedup URL Canônica + Bucket tournament-archives
-- ----------------------------------------------------------------------------
ALTER TABLE public.submissions
  ADD COLUMN IF NOT EXISTS source_url_canonical TEXT;

UPDATE public.submissions
SET source_url_canonical = NULLIF(
  regexp_replace(
    regexp_replace(
      lower(trim(COALESCE(NULLIF(trim(payload->>'external_url'), ''), NULLIF(trim(proof_url), '')))),
      '[?#].*$',
      ''
    ),
    '/+$',
    ''
  ),
  ''
)
WHERE source_url_canonical IS NULL
  AND COALESCE(NULLIF(trim(payload->>'external_url'), ''), NULLIF(trim(proof_url), '')) IS NOT NULL;

DO $$
DECLARE
  v_dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT source_url_canonical
    FROM public.submissions
    WHERE source_url_canonical IS NOT NULL
    GROUP BY source_url_canonical
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_count = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_submissions_source_url_canonical ON public.submissions (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  ELSE
    RAISE NOTICE 'submissions possui % URL(s) canônica(s) duplicada(s); criando índice não-único idx_submissions_source_url_canonical.', v_dup_count;
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_submissions_source_url_canonical ON public.submissions (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  END IF;
END $$;

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS source_url_canonical TEXT;

UPDATE public.moments
SET source_url_canonical = NULLIF(
  regexp_replace(
    regexp_replace(
      lower(trim(external_url)),
      '[?#].*$',
      ''
    ),
    '/+$',
    ''
  ),
  ''
)
WHERE source_url_canonical IS NULL
  AND external_url IS NOT NULL
  AND trim(external_url) <> '';

DO $$
DECLARE
  v_dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_dup_count
  FROM (
    SELECT source_url_canonical
    FROM public.moments
    WHERE source_url_canonical IS NOT NULL
    GROUP BY source_url_canonical
    HAVING COUNT(*) > 1
  ) dup;

  IF v_dup_count = 0 THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_moments_source_url_canonical ON public.moments (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  ELSE
    RAISE NOTICE 'moments possui % URL(s) canônica(s) duplicada(s); criando índice não-único idx_moments_source_url_canonical.', v_dup_count;
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_moments_source_url_canonical ON public.moments (source_url_canonical) WHERE source_url_canonical IS NOT NULL';
  END IF;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tournament-archives',
  'tournament-archives',
  TRUE,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'public_read_tournament_archives_bucket'
  ) THEN
    CREATE POLICY "public_read_tournament_archives_bucket"
      ON storage.objects
      FOR SELECT
      USING (bucket_id = 'tournament-archives');
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- BLOCO 5 (010): Reações Rápidas em Lances (Quick Wins)
-- ----------------------------------------------------------------------------
ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS reactions JSONB NOT NULL DEFAULT '{"brabo":0,"absurdo":0,"respeito":0}'::jsonb;

CREATE OR REPLACE FUNCTION public.increment_moment_reaction(
  p_moment_id UUID,
  p_kind TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reactions JSONB;
BEGIN
  IF p_kind NOT IN ('brabo', 'absurdo', 'respeito') THEN
    RAISE EXCEPTION 'Tipo de reação inválido: %. Use brabo, absurdo ou respeito.', p_kind
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.moments
  SET reactions = jsonb_set(
    COALESCE(reactions, '{"brabo":0,"absurdo":0,"respeito":0}'::jsonb),
    ARRAY[p_kind],
    to_jsonb(COALESCE((reactions->>p_kind)::INTEGER, 0) + 1),
    TRUE
  )
  WHERE id = p_moment_id
  RETURNING reactions INTO v_reactions;

  RETURN v_reactions;
END;
$$;

-- VERIFY:
-- SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('monitored_profiles', 'tournament_standings', 'tournament_archives');
-- SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'moments' AND column_name IN ('social_caption', 'source_url_canonical', 'reactions');
-- SELECT id, public, file_size_limit FROM storage.buckets WHERE id = 'tournament-archives';
-- SELECT proname FROM pg_proc WHERE proname = 'increment_moment_reaction';
