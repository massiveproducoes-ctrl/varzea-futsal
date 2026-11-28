-- ============================================================================
-- Migration 001: Initial Schema (Supabase PostgreSQL)
-- Covers: venues, creators, teams, players, tournaments, tournament_entries,
--         tournament_entry_players, matches, moments, submissions
-- References: C03, C04, C12, D06, D07, D09, D11, RN02-RN06
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Helper functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.is_valid_br_state(code CHAR(2))
RETURNS BOOLEAN AS $$
BEGIN
  RETURN code IN (
    'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
    'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
  );
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.state_to_region_filter(code CHAR(2))
RETURNS TEXT AS $$
BEGIN
  IF code IN ('PA', 'AP', 'AM') THEN
    RETURN code;
  ELSIF code IN ('AL','BA','CE','MA','PB','PE','PI','RN','SE') THEN
    RETURN 'NE';
  ELSE
    RETURN 'OTHER';
  END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- ----------------------------------------------------------------------------
-- 1. VENUES (Gyms and futsal courts)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  neighborhood TEXT,
  address_reference TEXT,
  photo_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_venues_state_code ON public.venues (state_code);
CREATE INDEX IF NOT EXISTS idx_venues_name ON public.venues (lower(name));

DROP TRIGGER IF EXISTS trg_venues_updated_at ON public.venues;
CREATE TRIGGER trg_venues_updated_at
  BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. CREATORS (Independent media channels, broadcasters and influencers)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.creators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  slug TEXT NOT NULL UNIQUE,
  handle TEXT,
  role TEXT NOT NULL DEFAULT 'media'
    CHECK (role IN ('broadcaster','media','narrator','influencer','editor')),
  city TEXT,
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  avatar_url TEXT,
  external_url TEXT NOT NULL,
  bio TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creators_state_code ON public.creators (state_code);
CREATE INDEX IF NOT EXISTS idx_creators_featured ON public.creators (is_featured DESC, name ASC);

DROP TRIGGER IF EXISTS trg_creators_updated_at ON public.creators;
CREATE TRIGGER trg_creators_updated_at
  BEFORE UPDATE ON public.creators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TEAMS (Support catalog for scoreboards, podiums and brackets)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  short_name TEXT NOT NULL CHECK (char_length(trim(short_name)) BETWEEN 2 AND 10),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  badge_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_teams_state_code ON public.teams (state_code);
CREATE INDEX IF NOT EXISTS idx_teams_name ON public.teams (lower(name));

DROP TRIGGER IF EXISTS trg_teams_updated_at ON public.teams;
CREATE TRIGGER trg_teams_updated_at
  BEFORE UPDATE ON public.teams
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. PLAYERS ("Passaporte da Varzea")
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname TEXT NOT NULL CHECK (char_length(trim(nickname)) >= 2),
  full_name TEXT,
  slug TEXT NOT NULL UNIQUE,
  position TEXT CHECK (position IS NULL OR position IN ('goalkeeper','defender','winger','pivot','universal')),
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  current_team_id UUID REFERENCES public.teams(id) ON DELETE SET NULL,
  avatar_url TEXT,
  social_url TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_players_state_code ON public.players (state_code);
CREATE INDEX IF NOT EXISTS idx_players_nickname ON public.players (lower(nickname));
CREATE INDEX IF NOT EXISTS idx_players_current_team ON public.players (current_team_id);

DROP TRIGGER IF EXISTS trg_players_updated_at ON public.players;
CREATE TRIGGER trg_players_updated_at
  BEFORE UPDATE ON public.players
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. TOURNAMENTS
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  edition TEXT NOT NULL CHECK (char_length(trim(edition)) >= 1),
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  state_code CHAR(2) NOT NULL CHECK (public.is_valid_br_state(state_code)),
  start_date DATE NOT NULL,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','ongoing','finished')),
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  broadcaster_creator_id UUID REFERENCES public.creators(id) ON DELETE SET NULL,
  top_scorer_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  top_scorer_goals INTEGER CHECK (top_scorer_goals IS NULL OR top_scorer_goals >= 0),
  mvp_player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  description TEXT,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tournaments_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_tournaments_state_status ON public.tournaments (state_code, status);
