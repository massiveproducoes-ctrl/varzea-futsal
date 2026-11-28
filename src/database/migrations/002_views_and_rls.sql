-- ============================================================================
-- Migration 002: Analytical Views & Row Level Security (Supabase PostgreSQL)
-- References: D05, D07, D09, D10, RN01-RN06, CB08, CB10
-- ============================================================================

-- ----------------------------------------------------------------------------
-- View 1: Automatically computed Player Trophy Cabinet (RN03, CB08)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_player_trophy_cabinet
WITH (security_invoker = true) AS
SELECT
  tep.player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  te.placement AS trophy_type,
  tm.id AS team_id,
  tm.name AS team_name
FROM public.tournament_entry_players tep
JOIN public.tournament_entries te ON te.id = tep.tournament_entry_id
JOIN public.tournaments t ON t.id = te.tournament_id
JOIN public.teams tm ON tm.id = te.team_id
WHERE t.status = 'finished'
  AND te.placement IN ('champion', 'runner_up')

UNION ALL

SELECT
  t.top_scorer_player_id AS player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  'top_scorer' AS trophy_type,
  NULL::UUID AS team_id,
  NULL::TEXT AS team_name
FROM public.tournaments t
WHERE t.status = 'finished'
  AND t.top_scorer_player_id IS NOT NULL

UNION ALL

SELECT
  t.mvp_player_id AS player_id,
  t.id AS tournament_id,
  t.name AS tournament_name,
  t.edition AS tournament_edition,
  t.slug AS tournament_slug,
  t.end_date,
  'mvp' AS trophy_type,
  NULL::UUID AS team_id,
  NULL::TEXT AS team_name
FROM public.tournaments t
WHERE t.status = 'finished'
  AND t.mvp_player_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- View 2: Enriched Matches with inherited state, region group & live alert
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_matches_enriched
WITH (security_invoker = true) AS
SELECT
  m.*,
  COALESCE(v.state_code, t.state_code, m.fallback_state_code) AS effective_state_code,
  public.state_to_region_filter(COALESCE(v.state_code, t.state_code, m.fallback_state_code)) AS region_group,
  (m.stage IN ('round_of_16','quarterfinal','semifinal','third_place','final')) AS is_knockout,
  (m.status = 'live' AND m.live_started_at IS NOT NULL AND m.live_started_at < NOW() - INTERVAL '3 hours') AS is_live_stale
FROM public.matches m
LEFT JOIN public.venues v ON v.id = m.venue_id
LEFT JOIN public.tournaments t ON t.id = m.tournament_id;

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------

ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_entry_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

-- Public read policies for approved/official entities only (RN01)
DROP POLICY IF EXISTS "public_read_venues" ON public.venues;
CREATE POLICY "public_read_venues" ON public.venues
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_creators" ON public.creators;
CREATE POLICY "public_read_creators" ON public.creators
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_teams" ON public.teams;
CREATE POLICY "public_read_teams" ON public.teams
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_players" ON public.players;
CREATE POLICY "public_read_players" ON public.players
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_tournaments" ON public.tournaments;
CREATE POLICY "public_read_tournaments" ON public.tournaments
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_tournament_entries" ON public.tournament_entries;
CREATE POLICY "public_read_tournament_entries" ON public.tournament_entries
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_tournament_entry_players" ON public.tournament_entry_players;
CREATE POLICY "public_read_tournament_entry_players" ON public.tournament_entry_players
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_matches" ON public.matches;
CREATE POLICY "public_read_matches" ON public.matches
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "public_read_moments" ON public.moments;
CREATE POLICY "public_read_moments" ON public.moments
  FOR SELECT USING (is_available = TRUE);

-- Submissions table intentionally has ZERO public SELECT/INSERT/UPDATE/DELETE policies (RN02).
-- All submission writes and admin reads pass through the Express API repositories using service_role.
