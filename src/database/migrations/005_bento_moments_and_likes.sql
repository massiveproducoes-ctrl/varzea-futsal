-- ============================================================================
-- Migration 005: Bento Mosaic Metadata, Conditional LIVE Card & Likes Counter
-- Non-destructive: preserves all existing published moments and previews.
-- ============================================================================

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
