-- ============================================================================
-- Migration 006: Safe Profile Radar (monitored_profiles)
-- All items captured by the radar ALWAYS enter public.submissions as 'pending'.
-- ============================================================================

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

-- Restrict monitored_profiles strictly to service-role / admin backend access (zero public exposure)
ALTER TABLE public.monitored_profiles ENABLE ROW LEVEL SECURITY;
