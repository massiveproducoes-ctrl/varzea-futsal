-- ============================================================================
-- Migration 007: Social Repost Kit (social_caption on public.moments)
-- Non-destructive: preserves all existing moments, previews and likes.
-- ============================================================================

ALTER TABLE public.moments
  ADD COLUMN IF NOT EXISTS social_caption TEXT;
