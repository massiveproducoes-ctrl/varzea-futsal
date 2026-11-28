-- ============================================================================
-- CONSOLIDATED MIGRATION: BLOCOS 1, 2 e 3 (Idempotent & Non-Destructive)
--   - Bloco 1 (006): Safe Profile Radar (monitored_profiles)
--   - Bloco 2 (007): Social Repost Kit (moments.social_caption)
--   - Bloco 3 (008): Tournaments Expansion, Standings & Documentary Archives
-- Safe to run once in Supabase SQL Editor — preserves all existing data.
-- ============================================================================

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