CREATE INDEX IF NOT EXISTS idx_tournaments_dates ON public.tournaments (start_date DESC);

DROP TRIGGER IF EXISTS trg_tournaments_updated_at ON public.tournaments;
CREATE TRIGGER trg_tournaments_updated_at
  BEFORE UPDATE ON public.tournaments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. TOURNAMENT_ENTRIES & TOURNAMENT_ENTRY_PLAYERS (Podium & edition rosters)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.tournament_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  placement TEXT NOT NULL DEFAULT 'participant'
    CHECK (placement IN ('champion','runner_up','third_place','participant')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_tournament_entry_team UNIQUE (tournament_id, team_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tournament_single_podium_slot
  ON public.tournament_entries (tournament_id, placement)
  WHERE placement IN ('champion', 'runner_up', 'third_place');

CREATE INDEX IF NOT EXISTS idx_tournament_entries_tournament
  ON public.tournament_entries (tournament_id);

DROP TRIGGER IF EXISTS trg_tournament_entries_updated_at ON public.tournament_entries;
CREATE TRIGGER trg_tournament_entries_updated_at
  BEFORE UPDATE ON public.tournament_entries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.tournament_entry_players (
  tournament_entry_id UUID NOT NULL REFERENCES public.tournament_entries(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tournament_entry_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_tournament_entry_players_player
  ON public.tournament_entry_players (player_id);

-- ----------------------------------------------------------------------------
-- 7. MATCHES (Single-leg tournament games and standalone challenges)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  stage TEXT NOT NULL DEFAULT 'friendly'
    CHECK (stage IN ('group','round_of_16','quarterfinal','semifinal','third_place','final','friendly')),
  bracket_slot INTEGER CHECK (bracket_slot IS NULL OR bracket_slot > 0),
  next_match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  home_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  away_team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE RESTRICT,
  home_score INTEGER CHECK (home_score IS NULL OR home_score >= 0),
  away_score INTEGER CHECK (away_score IS NULL OR away_score >= 0),
  home_penalty_score INTEGER CHECK (home_penalty_score IS NULL OR home_penalty_score >= 0),
  away_penalty_score INTEGER CHECK (away_penalty_score IS NULL OR away_penalty_score >= 0),
  tiebreaker_note TEXT,
  winner_team_id UUID REFERENCES public.teams(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','live','finished','postponed','cancelled')),
  live_started_at TIMESTAMPTZ,
  kickoff_at TIMESTAMPTZ NOT NULL,
  venue_id UUID REFERENCES public.venues(id) ON DELETE SET NULL,
  broadcaster_creator_id UUID REFERENCES public.creators(id) ON DELETE SET NULL,
  fallback_state_code CHAR(2) CHECK (fallback_state_code IS NULL OR public.is_valid_br_state(fallback_state_code)),
  summary_notes TEXT,
  summary_events JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_matches_distinct_teams CHECK (home_team_id <> away_team_id),
  CONSTRAINT chk_matches_standalone_stage CHECK (
    (tournament_id IS NULL AND stage = 'friendly' AND bracket_slot IS NULL AND next_match_id IS NULL)
    OR (tournament_id IS NOT NULL)
  ),
  CONSTRAINT chk_matches_standalone_state CHECK (
    tournament_id IS NOT NULL OR venue_id IS NOT NULL OR fallback_state_code IS NOT NULL
  ),
  CONSTRAINT chk_matches_winner_is_participant CHECK (
    winner_team_id IS NULL OR winner_team_id IN (home_team_id, away_team_id)
  ),
  CONSTRAINT chk_matches_penalties_pair CHECK (
    (home_penalty_score IS NULL AND away_penalty_score IS NULL)
    OR (home_penalty_score IS NOT NULL AND away_penalty_score IS NOT NULL)
  ),
  CONSTRAINT chk_matches_knockout_tiebreaker CHECK (
    NOT (
      status = 'finished'
      AND stage IN ('round_of_16','quarterfinal','semifinal','third_place','final')
      AND home_score IS NOT NULL
      AND away_score IS NOT NULL
      AND home_score = away_score
      AND (
        winner_team_id IS NULL
        OR NOT (
          (home_penalty_score IS NOT NULL AND away_penalty_score IS NOT NULL AND home_penalty_score <> away_penalty_score)
          OR (tiebreaker_note IS NOT NULL AND char_length(trim(tiebreaker_note)) >= 3)
        )
      )
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_matches_tournament_stage ON public.matches (tournament_id, stage, bracket_slot);
CREATE INDEX IF NOT EXISTS idx_matches_status_kickoff ON public.matches (status, kickoff_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_live_alert ON public.matches (live_started_at) WHERE status = 'live';
CREATE INDEX IF NOT EXISTS idx_matches_venue ON public.matches (venue_id);

DROP TRIGGER IF EXISTS trg_matches_updated_at ON public.matches;
CREATE TRIGGER trg_matches_updated_at
  BEFORE UPDATE ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. MOMENTS (Vertical 9:16 external videos with mandatory creator credit)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 3),
  category TEXT NOT NULL
    CHECK (category IN ('goals','edits','narrations','highlights','dribbles','saves','memes')),
  external_url TEXT NOT NULL,
  embed_url TEXT,
  platform TEXT NOT NULL DEFAULT 'other'
    CHECK (platform IN ('youtube_shorts','instagram_reels','tiktok','other')),
  thumbnail_url TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  creator_id UUID NOT NULL REFERENCES public.creators(id) ON DELETE RESTRICT,
  tournament_id UUID REFERENCES public.tournaments(id) ON DELETE SET NULL,
  match_id UUID REFERENCES public.matches(id) ON DELETE SET NULL,
  player_id UUID REFERENCES public.players(id) ON DELETE SET NULL,
  state_code CHAR(2) CHECK (state_code IS NULL OR public.is_valid_br_state(state_code)),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  data_origin TEXT NOT NULL DEFAULT 'manual_curation'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moments_feed ON public.moments (is_featured DESC, published_at DESC) WHERE is_available = TRUE;
CREATE INDEX IF NOT EXISTS idx_moments_category ON public.moments (category, is_featured DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_moments_creator ON public.moments (creator_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_moments_tournament ON public.moments (tournament_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_moments_match ON public.moments (match_id, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_moments_player ON public.moments (player_id, published_at DESC);

DROP TRIGGER IF EXISTS trg_moments_updated_at ON public.moments;
CREATE TRIGGER trg_moments_updated_at
  BEFORE UPDATE ON public.moments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. SUBMISSIONS (Public queue with mandatory proof, privacy and data_origin)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_type TEXT NOT NULL
    CHECK (submission_type IN ('match_result','moment','tournament','player','creator','venue')),
  payload JSONB NOT NULL,
  proof_url TEXT,
  proof_image_path TEXT,
  data_origin TEXT NOT NULL DEFAULT 'community_submission'
    CHECK (data_origin IN ('community_submission','manual_curation','automated_scraper','ai_extraction')),
  contributor_name TEXT,
  contributor_contact TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  rejection_reason TEXT
    CHECK (
      rejection_reason IS NULL
      OR rejection_reason IN (
        'unreadable_or_insufficient_proof',
        'broken_or_expired_link',
        'duplicate_submission',
        'conflicts_with_official_source',
        'out_of_scope'
      )
    ),
  reviewer_notes TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  published_entity_type TEXT,
  published_entity_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_submissions_proof_required CHECK (
    (proof_url IS NOT NULL AND char_length(trim(proof_url)) > 0)
    OR (proof_image_path IS NOT NULL AND char_length(trim(proof_image_path)) > 0)
  ),
  CONSTRAINT chk_submissions_rejection_reason_required CHECK (
    status <> 'rejected' OR rejection_reason IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_submissions_queue ON public.submissions (status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_submissions_type_origin ON public.submissions (submission_type, data_origin);

DROP TRIGGER IF EXISTS trg_submissions_updated_at ON public.submissions;
CREATE TRIGGER trg_submissions_updated_at
  BEFORE UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
